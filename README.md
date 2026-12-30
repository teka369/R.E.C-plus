# Recedu

Sistema escolar para instituciones: usuarios, grupos, materiales, recuperación académica, horario y comunicación. El backend autoriza cada operación. El frontend no es la frontera de seguridad.

## Qué hay en el repositorio

- `r.e.c-backend`: API NestJS, Prisma y PostgreSQL.
- `r.e.c-frontend`: aplicación Next.js.
- `docs/`: cómo desarrollarlo, operarlo y qué servicios externos usa.

## Requisitos locales

- Node.js 26 (LTS activo). Node 20 está fuera de soporte.
- pnpm 12 (`npm install -g pnpm@12.25.1`). Node.js 26 ya no incluye Corepack.
- Docker Desktop para PostgreSQL y, si la necesitas, Redis.

Redis, Resend, Firebase y Sentry son opcionales. Sin ellos el proceso arranca, pero el correo, el push y el reporte de errores no salen del servidor. El detalle está en [docs/integrations/servicios.md](docs/integrations/servicios.md).

## Desarrollo

Todo el monorepo se instala y se ejecuta desde la raíz con pnpm:

```bash
pnpm install
pnpm setup   # crea .env, .env.local y .env.docker con secretos aleatorios
pnpm dev     # PostgreSQL + migraciones + accesos demo + backend + frontend
```

El primer `setup` genera secretos nuevos y accesos de desarrollo. El primer `dev` crea el contenedor `postgres_rec`, aplica las migraciones y crea:

- Super Admin: `admin@rec-dev.local` / `RecDev2026!Sa` (entra por `/acceso-secretaria`).
- Secretaría: `secretaria@rec-dev.local` / `RecDev2026!Se` (entra por `/acceso-secretaria`).

El frontend queda en `http://localhost:3000`, el API en `http://localhost:4000` y Swagger en `http://localhost:4000/docs`.

Comandos útiles:

```bash
pnpm dev -- -DbOnly       # solo PostgreSQL
pnpm dev -- -WithRedis    # PostgreSQL + Redis + apps
pnpm dev -- -SkipInstall  # arranca sin reinstalar dependencias
pnpm dev:db:logs          # logs de PostgreSQL
pnpm dev:db:down          # detiene la base
```

La guía detallada, incluido el flujo manual, está en [docs/development/local.md](docs/development/local.md).

## Pruebas

```bash
pnpm --filter r.e.c-backend run lint
pnpm --filter r.e.c-backend run test:unit
pnpm build
```

La integración necesita PostgreSQL y Redis de prueba. En GitHub Actions los levanta el workflow. Localmente, configura las tres URLs de PostgreSQL desechable y `E2E_DATABASE=1` como indica [Pruebas](docs/quality/pruebas.md); después usa:

```bash
pnpm --filter r.e.c-backend run test:integration:migrate
pnpm --filter r.e.c-backend run test:integration
```

```bash
pnpm --filter r.e.c-frontend run lint
pnpm --filter r.e.c-frontend run build
```

## Documentación

El índice está en [docs/README.md](docs/README.md).

El alojamiento previsto es un servidor administrado por un tercero. No hay despliegue automático a un proveedor concreto. La guía de instalación está en [docs/operations/servidor.md](docs/operations/servidor.md).
