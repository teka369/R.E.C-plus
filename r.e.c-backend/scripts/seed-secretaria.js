const { main, SeedError } = require('./local-account-seed');
const { assertExactPassword } = require('./password-policy');

main(() => {
  const password =
    process.env.SECRETARIA_BOOTSTRAP_PASSWORD ??
    process.env.SECRETARIA_PASSWORD;
  try {
    assertExactPassword(password, 'SECRETARIA_BOOTSTRAP_PASSWORD', 12);
  } catch {
    throw new SeedError(
      'La contraseña de Secretaría debe tener al menos 12 caracteres válidos.',
    );
  }
  return [
    {
      nombres: process.env.SECRETARIA_NOMBRES || 'Secretaría',
      apellidos: process.env.SECRETARIA_APELLIDOS || 'Demo',
      email: process.env.SECRETARIA_EMAIL,
      password,
      role: 'SECRETARIA',
    },
  ];
});
