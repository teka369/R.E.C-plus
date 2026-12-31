'use strict';

// These old diagnostics wrote directly using the developer's DATABASE_URL.
// Do not import Prisma, dotenv or spawn a test that can clean a database here.
// The integration suite has explicit disposable-database guards and assertions.
const paths = Object.freeze({
  'create-feedback': 'security-fixes.integration-spec.ts',
  'uniqueness-checks': 'prisma-relations.integration-spec.ts',
  'deletion-cascades-check':
    'academic.integration-spec.ts prisma-relations.integration-spec.ts',
  'message-and-notification-checks': 'security-fixes.integration-spec.ts',
});

module.exports = function retiredDiagnostic(name) {
  const tests = paths[name];
  if (!tests) {
    process.stderr.write(
      'Diagnóstico desconocido. Consulta el README del backend.\n',
    );
  } else {
    process.stderr.write(
      'Diagnóstico histórico retirado: no se abrió ninguna conexión ni se modificaron datos.\n' +
        'Prepara una base PostgreSQL desechable local siguiendo el README del backend.\n' +
        'Desde r.e.c-backend ejecuta: pnpm run test:integration --runTestsByPath ' +
        tests
          .split(' ')
          .map((test) => 'test/integration/' + test)
          .join(' ') +
        '\n',
    );
  }
  process.exitCode = 1;
};
