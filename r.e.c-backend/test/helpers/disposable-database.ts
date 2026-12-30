const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const REMOTE_MARKERS = [
  'neon.tech',
  'render.com',
  'supabase.co',
  'amazonaws.com',
  'azure.com',
  'digitalocean.com',
  'heroku.com',
  'railway.app',
  'fly.io',
];
export const DESTINATION_ENV_OVERRIDES = [
  'PGHOST',
  'PGPORT',
  'PGDATABASE',
  'PGHOSTADDR',
  'PGSERVICE',
  'PGSERVICEFILE',
  'PGSYSCONFDIR',
  'PGOPTIONS',
] as const;

type DatabaseMode = 'e2e' | 'integration';
export type DisposableDatabaseTarget = {
  host: string;
  port: number;
  database: string;
  schema: 'public';
  ciServerAddress?: string;
};
export type ConnectedDatabase = {
  host: string | null;
  port: number | null;
  database: string;
  schema: string | null;
};

export const DATABASE_IDENTITY_SQL =
  'SELECT current_database() AS database, current_schema() AS schema, host(inet_server_addr()) AS host, inet_server_port() AS port';

export function assertDisposableFlag(env = process.env): void {
  if (env.E2E_DATABASE !== '1') {
    throw new Error(
      'E2E_DATABASE=1 es obligatorio antes de crear o borrar datos de pruebas.',
    );
  }
  for (const key of DESTINATION_ENV_OVERRIDES) {
    if (env[key]) {
      throw new Error(
        `Se rechazó la base de pruebas: elimina ${key} para evitar destinos o esquemas implícitos.`,
      );
    }
  }
}

export function parseDisposableDatabaseUrl(
  value: string | undefined,
  label: string,
  mode: DatabaseMode,
): DisposableDatabaseTarget {
  if (!value || typeof value !== 'string')
    throw new Error(`${label} es obligatorio para pruebas.`);
  if (REMOTE_MARKERS.some((marker) => value.toLowerCase().includes(marker))) {
    throw new Error(
      `Se rechazó ${label}: la URL apunta a un proveedor remoto.`,
    );
  }
  let url: URL;
  try {
    if (
      value !== value.trim() ||
      [...value].some(
        (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
      )
    )
      throw new Error();
    url = new URL(value);
  } catch {
    throw new Error(`La URL de ${label} no es válida.`);
  }
  if (!['postgresql:', 'postgres:'].includes(url.protocol)) {
    throw new Error(`${label} debe usar el protocolo postgresql.`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!LOOPBACK_HOSTS.has(host))
    throw new Error(`${label}: el host no es loopback.`);
  if (!url.username)
    throw new Error(`${label}: usuario explícito obligatorio.`);

  // pg-connection-string can override the parsed host/port using query
  // parameters. Only the public schema option used by the repo is safe.
  // No duplicates, fragments, search_path/options or percent-decoded paths.
  let schemaCount = 0;
  for (const [key, parameter] of url.searchParams) {
    if (key !== 'schema' || parameter !== 'public' || ++schemaCount > 1) {
      throw new Error(
        `${label}: parámetros de conexión no permitidos; solo schema=public.`,
      );
    }
  }
  if (value.includes('#'))
    throw new Error(`${label}: no se permiten fragmentos.`);
  const database = url.pathname.slice(1);
  const disposable =
    mode === 'e2e'
      ? /^recedu_e2e([_-][a-z0-9]+)?$/i
      : /^recedu_(?:test|e2e)([_-][a-z0-9]+)?$/i;
  if (!disposable.test(database)) {
    throw new Error(
      `${label}: la base debe llamarse ${mode === 'e2e' ? 'recedu_e2e' : 'recedu_test o recedu_e2e'} (o sufijo desechable).`,
    );
  }
  const port = Number(url.port || '5432');
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(`${label}: puerto no válido.`);
  return { host, port, database, schema: 'public' };
}

export function assertSameDatabaseTarget(
  expected: DisposableDatabaseTarget,
  actual: DisposableDatabaseTarget,
  label: string,
): void {
  if (
    expected.host !== actual.host ||
    expected.port !== actual.port ||
    expected.database !== actual.database ||
    expected.schema !== actual.schema
  ) {
    throw new Error(
      `${label} deben apuntar al mismo host, puerto y base de datos, con esquema public.`,
    );
  }
}

/** Verify the actual PostgreSQL connection, not just its URL. */
export function assertConnectedDatabaseTarget(
  expected: DisposableDatabaseTarget,
  actual: ConnectedDatabase | undefined,
): void {
  const hostMatches = expected.ciServerAddress
    ? actual?.host === expected.ciServerAddress ||
      actual?.host === `::ffff:${expected.ciServerAddress}`
    : expected.host === 'localhost'
      ? actual?.host === '127.0.0.1' || actual?.host === '::1'
      : actual?.host === expected.host;
  if (
    !actual ||
    !hostMatches ||
    actual.port !== expected.port ||
    actual.database !== expected.database ||
    actual.schema !== expected.schema
  ) {
    throw new Error(
      'La conexión PostgreSQL real no coincide con la base local desechable autorizada.',
    );
  }
}
