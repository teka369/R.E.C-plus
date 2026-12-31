/// <reference types="node" />
// Retirement entry point: no automatic reclassification of historical grades.
process.stderr.write(
  'Backfill académico histórico retirado: no se abrió ninguna conexión ni se modificaron datos.\n' +
    'La política SIEE, los cortes y el origen de cada definitiva requieren revisión verificable; no deduzca el origen mediante un promedio simple.\n' +
    'Consulta el README del backend. No existe un reemplazo automático de este backfill.\n',
);
process.exitCode = 1;
