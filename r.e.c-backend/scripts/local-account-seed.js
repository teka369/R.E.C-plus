/**
 * Local-only account fixtures shared by the legacy account entry points.
 * Real school accounts must be provisioned through the authenticated API.
 */
const bcrypt = require('bcryptjs');
const { isEmail } = require('class-validator');
const { createPrismaClient } = require('./create-prisma-client');
const { assertExactPassword } = require('./password-policy');
// CI fixtures use the same verified service-container network identity as
// the existing PostgreSQL integration/E2E safety guard; no private-IP allowlist.
const {
  withCiPostgresService,
} = require('../test/helpers/ci-postgres-service.ts');
const {
  assertConnectedDatabaseTarget,
} = require('../test/helpers/disposable-database.ts');

const ROLES = new Set(['SECRETARIA', 'PROFESOR', 'ESTUDIANTE']);
const TARGETS = new Set(['rec_db', 'recedu_test', 'recedu_e2e']);
const ROUTING_ENV = [
  'PGHOST',
  'PGPORT',
  'PGDATABASE',
  'PGHOSTADDR',
  'PGSERVICE',
  'PGSERVICEFILE',
  'PGSYSCONFDIR',
  'PGOPTIONS',
];

class SeedError extends Error {}

function readLocalTarget(env) {
  let url;
  try {
    url = new URL(env.DATABASE_URL || '');
  } catch {
    throw new SeedError('DATABASE_URL debe señalar una base local de REC.');
  }
  const database = url.pathname.slice(1);
  const parameters = [...url.searchParams];
  const id = Number(env.INSTITUTION_ID);
  if (
    env.NODE_ENV === 'production' ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    !TARGETS.has(database) ||
    url.hash ||
    parameters.length > 1 ||
    parameters.some(([key, value]) => key !== 'schema' || value !== 'public') ||
    ROUTING_ENV.some((key) => env[key] !== undefined) ||
    ((env.NODE_ENV === 'test' || env.E2E_DATABASE === '1') &&
      (env.E2E_DATABASE !== '1' || database === 'rec_db'))
  ) {
    throw new SeedError(
      'El registro de fixtures solo admite bases locales de desarrollo/QA de REC.',
    );
  }
  if (
    !/^[1-9]\d*$/.test(env.INSTITUTION_ID || '') ||
    !Number.isSafeInteger(id)
  ) {
    throw new SeedError(
      'Define INSTITUTION_ID explícitamente con el ID del colegio local.',
    );
  }
  const target = {
    connectionString: url.toString(),
    host: url.hostname.replace(/^\[|\]$/g, ''),
    database,
    schema: 'public',
    port: Number(url.port || 5432),
    institutionId: id,
  };
  if (env.REC_TEST_POSTGRES_CONTAINER_ID) {
    if (database === 'rec_db' || env.NODE_ENV !== 'test') {
      throw new SeedError(
        'La identidad Docker solo se verifica para QA desechable.',
      );
    }
    try {
      return withCiPostgresService(target, env);
    } catch {
      throw new SeedError(
        'No se pudo verificar el servicio PostgreSQL desechable de CI.',
      );
    }
  }
  return target;
}

async function assertConnection(client, target) {
  const [actual] = await client.$queryRaw`SELECT current_database() AS database,
    host(inet_server_addr()) AS host, inet_server_port() AS port, current_schema() AS schema`;
  try {
    assertConnectedDatabaseTarget(target, actual);
  } catch {
    throw new SeedError(
      'La conexión PostgreSQL real no coincide con el destino local autorizado.',
    );
  }
}

function normalizeAccounts(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 200) {
    throw new SeedError('Se requiere un arreglo de 1 a 200 usuarios.');
  }
  const emails = new Set();
  return items.map((item, index) => {
    const row = index + 1;
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      Object.keys(item).some(
        (key) =>
          !['nombres', 'apellidos', 'email', 'role', 'password'].includes(key),
      )
    ) {
      throw new SeedError(`Fila ${row}: formato o campos no admitidos.`);
    }
    const { nombres, apellidos, email, password } = item;
    const role = item.role === undefined ? 'ESTUDIANTE' : item.role;
    if (!ROLES.has(role))
      throw new SeedError(`Fila ${row}: rol institucional inválido.`);
    const validName = (value) =>
      typeof value === 'string' &&
      value.trim().length >= 1 &&
      value.trim().length <= 50 &&
      !/[\p{Cc}\p{Cs}]/u.test(value);
    if (!validName(nombres) || !validName(apellidos)) {
      throw new SeedError(
        `Fila ${row}: nombres y apellidos deben tener 1 a 50 caracteres.`,
      );
    }
    const normalized =
      typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalized || normalized.length > 254 || !isEmail(normalized)) {
      throw new SeedError(`Fila ${row}: correo inválido.`);
    }
    if (emails.has(normalized))
      throw new SeedError(`Fila ${row}: correo duplicado en el lote.`);
    emails.add(normalized);
    try {
      assertExactPassword(password, 'password');
    } catch {
      throw new SeedError(`Fila ${row}: contraseña inválida.`);
    }
    return {
      nombres: nombres.trim(),
      apellidos: apellidos.trim(),
      email: normalized,
      password,
      role,
    };
  });
}

function pendingAccounts(items, existing, institutionId) {
  const byEmail = new Map();
  for (const user of existing) {
    const email = user.email.toLowerCase();
    if (byEmail.has(email))
      throw new SeedError('Existe un correo ambiguo en el registro histórico.');
    byEmail.set(email, user);
  }
  return items.filter((item) => {
    const user = byEmail.get(item.email);
    if (!user) return true;
    if (
      user.deletedAt ||
      user.institutionId !== institutionId ||
      user.role !== item.role
    ) {
      throw new SeedError(
        'Un correo del lote pertenece a una cuenta incompatible o archivada; no se modificó.',
      );
    }
    return false;
  });
}

async function runLocalSeed(loadItems) {
  const target = readLocalTarget(process.env);
  const items = normalizeAccounts(await loadItems());
  const prisma = createPrismaClient(target.connectionString);
  try {
    await assertConnection(prisma, target);
    const where = {
      email: { in: items.map((item) => item.email), mode: 'insensitive' },
    };
    const select = {
      email: true,
      role: true,
      institutionId: true,
      deletedAt: true,
    };
    const initialExisting = await prisma.user.findMany({ where, select });
    const pending = pendingAccounts(
      items,
      initialExisting,
      target.institutionId,
    );
    const schoolBefore = await prisma.institution.findUnique({
      where: { id: target.institutionId },
      select: {
        activa: true,
        deletedAt: true,
        maxUsers: true,
        _count: {
          select: {
            users: { where: { deletedAt: null, role: { not: 'SECRETARIA' } } },
          },
        },
      },
    });
    if (!schoolBefore || schoolBefore.deletedAt || !schoolBefore.activa) {
      throw new SeedError(
        'El colegio local no existe, está archivado o está inactivo.',
      );
    }
    const initialSeats = pending.filter(
      (item) => item.role !== 'SECRETARIA',
    ).length;
    if (
      initialSeats > 0 &&
      schoolBefore._count.users + initialSeats > schoolBefore.maxUsers
    ) {
      throw new SeedError(
        'El lote supera los cupos disponibles del colegio local.',
      );
    }
    // This preflight is only an optimization. Hash outside the school row
    // lock, then recheck every write invariant in the transaction.
    const hashed = new Map();
    for (const item of pending)
      hashed.set(item.email, await bcrypt.hash(item.password, 12));
    return await prisma.$transaction(
      async (tx) => {
        // Verify the actual transaction connection as well as the pool preflight.
        await assertConnection(tx, target);
        const [school] =
          await tx.$queryRaw`SELECT id, "maxUsers", activa, "deletedAt"
        FROM "Institution" WHERE id = ${target.institutionId} FOR NO KEY UPDATE`;
        if (!school || school.deletedAt || !school.activa) {
          throw new SeedError(
            'El colegio local no existe, está archivado o está inactivo.',
          );
        }
        const existing = await tx.user.findMany({ where, select });
        const finalPending = pendingAccounts(
          items,
          existing,
          target.institutionId,
        );
        if (finalPending.some((item) => !hashed.has(item.email))) {
          throw new SeedError(
            'Una cuenta cambió durante la preparación. Reintenta el lote.',
          );
        }
        const seats = finalPending.filter(
          (item) => item.role !== 'SECRETARIA',
        ).length;
        if (seats > 0) {
          const occupied = await tx.user.count({
            where: {
              institutionId: target.institutionId,
              deletedAt: null,
              role: { not: 'SECRETARIA' },
            },
          });
          if (occupied + seats > school.maxUsers) {
            throw new SeedError(
              'El lote supera los cupos disponibles del colegio local.',
            );
          }
        }
        if (finalPending.length > 0) {
          await tx.user.createMany({
            data: finalPending.map(({ nombres, apellidos, email, role }) => ({
              institutionId: target.institutionId,
              nombres,
              apellidos,
              email,
              role,
              password: hashed.get(email),
              passwordExact: true,
              mustChangePassword: true,
            })),
          });
        }
        return {
          created: finalPending.length,
          existing: items.length - finalPending.length,
        };
      },
      { isolationLevel: 'ReadCommitted' },
    );
  } finally {
    await prisma.$disconnect();
  }
}

async function main(loadItems) {
  try {
    const result = await runLocalSeed(loadItems);
    console.log(
      `Alta local: ${result.created} creados, ${result.existing} existentes sin cambios.`,
    );
  } catch (error) {
    // Do not print driver errors, connection strings, passwords, emails or input rows.
    console.error(
      error instanceof SeedError
        ? error.message
        : 'No se pudo registrar el lote local; no se confirmó ningún cambio parcial.',
    );
    process.exitCode = 1;
  }
}

module.exports = { main, SeedError };
