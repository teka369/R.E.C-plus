// Synthetic-only fixture and readback for the recovery drill. No real accounts,
// files, credentials or deployments. Strict isolation; never run on production.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
const require = createRequire(new URL('../../r.e.c-backend/package.json', import.meta.url));
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Client } = require('pg');

const source = 'recedu_test_t027src';
const restored = new Set(['recedu_test_t027r1', 'recedu_test_t027r2']);
const [mode, uploadsArgument] = process.argv.slice(2);
const writes = ['seed', 'append', 'loss'].includes(mode);
if ((!writes && mode !== 'snapshot') || process.env.E2E_DATABASE !== '1' || !uploadsArgument) {
  throw new Error('Modo inválido o falta la guarda E2E_DATABASE=1.');
}
for (const key of ['PGHOST','PGHOSTADDR','PGPORT','PGDATABASE','PGSERVICE','PGSERVICEFILE','PGSYSCONFDIR','PGOPTIONS']) {
  if (process.env[key]) throw new Error('Destino implícito no permitido.');
}
const connectionString = process.env.DATABASE_URL;
const url = new URL(connectionString);
const database = url.pathname.slice(1);
if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' ||
    !url.username || url.search || url.hash ||
    (writes ? database !== source || url.port !== '55481' :
      !((database === source && url.port === '55481') ||
      (restored.has(database) && url.port === '55482')))) {
  throw new Error('Conexión fuera del laboratorio T027.');
}
const root = resolve(uploadsArgument);
const lab = dirname(root);
if (!basename(lab).startsWith('rec-t027-') || !['uploads-source','uploads-r1','uploads-r2'].includes(basename(root)) ||
    (writes && basename(root) !== 'uploads-source') || await realpath(lab) !== lab) {
  throw new Error('Directorio fuera del laboratorio T027.');
}
const rootStat = await lstat(root);
if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || await realpath(root) !== root) {
  throw new Error('Raíz de uploads no válida.');
}
const client = new Client({ connectionString });
await client.connect();
const identity = (await client.query('SELECT current_database() AS db, current_schema() AS schema, host(inet_server_addr()) AS host, inet_server_port() AS port')).rows[0];
if (identity.db !== database || identity.schema !== 'public' || identity.host !== '127.0.0.1' || identity.port !== Number(url.port)) {
  await client.end(); throw new Error('Base conectada fuera del laboratorio.');
}
if (writes) {
  const marker = (await client.query("SELECT shobj_description(oid, 'pg_database') AS marker FROM pg_database WHERE datname=current_database()")).rows[0]?.marker;
  if (marker !== 'REC-T027-' + basename(lab)) {
    await client.end(); throw new Error('Falta el marcador de un laboratorio recién creado.');
  }
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const sha = value => createHash('sha256').update(value).digest('hex');
const date = new Date('2027-01-01T00:00:00Z');
// Fictitious PDF bytes (not used as a real document).
const put = async (path, label) => {
  const target = join(root, path);
  if (!target.startsWith(root + sep)) throw new Error('Ruta inválida.');
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  await writeFile(target, '%PDF-1.4\n% ' + label + '\n%%EOF\n', { flag: 'wx', mode: 0o600 });
};
async function seed() {
  if ((await readdir(root)).length !== 0 || await prisma.institution.count() > 1 ||
      await prisma.user.count() > 1 || await prisma.studentAcademicRecord.count() !== 0 ||
      await prisma.recoveryActivityAttachment.count() !== 0) throw new Error('Origen no es una migración recién creada.');
  // Some old migrations seed a default institution/account. Remove these
  // ONLY from the newly initialized synthetic origin, before any backup,
  // without reading the legacy row. Retain the actual migration ledger.
  const initial = (await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name <> '_prisma_migrations' ORDER BY table_name")).rows;
  const tableNames = initial.map(({table_name}) => 'public."' + table_name.replaceAll('"', '""') + '"');
  await client.query('TRUNCATE TABLE ' + tableNames.join(',') + ' RESTART IDENTITY CASCADE');
  for (const [index, code] of ['A','B'].entries()) {
    const school = await prisma.institution.create({ data: { nombre: 'Colegio sintético ' + code, slug: 't027-' + code.toLowerCase() } });
    const teacher = await prisma.user.create({ data: {
      institutionId: school.id, nombres: 'Docente', apellidos: code, email: 'teacher-' + code + '@example.invalid', password: 'synthetic-non-login', role: 'PROFESOR',
    } });
    const student = await prisma.user.create({ data: {
      institutionId: school.id, nombres: 'Estudiante', apellidos: code, email: 'student-' + code + '@example.invalid', password: 'synthetic-non-login', role: 'ESTUDIANTE',
    } });
    const grade = await prisma.grade.create({ data: { institutionId: school.id, nombre: 'Sexto' } });
    const group = await prisma.group.create({ data: { institutionId: school.id, gradeId: grade.id, nombre: 'Grupo ' + code, directorId: teacher.id } });
    const subject = await prisma.subject.create({ data: { institutionId: school.id, nombre: 'Materia ' + code } });
    const weights = { COGNITIVE: 30, PROCEDURAL: 30, ATTITUDINAL: 30, SELF_EVAL: 5, CO_EVAL: 5 };
    const period = await prisma.academicPeriod.create({ data: {
      institutionId: school.id, nombre: 'P1 cerrado', codigo: 'P1', estado: 'CLOSED', fechaInicio: date, fechaFin: new Date('2027-04-30'), fechaCierre: new Date('2027-05-01'),
      closedGradingPolicy: { version: 1, status: 'FROZEN', gradeScaleMax: 5, passingThreshold: 3, gradingMode: 'COMPETENCY', competencyWeights: weights },
    } });
    const enrollment = await prisma.studentGroup.create({ data: { studentId: student.id, academicPeriodId: period.id, groupId: group.id } });
    const gs = await prisma.groupSubject.create({ data: { groupId: group.id, subjectId: subject.id, academicPeriodId: period.id } });
    const offering = await prisma.academicOffering.create({ data: { groupId: group.id, subjectId: subject.id, academicPeriodId: period.id, groupSubjectId: gs.id } });
    await prisma.teacherOfferingAssignment.create({ data: { teacherId: teacher.id, academicOfferingId: offering.id } });
    const final = index === 0 ? 4.1 : 3.2;
    await prisma.studentAcademicRecord.create({ data: { studentId: student.id, groupId: group.id, subjectId: subject.id, academicOfferingId: offering.id, notaFinal: final, finalOverride: final, finalSource: 'OVERRIDE', updatedByTeacherId: teacher.id } });
    const evalRow = await prisma.academicEvaluation.create({ data: { academicOfferingId: offering.id, titulo: 'Evaluación sintética', orden: 1, porcentaje: 100, competencyCategory: 'COGNITIVE' } });
    await prisma.evaluationGrade.create({ data: { academicEvaluationId: evalRow.id, studentGroupId: enrollment.id, nota: final, updatedByTeacherId: teacher.id } });
    const recovery = await prisma.recoveryRequest.create({ data: { studentId: student.id, teacherId: teacher.id, groupId: group.id, subjectId: subject.id, reason: 'Ensayo T027', status: 'APPROVED' } });
    await addAttachment(recovery, code, 1);
    const lesson = 'study-materials/teacher-' + teacher.id + '/2027-01/fixture-1.pdf';
    await put(lesson, code + ' material 1');
    await prisma.studyMaterial.create({ data: { subjectId: subject.id, groupId: group.id, teacherId: teacher.id, academicOfferingId: offering.id, title: 'Material sintético', type: 'PDF', filePath: lesson } });
    const schedule = 'schedules/period-' + period.id + '/fixture-1.pdf';
    await put('recovery/' + schedule, code + ' horario 1');
    await prisma.recoverySchedule.create({ data: { originalName: 'horario.pdf', mimeType: 'application/pdf', filePath: schedule, academicPeriodId: period.id, uploadedById: teacher.id } });
    await addEvent(group.id, teacher.id, 1);
  }
}
async function addAttachment(recovery, code, n) {
  const act = await prisma.recoveryActivity.create({ data: {
    requestId: recovery.id, teacherId: recovery.teacherId, title: 'Actividad ' + n, description: 'Sintética', dueAt: new Date('2027-05-10'),
  } });
  const path = 'attachments/activity-' + act.id + '/fixture-' + n + '.pdf';
  await put('recovery/' + path, code + ' actividad ' + n);
  await prisma.recoveryActivityAttachment.create({ data: { activityId: act.id, originalName: 'adjunto.pdf', mimeType: 'application/pdf', filePath: path, uploadedById: recovery.teacherId } });
}
async function addEvent(groupId, teacherId, n) {
  await prisma.scheduleEvent.create({ data: { groupId, teacherId, title: 'Evento corte ' + n, startAt: date, endAt: new Date('2027-01-01T01:00:00Z') } });
}
async function append(n) {
  if (await prisma.institution.count() !== 2 || await prisma.scheduleEvent.count() !== 2 * (n - 1)) throw new Error('Secuencia de corte inesperada.');
  const recoveries = await prisma.recoveryRequest.findMany({ orderBy: { id: 'asc' } });
  for (const recovery of recoveries) {
    await addEvent(recovery.groupId, recovery.teacherId, n);
    await addAttachment(recovery, String(recovery.id), n);
  }
}
async function fileSnapshot(directory, prefix = '') {
  const result = [];
  for (const name of (await readdir(directory)).sort()) {
    const path = join(directory, name);
    const relative = prefix + name;
    const st = await lstat(path);
    if (st.isDirectory() && !st.isSymbolicLink()) result.push(...await fileSnapshot(path, relative + '/'));
    else if (st.isFile() && !st.isSymbolicLink()) result.push({ path: relative, bytes: st.size, sha256: sha(await readFile(path)) });
    else throw new Error('Entrada de archivo inesperada.');
  }
  return result;
}
async function snapshot() {
  const tables = {};
  const { rows } = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name");
  for (const { table_name: table } of rows) {
    const quoted = '"' + table.replaceAll('"', '""') + '"';
    const result = await client.query('SELECT to_jsonb(t)::text AS row FROM public.' + quoted + ' t ORDER BY to_jsonb(t)::text');
    tables[table] = { count: result.rows.length, sha256: sha(result.rows.map(r => r.row).join('\n')) };
  }
  const sequences = (await client.query("SELECT sequencename,last_value FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename")).rows;
  const files = await fileSnapshot(root);
  const schools = [];
  for (const school of await prisma.institution.findMany({ orderBy: { id: 'asc' } })) {
    const records = await prisma.studentAcademicRecord.findMany({ where: { student: { institutionId: school.id } }, include: { student: true, group: true, subject: true, academicOffering: { include: { academicPeriod: true } } } });
    const recovery = await prisma.recoveryActivityAttachment.findMany({ where: { activity: { request: { student: { institutionId: school.id } } } }, include: { activity: { include: { request: { include: { student: true, teacher: true, group: true, subject: true } } } } } });
    const materials = await prisma.studyMaterial.findMany({ where: { teacher: { institutionId: school.id } }, include: { teacher: true, group: true, subject: true } });
    const schedules = await prisma.recoverySchedule.findMany({ where: { academicPeriod: { institutionId: school.id } }, include: { academicPeriod: true } });
    const events = await prisma.scheduleEvent.findMany({ where: { group: { institutionId: school.id } }, include: { teacher: true, group: true } });
    const refs = [];
    const requireFile = path => { const file = files.find(f => f.path === path); if (!file) throw new Error('Vínculo de adjunto sin archivo.'); refs.push(file.path); };
    const within = (...ids) => { if (ids.some(id => id !== school.id)) throw new Error('Vínculo entre instituciones.'); };
    for (const r of records) {
      const p = r.academicOffering?.academicPeriod;
      within(r.student.institutionId, r.group.institutionId, r.subject.institutionId, p?.institutionId);
      if (p?.estado !== 'CLOSED' || p.closedGradingPolicy?.status !== 'FROZEN') throw new Error('Regla de cierre ausente.');
    }
    for (const a of recovery) {
      const r = a.activity.request;
      within(r.student.institutionId, r.teacher.institutionId, r.group.institutionId, r.subject.institutionId);
      if (!a.filePath.startsWith('attachments/activity-' + a.activity.id + '/')) throw new Error('Ruta de actividad no coincide.');
      requireFile('recovery/' + a.filePath);
    }
    for (const m of materials) {
      within(m.teacher.institutionId, m.group.institutionId, m.subject.institutionId);
      if (!m.filePath?.startsWith('study-materials/teacher-' + m.teacherId + '/')) throw new Error('Ruta de material no coincide.');
      requireFile(m.filePath);
    }
    for (const schedule of schedules) {
      within(schedule.academicPeriod.institutionId);
      if (!schedule.filePath.startsWith('schedules/period-' + schedule.academicPeriodId + '/')) throw new Error('Ruta de horario no coincide.');
      requireFile('recovery/' + schedule.filePath);
    }
    for (const event of events) within(event.teacher.institutionId, event.group.institutionId);
    schools.push({ slug: school.slug, finals: records.map(r => r.notaFinal), events: events.length, attachments: recovery.length, materials: materials.length, schedules: schedules.length, refs: refs.sort() });
  }
  const refs = schools.flatMap(s => s.refs).sort();
  if (JSON.stringify(refs) !== JSON.stringify(files.map(f => f.path).sort())) throw new Error('Hay archivos sin vínculo o vínculos duplicados.');
  console.log(JSON.stringify({ tables, sequences, schools, files }));
}
try {
  if (mode === 'seed') await seed();
  if (mode === 'append') await append(2);
  if (mode === 'loss') await append(3);
  if (mode === 'snapshot') await snapshot();
} finally {
  await prisma.$disconnect();
  await client.end();
}
