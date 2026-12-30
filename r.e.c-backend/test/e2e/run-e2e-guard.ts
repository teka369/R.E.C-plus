import { assertE2eDatabase } from './assert-e2e-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

async function main() {
  const target = assertE2eDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
  ]);
  console.log('Guardia E2E: URLs y conexión PostgreSQL real verificadas.');
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Guardia E2E fallida.',
  );
  process.exitCode = 1;
});
