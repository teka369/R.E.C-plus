const { main } = require('./local-account-seed');

main(() => [
  {
    nombres: process.env.SECRETARIA_NOMBRES || 'Secretaría',
    apellidos: process.env.SECRETARIA_APELLIDOS || 'Demo',
    email: process.env.SECRETARIA_EMAIL,
    password: process.env.SECRETARIA_PASSWORD,
    role: 'SECRETARIA',
  },
]);
