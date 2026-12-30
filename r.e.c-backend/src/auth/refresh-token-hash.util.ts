import { createHash, timingSafeEqual } from 'node:crypto';
import * as bcrypt from 'bcryptjs';

// Signed refresh JWTs include a cryptographically random JTI. Unlike a
// human password they have high entropy, so a full SHA-256 digest is adequate
// and avoids bcrypt's 72-byte truncation and expensive repeated work.
const DIGEST_PREFIX = 'sha256:';

export function hashRefreshToken(token: string): string {
  return (
    DIGEST_PREFIX + createHash('sha256').update(token, 'utf8').digest('hex')
  );
}

export async function matchesRefreshToken(
  token: string,
  stored: string,
): Promise<boolean> {
  if (/^sha256:[0-9a-f]{64}$/.test(stored)) {
    return timingSafeEqual(
      Buffer.from(hashRefreshToken(token), 'utf8'),
      Buffer.from(stored, 'utf8'),
    );
  }
  // Existing sessions use bcrypt. Verify them until rotation/expiry rather
  // than logging every existing user out at the upgrade.
  if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(stored)) {
    return bcrypt.compare(token, stored);
  }
  return false;
}
