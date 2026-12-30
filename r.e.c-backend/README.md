# R.E.C Backend (NestJS + Prisma)

## Requisitos

- Node.js 26
- PostgreSQL 16+

## Variables de entorno

Copia `.env.example` a `.env` y completa:

- `DATABASE_URL`
- `JWT_SECRET`
- `JWT_REFRESH_SECRET`
- `CORS_ORIGIN`
- `EMBED_ORIGINS`

## Desarrollo local

```bash
npm install
npm run prisma:generate
npx prisma migrate deploy
npm run start:dev
```

Backend en `http://localhost:4001` (según `PORT`).

## Producción en Docker

```bash
docker build -t rec-backend .
docker run --env-file .env -p 4001:4001 rec-backend
```

El contenedor ejecuta migraciones con `prisma migrate deploy` antes de iniciar.

## Healthcheck

- `GET /health`
- `GET /`

## Seguridad

- Contraseñas con bcrypt
- JWT obligatorio para endpoints protegidos
- CORS configurable por variable de entorno
- Pipe global de sanitización de inputs (body/query)
- Guard global de frontera tenant para actores autenticados
- Bloqueo defensivo de `$queryRawUnsafe` y `$executeRawUnsafe`

## Testing Profesional

### Unit tests (>=80%)

```bash
npm run test:unit
```

### Integration tests (Prisma + PostgreSQL)

```bash
# Crear antes una base descartable recedu_test local, nunca usar un túnel a producción.
export E2E_DATABASE=1
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/recedu_test?schema=public
export DATABASE_DIRECT_URL="$DATABASE_URL"
export DATABASE_URL_TEST="$DATABASE_URL"
pnpm run test:integration:migrate
pnpm run test:integration
```

### E2E backend

Usa otra base desechable local `recedu_e2e` y el flujo protegido descrito en [Pruebas](../docs/quality/pruebas.md). Las guardias verifican tanto las URLs como el destino PostgreSQL real.

### Carga (k6)

```bash
k6 run ./test/load/critical-endpoints.k6.js
```

## SQL de performance

- Índices recomendados: `scripts/sql/performance-indexes.sql`
- Diagnóstico de queries lentas: `scripts/sql/slow-queries.sql`

## Modo SaaS (Multi-institucion)

Esta version agrega base multi-tenant para vender a varios colegios:

- Rol `SUPER_ADMIN` para administracion global de plataforma.
- Entidad `Institution` para separar clientes (colegios).
- Usuarios asociados por `institutionId` (excepto SUPER_ADMIN).
- Endpoints de gestion global en `/institutions`.

### Provisionar SUPER_ADMIN

Define variables y ejecuta:

```bash
set SUPER_ADMIN_EMAIL=tu-correo@dominio.com
set SUPER_ADMIN_PASSWORD=UnaClaveSegura123!
set SUPER_ADMIN_NOMBRES=TuNombre
set SUPER_ADMIN_APELLIDOS=TuApellido
npm run saas:superadmin
```

### Endpoints globales (SUPER_ADMIN)

- `POST /institutions`
- `POST /institutions/provision` (crea institucion + secretaria inicial)
- `GET /institutions`
- `GET /institutions/:id`
- `PATCH /institutions/:id`
