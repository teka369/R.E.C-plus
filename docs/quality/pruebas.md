# Pruebas

Entorno de referencia: Node.js 26 y pnpm 12. La integración y el E2E usan PostgreSQL 15 local y Redis 7. No apuntan a una base remota.

> Node.js 26 ya no incluye Corepack. Instala pnpm con `npm install -g pnpm@12.25.1`. En Node 24, si `pnpm` no está en PATH, usa `corepack pnpm` con los mismos argumentos.

## Backend

Instala el workspace desde la raíz antes de ejecutar las pruebas:

```bash
pnpm install --frozen-lockfile
```

```bash
cd r.e.c-backend
pnpm run lint
pnpm run test:unit
pnpm run test:cov
pnpm run build
pnpm exec prisma validate
```

Integración, desde el backend y con una base PostgreSQL **local desechable** creada expresamente (CI usa `recedu_test`):

```bash
export E2E_DATABASE=1
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/recedu_test?schema=public
export DATABASE_DIRECT_URL="$DATABASE_URL"
export DATABASE_URL_TEST="$DATABASE_URL"
pnpm run test:integration:migrate
pnpm run test:integration
```

Los procesos de prueba no cargan el .env local; exporta los valores de prueba explícitamente. Las tres URLs son obligatorias y deben apuntar al mismo host loopback, puerto, base descartable (`recedu_test` o `recedu_e2e`, con sufijo opcional) y esquema public. No se permiten túneles a bases reales, parámetros de conexión adicionales ni variables PG que redirijan el destino. Si se configura Redis, también debe ser una instancia desechable en loopback, con URL sin parámetros ni fragmentos; las pruebas Redis explícitas exigen esa URL. El comando de migración verifica la identidad real de PostgreSQL antes de migrar; Jest valida las URLs antes de cargar la suite y comprueba la conexión dentro de cada transacción de limpieza, antes de TRUNCATE. No ejecutar `prisma migrate deploy` directamente para este flujo de pruebas.

No uses `--forceExit`. Si Jest no termina, hay un handle abierto.

## E2E desechable

Hace falta PostgreSQL en loopback, base `recedu_e2e`, y `E2E_DATABASE=1`. El guardia compartido aborta si faltan las URLs o la bandera, si el destino no es loopback, si el nombre no es `recedu_e2e` (sufijo desechable opcional), si las URLs difieren o si contienen parámetros que cambian el destino. Comprueba la conexión real antes de migrar y sembrar.

```bash
export E2E_DATABASE=1
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/recedu_e2e?schema=public
export DATABASE_DIRECT_URL="$DATABASE_URL"
export JWT_SECRET=ci-jwt-secret-at-least-32-characters-long
export JWT_REFRESH_SECRET=ci-refresh-secret-at-least-32-chars
export JWT_ISSUER=recedu-ci
export JWT_AUDIENCE=recedu-ci
bash scripts/run-disposable-e2e.sh
```

Ese script aplica migraciones, corre el E2E de Nest, siembra los usuarios y levanta el backend en `127.0.0.1:4000` antes de Playwright. Chromium debe estar instalado (`pnpm exec playwright install chromium` en `r.e.c-frontend`).

El seed (`pnpm run seed:e2e` en el backend) borra y recrea la institución `e2e-recedu`. Las contraseñas pasan por bcrypt con 12 rondas, el mismo coste que el alta de usuarios. El fixture queda en `r.e.c-backend/test/e2e/.generated/fixture.json` y no se versiona. No hay cuentas de ejemplo en el código de Playwright: si falta el fixture, el login real falla.

Usuarios sembrados, todos con la misma contraseña de prueba del fixture:

- `e2e.secretaria@e2e.test`
- `e2e.profesor@e2e.test` — materia `E2E Matematicas`, grupo `E2E Grupo A`
- `e2e.profesor2@e2e.test` — sin esa materia, para la asignación
- `e2e.estudiante@e2e.test` — reporte con nota `3.70` y observación `E2E-REPORTE-370`
- `e2e.nota@e2e.test` y `e2e.asistencia@e2e.test` — escrituras aisladas

## Qué es mock y qué es real

Mock, sin Nest: `password-recovery.spec.ts`, `auth-and-roles.spec.ts` y `p0-role-routing.spec.ts`. Cubren el formulario de recuperación y el enrutado del middleware. El correo real no se envía.

Reales, contra Nest y PostgreSQL: login, notas, asistencia, feedback, asignación de materia, reporte del estudiante y `r.e.c-backend/test/app.e2e-spec.ts`. Las de escritura recargan la página y comprueban el valor guardado. No aprueban si el control o el dato no está.

## CI

`.github/workflows/ci.yml` corre en `work/audit-recovery` y en `main` con Node.js 26. Comprueba secretos rastreados, lint, build, unitarios, `prisma validate`, integración contra `recedu_test`, y el job E2E contra `recedu_e2e`. Si Playwright falla, el job sube `playwright-report` y `test-results` durante 7 días. No despliega.

Hay dos guardias de secretos. El script bash y el de Node bloquean `.env` y uploads rastreados. El de Node, además, reutiliza `scripts/tracked-secret-rules.mjs` y revisa el contenido del índice. Se conservan los dos.

El resultado aprobado hay que leerlo en GitHub para el SHA que se va a entregar, no en un documento antiguo.
