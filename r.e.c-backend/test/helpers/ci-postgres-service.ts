import { execFileSync } from 'node:child_process';
import { isIP } from 'node:net';
import type { DisposableDatabaseTarget } from './disposable-database';

type Network = { IPAddress?: unknown; Aliases?: unknown };
type PortBinding = { HostPort?: unknown };
type Inspection = {
  image?: unknown;
  running?: unknown;
  networks?: Record<string, Network>;
  bindings?: PortBinding[];
};

const serviceAddresses = new Map<string, string>();
const format =
  '{"image":{{json .Config.Image}},"running":{{json .State.Running}},"networks":{{json .NetworkSettings.Networks}},"bindings":{{json (index .NetworkSettings.Ports "5432/tcp")}}}';

function privateIPv4(value: string): boolean {
  if (isIP(value) !== 4) return false;
  const [a, b] = value.split('.').map(Number);
  return (
    a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
  );
}

/** Validate only networking metadata from the runner's own service container. */
export function inspectCiPostgresNetwork(json: string): string {
  const inspection = JSON.parse(json) as Inspection;
  const networks = Object.entries(inspection.networks ?? {});
  const binding = inspection.bindings;
  if (
    inspection.image !== 'postgres:15' ||
    inspection.running !== true ||
    !Array.isArray(binding) ||
    !binding.length ||
    !binding.every((item) => item.HostPort === '5432') ||
    networks.length !== 1
  )
    throw new Error(
      'El contenedor PostgreSQL de CI no coincide con el servicio esperado.',
    );
  const [name, network] = networks[0];
  if (
    !name.startsWith('github_network_') ||
    !Array.isArray(network.Aliases) ||
    !network.Aliases.includes('postgres') ||
    typeof network.IPAddress !== 'string' ||
    !privateIPv4(network.IPAddress)
  ) {
    throw new Error(
      'La red PostgreSQL de CI no coincide con el servicio esperado.',
    );
  }
  return network.IPAddress;
}

/**
 * A published Docker port is loopback on the runner, but the server sees its
 * own bridge IP. Never allow arbitrary private addresses: inspect the exact
 * job.services.postgres.id via the runner's LOCAL Docker daemon.
 */
export function withCiPostgresService(
  target: DisposableDatabaseTarget,
  env = process.env,
): DisposableDatabaseTarget {
  const id = env.REC_TEST_POSTGRES_CONTAINER_ID;
  if (!id) return target;
  if (
    env.GITHUB_ACTIONS !== 'true' ||
    env.CI !== 'true' ||
    env.E2E_DATABASE !== '1' ||
    !/^[a-f0-9]{64}$/.test(id)
  ) {
    throw new Error(
      'La identidad Docker de PostgreSQL solo se permite en CI autorizado.',
    );
  }
  if (target.port !== 5432) {
    throw new Error(
      'La conexión PostgreSQL real no coincide con el puerto publicado del servicio de CI.',
    );
  }
  let address = serviceAddresses.get(id);
  if (!address) {
    try {
      const result = execFileSync(
        'docker',
        [
          '--host',
          'unix:///var/run/docker.sock',
          'inspect',
          '--type',
          'container',
          '--format',
          format,
          id,
        ],
        { encoding: 'utf8', timeout: 5_000, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      address = inspectCiPostgresNetwork(result);
      serviceAddresses.set(id, address);
    } catch {
      throw new Error(
        'No se pudo verificar el contenedor PostgreSQL local del job de CI.',
      );
    }
  }
  return { ...target, ciServerAddress: address };
}
