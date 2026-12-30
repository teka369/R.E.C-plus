import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyAccessToken, assertRefreshMatchesAccess, hasConflictingSessionTokens } from "@/lib/server/verify-access-token";
import { clearSessionCookies, setSessionCookies, sessionRevision } from "@/lib/server/session-cookies";
import { getUpstreamBaseUrl } from "@/lib/server/upstream";
import { applyRateLimitVisitorCookie, buildRateLimitForwardHeaders } from "@/lib/server/rate-limit-forward";

const isDev = process.env.NODE_ENV === "development";

const jwtSecretEnvFile = isDev ? "r.e.c-frontend/.env.local" : "r.e.c-frontend/.env.production (en el servidor)";

export async function POST(req: Request) {
  try {
    if (!process.env.JWT_SECRET?.trim()) {
      return NextResponse.json(
        {
          ok: false,
          message: `JWT_SECRET no está definido en el servidor Next.js. Añádelo en ${jwtSecretEnvFile} con el mismo valor que en r.e.c-backend/.env y reinicia el frontend (pm2 restart recedu-frontend).`,
        },
        { status: 500 },
      );
    }

    const body = (await req.json()) as { token?: string; refreshToken?: string };
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    if (!token) {
      return NextResponse.json({ ok: false, message: "token requerido" }, { status: 400 });
    }

    let verified;
    try {
      verified = await verifyAccessToken(token);
    } catch (err) {
      if (process.env.NODE_ENV === "development") {
        console.warn(
          `[api/auth/session] JWT inválido o secreto distinto al backend. ¿JWT_SECRET en ${jwtSecretEnvFile}?`,
          err instanceof Error ? err.message : err,
        );
      }
      return NextResponse.json(
        {
          ok: false,
          message: `No se pudo validar el token. En producción, JWT_SECRET en ${jwtSecretEnvFile} debe ser exactamente igual a JWT_SECRET en r.e.c-backend/.env; luego pm2 restart recedu-frontend.`,
        },
        { status: 401 },
      );
    }

    const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    const refreshToken = typeof body?.refreshToken === "string" ? body.refreshToken.trim() : "";
    if (refreshToken) {
      try { assertRefreshMatchesAccess(refreshToken, verified); } catch {
        return NextResponse.json({ ok: false, message: "Los tokens no pertenecen a la misma sesión" }, { status: 401, headers: { "Cache-Control": "no-store" } });
      }
    }
    const revision = setSessionCookies(res, verified, token, refreshToken || undefined);
    res.headers.set("X-Rec-Session-Revision", revision);
    return res;
  } catch {
    return NextResponse.json({ ok: false, message: "payload inválido" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const store = await cookies();
  const headers = { "Cache-Control": "no-store" };
  // A tab may still show one account while a different account has signed
  // in in another tab. Only the original login family may be closed.
  const expected = req.headers.get("X-Rec-Session-Revision");
  const current = sessionRevision(store.get("rec_session_rev")?.value);
  if (expected && (!sessionRevision(expected) ||
      expected.split(".")[0] !== current?.split(".")[0])) {
    return NextResponse.json({ ok: false, changed: true }, { status: 409, headers });
  }

  const refreshToken = store.get("rec_refresh")?.value;
  const { headers: rlHeaders, setVisitorCookie } = buildRateLimitForwardHeaders(req, store);
  let revocation: "confirmed" | "not-needed" | "invalid" | "unconfirmed" = "not-needed";
  const signal = AbortSignal.timeout(8_000);
  const access = store.get("rec_token")?.value;
  const conflicting = refreshToken ? hasConflictingSessionTokens(access, refreshToken) : false;
  if (conflicting) revocation = "invalid"; // never revoke the unrelated refresh family
  if (refreshToken && !conflicting) {
    try {
      const upstream = await fetch(`${getUpstreamBaseUrl()}/auth/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...rlHeaders },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
        signal,
      });
      revocation = upstream.ok ? "confirmed" :
        upstream.status === 401 || upstream.status === 400 ? "invalid" : "unconfirmed";
    } catch {
      revocation = "unconfirmed";
    }
  }
  // If only access was persisted (or the local refresh is malformed), the
  // signed access credential can close its own family. Never close a user
  // globally, and share the 8s deadline across both attempts.
  if (revocation === "not-needed" || revocation === "invalid") {
    if (access) {
      const verified = await verifyAccessToken(access).catch(() => null);
      if (verified?.sessionFamilyId) {
        try {
          const upstream = await fetch(`${getUpstreamBaseUrl()}/auth/logout-access`, {
            method: "POST",
            headers: { Authorization: `Bearer ${access}`, ...rlHeaders },
            cache: "no-store",
            signal,
          });
          const body = upstream.ok ? await upstream.json().catch(() => null) : null;
          revocation = upstream.ok && body?.revoked === true ? "confirmed" :
            upstream.status === 401 ? "invalid" : "unconfirmed";
        } catch {
          revocation = "unconfirmed";
        }
      } else if (conflicting) {
        revocation = "unconfirmed";
      }
    }
  }
  const ok = revocation !== "unconfirmed";
  const res = NextResponse.json(
    { ok, localCleared: true, revocation },
    { status: ok ? 200 : 502, headers },
  );
  // Always remove local credentials even if Nest is temporarily unreachable.
  clearSessionCookies(res);
  applyRateLimitVisitorCookie(res, setVisitorCookie);
  return res;
}

/** A session inspection must never rotate tokens or modify cookies. */
export async function GET(req: NextRequest) {
  const forSocket = req.nextUrl.searchParams.get("socket") === "1";
  const headers = { "Cache-Control": "no-store" };
  try {
    const store = await cookies();
    const token = store.get("rec_token")?.value;
    const canRefresh = Boolean(store.get("rec_refresh")?.value);
    const revision = sessionRevision(store.get("rec_session_rev")?.value);
    if (token) {
      try {
        const { userId, role } = await verifyAccessToken(token);
        return NextResponse.json({
          ok: true, role, userId, canRefresh, needsRefresh: false, revision,
          ...(forSocket ? { accessToken: token } : {}),
        }, { headers });
      } catch {
        // The browser will coordinate refresh, not this GET request.
      }
    }
    return NextResponse.json({
      ok: false, role: null, userId: null, canRefresh, needsRefresh: canRefresh, revision,
    }, { headers });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500, headers });
  }
}
