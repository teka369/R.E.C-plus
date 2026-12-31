const { main } = require('./local-account-seed');

main(() => [
  {
    nombres: process.env.TEACHER_NOMBRES || 'Docente',
    apellidos: process.env.TEACHER_APELLIDOS || 'Demo',
    email: process.env.TEACHER_EMAIL,
    password: process.env.TEACHER_PASSWORD,
    role: 'PROFESOR',
  },
]);
