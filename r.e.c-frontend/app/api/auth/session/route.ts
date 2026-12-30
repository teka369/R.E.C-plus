import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyAccessToken } from "@/lib/server/verify-access-token";
import { clearSessionCookies, setSessionCookies, sessionRevision } from "@/lib/server/session-cookies";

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

    const res = NextResponse.json({ ok: true });
    const refreshToken = typeof body?.refreshToken === "string" ? body.refreshToken.trim() : "";
    setSessionCookies(res, verified, token, refreshToken || undefined);
    return res;
  } catch {
    return NextResponse.json({ ok: false, message: "payload inválido" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  clearSessionCookies(res);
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
