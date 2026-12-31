/** CLI counterpart of src/auth/password-policy.util.ts. Never trim a secret. */
function assertExactPassword(password, label, minimum = 8) {
  if (
    typeof password !== 'string' ||
    [...password].length < minimum ||
    !password.trim() ||
    /[\p{Cc}\p{Cs}]/u.test(password) ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(`${label}: mínimo ${minimum} caracteres, máximo 72 bytes, sin caracteres de control.`);
  }
}

module.exports = { assertExactPassword };
