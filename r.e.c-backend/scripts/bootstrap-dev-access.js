/**
 * Crea (si no existen) una institución demo, un usuario SECRETARIA y un SUPER_ADMIN
 * para desarrollo local. Idempotente: no duplica emails.
 *
 * Uso (desde r.e.c-backend):
 *   node scripts/bootstrap-dev-access.js
 *
 * Variables opcionales:
 *   SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD (mín. 10 caracteres)
 *   SECRETARIA_EMAIL, SECRETARIA_PASSWORD (mín. 8 caracteres, validación login)
 *   INSTITUTION_SLUG, INSTITUTION_NAME
 */
const { createPrismaClient } = require('./create-prisma-client');
const bcrypt = require('bcryptjs');
const { assertExactPassword } = require('./password-policy');

const localDb = new URL(process.env.DATABASE_URL || '');
if (
  process.env.NODE_ENV === 'production' ||
  !['postgres:', 'postgresql:'].includes(localDb.protocol) ||
  [...localDb.searchParams].some(([key, value]) => key !== 'schema' || value !== 'public') ||
  ['PGHOST', 'PGPORT', 'PGDATABASE', 'PGHOSTADDR', 'PGSERVICE', 'PGSERVICEFILE', 'PGSYSCONFDIR', 'PGOPTIONS'].some(key => process.env[key]) ||
  !['localhost', '127.0.0.1', '[::1]'].includes(localDb.hostname) ||
  !['/rec_db', '/recedu_test', '/recedu_e2e'].includes(localDb.pathname)
) {
  throw new Error('bootstrap:dev-access solo admite bases locales de desarrollo de REC.');
}
const prisma = createPrismaClient();

const defaults = {
  superAdminEmail: 'admin@rec-dev.local',
  superAdminPassword: 'RecDev2026!Sa',
  secretariaEmail: 'secretaria@rec-dev.local',
  secretariaPassword: 'RecDev2026!Se',
  institutionSlug: 'rec-dev',
  institutionName: 'Institución desarrollo R.E.C',
};

async function ensureInstitution() {
  const slug = (process.env.INSTITUTION_SLUG || defaults.institutionSlug).trim();
  const nombre = (process.env.INSTITUTION_NAME || defaults.institutionName).trim();

  let inst = await prisma.institution.findUnique({ where: { slug } });
  if (inst) {
    return inst;
  }

  inst = await prisma.institution.create({
    data: {
      nombre,
      slug,
      codigo: 'DEV-001',
      activa: true,
    },
  });
  console.log(`Institución creada: id=${inst.id} slug=${inst.slug}`);
  return inst;
}

async function ensureSuperAdmin() {
  const email = (process.env.SUPER_ADMIN_EMAIL || defaults.superAdminEmail)
    .trim()
    .toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || defaults.superAdminPassword;
  const nombres = process.env.SUPER_ADMIN_NOMBRES || 'Super';
  const apellidos = process.env.SUPER_ADMIN_APELLIDOS || 'Administrador';
  assertExactPassword(password, 'SUPER_ADMIN_PASSWORD', 10);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== 'SUPER_ADMIN' || existing.institutionId !== null || existing.deletedAt)
      throw new Error('El correo del Super Admin pertenece a otra cuenta o está archivado.');
    console.log(`SUPER_ADMIN ya existe: ${email}`);
    return { email, password: '(la que ya tenías; no se cambió aquí)' };
  }

  const hashed = await bcrypt.hash(password, 10);
  await prisma.user.create({
    data: {
      institutionId: null,
      nombres,
      apellidos,
      email,
      password: hashed,
      passwordExact: true,
      role: 'SUPER_ADMIN',
    },
  });
  console.log(`SUPER_ADMIN creado: ${email}`);
  return { email, password };
}

async function ensureSecretaria(institutionId) {
  const email = (process.env.SECRETARIA_EMAIL || defaults.secretariaEmail)
    .trim()
    .toLowerCase();
  const password = process.env.SECRETARIA_PASSWORD || defaults.secretariaPassword;
  const nombres = process.env.SECRETARIA_NOMBRES || 'Secretaría';
  const apellidos = process.env.SECRETARIA_APELLIDOS || 'Demo';
  assertExactPassword(password, 'SECRETARIA_PASSWORD', 8);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== 'SECRETARIA' || existing.institutionId !== institutionId || existing.deletedAt)
      throw new Error('El correo de Secretaría pertenece a otra cuenta/colegio o está archivado.');
    console.log(`SECRETARIA ya existe: ${email}`);
    return { email, password: '(la que ya tenías; no se cambió aquí)' };
  }

  const hashed = await bcrypt.hash(password, 10);
  await prisma.user.create({
    data: {
      institutionId,
      nombres,
      apellidos,
      email,
      password: hashed,
      passwordExact: true,
      role: 'SECRETARIA',
    },
  });
  console.log(`SECRETARIA creada: ${email} (institución ${institutionId})`);
  return { email, password };
}

async function main() {
  const [target] = await prisma.$queryRaw`SELECT current_database() AS database, host(inet_server_addr()) AS host, inet_server_port() AS port, current_schema() AS schema`;
  if (!target || target.database !== localDb.pathname.slice(1) ||
      !['127.0.0.1', '::1'].includes(target.host) || target.port !== Number(localDb.port || 5432) || target.schema !== 'public') {
    throw new Error('La conexión real no coincide con la base local autorizada para desarrollo.');
  }
  const inst = await ensureInstitution();
  const superCreds = await ensureSuperAdmin();
  const secCreds = await ensureSecretaria(inst.id);

  console.log('\n--- Accesos (guárdalos en un gestor; no commitees) ---');
  console.log('Super Admin → /acceso-secretaria o login según flujo:');
  console.log(`  Email:    ${typeof superCreds.email === 'string' ? superCreds.email : ''}`);
  console.log(`  Password: ${superCreds.password}`);
  console.log('Secretaría → /acceso-secretaria:');
  console.log(`  Email:    ${typeof secCreds.email === 'string' ? secCreds.email : ''}`);
  console.log(`  Password: ${secCreds.password}`);
  console.log('---\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
