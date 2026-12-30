import { assertIntegrationDatabase } from './assert-integration-database';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';

async function main() {
  const target = assertIntegrationDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
    process.env.DATABASE_URL_TEST!,
  ]);
  console.log(
    'Guardia integración: tres URLs y conexión PostgreSQL real verificadas.',
  );
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Guardia de integración fallida.',
  );
  process.exitCode = 1;
});
