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
  'seed-active-period':
    'period-integrity.integration-spec.ts academic.integration-spec.ts',
  'seed-active-period-miranda':
    'period-integrity.integration-spec.ts academic.integration-spec.ts',
  'fix-ta-missing-offering': 'academic.integration-spec.ts',
  'assign-student-to-group':
    'academic.integration-spec.ts security-fixes.integration-spec.ts',
  'assign-director-and-groupinfo':
    'security-fixes.integration-spec.ts materials.integration-spec.ts',
  'create-subjects-and-assign': 'academic.integration-spec.ts',
  'find-teacher':
    'users.integration-spec.ts local-account-seed.integration-spec.ts',
});

const alternatives = Object.freeze({
  'seed-active-period':
    'Para un período real, use Secretaría: crear y activar el período del colegio mediante la aplicación autenticada. No reasigne historial sin evidencia.',
  'seed-active-period-miranda':
    'Para un período real, use Secretaría: crear y activar el período del colegio mediante la aplicación autenticada. No reasigne historial sin evidencia.',
  'assign-student-to-group':
    'Use Secretaría: matrícula del estudiante en el grupo y período vigentes del colegio mediante la aplicación autenticada.',
  'assign-director-and-groupinfo':
    'Use Secretaría para asignar director; el director actualiza la información de su grupo mediante la aplicación autenticada. No invente métricas.',
  'create-subjects-and-assign':
    'Use Secretaría para crear materias y asociarlas al grupo del colegio mediante la aplicación autenticada.',
  'find-teacher':
    'Use el directorio de Secretaría mediante la aplicación autenticada. Para usuarios sintéticos locales, use seed:json o create-teacher.js con las guardias del README.',
  'fix-ta-missing-offering':
    'Para una asignación vigente, use Secretaría: configure la materia del grupo y la asignación docente desde la aplicación autenticada. Las relaciones históricas requieren revisión específica.',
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
        (alternatives[name] ? alternatives[name] + '\n' : '') +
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
