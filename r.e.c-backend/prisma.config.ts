// Preserve normal CLI dotenv behavior, but not for explicitly disposable
// tests: .env must not introduce PGOPTIONS or a different destination after
// the test preflight has checked the environment.
if (process.env.E2E_DATABASE !== '1') require('dotenv/config');
import { defineConfig, env } from 'prisma/config';

// Prisma 7 no carga .env solo. Las migraciones usan la conexión directa
// (sin pooler). En local puede ser igual a DATABASE_URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_DIRECT_URL'),
  },
});
