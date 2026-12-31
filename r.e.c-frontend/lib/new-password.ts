/** Mirrors backend password issuance policy; current passwords can be legacy. */
export function newPasswordError(password: string): string | null {
  if ([...password].length < 8)
    return 'La contraseña debe tener al menos 8 caracteres.';
  if (/[\p{Cc}\p{Cs}]/u.test(password) || !password.trim())
    return 'Usa una contraseña con caracteres visibles y sin caracteres de control.';
  if (new TextEncoder().encode(password).length > 72)
    return 'La contraseña es demasiado larga. Usa una de hasta 72 bytes.';
  return null;
}
