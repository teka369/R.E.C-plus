import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { normalizeTextInput } from '../common/pipes/normalize-text-input';

// Reject controls (including NUL) and malformed Unicode rather than silently
// removing/replacing characters. Printable spaces and Unicode remain exact.
function hasUnsupportedCharacters(password: string) {
  return /[\p{Cc}\p{Cs}]/u.test(password);
}

/** bcrypt silently truncates after 72 UTF-8 bytes. Do not issue a password
 * that the verifier cannot distinguish from other strings.
 * Existing passwords remain usable for migration/change.
 */
export function assertNewPassword(password: string, userCode?: string) {
  if (typeof password !== 'string' || [...password].length < 8) {
    throw new BadRequestException(
      'La contraseña debe tener al menos 8 caracteres.',
    );
  }
  if (hasUnsupportedCharacters(password) || !password.trim()) {
    throw new BadRequestException(
      'Usa una contraseña con caracteres visibles y sin caracteres de control.',
    );
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new BadRequestException(
      'La contraseña no puede superar 72 bytes. Usa una contraseña más corta.',
    );
  }
  if (userCode && password === userCode) {
    throw new BadRequestException(
      'La contraseña no puede ser el código de usuario',
    );
  }
}

/** Legacy rows were verified after the input pipe stripped controls and trimmed
 * whitespace. We cannot infer their original password from a bcrypt hash.
 * Preserve that historical behavior only until a deliberate password change.
 * New credentials have exactly one representation and reject bcrypt truncation
 * both when issued and when checked. No extra bcrypt comparisons per attempt.
 */
export async function verifyPassword(
  password: string,
  hash: string,
  passwordExact: boolean | undefined,
  legacyMinimum = 8,
): Promise<boolean> {
  if (typeof password !== 'string' || typeof hash !== 'string') return false;
  if (passwordExact === true) {
    if (
      hasUnsupportedCharacters(password) ||
      Buffer.byteLength(password, 'utf8') > 72
    )
      return false;
    return bcrypt.compare(password, hash);
  }
  const legacy = normalizeTextInput(password);
  if ([...legacy].length < legacyMinimum || [...legacy].length > 128)
    return false;
  return bcrypt.compare(legacy, hash);
}
