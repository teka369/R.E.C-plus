# Desarrollo local

El repositorio es un workspace de pnpm. Instala y ejecuta todo desde la raíz; no hace falta entrar a cada app para instalar dependencias.

> Node.js 26 ya no incluye Corepack. Instala pnpm con `npm install -g pnpm@12.25.1`. En Node 24, si `pnpm` no está en PATH, puedes usar `corepack pnpm ...`; no hace falta `corepack enable`.

## Camino rápido

Requisitos: Node.js 26, pnpm 12 y Docker Desktop corriendo.

```bash
pnpm install
pnpm setup
pnpm dev
```

- `setup` crea `r.e.c-backend/.env.docker`, `r.e.c-backend/.env` y `r.e.c-frontend/.env.local` con secretos aleatorios. No sobreescribe archivos existentes.
- `dev` levanta PostgreSQL en Docker, espera el healthcheck, genera Prisma Client, aplica migraciones, crea los accesos demo y arranca NestJS y Next.js en paralelo con recarga en caliente.
- `Ctrl+C` detiene las apps. PostgreSQL sigue corriendo; bájalo con `pnpm dev:db:down`.

Accesos que crea `bootstrap:dev-access` la primera vez:

| Rol | Email | Contraseña | Entrada |
| --- | --- | --- | --- |
| Super Admin | `admin@rec-dev.local` | `RecDev2026!Sa` | `/acceso-secretaria` |
| Secretaría | `secretaria@rec-dev.local` | `RecDev2026!Se` | `/acceso-secretaria` |

Puedes cambiarlos antes de ejecutar `dev` con `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `SECRETARIA_EMAIL` y `SECRETARIA_PASSWORD`. También puedes ponerlos en `r.e.c-backend/.env`; el script los lee de ahí.

## Flags del script

```bash
pnpm dev -- -DbOnly        # solo PostgreSQL y sale
pnpm dev -- -WithRedis     # además levanta Redis
pnpm dev -- -SkipInstall   # no ejecuta pnpm install
pnpm dev -- -SkipMigrate   # no genera Prisma ni aplica migraciones
pnpm dev -- -SkipBootstrap # no crea accesos demo
```

Combinables: `pnpm dev -- -SkipInstall -SkipBootstrap`.

## Backend manual

Si prefieres controlar cada paso:

```bash
cd r.e.c-backend
cp .env.example .env
pnpm install
pnpm exec prisma generate
pnpm exec prisma migrate deploy
pnpm run bootstrap:dev-access
pnpm run dev
```

Variables obligatorias en `.env`:

- `DATABASE_URL` y `DATABASE_DIRECT_URL` (en local pueden ser iguales).
- `JWT_SECRET`, `JWT_REFRESH_SECRET` (mínimo 32 caracteres y distintos).
- `JWT_ISSUER`, `JWT_AUDIENCE`.
- `INTERNAL_API_KEY`. El backend no arranca sin ella.
- `PORT=4000`. Si se omite, el código usa `3000` y choca con Next.

`CORS_ORIGIN`, `EMBED_ORIGINS` y `FRONTEND_URL` deben apuntar al origen exacto del frontend (`http://localhost:3000`). Socket.IO conecta directo del navegador al backend, así que un origen distinto en `CORS_ORIGIN` rompe el tiempo real.

Redis, Resend, Firebase y Sentry son opcionales. Sin Redis, el rate limit y la caché usan memoria del proceso.

## Frontend manual

```bash
cd r.e.c-frontend
cp .env.example .env.local
pnpm install
pnpm run dev
```

- `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000` lo usa Socket.IO desde el navegador.
- `INTERNAL_API_URL=http://127.0.0.1:4000` lo usa el BFF de Next en el servidor. Usa `127.0.0.1` para evitar problemas de IPv6 con `localhost` en Windows.
- `JWT_SECRET` debe ser exactamente igual al del backend; si no, `/api/auth/session` responde 401.
- `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.

El navegador consume las APIs por el mismo origen (`/api/rec/...`); Next las reenvía a Nest.

## Base de datos

`r.e.c-backend/docker-compose.yml` publica PostgreSQL en `127.0.0.1:5432` y Redis en `127.0.0.1:6379`. El contenedor se llama `postgres_rec` y la base se crea como `rec_db`.

Comandos directos:

```bash
docker compose -f r.e.c-backend/docker-compose.yml --env-file r.e.c-backend/.env.docker up -d postgres
docker compose -f r.e.c-backend/docker-compose.yml --env-file r.e.c-backend/.env.docker logs -f postgres
docker compose -f r.e.c-backend/docker-compose.yml --env-file r.e.c-backend/.env.docker down
```

Para pruebas de integración crea además `recedu_test`:

```bash
docker exec postgres_rec createdb -U postgres recedu_test
```

## Datos de desarrollo

`pnpm run bootstrap:dev-access` es idempotente: no duplica emails ni reasigna roles o colegios de cuentas existentes. Sólo permite las bases de desarrollo REC por loopback y verifica el destino real antes de escribir. Si el correo ya pertenece a una cuenta incompatible, detente y revisa la configuración.

El seed de la migración `20251030223149_seed_secretaria` inserta una secretaria con contraseña en texto plano; el login actual compara con bcrypt, así que esa cuenta no sirve para entrar. Usa la que crea `bootstrap:dev-access`.
