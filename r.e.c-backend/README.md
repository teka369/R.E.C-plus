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

### Semillas de usuarios de desarrollo (solo datos ficticios)

Las herramientas históricas `seed:json`, `scripts/create-teacher.js`,
`scripts/create-secretaria.js` y `scripts/seed-secretaria.js` comparten la
misma política de altas locales. No las uses para colegios reales: para eso
existen las operaciones autenticadas de Secretaría y de aprovisionamiento.

- Configura `DATABASE_URL` para PostgreSQL local (`rec_db`, `recedu_test` o
  `recedu_e2e`); en QA se exige además `E2E_DATABASE=1` y una base desechable. Se
  comprueba la conexión efectiva, no solo el texto de la URL. En GitHub CI
  solo se admite la IP del contenedor PostgreSQL desechable identificado y
  verificado por el guard oficial del repositorio.
- Define `INSTITUTION_ID` explícitamente. Debe ser un colegio local activo,
  existente y no archivado; nunca se elige automáticamente el primero.
- `seed:json` exige la ruta explícita de un JSON sintético de 1–200 objetos con
  `nombres`, `apellidos`, `email`, `password` y, opcionalmente, `role` (por
  defecto `ESTUDIANTE`). No colocar datos ni contraseñas reales en el repositorio.
  Solo se aceptan los tres roles institucionales; no se crea SUPER_ADMIN.
- Cada lote es atómico. Se normaliza el correo, se rechazan duplicados del lote
  y cuentas de otro colegio/rol o archivadas; las cuentas existentes compatibles
  se conservan, sin modificar credenciales. Los cupos se revalidan con bloqueo
  del colegio, respetando la excepción existente de Secretaría.
- Los scripts individuales requieren `TEACHER_EMAIL`/`TEACHER_PASSWORD` o
  `SECRETARIA_EMAIL`/`SECRETARIA_PASSWORD`, respectivamente. El alias
  `seed-secretaria.js` acepta `SECRETARIA_BOOTSTRAP_PASSWORD` (mínimo 12
  caracteres) o `SECRETARIA_PASSWORD` con ese mismo mínimo. No imprimen secretos.

Desde `r.e.c-backend`, con el entorno local y la institución de prueba explícitos:

```bash
INSTITUTION_ID=123 pnpm run seed:json /ruta/a/usuarios-sinteticos.json
```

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

### Diagnósticos históricos de comunicación e integridad

Los cuatro comandos directos de Prisma siguientes ya no escriben datos:
`create-feedback.js`, `uniqueness-checks.js`, `deletion-cascades-check.js`
y `message-and-notification-checks.js`. Fallan de forma explícita sin leer
`.env` ni conectarse y señalan las pruebas que los reemplazan. El
comportamiento antiguo de borrar grupos con historial por cascada no es el
contrato vigente.

Una vez preparada la base **desechable** y aplicadas las migraciones con la
guardia anterior, puedes ejecutar las pruebas enfocadas sin usar datos reales:

```bash
pnpm run test:integration --runTestsByPath test/integration/security-fixes.integration-spec.ts test/integration/prisma-relations.integration-spec.ts test/integration/academic.integration-spec.ts
```

Cubren feedback y relaciones normalizadas, mensajería y notificaciones
mediante HTTP y permisos de destinatario, unicidad real y conservación de
matrículas/historial. Nunca conectes estas suites a producción.

### Entradas históricas de períodos y asignaciones

`scripts/seed-active-period.js`, `scripts/seed-active-period-miranda.js` y
`scripts/fix-ta-missing-offering.js` están retirados. No abren conexiones,
no cargan `.env`, no modifican registros y terminan con código 1. No
ejecutar versiones antiguas: seleccionaban colegios o identificadores fijos,
cerraban períodos fuera de una transacción y podían reasignar recuperaciones
sin determinar su colegio ni su período de origen.

Para un período vigente, usa la pantalla de períodos de Secretaría y las
operaciones autenticadas `POST /academic/periods` y
`PUT /academic/periods/:id/activate`. Para el currículo y las asignaciones
vigentes, usa las operaciones de Secretaría
`POST /academic/group-subjects` y `POST /academic/teachers/assign`.
No son mecanismos de recuperación histórica: ante relaciones sin procedencia
verificada, primero diagnosticar y revisar el historial, sin inferir que
pertenece al período activo.

Para verificar el comportamiento con PostgreSQL desechable y el guard
anterior, utiliza:

```bash
pnpm run test:integration --runTestsByPath test/integration/period-integrity.integration-spec.ts test/integration/academic.integration-spec.ts
```

Las suites comprueban fechas, autorización, aislamiento entre colegios,
activación concurrente y rollback, materialización de ofertas y docentes,
conservación de notas e historial. No ejecutarlas contra producción.

### Entradas históricas de matrícula, dirección, currículo y notas

`assign-student-to-group.js`, `assign-director-and-groupinfo.js`,
`create-subjects-and-assign.js` y `find-teacher.js` ya no consultan ni
crean usuarios, asignaciones o métricas. Terminan con código 1 sin abrir
una conexión; las versiones anteriores buscaban registros sin colegio,
usaban IDs prefijados o creaban cuentas con contraseñas de ejemplo.

Usa la aplicación autenticada: Secretaría gestiona matrícula
(`POST /academic/students/assign-group`), dirección
(`PUT /academic/groups/:groupId/director`), materias
(`POST /academic/subjects`, `POST /academic/group-subjects`) y usuarios
(`POST /users`). Solo el director actualiza los datos del grupo
(`PUT /materials/groups/:groupId/info`); nunca inventar métricas.
Para altas locales sintéticas, se conserva la herramienta protegida
descrita en semillas de usuarios.

`backfill-academic-v2.ts` también está retirado: antes recorría todos los
colegios, asignaba políticas por defecto y reclasificaba definitivas según
un promedio simple, sin considerar la ponderación o la procedencia de
la decisión académica. No existe reemplazo automático. Mantener los
registros sin cambios hasta revisar la evidencia y el SIEE de cada colegio;
las ediciones vigentes deben usar las operaciones autorizadas con sus
reglas. No ejecutar la versión antigua, ni siquiera como prueba.

Las suites desechables `academic`, `security-fixes`, `materials`,
`users` y `local-account-seed` cubren los flujos vigentes y los límites
de autorización; no certifican ni ejecutan reparaciones de notas históricas.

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
