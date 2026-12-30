import type { NextResponse } from "next/server";
import { cookieMaxAgeSeconds, type VerifiedAccessToken } from "./verify-access-token";
import { sessionCookieOpts } from "./session-cookie-opts";

const REFRESH_MAX_AGE = 60 * 60 * 24 * 7;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const REVISION = new RegExp(`^${UUID}\\.${UUID}$`, "i");

export function sessionRevision(value?: string): string | null {
  return value && REVISION.test(value) ? value : null;
}

export function clearSessionCookies(res: NextResponse) {
  for (const name of ["rec_token", "rec_role", "rec_uid", "rec_refresh", "rec_session_rev"]) {
    res.cookies.set(name, "", sessionCookieOpts(0));
  }
}

export function setSessionCookies(
  res: NextResponse,
  verified: VerifiedAccessToken,
  token: string,
  refreshToken?: string,
  previousRevision?: string | null,
) {
  const maxAge = cookieMaxAgeSeconds(verified.exp);
  res.cookies.set("rec_token", token, sessionCookieOpts(maxAge));
  res.cookies.set("rec_role", verified.role, sessionCookieOpts(maxAge));
  res.cookies.set("rec_uid", String(verified.userId), sessionCookieOpts(maxAge));
  // A login without a refresh token must not inherit the previous account's.
  res.cookies.set("rec_refresh", refreshToken ?? "", sessionCookieOpts(refreshToken ? REFRESH_MAX_AGE : 0));
  // Random, non-authenticating browser coordination version; independent of
  // either token. Login creates a family, refresh changes only its version.
  const family = sessionRevision(previousRevision ?? undefined)?.split(".")[0] ?? crypto.randomUUID();
  const revision = `${family}.${crypto.randomUUID()}`;
  res.cookies.set("rec_session_rev", revision,
    sessionCookieOpts(refreshToken ? REFRESH_MAX_AGE : maxAge));
  return revision;
}
