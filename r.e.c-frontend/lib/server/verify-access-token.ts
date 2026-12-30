import { decodeJwt, jwtVerify } from "jose";

const ROLES = ["SUPER_ADMIN", "SECRETARIA", "PROFESOR", "ESTUDIANTE"] as const;
export type AccessTokenRole = (typeof ROLES)[number];

function isRole(value: unknown): value is AccessTokenRole {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export type VerifiedAccessToken = {
  userId: number;
  role: AccessTokenRole;
  exp: number;
  sessionFamilyId?: string;
};

function isFamilyId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

/**
 * Only compare the shape and binding of the pair here, never authorize a
 * refresh token from unverified claims. Nest verifies its signature and hash
 * with the separate refresh secret before issuing any new credentials.
 */
export function assertRefreshMatchesAccess(refreshToken: string, access: VerifiedAccessToken) {
  const refresh = decodeJwt(refreshToken);
  const sub: unknown = refresh.sub;
  if (refresh.type !== "refresh" || typeof sub !== "number" || !Number.isSafeInteger(sub) || sub !== access.userId ||
      refresh.sessionFamilyId !== access.sessionFamilyId ||
      (refresh.sessionFamilyId !== undefined && !isFamilyId(refresh.sessionFamilyId))) {
    throw new Error("Los tokens no pertenecen a la misma sesión");
  }
}

/**
 * Reject a conflicting cookie pair before any refresh/logout side effect.
 * Decoding can only veto an operation; it never establishes an identity.
 * An unreadable token is handled by the actual upstream JWT verification.
 */
export function hasConflictingSessionTokens(accessToken: string | undefined, refreshToken: string): boolean {
  if (!accessToken) return false;
  try {
    const access = decodeJwt(accessToken);
    const refresh = decodeJwt(refreshToken);
    const accessSub = Number(access.sub);
    const refreshSub: unknown = refresh.sub;
    if (!Number.isSafeInteger(accessSub) ||
        typeof refreshSub !== "number" || !Number.isSafeInteger(refreshSub) ||
        refresh.type !== "refresh") return false;
    return accessSub !== refreshSub || access.sessionFamilyId !== refresh.sessionFamilyId;
  } catch {
    return false;
  }
}

export async function verifyAccessToken(token: string): Promise<VerifiedAccessToken> {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET no está definido en el frontend (servidor)");
  }

  const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
    algorithms: ["HS256"],
    issuer: process.env.JWT_ISSUER || undefined,
    audience: process.env.JWT_AUDIENCE || undefined,
  });

  const sub = payload.sub;
  const userId =
    typeof sub === "string" ? Number(sub) : typeof sub === "number" ? sub : Number.NaN;
  const role = payload.role;

  if (!Number.isSafeInteger(userId) || userId <= 0 || !isRole(role) ||
      payload.type === "refresh" || typeof payload.exp !== "number" || !Number.isFinite(payload.exp) ||
      (payload.sessionFamilyId !== undefined && !isFamilyId(payload.sessionFamilyId))) {
    throw new Error("Token de acceso inválido");
  }

  return { userId, role, exp: payload.exp, sessionFamilyId: payload.sessionFamilyId };
}

export function cookieMaxAgeSeconds(exp: number | null): number {
  if (exp == null) return 60 * 60 * 24 * 7;
  const now = Math.floor(Date.now() / 1000);
  return Math.max(60, exp - now);
}
