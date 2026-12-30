import { BadRequestException } from '@nestjs/common';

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
