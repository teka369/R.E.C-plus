import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sameSessionRevision, SESSION_REVISION_HEADER } from "@/lib/session-revision";
import { getUpstreamBaseUrl } from "@/lib/server/upstream";
import {
  applyRateLimitVisitorCookie,
  buildRateLimitForwardHeaders,
} from "@/lib/server/rate-limit-forward";
import { verifyAccessToken, assertRefreshMatchesAccess, hasConflictingSessionTokens } from "@/lib/server/verify-access-token";
import { setSessionCookies, sessionRevision } from "@/lib/server/session-cookies";

/**
 * POST /api/auth/refresh
 *
 * Lee la cookie httpOnly `rec_refresh`, llama al backend NestJS para renovar
 * los tokens, y actualiza todas las cookies de sesión.
 * El cliente (interceptor axios) no necesita enviar body.
 */
export async function POST(req: NextRequest) {
  const store = await cookies();
  const expected = req.headers.get(SESSION_REVISION_HEADER);
  if (expected !== null && !sameSessionRevision(expected, store.get("rec_session_rev")?.value)) {
    return NextResponse.json({ ok: false, changed: true }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  const { headers: rlHeaders, setVisitorCookie } = buildRateLimitForwardHeaders(req, store);
  const refreshToken = store.get("rec_refresh")?.value;

  if (!refreshToken) {
    const res = NextResponse.json(
      { ok: false, message: "No hay refresh token" },
      { status: 401 },
    );
    applyRateLimitVisitorCookie(res, setVisitorCookie);
    return res;
  }

  if (hasConflictingSessionTokens(store.get("rec_token")?.value, refreshToken)) {
    const res = NextResponse.json({ ok: false, message: "Las credenciales pertenecen a sesiones distintas" },
      { status: 401, headers: { "Cache-Control": "no-store" } });
    applyRateLimitVisitorCookie(res, setVisitorCookie);
    return res;
  }

  const base = getUpstreamBaseUrl();

  let upstream: Response;
  try {
    const fetchHeaders = new Headers({ "Content-Type": "application/json" });
    for (const [k, v] of Object.entries(rlHeaders)) {
      fetchHeaders.set(k, v);
    }
    upstream = await fetch(`${base}/auth/refresh`, {
      method: "POST",
      headers: fetchHeaders,
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    const res = NextResponse.json(
      { ok: false, message: "No se pudo contactar al backend" },
      { status: 502 },
    );
    applyRateLimitVisitorCookie(res, setVisitorCookie);
    return res;
  }

  if (!upstream.ok) {
    // Losing rotation requests and transient upstream failures cannot clear
    // newer cookies set by a winning request in another browser tab.
    const status = upstream.status === 400 || upstream.status === 401 || upstream.status === 403 ? 401 :
      upstream.status === 429 ? 429 : 502;
    const res = NextResponse.json(
      { ok: false, message: status === 401 ? "Refresh token expirado o inválido" : "No se pudo renovar la sesión temporalmente" },
      { status, headers: { "Cache-Control": "no-store" } },
    );
    const retryAfter = upstream.headers.get("Retry-After");
    if (status === 429 && retryAfter) res.headers.set("Retry-After", retryAfter);
    applyRateLimitVisitorCookie(res, setVisitorCookie);
    return res;
  }

  let body: { access_token?: string; refresh_token?: string };
  try {
    body = await upstream.json();
  } catch {
    const res = NextResponse.json(
      { ok: false, message: "Respuesta inválida del backend" },
      { status: 502 },
    );
    applyRateLimitVisitorCookie(res, setVisitorCookie);
    return res;
  }

  const newAccessToken = body.access_token;
  const newRefreshToken = body.refresh_token;

  if (!newAccessToken || !newRefreshToken) {
    const res = NextResponse.json(
      { ok: false, message: "No se recibieron ambos tokens" },
      { status: 502 },
    );
    applyRateLimitVisitorCookie(res, setVisitorCookie);
    return res;
  }

  let verified;
  try {
    verified = await verifyAccessToken(newAccessToken);
    assertRefreshMatchesAccess(newRefreshToken, verified);
  } catch {
    const res = NextResponse.json(
      { ok: false, message: "El nuevo token no es válido" },
      { status: 502 },
    );
    applyRateLimitVisitorCookie(res, setVisitorCookie);
    return res;
  }

  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  const revision = setSessionCookies(res, verified, newAccessToken, newRefreshToken,
    sessionRevision(store.get("rec_session_rev")?.value));
  res.headers.set(SESSION_REVISION_HEADER, revision);
  applyRateLimitVisitorCookie(res, setVisitorCookie);
  return res;
}
