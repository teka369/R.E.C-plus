# REC — preparación final 2026–2027

## Propósito y límites

Trabajo incremental en la rama `work/rec-final-2027`, derivada del rediseño
`avance/auditoria-ui-redesign-2026-12-01` (0f92c45df653280adb187e6be17cb047a2a75abc).
Main al inicio: 3319d7bdb79add0dcc304a3772beaa035d2151fa. No merge ni
despliegue, sin datos de instituciones reales; nunca ejecutar migraciones,
seeds o E2E contra una base remota. Conservar los guardas E2E y usar
exclusivamente base desechable local. Registrar cada ciclo con pruebas,
SHA, resultados y pendientes; no confundir compilación con prueba funcional.

## Ciclo 1 — 2026-12-29 (hora Colombia)

### Reproducción del estado de partida

- Checkout exacto de la rama original. Node v26.15.1 y pnpm v12.25.1
  instalados en un directorio temporal; no se cambió el lockfile.
- `pnpm install --frozen-lockfile`: 1374 paquetes, exit 0. Se resolvió
  el bloqueo del entorno de pnpm al proporcionar `XDG_RUNTIME_DIR`
  escribible junto con HOME y las rutas de caché temporales. Hubo
  reintentos de red, y pnpm informó scripts pendientes de aprobación de
  dotenv y skills; no se autorizaron arbitrariamente. Prisma advirtió
  durante preinstalación acerca de Node, pero su CLI generó el cliente
  y validó el esquema con Node 26; no se cambió su versión.
- Prisma generate con URL desechable de loopback: exit 0.
- Backend: 38 suites / 592 de 592 unitarias, exit 0. Lint: **22 errores**,
  0 avisos (nuevo hallazgo frente a informe previo). Frontend: 41 errores
  y 55 avisos, TypeScript exit 0.

### Cambios verificados

1. Commit `8212f18105cd5432378e3a50aa48a7c324f63306`: se corrigieron
   los 22 errores del linter del backend sin desactivar reglas:
   formato, assertions innecesarias, import sin uso e inicializaciones
   redundantes de health; se añadieron pruebas para estado ready,
   degradado por latencia y HTTP 503 al caer la base. No cambia la
   política de autenticación ni de acceso.
2. Commit `cd5c455e9513cbdd55afadb5f2ae8663129202d0`: se reprodujo
   el problema del distintivo «Aquí estás» fuera de su tarjeta de lectura
   en /tutorial. Se colocó en el flujo normal de una fila flexible con
   el icono. Nuevo test de Playwright en 320/390/768/1024/1440 px:
   antes 0/5, después 5/5, incluida la comprobación de desborde horizontal.
   Se probó la ruta pública real en Next dev, no un mock de la página.

### Resultados posteriores

| Verificación | Resultado |
| --- | --- |
| Instalación congelada | exit 0 |
| Prisma generate / validate | exit 0 ambos |
| Backend lint (`pnpm --filter r.e.c-backend run lint`) | exit 0 |
| Backend unitarias (`pnpm --filter r.e.c-backend run test:unit --runInBand`) | 595/595, 38/38 suites, exit 0 |
| Backend build (`pnpm --filter r.e.c-backend run build`) | exit 0 |
| Frontend TypeScript (`pnpm --filter r.e.c-frontend exec tsc --noEmit`) | exit 0 |
| Frontend build (`pnpm --filter r.e.c-frontend run build`) | exit 0; compilación 15.2 s, TypeScript 16.1 s, 73/73 páginas |
| Lint de manual y nuevo spec | exit 0 |
| Frontend lint completo | exit 1, 41 errores / 55 avisos sin cambios |
| Playwright nuevo spec tutorial responsive | 5/5, exit 0 |

Playwright oficial no se pudo descargar (HTTP 403 del CDN) y Chromium del
sistema carece del binario. Para esta prueba se usó localmente
`@sparticuz/chromium` 158.0.1 (binario Chromium 158.0.8127.0) fuera del
repo, configuración temporal con un worker y vídeo desactivado solo por
falta de ffmpeg de Playwright; trazas y capturas disponibles en el entorno
de ejecución. No se modificó el config oficial ni se omitieron assertions.
No se corrieron integración ni suite E2E completa: no había Docker,
PostgreSQL o Redis instalados localmente, ni fixture generado. La
base en URLs de prueba no fue contactada durante las unitarias sin DB.
No se incluyeron en commits artefactos generados del build.

### Backlog ordenado para próximos ciclos

- P0: CI remoto y establecer entorno de Postgres/Redis desechable;
  ejecutar guard, migraciones, unidad con cobertura, integración y
  `scripts/run-disposable-e2e.sh` (fixture oficial), y conciliar los
  resultados locales con HEAD exacto de la PR. El CI actual bloquea
  otros jobs por lint; considerar separar evidencia de build/pruebas
  de la puerta de lint sin relajar ni ignorar ningún control obligatorio.
- P0: resolver frontend lint de forma incremental: 37 efectos de carga,
  3 cálculos temporales y 1 memo del informe previo; verificar distribución
  actual, evitar refactor de efectos sin prueba de datos/carrera y no
  silenciar reglas globalmente. Limpiar avisos reales por módulo.
- P0: datos sintéticos de dos instituciones, todos los roles; CRUD;
  aislamiento de tenant y casos negativos; tutoriales con anchors,
  foco/teclado, carga, errores/vacío y responsive 320 a 1440.
  DataTable tiene filas clicables sin equivalente de teclado; comprobar
  dónde se utiliza antes de cambiar componente genérico.
- P0: medir rendimiento sobre build reproducible con dispositivos lentos;
  evitar peticiones repetidas, estudiar bundle, LCP/INP/CLS y consultas.
- P1: investigar SIEE/PEI públicos reales. Evaluar configuración de
  estrategias por colegio, apoyo continuo y ventanas formales, recuperación
  docente/estudiante, horarios, materiales, temarios, notas y ligas
  (clasificación agregada de grupos; evaluar progreso/alertas en lugar de
  competencia obligatoria). No eliminar módulos/datos sin una decisión bien
  fundamentada. Fuentes iniciales: [MEN SIEE](https://www.mineducacion.gov.co/1780/w3-article-397381.html),
  [SIEE Celestín Freinet](https://iecelestinfreinetitagui.edu.co/siee/),
  [SIEE José María Carbonell](https://josemariacarbonell.edu.co/wp-content/uploads/2026/08/SIEE-2026.pdf),
  [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
- P2: documentación y preparación de staging/producción sin desplegar,
  backups y recuperación, observabilidad y checklist de salida.

El veredicto actual es **NO-GO para producción** hasta completar
integración, E2E, lint, regresiones de flujos con datos, seguridad,
accesibilidad y revisión de despliegue. Los resultados de este ciclo
no representan una validación de toda la aplicación.

## Ciclo 2 — 2026-12-29, 10:48–10:53 COT

- Base del ciclo: `900a897a9f69f776282ae60f24189000553064a5`.
- Cambio funcional publicado: `d26cec3b8816217c46893e618a6ce91e74530d7b`, PR #4.
- El CI #100 ([run](https://github.com/teka369/R.E.C-plus/actions/runs/52542179720))
  falló en los dos guards de secretos, y por eso no inició lint ni tests.
  Reproducción local de ambos: exit 1, rutas `src/prisma/pg-adapter.ts`
  (placeholder de test con contraseña literal) y `scripts/setup.ps1`
  (regex y URL dinámica). No eran credenciales reales; no se cambió ninguna
  regla, exclusión ni umbral de seguridad.
- Prisma: fallback sin contraseña, loopback y nombre desechable; sólo para
  `NODE_ENV=test`, en desarrollo/producción sin URL continúa fallando cerrado.
  Setup usa `UriBuilder` y codifica/decodifica contraseña correctamente.
  Reproducción con contraseña sintética que contiene separadores URI: el
  setup anterior falla al parsear; el nuevo pasa y recupera la contraseña
  al regenerar el env Docker. La prueba usa un directorio temporal,
  comprueba setup limpio, idempotencia, URLs, JWT alineado y round-trip.
  Se añade a CI junto con las pruebas existentes de reglas.

| Verificación | Resultado |
|---|---|
| Instalación Node 26.15.1 / pnpm 12.25.1 congelada | exit 0 |
| Ambos guards sobre árbol exacto del cambio | exit 0 (antes 1) |
| Ambos guards ante URL sintética con contraseña, repo temporal | exit 1 esperado |
| `node scripts/tracked-secret-rules.test.mjs` | exit 0 |
| `pwsh -NoProfile -File scripts/setup.test.ps1` (7.4.11) | exit 0 (antes 1 con setup original) |
| `pnpm --filter r.e.c-backend exec prisma generate` | exit 0 |
| `pnpm --filter r.e.c-backend run test:unit --runInBand` | 599/599, 39 suites, exit 0 |
| `pnpm --filter r.e.c-backend run lint` | exit 0 |
| `pnpm --filter r.e.c-backend run test:cov --runInBand` | 599/599, exit 0; líneas 69.70%, ramas 58.45%, funciones 69.76%, statements 68.73% |
| CI remoto #101 | **ambos guards verdes**, incluso nueva prueba setup; lint todavía en cola |

CI exacto del cambio: [run #101](https://github.com/teka369/R.E.C-plus/actions/runs/52557026246).
No se corrieron integración, E2E ni pruebas de browser este ciclo; siguen
pendientes. El entorno se reprovisionó vacío, por lo que hubo que clonar
y reinstalar. PowerShell se usó desde su distribución oficial temporal,
no desde repositorio ni en producción. `main` se verificó sin cambios.
Siguiente paso: revisar CI #101 y el de este log; resolver lint frontend
por grupos pequeños con regresiones, habilitar Postgres/Redis locales
reproducibles y ejecutar integración/E2E sin relajar guardas. **NO-GO**
hasta completar la validación de producción.

## Ciclo 3 — 2026-12-29, 12:19–12:24 COT

Base: `9de382c720a31f62f395b7f7e9addb4aee0a6463`.

1. CI #102: confirmó ambos guards verdes y lint backend verde, pero la
   falla de lint frontend (41 errores / 55 avisos) cancelaba el build backend
   y omitía unitarias, integración y E2E. Cambio `88087f143c4b187c4e7811d9e955aa6793199d78`:
   ambos guards son requisito de lint, unitarias y E2E; integración sigue
   dependiendo de unitarias. Matriz sin fail-fast, build se ejecuta después
   de un linter ejecutado incluso cuando falla. Ningún `continue-on-error`,
   omisión de prueba, ajuste de umbral ni cambio a protección de rama.
   El workflow sigue rojo ante cualquier fallo. Validado con actionlint
   v1.7.7 (exit 0) y [CI #103](https://github.com/teka369/R.E.C-plus/actions/runs/52573487253):
   ambos guards y backend lint/build y unitarias verdes; frontend lint
   rojo, su build sí ejecutó y pasó; integración inició, E2E corrió.
2. P0 de autenticación UX: reset-password fallaba completamente si el
   navegador bloqueaba `sessionStorage` (SecurityError, error boundary).
   Cambio `9859675bafb108726dfbe133eb3940e73ed5f031`: token editable
   inicializado una vez en el input, conserva entrada manual, consume el
   token de sesión fuera del render, tolera storage bloqueado, valida y
   envía el token recortado, y anuncia errores de formulario. Sin cambiar
   API, expiración ni autorización. Nuevas regresiones Playwright.
3. P0 backend arranque: CI #103 ejecutó migraciones/seed y Nest E2E 4/4,
   pero al lanzar `dist/main.js` falló `Cannot find module 'express'`.
   `main.ts` importa `json` y `urlencoded`, Express estaba sólo transitiva.
   Reproducción local: `require.resolve('express')` antes MODULE_NOT_FOUND.
   Cambio `6cc84a6fd09695fb3ad302ee7238c542060975e8`: declarar directamente
   Express 5.3.0, misma versión ya resuelta por Nest, lockfile sólo añade
   3 líneas al importer, sin actualizar otras dependencias. Instalación
   congelada offline, build y prueba de exports correctos. Arranque real
   local con env de test desechable y sin DB: Nest inició y escuchó el
   puerto (timeout intencional de 10s); no se verificó readiness con DB.

| Verificación | Resultado |
|---|---|
| Instalar lockfile Node 26.15.1/pnpm 12.25.1 | exit 0 (reintentos de red) |
| `actionlint` CI | exit 0 |
| Lint focalizado reset y Playwright / `tsc --noEmit` | exit 0 |
| Lint frontend completo | 40 errores, 55 avisos (antes 41/55) |
| Playwright caso storage bloqueado, código original | 1 falla esperada, SecurityError |
| Playwright recuperación (6 casos, 2 nuevos) | 6/6, exit 0 |
| `pnpm install --frozen-lockfile --offline` después de Express | exit 0 |
| `pnpm --filter r.e.c-backend run build` | exit 0 |
| `require('express')` + json/urlencoded | exit 0 |
| Ejecutar backend compilado | Nest escuchando puerto, timeout intencional; sin DB/Redis ni prueba de readiness |

Playwright contra Next dev real, APIs simuladas en tests públicos; Chromium
158 local y config temporal sin vídeo por falta de ffmpeg; no se tocaron
config oficial ni assertions (se acotó el selector de alerta al formulario
porque Next tiene otro anunciante). No se incluyeron artefactos. CI #103
E2E rojo por dependencia faltante, integración aún ejecutándose al cerrar.
Siguiente: comprobar CI nuevo, corregir cualquier fallo real de integración
/E2E y seguir lint frontend. La validación de seguridad y funcionamiento
se mantiene como requisito, **NO-GO** para producción.

## Ciclo 4 — 2026-12-29, 13:53–13:59 COT

Base: `9be39ff79e1b604bdbcb499668ad2959abeb0d6d`. Cambio funcional:
`e9ec7418d7700c871b76f44187e6035b5bc1f0b8`.

[CI #104](https://github.com/teka369/R.E.C-plus/actions/runs/52574390560)
confirma ambos guards, build backend, unitarias, **integración 135/135 (10
suites)**, Nest E2E 4/4, fixture generado y backend listo. Playwright
**41/43**: los dos errores concretos eran localizadores del rediseño
(Nueva observación vs Nuevo feedback; asignación ahora en lista combinada,
no celdas). No se descartaron pruebas; se corrigieron incoherencias de UI
y se verificaron las mismas mutaciones y persistencia real.

- Docente/observaciones: se unificó el texto de botones, modal, mensajes,
  estados vacíos y tutorial (texto y voz). Se asociaron etiquetas a campos
  para lectores de pantalla y selectores semánticos; mensajes de éxito
  anunciados con `role=status`. Sin cambios a API ni reglas académicas.
- Secretaría/docentes: lista accesible nombrada, quitar con nombre de
  materia y grupo, `aria-expanded`, etiquetas Select asociadas mediante
  `useId`. Se eliminó el setLoading síncrono redundante en el efecto de
  carga inicial (estado inicial ya true). El caso E2E comprueba que la
  relación única persiste tras recarga, también en tarjeta móvil con
  viewport 390x844 y sin scroll horizontal de toda la página.
- Hallazgo nuevo del log remoto: en gestión académica del estudiante
  `StudentSubjectCard` anida el botón de `InfoTooltip` dentro del botón
  expansor; React emite error de HTML/hidratación. Priorizar siguiente
  ciclo: separar controles semánticos con test de teclado, tooltip y
  expansión independiente; luego seguir lint y estados de carga/carrera.

### Entorno local reproducible (sólo datos sintéticos)

Se consiguió PostgreSQL **15.20 real** sin Docker ni permisos de sistema.
En directorio temporal fuera del proyecto se instaló con npm
`@embedded-postgres/linux-x64@15.20.0-beta.19` (`--ignore-scripts`), se revisó
el script incluido `scripts/hydrate-symlinks.js` y se ejecutó sólo para
recrear enlaces nativos. El binario reporta 15.20. `initdb` en un directorio
nuevo por ejecución con usuario/password sintético, `--auth=scram-sha-256`,
`--no-locale -E UTF8`. `LD_LIBRARY_PATH` apunta sólo a `native/lib` para
los binarios PG. Iniciar `native/bin/postgres` en segundo plano **dentro
de la misma sesión** con `-h 127.0.0.1 -p 55432 -c unix_socket_directories='' -c dynamic_shared_memory_type=mmap`;
crear `recedu_e2e` con `pg` conectado al servidor local, usar guard E2E
con ambas URLs loopback al mismo nombre/puerto y `E2E_DATABASE=1`. Antes
fallaba unix socket y un proceso daemon entre llamadas desaparecía;
se solucionó con TCP loopback únicamente y directorio nuevo, no se tocó
la guarda. Ejecutar `pnpm exec ts-node --project test/e2e/tsconfig.seed.json test/e2e/run-e2e-guard.ts`,
`pnpm exec prisma generate`, `pnpm exec prisma migrate deploy`, `pnpm run seed:e2e`,
`pnpm run build`, `NODE_ENV=test node dist/main.js`, `curl -sf .../health/ready`
y Playwright en esa misma sesión; trap termina ambos procesos. Este ciclo
local usó fallback en memoria de Redis (sin REDIS_URL), no reproduce
Redis; CI sí ejecuta Redis 7 real. Chromium 158 de `@sparticuz/chromium`
con config temporal que conserva proyectos/fixtures/assertions oficiales,
un worker y vídeo off por falta de ffmpeg. No se altera config oficial,
ni se suben los envs, binarios o artefactos.

| Verificación | Resultado |
|---|---|
| Instalación congelada | exit 0 |
| Lint archivos tocados (incluyendo docentes) | exit 0 |
| `tsc --noEmit` frontend | exit 0 |
| Lint frontend completo | 39 errores, 55 avisos (antes 40/55) |
| Guard E2E local, migraciones, fixture, build Nest | exit 0 |
| `/health/ready` local primera ejecución | HTTP 200, ready=true, DB 26 ms |
| Playwright focalizado con fixture y backend reales, sin mocks | 5/5 (3 logins y 2 flujos), 43s |
| Repetición focalizada con árbol final y DB nueva | 5/5, 41.8s; readiness 200, DB 32 ms |

Suite completa remota del nuevo HEAD pendiente, no declarar 43/43 hasta
que finalice. **NO-GO** por lint y revisión de flujos/producción pendiente.

## Ciclo 5 — 2026-12-29, 15:18–15:23 COT

Base: `196f995a3539404c5d145623557e58961c1b5146`. Cambio funcional:
`123b709fe13811f724119a7b93371f2e68b9abd8`.

[CI #105](https://github.com/teka369/R.E.C-plus/actions/runs/52591391071)
confirma **43/43 Playwright**, 4/4 Nest E2E, 135/135 integración, 599/599
unitarias, ambos guards y builds correctos; único job rojo: lint frontend
39 errores/55 avisos. Se acumularon prioridades nuevas del propietario:
P0 API/Prisma/PostgreSQL, escalabilidad e **inventario/uso de Redis**;
P1 valor funcional, UI/UX y tutoriales video/texto/dinámico; P1 medio-alto
imágenes, logo manzana e introducción 3D; P2 preparación de producción.

### Inventario inicial Redis (código actual)

| Consumidor real | Propósito / hallazgo y acción siguiente |
|---|---|
| `AuthModule`, `LoginAttemptsService` | Contador compartido por IP de fallos (900 s, AuthService limita 5). Antes caía a 0 con error Redis y podía quedar sin TTL. Corregido en este ciclo. |
| `AppModule`, `ThrottlerStorageRedisService` | Limitador global Redis con probe de arranque y fallback memoria. Revisar configuración de reintentos, comportamiento durante caída/reconexión y escalado con dos procesos. |
| `RedisCacheModule` + `RedisCacheService` | Caché Nest para catálogos `grades/groups/subjects`, periodo activo y estado de institución. Revisar compatibilidad cache-manager 7/Keyv vs store legacy, invalidación `delByPattern`/`keys`, ámbito tenant, races y fallback memoria. Estado de institución cacheado 30 s afecta seguridad: estudiar revocación inmediata después de desactivar. |
| `RecSocketIoAdapter` | Pub/sub multiinstancia: dos clientes por servidor, sin cierre explícito observado. Probar reconexión/teardown y emisión en dos instancias. |

No se observó uso Redis en auth-session persistida (PostgreSQL mediante
Prisma), ni se identificó una cola de trabajo Redis en este relevamiento;
confirmar búsqueda exhaustiva antes de añadir otra infraestructura.

### Corrección P0 del contador de inicio de sesión

Reproducción con Redis 7.4.7 y código original: llave sintética con 5
fallos sin expiración, `getCount` reporta TTL 0 pero Redis devuelve -1;
desconectar cliente devuelve `{count:0,ttl:0}`, omitiendo el bloqueo
compartido. Cambio: scripts Lua atómicos, una sola ida/vuelta tanto para
lectura como incremento, reparan TTL histórico sin renovar una ventana
existente. Redis configurado pero inaccesible devuelve 503 en login nuevo
(fail-closed, no conceder intentos extra por pasar a caché local); si no hay
Redis configurado se conserva memoria existente. Respuestas inválidas
también se rechazan. Login de usuario depende de la disponibilidad del
contador configurado; renovación/sesiones ya emitidas no usan ese contador,
pero otros consumidores Redis deben auditarse por separado. No modifica
límite de 5 fallos, duración 900 s ni tracker actual. Cliente con límites de
conexión/comando de 2500 ms, sin offline queue ni reenvío ambiguo y cierre
sin bloqueo. Logs no llevan credenciales, tracker o stack de Redis.

Pruebas Redis reales independientes en CI: `REDIS_TEST=1`, URL desechable
loopback y llaves UUID únicas (sin FLUSHDB/FLUSHALL). `jest-redis.json` más
paso obligatorio de CI usando mismo Redis 7 del job de integración. Se
probó atomicidad con 20 incrementos concurrentes en dos clientes, TTL fijo,
reset, reparación de clave histórica y desconexión con 503 en un cliente
mientras el otro conserva estado. **No es** prueba de dos procesos Nest,
reinicio real del servidor o garantía de sólo cinco requests paralelas:
`AuthService` todavía lee antes de bcrypt e incrementa después; evaluar
control de concurrencia/anti-bruteforce sin penalizar logins legítimos.

| Verificación | Resultado |
|---|---|
| Instalación congelada | exit 0 |
| Prisma generate y build backend | exit 0 |
| Lint backend | exit 0 |
| Unitarias backend | 606/606, 39 suites, exit 0 (7 nuevas) |
| Redis real 7.4.7, `--experimental-vm-modules`, `--detectOpenHandles` | 2/2, exit 0, sin handles reportados |

Microbenchmark local **sólo contador**, no latencia API ni de producción:
500 muestras secuenciales por ronda, lectura + incremento con TTL vigente,
50 calentamiento. Antes 4 comandos TCP / después 2, TTL inicial antes
5 / después 2; dos rondas en orden alternado. p50/p95/p99 en ms: anterior
0.2485/0.8012/3.3976, nuevo 0.0987/0.2099/0.4579; segunda ronda anterior
0.2106/0.3391/0.6107, nuevo 0.1090/0.2677/0.5405. Resultados sintéticos
variables, no extrapolar a colegios. Se compiló Redis desde el tarball
oficial `https://download.redis.io/releases/redis-7.4.7.tar.gz` en /tmp,
`make -j4 MALLOC=libc OPT=-O2 redis-server redis-cli`. Servidor temporal
`--bind 127.0.0.1 --port 16379 --save '' --appendonly no --protected-mode yes`
con directorio nuevo, ejecutado junto a pruebas en misma sesión, trap para
terminar y limpieza sólo de llaves sintéticas. Sin servicios externos.

Siguiente: confirmar nuevo CI, corregir caché/invalidation con pruebas
Redis y PostgreSQL reales, especialmente estado activo y ámbito tenant;
retomar botón anidado en gestión académica de estudiante y lint. **NO-GO**
para producción: faltan revisión de integridad/arquitectura, rendimiento
bajo carga realista, UX y restantes verificaciones; no se despliega ni
mergea.

## Ciclo 6 — 29 dic 2026, 16:53 COT — P0 coherencia y autorización

Base exacta `ee72c2816ad12c9d8d1653dd0f63476df913d3c1`. CI #106
([run](https://github.com/teka369/R.E.C-plus/actions/runs/52606305343)):
6/7 jobs exitosos; 135/135 integración, 2/2 Redis real, Nest E2E 4/4,
Playwright 43/43, unitarias y guards verdes; build frontend verde,
lint frontend sigue rojo. Esta iteración no lo oculta.

### Redis/caché legacy: reproducción ejecutada (no hipótesis)

Con Node 26, Nest cache-manager 12.0.5, cache-manager 7.2.8 y Redis
7.4.7 desechable en loopback 6379, se ejecutó la misma fábrica real
`createCacheManager().useFactory({store: await redisStore({url}), ttl:300000})`
dos veces. La URL sintética apuntaba a 16379; el cliente legado
conectó a 6379 (opción `url` ignorada). Al escribir una llave UUID
en caché A: A devuelve valor, caché B devuelve miss, Redis EXISTS=0;
`stores[0].store.constructor.name` = Map, `typeof stores[0].keys` =
undefined. Al ejecutar los dos `onApplicationShutdown`, cliente legacy
sigue ready; se desconectó explícitamente en el probe. Esto confirma
que la supuesta caché compartida en realidad es memoria, que
`delByPattern` no invalida, y que se abre una conexión inútil con host/port
potencialmente erróneos. No se usó ningún servicio externo.
Fuente: [documentación oficial NestJS de caché](https://docs.nestjs.com/techniques/caching)
y código exacto instalado en `cache.providers.js` (usa `options.stores`,
no `options.store`). No basta cambiar el nombre a stores: Keyv no
acepta automáticamente la interfaz legacy y no resuelve invalidación,
consistencia ni cierre.

### Dos estados críticos salen de caché; cookie y Bearer alineados

Reproducción HTTP contra Nest y PostgreSQL 15.20 reales, dos
instituciones/usuarios sintéticos, ambas URLs guardadas en loopback,
47 migraciones aplicadas desde cero. Se añadieron 3 regresiones y se
ejecutaron ANTES del cambio: 3 fallaron, 13 restantes pasaron:
- Token aceptado de A, institución desactivada desde otro cliente,
  siguiente /users/me devolvió 200 en vez de 401. Es el fallo
  independiente del guard: en producción JwtStrategy además revisa
  institución contra DB; en NODE_ENV=test esa validación está omitida
  (deuda de cobertura), no afirmar que todo endpoint prod permitió acceso.
- Cookie válida de A con header de institución B devolvió 200, en lugar
  de 403: el guard global sólo extraía Bearer mientras Passport extrae
  cookie primero; con ambos podía verificar un actor distinto.
- Período activo leído, nombre modificado por otro cliente, la siguiente
  consulta devolvió el nombre antiguo (TTL nominal 300s); debe devolver
  nuevo nombre, y 404 al cerrar. Otra institución no obtiene el período.

Se retira únicamente la caché de estado activo institucional y período
activo; PostgreSQL es fuente de verdad para estos flujos. Ya no se
dependen de invalidaciones tras escritura o de Redis disponible; no
se elimina el cache de catálogos aún. Se conserva la revocación de
sesiones existente, la consulta de estado por PK y el scope académico.
Guard consume la misma función de extracción que JwtStrategy,
incluida precedencia cookie > Bearer. No se cambia política de roles,
ni se debilita autenticación ni se migran datos. Pendiente comprobar
revalidación de JWT en entorno equivalente a producción, y reducir la
consulta de institución duplicada por el guard y JwtStrategy de manera
segura (sin reintroducir TTL). La activación concurrente de períodos
también requiere auditoría aparte: AcademicService cierra/abre con dos
operaciones no atómicas y el scope de SUPER_ADMIN puede ser global;
InstitutionsService tiene otra implementación y createPeriod crea
ACTIVE directamente; revisar la invariante y reglas de períodos por
tipo antes de proponer constraint o migración.

**Coste explícito:** antes un hit de memoria evitaba consultas; ahora
una lectura PostgreSQL por comprobación de estado y período. Medición
sintética con 1000 instituciones y 5000 períodos (un activo por
institución), índices existentes de la migración, ANALYZE y consultas
lectura EXPLAIN (ANALYZE, BUFFERS). 1000 consultas por caso, 50
calentamiento, concurrencia 8, PrismaPg local, sin HTTP:
- Institución: Index Scan Institution_pkey, filtro deletedAt, 3
  buffers hit, ejecución SQL 0.016ms en una muestra. Prisma p50/p95/p99
  3.33/7.77/8.47ms, 2141 consultas/s.
- Período: Index Scan AcademicPeriod_institutionId_estado_idx, sort de
  una fila, 3 buffers hit, ejecución SQL 0.028ms. Prisma p50/p95/p99
  5.10/11.11/16.43ms, 1355 consultas/s.
No es latencia de API ni de producción; no se añade índice a ciegas.
Referencia [PostgreSQL 15 EXPLAIN](https://www.postgresql.org/docs/15/sql-explain.html).

Siguiente P0 Redis: reemplazar/remover con evidencia caché restante de
catálogos. `grades` incluye groups, `groups` incluye grade y
GroupSubject; cambios en uno no invalidan otros, ni todas las rutas de
asignación invalidan. También hay caché global de SUPER_ADMIN,
paginación sin orderBy y TTL 600s. No introducir KEYS ni caché de
autorizaciones; comparar coste de consultas reales, coherencia con dos
instancias y fallos, elegir si hace falta cache compartida, remover
dependencia legacy y sus handles si resulta innecesaria. Revisar
throttler y Socket.IO luego; intercalar lint/UX y flujos.

Verificación local final con la misma PostgreSQL desechable y guard:
`pnpm run test:integration` 138/138, 10 suites, exit 0 (las tres
regresiones HTTP pasan); `pnpm run test:unit --runInBand` 606/606,
39 suites, exit 0; `pnpm run lint` backend exit 0 con max-warnings=0;
`pnpm run build` backend Prisma generate + Nest exit 0. Instalación
frozen lockfile exit 0; no cambios de dependencias o migración. No
se repitió Playwright completo local en esta iteración backend; el
siguiente CI de PR verificará E2E/Redis. Pendiente lint frontend
(39 errores en el último baseline), y restantes tareas P0/P1/P2.
**NO-GO** por ahora; rama aislada, sin merge ni despliegue.

## Ciclo 7 — 29 dic 2026, 18:23 COT — P0 catálogos / Redis

Base `feafc70ebcce5ec9a1e9a1720d9ab5ef6e92b6a7`. CI #107
([run](https://github.com/teka369/R.E.C-plus/actions/runs/52622919564))
confirmó 606/606 unitarias, 138/138 integración, 2/2 Redis real,
4/4 Nest E2E y 43/43 Playwright, ambos guards, lint y build backend,
build frontend. Sólo lint frontend sigue fallando.

### Reproducciones y decisión de arquitectura

En el ciclo 6 se comprobó que la caché supuestamente Redis es Map
local, la invalidación no tiene implementación funcional y el cliente
legacy abre una conexión innecesaria. Ahora, tres nuevas regresiones
HTTP de negocio en PostgreSQL y Nest reales (antes de modificar
código, **3/3 fallaron**):
- Secretaría crea grupo después de consultar grados; el listado de
  grados seguía con groups vacío.
- Docente lee grupos, secretaría renombra su grado y la siguiente
  lectura docente seguía con nombre anterior.
- Secretaría consulta página 1 de materias, crea otra y el conteo
  seguía 1 en vez de 2; la regresión cubre también página 2,
  soft-delete y exclusión de materia de otra institución.

Se elimina **sólo** la caché académica legacy restante de grades,
groups y subjects, no Redis de autenticación/throttling/pub-sub.
Catálogos se consultan por institución (SUPER_ADMIN conserva su
scope), mismo contrato paginado e includes, orden explícito id ASC
para páginas deterministas ante datos estables. No usar un cache
compartido mal invalidado: estas relaciones son mutables y se
escriben por múltiples rutas. Se quitan el módulo/servicio sin
consumidores, 3 dependencias directas deprecated/compatibilidad y
sus transitivas exclusivamente usadas; ioredis 6.1.0 se conserva,
se elimina la segunda versión ioredis 5.11.1 arrastrada por el store
legacy. Sin cambio de schema o endpoint, sin usar SCAN/KEYS ni
operaciones sobre Redis externo. No afirmar que esto mejora la
latencia de un cache hit: cada consulta fresca paga el trabajo
PostgreSQL que antes se evitaba al servir información obsoleta.

### Medición reproducida local (no tráfico real)

PostgreSQL 15.20 desechable (guard obligatorio, 47 migraciones),
100 instituciones, 1200 grados, 3600 grupos, 3000 materias y
36000 relaciones, ANALYZE de las tablas. Por catálogo, 300 muestras
con 8 concurrentes, 20 calentamiento, página de 20 filas,
PrismaPg, mismos includes + count en paralelo. Original miss
sin orderBy vs consulta nueva ordenada, ms p50/p95/p99 y
operaciones/s:
| Catálogo | Miss anterior (ms; op/s) | Nueva fresca (ms; op/s) |
|---|---|---|
| Grados | 8.65/18.76/47.49; 797 | 7.02/12.98/17.32; 1017 |
| Grupos | 13.39/20.93/24.94; 556 | 13.30/22.36/24.95; 545 |
| Materias | 3.52/8.16/10.65; 1885 | 3.49/6.69/8.05; 2038 |

Resultados de una ronda, locales, sin HTTP ni sobrecarga de auth;
no conclusiones de mejora absoluta, no comparan cache hit.
El orden no introduce penalización importante observable en esta
muestra, aunque se incrementa carga por hits eliminados. Primero
medir carga representativa, revisar número de requests y volumen de
respuestas antes de reintroducir caché; para estos catálogos priorizar
consistencia y optimizar consulta/uso frontend. Paginación offset
no promete snapshot de cambios concurrentes entre páginas.

Hallazgo P1 adicional **verificado en código**, pendiente prueba y
corrección siguiente: `r.e.c-frontend/lib/academicApi.ts` en
listGrades/listGroups/listSubjects descarta meta y no pide página ni
limit (backend default 20). Secretarías docentes y estudiantes
pueden no ver el grupo/materia #21, especialmente horarios,
asignaciones y materiales. Asegurar acceso a todo el catálogo con
paginación real, no romper selects ni contar sólo primera página;
probar con >20 y >100 registros, medir carga y evitar fetching
descontrolado. Intercalar con lint y UX. Redis pendiente:
throttler global y Socket.IO multiinstancia; el contador de login
con Lua se mantiene. Se conservan todas las prioridades de diseño,
flujos, tutoriales y arquitectura.

### Verificación final local

- Instalación inicial tuvo interrupción transitoria de red; segundo
  intento con network-concurrency=8 completó lock congelado.
  `pnpm --filter r.e.c-backend remove @nestjs/cache-manager cache-manager cache-manager-ioredis-yet --prefer-offline --lockfile-only`
  generó diff de lockfile exclusivamente de eliminación; instalación
  congelada posterior offline exit 0. `pnpm why ioredis`: sólo 6.1.0;
  `pnpm why cache-manager`: sin consumidor.
- Integración con DB real: **141/141**, 10 suites, exit 0: las tres
  regresiones nuevas pasan sin cambiar permisos, guardas o fixtures.
- Unitarias oficiales **596/596**, 37 suites, exit 0; 10 tests menos
  porque se retiraron exclusivamente los dos archivos de tests del
  módulo y servicio que ya no existen. Las pruebas de negocio se
  conservan; expectativas de caché se sustituyen por lectura fresca,
  orden y alcance, no se ocultan fallos.
- Adicionalmente el spec académico legacy de src, fuera de testMatch
  oficial, ejecutado explícitamente: 19/19, exit 0.
- Redis real 7.4.7 (sólo loopback, REDIS_TEST=1): 2/2, exit 0,
  detectOpenHandles sin pendientes. El rate limit de login conserva
  su comportamiento tras retirar dependencias legacy.
- Build Prisma + Nest exit 0; lint backend exit 0 tras ajustar formato.
  No se repitió Playwright local; se verificará en CI. NO-GO para
  producción hasta resolver los demás bloques; no merge/despliegue.

## Ciclo 8 — 29 dic 2026, 19:23 COT — P0 frontend / catálogos

Base `66bd5193a84f71d4fa0bedd7004585a0f0e713fa`. [CI #108](https://github.com/teka369/R.E.C-plus/actions/runs/52637218162):
596/596 unit, 141/141 integración, 2/2 Redis, 4/4 Nest E2E,
43/43 Playwright; guards, lint/build backend y build frontend
verdes; lint frontend sigue rojo.

### Defecto visible y corrección

La API ya paginaba correctamente, pero las tres funciones
`listGrades/listGroups/listSubjects` devolvían sólo `data` de
la página por defecto (20), sin leer meta. Antes del cambio:
una institución sintética separada de fixtures anteriores con
105 grupos y 105 materias, en navegador Chromium real y
PostgreSQL/Nest/BFF reales, mostraba **1 grado, 20 grupos,
20 materias**. La prueba falló esperando 105, con error-context
y captura. El colegio no podía seleccionar los 85 restantes.

Nueva función compartida `collectCatalogPages` y adaptador
`listCatalog`, reutilizados en los tres métodos. Conserva
contrato de array para todos los consumidores (no duplicar
la lógica en 20+ llamadas de pantalla), pide hasta 100 filas
por solicitud (máximo API), secuencialmente y acotado al
total de páginas inicial, valida metadatos/longitud/IDs
duplicados, interrumpe ante fallo o cambio de total; no
entrega datos parciales. No se aumentan límites de API ni
permisos. Paginación offset no es snapshot, y cambios
concurrentes con igual conteo podrían no ser detectables:
considerar búsqueda/paginación de servidor para catálogos
muy grandes. En Secretaría/Grupos y estructura se espera el
resultado completo, se muestra carga, error y reintento
en vez de una estructura vacía/parcial. AbortController
cancela peticiones previas cuando se desmonta o se reintenta.
El método de usuarios acepta signal sin modificar todavía
su paginación. Gramática de contadores en singular.

Medición de peticiones: 105 filas se recuperan en **2**
peticiones por catálogo (100 + 5, verificadas en navegador
para grupos/materias); de usar páginas de 20 serían 6.
Antes sólo una petición incompleta; no comparar su coste
como si entregara igual funcionalidad. Para 0, 20, 21, 100
filas, una solicitud; pruebas incluyen 105, duplicados,
cambios concurrentes de conteo, fallo de próxima página y
cancelación. No afirmar mejora de latencia/LCP aún.
En prueba real se selecciona grupo y materia #105,
se verifica habilitación de asignación e inexistencia de
nombres de otra institución; a 390 px sin overflow horizontal.
Otra prueba falla página 2 HTTP 503, comprueba que no
se renderiza formulario parcial y reintenta con éxito.
10/10 pruebas nuevas (2 browser reales y 8 recolector,
sin mockear caso principal). Seed aparte, guard E2E
y PostgreSQL desechable recedu_e2e; nunca datos reales.
Chromium local alternativo 158.0.1, config temporal sólo
ejecutable y vídeo desactivado por herramientas no
disponibles; CI mantiene configuración oficial.

### Inventario inicial de actualización razonada (P0)

Consultado 29 dic por `npm view <paquete> dist-tags.latest`
(registro npm oficial), lock congelado actual y
[índice oficial de Node](https://nodejs.org/dist/index.json).
No aplicar versiones sólo por número mayor:
| Herramienta | Actual instalado/lock | Latest observado / decisión inicial |
|---|---|---|
| Node | 26.15.1 Lithium LTS | latest 27.0.0-alpha.0.5.0; mantener LTS (es último LTS en índice) |
| npm | 11.21.3 incluido en Node LTS | 12.2.3, no cambiar a ciegas: proyecto usa pnpm |
| pnpm | 12.25.1 | 12.31.0, candidato con validación de lock/CI |
| Prisma CLI/client/adapter-pg | 7.10.1 los tres | CLI 8.0.1; client/adapter latest 7.10.1 y solicitar 8.0.1 devuelve E404; mantener alineados 7.10.1 |
| pg | 8.23.1 | 8.23.1, mantener |
| Next | 16.4.6 | 16.5.3, candidato junto a eslint-config-next |
| React/React DOM | 19.3.1 | 19.3.1, mantener |
| Nest common/core | 12.6.3 | 12.8.0, evaluar familia de paquetes y peers |
| TypeScript | 6.0.3 | 7.1.2; parser/typescript-eslint lock exige <6.1.0; no actualizar sin compatibilidad |
| ioredis | 6.1.0 | 6.2.0, evaluar integración Redis |
| axios | 1.21.1 | 1.23.0, candidato: revisar changelog/advisories y BFF/auth |

Esto es inventario, no auditoría de CVEs completa. npm
registry muestra versiones disparejas Prisma; no inferir
compatibilidad ni migrar CLI sola. Next 16.5.3 declara Node
>=20.9 y peer React 19 compatible; revisar notas de release,
otros peers, vulnerabilidades y baseline antes de actualizar.
No se modificaron dependencias en este ciclo. Próxima
unidad razonable: revisar advisories, pin/update un grupo
compatible (pnpm/axios/Next/etc), sin mezclar refactors y
upgrades mayores.

Hallazgo relacionado aún pendiente: `usersApi.list` también
descarta meta; afecta conteos de dashboard, estudiantes,
docentes y registro masivo. Evaluar paginación real y listas
de selección/búsqueda, orden estable de backend; evitar
descargar todos los usuarios para contar. Continuar lint
frontend, arquitectura, Redis y prioridades acumuladas.

Verificación local: instalación frozen lock exit 0; guard,
Prisma generate, 47 migrations, seed y build backend exit 0;
10/10 Playwright/regresiones en 26.6s, TypeScript frontend
exit 0, lint de archivos tocados (API, helper, page, usuarios,
fixture y test) exit 0, build frontend exit 0. Lint completo
frontend sigue **39 errores / 55 avisos**, sin errores nuevos
en archivos modificados. El CI de la nueva revisión verificará
los restantes E2E/roles. NO-GO; sin merge ni despliegue.

## Ciclo 9 — 29 dic 2026, 20:23 COT — P0 plano de control y períodos

Base: `de68ee76d2152943af8c2a9bc915020d6ba6e352`.
CI #109 de esa base: 596 unitarias, 141 integración, 2
Redis, 4 Nest E2E y 53 Playwright verdes, ambos guards,
backend lint/build y frontend build verdes; lint frontend
sigue rojo (39 errores conocidos).

### Hallazgos comprobados y correcciones

El controlador `/institutions` sí exige SUPER_ADMIN; el
rol Secretaría no accede (403), una pareja colegio/período
incompatible devuelve 404 y Docente no activa (403).
No confundir eso con aislamiento completo: la API académica
permitía al SUPER_ADMIN ejecutar `updateMany` con alcance
global. Reproducción HTTP con dos colegios en PostgreSQL
real 15.20: al activar un período de A, B perdió su activo.
Crear período activo desde la API de plataforma dejaba el
anterior activo. Ocho activaciones concurrentes alternadas
entre las dos APIs dejaron 2 períodos activos donde debe
haber sólo 1. Baseline dirigido: 3 fallos, 1 control pasó.

Unifiqué ambas activaciones en
`common/academic-period-activation.ts`. El alcance sale
del colegio propietario del período autorizado, jamás de
un scope global. Cada transición usa transacción Read
Committed con bloqueo de fila de Institution por ID
(`FOR NO KEY UPDATE` parametrizado, no tabla global).
Se comprueba pertenencia dentro de la transacción, se
cierran únicamente otros activos del mismo colegio y se
activa el destino; también se usa el bloqueo al crear
un período activo desde plataforma. Se conserva el contrato
explícito de UI "Crear periodo activo", sin cambiar DRAFT
de Secretaría. Se informa en la UI que el anterior se
cierra; fechaCierre conserva su semántica previa.
El lock serializa también cuando no hay período activo;
a diferencia de un lock de períodos, existe una fila
estable por institución. No se vende como aceleración:
añade una consulta/bloqueo en escritura administrativa
poco frecuente para preservar integridad, no en lecturas.
No se desplaza esta responsabilidad a Redis. Fuentes:
[PostgreSQL 15: row locks](https://www.postgresql.org/docs/15/explicit-locking.html),
[Read Committed](https://www.postgresql.org/docs/15/transaction-iso.html),
[OWASP: Multi-Tenant Security](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html).

### Verificación

- Guard E2E, Prisma generate y 47 migraciones desde cero
  en recedu_e2e desechable: exit 0. Nunca datos reales.
- Antes: 3/4 pruebas HTTP nuevas fallaron (efectos anteriores).
  Después: 4/4 iniciales pasaron (7.573 s), incluyendo
  ocho activaciones concurrentes con 200 y un solo activo.
  Quinto caso verifica creación contra activación concurrente
  y rollback al fallar creación por enum inválido; las cinco
  están incluidas en la suite completa: **146/146 integración,
  10/10 suites, 203.774 s**, exit 0. Otro colegio no alterado.
- **596/596 unitarias, 37 suites**, exit 0. Tres tests del
  guard dependían implícitamente de DATABASE_DIRECT_URL
  externa; ahora pasan localDirect explícita, sin relajar
  validación ni alterar guard productivo. Lint backend exit 0,
  build exit 0, TypeScript frontend exit 0; el archivo de
  superadmin aún tiene 2 errores de efecto/paginación
  preexistentes (líneas 301 y 306 sin modificar). No se
  ejecutó navegador en este ciclo; CI verificará los E2E.
- No migración: la garantía cubre las rutas de aplicación
  auditadas, no escrituras directas ni scripts externos;
  evaluar índice único parcial en PostgreSQL tras inventario
  de duplicados históricos y plan de saneamiento reversible,
  sin cerrar/borrar datos reales automáticamente. No cambiar
  política existente de período activo singular por tipo
  sin investigación adicional de necesidades escolares.

### Siguiente trabajo P0

El superadmin aún requiere auditoría de mínimo privilegio:
`/academic` contiene otras lecturas/escrituras globales
para SUPER_ADMIN; revisar uso real antes de dividir plano
de control y académico. Hallazgo estático adicional:
`UsersService.create` comprueba maxUsers mediante count
antes de bcrypt y create sin transacción/lock; probable
carrera concurrente, reproducir antes de corregir. Revisar
también alta masiva/cambios de rol, límites, suspensión
(`InstitutionsService.update` separa estado y revocación
de sesiones, consulta IDs), reactivación, eliminación,
auditoría y UI superadmin. La eliminación actual incluye
cascadas manuales y búsqueda de ofertas después de borrarlas;
no ejecutar en datos reales. No declarar integración
completa del rol todavía. PR #4 sigue borrador, NO-GO.

## Ciclo 10 — 29 dic 2026, 21:23 COT — P0 capacidad de usuarios por colegio

Base `5245b2a4651ca24a7963dc0c6a46921db4e56fd6`.
[CI #110](https://github.com/teka369/R.E.C-plus/actions/runs/52654392458)
de esa base confirmó 146 integración, 596 unitarias,
2 Redis, 53 Playwright, 4 Nest E2E, ambos guards, lint
backend y builds verdes. Único job rojo: lint frontend
con los mismos 39 errores y 55 avisos de #109.

### Reproducción y corrección

La cuota maxUsers definida por el superadmin excluye
SECRETARIA (regla existente, coherente con usersCount
en InstitutionsService). No era un límite fiable:
- 5 altas individuales concurrentes con 1 cupo: 2 HTTP
  201, 3 HTTP 400. Se excedía el límite.
- Alta masiva no consultaba la cuota en absoluto: 3/3
  filas aceptadas, aunque sólo cabía una de las dos
  contables (una secretaria está exenta).
- Convertir una secretaria a docente con colegio lleno
  devolvía 200: la edición tampoco validaba capacidad.
- Alta individual contra lote concurrente: 3 nuevos
  registros contables para 1 cupo.

4/4 regresiones HTTP fallaron con la base. Unifiqué
`bulkCreate` en `create`: elimina duplicación de generación
de credencial, normalización, hash, roles y escritura;
mantiene respuesta por fila, éxito parcial y clave
temporal sólo cuando corresponde. Reutilizo bloqueo de
fila de Institution del ciclo 9, extraído a
`common/institution-lock.ts`, para serializar consumo de
cupos. Conteo y alta/escritura se hacen dentro de una
transacción Read Committed, con lock por colegio, no
global. Una edición que pasa de exenta a contable o
traslada usuario contable a otro colegio valida destino;
bloqueo de fila User antes de leer rol/tenant evita
editar sobre estado obsoleto. Edición de nombre/rol ya
contable en el mismo colegio no consume cupo. El
provisionamiento de secretarías conserva su exención.

El hash bcrypt se hace fuera del lock. Para evitar CPU
innecesaria al alcanzar cuota (lotes de hasta 200), se
añade precheck de lectura de límite y conteo relacional
antes del hash; el test unitario constata cero hashes
ni transacciones cuando ya está lleno. Un precheck
positivo jamás autoriza la escritura sin comprobación
atómica. Coste: una lectura adicional en altas exitosas
para permitir rechazo rápido y mantener locks breves.
En fixture local de 3 filas una solicitud bulk tardó
1097 ms antes (aceptaba 3 erróneamente), 1273 ms en la
primera solución y 783 ms con precheck (2 aceptadas,
1 rechazada); lote concurrente 1118/1111/632 ms.
Muestras únicas/no comparables por trabajo diferente;
no afirmar p95 ni mejora general. El mérito es integridad
y evitar bcrypt innecesario, no acelerar hash.
No se altera schema, niveles de permisos ni política
de facturación; una reducción administrativa por debajo
del uso existente no borra usuarios, sólo impide nuevas
altas contables. Escrituras externas/directas no cubiertas.

### Evidencia de verificación

- Instalación frozen lock; guard E2E y 47 migraciones
  desde cero en dos PostgreSQL 15.20 desechables,
  sin acceder a datos reales.
- Dirigidas finales: **6/6 HTTP** (16.036 s).
  Cinco solicitudes individuales compiten por un cupo,
  sólo una 201; alta masiva con exenta y error parcial;
  cambio de rol/traslado a lleno rechazado; dos cambios
  concurrentes disputan un cupo, sólo uno 200; alta
  fallida por duplicado no consume cupo y liberar uno
  permite alta; lote contra alta individual. Segundo
  colegio permanece aislado o cambia sólo por traslado
  autorizado explícito. No es prueba de dos instancias
  separadas, aunque el lock se aplica en PostgreSQL.
- Suite completa final: **152/152 integración, 10 suites**,
  177.985 s, exit 0. La primera solución también pasó
  la suite completa (152/152); se repitió desde cero
  después del precheck para verificar la versión exacta.
- **597/597 unitarias, 37 suites**, y 17/17 del spec
  histórico users.service ejecutado aparte; lint y
  build backend exit 0. No se modificó frontend.

### Siguiente trabajo

P0 superadmin: auditoría de suspensión/revocación;
`InstitutionsService.update` cambia activa y revoca en
pasos distintos. JwtStrategy sólo compara institución
si user.institutionId truthy (hipótesis de token obsoleto
al quedar null, probar comportamiento normal fuera de
bypass de test); revisar rotación concurrente de refresh
y sesiones anteriores tras reactivar. Mover cuentas con
vínculos académicos puede dejar relaciones del colegio
anterior: verificar y definir transición que no mezcle
datos, no permitir purga automática. Revisar validación
por fila del DTO en bulk y alcance de PATCH /users/me
(orden ruta/roles), no asumir vulnerabilidades sin pruebas.
P1 frontend: después de esta auditoría, enfocar los
listados Materiales Docente/Estudiante: 10 de 39 errores,
duplican inicialización URL/localStorage, persistencia,
reset/clamp página y vista. Reproducir precedencia de URL
vs almacenamiento y preservar filtro de grupo docente;
refactor compartido específico, con pruebas de navegación.
Fuentes técnicas para lock: PostgreSQL 15
[explicit locking](https://www.postgresql.org/docs/15/explicit-locking.html)
y [Read Committed](https://www.postgresql.org/docs/15/transaction-iso.html).

## Ciclo 11 — 29 dic 2026, 22:23 COT — P0 suspensión y sesiones

Base `ac076e3ad5beacee4cdc6f30343fde56bf7955d4`.
[CI #111](https://github.com/teka369/R.E.C-plus/actions/runs/52663208581):
597 unitarias, 152 integración, 2 Redis, 53 Playwright,
4 Nest E2E y guards/backend verdes. Lint frontend único
job rojo, 39 errores y 55 avisos.

### Reproducción

Con HTTP real sobre PostgreSQL 15.20 desechable:
1. Cuatro refresh concurrentes con el MISMO token:
   3 HTTP 201, 1 HTTP 401. Se creaban sucesores múltiples.
2. Trigger temporal de QA en AuthSession provocó un error
   de escritura durante suspensión. Respuesta de error,
   pero el colegio quedó inactivo (estado y revocación
   no atómicos).
3. Repetir suspensión de colegio ya inactivo con una
   sesión pendiente (simula suspensión anterior parcial):
   dejó 1 sesión activa. Tras reactivación podía renovarse.
4. Login/refresh simultáneos con suspensión: quedaron 2
   sesiones activas a pesar de la suspensión exitosa.
4/4 regresiones fallaron antes del cambio. No se usó
ningún colegio real ni token real.

### Corrección

La emisión de sesión (login y refresh) prepara hash y
firmas fuera de la transacción, luego bloquea la fila
del usuario y revalida rol, institución, email, hash
actual, cambio de contraseña y borrado lógico. Reutiliza
lock de colegio con modalidad **FOR SHARE** para permitir
emisiones de diferentes usuarios en paralelo mientras
excluye modificación de estado. El superadmin de
plataforma sin institución no espera por un colegio; un
SUPER_ADMIN indebidamente asociado a colegio inactivo no
puede iniciar sesión (antes login/refresh y JwtStrategy
eran inconsistentes; pruebas distinguen rol global).
Login preserva mustChangePassword de la cuenta real.

Refresh crea un sucesor y consume condicionalmente
la sesión anterior no revocada/no vencida en la misma
transacción. Si falla la condición, rollback elimina el
sucesor; no devolver tokens de sesiones huérfanas. No se
introduce grace period ni se devuelve el sucesor a
quien reusa el token. Evitar afirmar cumplimiento OAuth
completo: REC tiene autenticación propia; las referencias
[RFC 9700 §4.14](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14)
y [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
orientan uso único y revocación efectiva.

Suspender/inactivar ahora cambia estado y revoca sesiones
en una transacción, con lock exclusivo por colegio
compatible con la política de cuotas/períodos. Si falla
revocación, se revierte estado. Revocar aun si ya está
inactivo (idempotencia y reparación); updateMany filtra
por relación User.institutionId, no materializa IDs.
Antes: lectura colegio + conteo + update + lista IDs +
updateMany + conteo (6 operaciones Prisma). Ahora: lock,
update, updateMany, conteo (4, más control transaccional).
No es medición de latencia/throughput. Login/refresh
añaden dos lecturas acotadas para integridad; bcrypt
permanece fuera del lock. No migraciones ni infra.

### Verificación

Guard E2E, Prisma generate, 47 migrations exit 0.
4/4 regresiones iniciales pasaron tras corrección
(8.967 s). Trigger de fallo se retiró en finally.
Añadido quinto control: suspensión de A no revoca
sesiones de B ni administrador global. La suite completa
verificó también el lock compartido final: **157/157
integración, 10 suites, 233.542 s**, exit 0.
597/597 unitarias, 37 suites, backend lint/build exit 0.
18/18 del spec histórico de auth separado, actualizado
mock de ConfigService y contrato de transacciones.
Sin cambio frontend ni navegador este ciclo.

### Riesgos P0 antes de producción / siguiente paso

- **No confundir revocación de refresh con access JWT.**
  Los access tokens ya emitidos tienen vigencia propia;
  el guard de institución bloquea durante inactivación,
  pero reactivación antes de expiración puede hacer
  válido uno antiguo. Reproducir y diseñar invalidación
  de sesión/generación sin romper refresh ni multi-tab;
  JwtStrategy compara tenant sólo si actual truthy.
- La rotación de un solo uso expone una carrera existente
  en BFF: tanto `/api/auth/refresh` como GET
  `/api/auth/session` intentan refresh y borran cookies
  al fallar; Axios single-flight sólo dentro de un tab.
  Un loser concurrente podría borrar cookies nuevas del
  ganador. Priorizar ahora regresión real multi-tab,
  manejo de respuesta 401/502 y coordinación robusta
  sin permitir reuso del token ni caché de secretos en
  Redis; no declarar release-ready mientras siga.
- Logout en paralelo con rotación, WebSockets existentes,
  estado de sesión después de cambio de rol/tenant,
  familia de tokens y replay, auditoría, validación JWT
  en producción vs bypass test, siguen pendientes.
- Riesgo de herramientas: integration setup actual usa
  DATABASE_URL_TEST o DATABASE_URL sin el guard E2E
  antes de TRUNCATE. Nuestra ejecución sí validó ambas
  URLs loopback y flag. Endurecer guard para integración
  y CI recedu_test antes de futuras migraciones/tests.
- Tras cerrar estos P0, atacar Materiales (10 lint)
  y usuarios paginados, además de prioridades de UI,
  investigación funcional, logo y 3D. NO-GO; PR borrador.

## Ciclo 12 — 29 dic 2026, 23:23 COT — P0 renovación en navegador/BFF

Base `be333fafe0a8eacfa452b85396d348d1f3af6ff0`.
[CI #112](https://github.com/teka369/R.E.C-plus/actions/runs/52672064838)
confirmó 157 integración, 597 unitarias, 2 Redis,
53 Playwright, 4 Nest E2E, guards/backend/builds verdes.
Sólo lint frontend rojo: mismos 39 errores/55 avisos.

### Reproducción real

Chromium, Next BFF, Nest y PostgreSQL 15.20 local
con fixture oficial y guard E2E (47 migrations, seed):
3/3 regresiones fallaron antes del cambio.
- Dos POST de refresh con las mismas cookies: 200/401
  (backend ya garantiza uso único), pero la respuesta 401
  ordenaba borrar cuatro cookies y podía destruir la
  sesión ganadora, según el orden de llegada.
- GET /api/auth/session?socket=1 sin access cookie
  consumía refresh, devolvía ok:true y modificaba cookies.
- Dos pestañas con la misma sesión y access cookie
  ausente, al montar AuthProvider, perdieron sesión:
  consulta no volvió a ok en 20s. Se observó el efecto
  completo en navegador, no sólo un mock.

### Corrección y diseño

- GET session ahora es consulta no mutante (no-store);
  responde si requiere renovación y si hay refresh cookie.
  Sólo POST /refresh rota. Elimina toda la segunda
  implementación server-side de renovación; AuthContext,
  SocketContext y Axios comparten `lib/client-session.ts`.
- Web Locks por origen (HTTPS/loopback), exclusión para
  mutaciones de login, refresh y logout local, y
  single-flight dentro de cada tab. Se reconsulta el estado
  después de adquirir el lock: si otra pestaña renovó, se
  usa cookie actual, no se emite otro refresh.
  [W3C Web Locks](https://www.w3.org/TR/web-locks/)
  permite coordinar pestañas de un mismo origen y libera el
  lock al terminar. No dependencia nueva. Fallback sin
  Web Locks: cola por tab, verificación acotada de si otra
  ganó y sin borrar cookies en un error. No afirmar
  exclusión cross-tab absoluta en navegadores sin soporte.
- Cookie httpOnly de revisión aleatoria (familia de login
  + versión de rotación), NO es credencial ni se deriva de
  tokens. Sirve sólo para detectar cambio de sesión;
  ningún secreto en localStorage, BroadcastChannel o Redis,
  ni caché server-side de tokens ganadores. No se devuelve
  un sucesor de refresh a solicitudes perdedoras. El
  backend conserva su garantía de consumo único.
- `session-cookies.ts` centraliza escritura y limpieza,
  conserva SameSite y Secure. Login sin refresh elimina
  refresh anterior para no heredar otra cuenta.
- Error de renovación NO envía Set-Cookie que limpie la
  sesión, ni en 401, ni 429, ni 502. 429 conserva
  Retry-After, error temporal no manda al login. Rechazo
  definitivo permite volver a autenticarse mediante
  `?reauth=1` sin borrar cookies que otra pestaña pudo
  renovar. El proxy sólo permite mostrar el formulario
  público, no autoriza el acceso a datos. Login explícito
  reemplaza cookies. Límite de espera de peticiones y lock;
  abort controller compatible con navegador sin
  AbortSignal.timeout.
- La sesión de aplicación puede incluir un access token
  aún vigente cuando API 401 indica cambio de permisos;
  Axios exige refresh en ese caso si la revisión no cambió,
  reintenta solicitud original una sola vez y no reintenta
  si detecta cambio de familia de login.

Medición: escenario de 2 pestañas, versión final
**1 POST de renovación** (antes dos GET intentaban
renovar con efecto destructivo). No prometer latencia
p95; inspección adicional en 401/expiración y ahorro
de duplicación de rotaciones/fallos. GET normal no llama
al backend para renovar. Código de errores/BFF centralizado.

### Verificación

Tres pruebas iniciales corregidas, 3/3 (21.4 s).
11/11 matriz de rutas/roles local (55.5 s).
Suite dirigida ampliada 7/7 (34.5 s), con pruebas
adicionales de red 502 simulada (sin logout), rechazo
401 simulado (formulario permite volver a ingresar),
navegador Web Locks deshabilitado (conserva sesión),
login sin refresh no hereda anterior.
Casos principales con Nest y base real; 502/401 de
interceptor son simulaciones explícitas de red, no afirmar
que hubo outage real. No se accedió a datos reales.
TypeScript y build final del frontend exit 0; lint de
archivos tocados exit 0 sin avisos. Lint completo conserva
39 errores / 55 avisos previos, sin ocultar reglas. No se
modificó backend ni se afirma repetir sus suites este ciclo.
Chromium local alternativo y vídeo off únicamente para
QA local; configuración CI intacta.
Suite Playwright completa versión final: **60/60**
(incluye 7 nuevas, 3.1 min), exit 0. Se confirma el
aviso preexistente de hidratación por botón anidado en
StudentSubjectCard/InfoTooltip, aún pendiente (P0 UI).

### Siguiente P0

Reproducir access JWT anterior válido tras reactivación y
tenant actual null vs JWT antiguo; evaluar generación de
autorización por institución con migración aditiva
y compatibilidad de tokens preexistentes, reclamos
validados en JWT HTTP y WebSocket. No usar updatedAt
para revocar al editar nombre/cupo, no depender de Redis
ni UI. Revisar estrategia de revocación de usuario,
logout backend y socket, expiración y refresh malformado
(actual verifyAsync puede producir 500, reproducir);
backend revocación en logout todavía no es llamada por
DELETE de cookies. Guard integration antes de TRUNCATE
sigue P0. Cambio de login de otra pestaña entre envío de
mutación y retry requiere auditoría adicional; revisión
sólo mitiga cambio observado, no es barrera de seguridad.
Probar más navegadores/dispositivos reales más adelante.
Después, Materiales con duplicación/lint y UI funcional.
Sin merge ni deploy. NO-GO.

## 2026-12-30 00:23 COT — Ciclo 13, P0 revocación HTTP por institución

Base: 40f0ce015da497471702de615bf642d7d9bd059d; main
3319d7bdb79add0dcc304a3772beaa035d2151fa intacta. CI #113
del ciclo previo: guards, backend lint, unitarias, integración y
E2E exitosos (60 Playwright, 4 Nest E2E); lint frontend sigue
pendiente, no es release verde.

### Evidencia y decisión

Tres regresiones HTTP nuevas, ejecutadas con PostgreSQL 15
desechable y JWT real; en GET /users/me se activa explícitamente
la rama de validación de JWT usada fuera de NODE_ENV=test.
Antes: 3/3 fallaban: token anterior de colegio suspendido y
reactivado devolvía 200, JWT legacy sin versión también 200;
usuario desvinculado (institutionId null) llegaba al servicio
y devolvía 400 en lugar de rechazo de identidad 401. No afirmar
que ese último caso permitió leer datos. Después: 3/3 verdes.
Verificación adicional: cookies y Bearer, edición nombre/cupo sin
revocación, otra institución y administrador global no afectados,
nuevo login después de reactivación válido.

- `Institution.authVersion` entero monotónico, inicialmente 0.
  Suspender incrementa la versión en la misma transacción que
  cambia activa y revoca refresh, por el lock institucional
  existente; reactivar no reinicia el contador. Repetir suspensión
  también lo aumenta (reparación segura). No depender de
  updatedAt, caché, Redis ni del reloj/segundo de emisión.
- Auth firma versión del snapshot y comprueba de nuevo bajo lock
  compartido, incluso si suspendieron y reactivaron mientras se
  calculaba el hash. La versión no cambia el contrato de user.
- Guard global y Passport comparten comparación estricta;
  agregan una columna al lookup existente, sin nuevo round trip.
  Passport compara tenant incluso null. SUPER_ADMIN global
  conserva acceso a administración; si tiene colegio asociado,
  está sujeto a estado/versión de ese colegio.
- Compatibility: claim ausente se acepta sólo con versión 0;
  no coerce strings/null. Tokens legacy de colegios que estaban
  activos al migrar se conservan hasta expirar o suspender. No
  hay historial suficiente para detectar una suspensión/reactivación
  anterior a la migración de un colegio actualmente activo.
- Migración aditiva, 47→48; comprobada en PostgreSQL local desde
  esquema previo poblado: escuela activa conservó datos/estado,
  versión 0; escuela inactiva conservó datos/estado, versión 1;
  migraciones desde cero también exitosas (48). Guard E2E con
  ambas URLs locales y flag antes de migrar. No tocar producción.
  No revertir el esquema mientras el código nuevo use la columna.
  En caso de fallo, preferir corrección hacia adelante; volver al
  backend antiguo elimina la barrera de versión, requiere plan de
  revocación/expiración de JWT antes de restaurar servicio.
  Para instalaciones múltiples, aplicar migración primero y
  evitar backend antiguo sirviendo tráfico durante la transición.
- Sin medida de p95 ni claim de revocación absoluta: sockets
  abiertos o nuevas conexiones por gateways todavía sólo verifican
  firma y no authVersion; peticiones HTTP ya autorizadas en curso
  no se cancelan retroactivamente. Test bypass de Passport para
  fixtures históricos sigue pendiente de eliminar con ajuste
  de fixtures, no se ha ampliado.

### Investigación funcional diaria 30 dic — Secretaría y plataforma

Fuentes primarias consultadas:
- Colegio Parroquial Juan Pablo II:
  https://coljuanpabloii.edu.co/secretaria-academica/
  — funciones de registros reglamentarios, matrícula, notas,
  recuperaciones, asistencia, listas, certificados, reportes.
- Colegio del Santo Ángel Bogotá:
  https://www.colegiodelsantoangel.edu.co/secretaria-academica/
  — trámites de matrícula, constancias, certificados y SIMAT;
  proceso particular del colegio, no regla universal de pagos.
- Ministerio de Educación, SIMAT:
  https://www.modernizacionsecretarias.gov.co/index.php/componentes/procesos/22-sistemas-de-informacion/69-matriculas?tmpl=component
  — registro, actualización, traslado e informes para matrícula
  oficial; REC no debe presentarse como sustituto ni afirmar
  integración oficial sin verificar autorización/interfaz.
- Ley 115 de 1994, art. 95:
  https://www.mineducacion.gov.co/1621/articles-85906_archivo_pdf.pdf
  — matrícula formaliza vínculo; pueden establecerse renovaciones.

Contraste real: rutas Secretaría estudiantes, docentes, masivo,
promociones, académico y recuperaciones; registro masivo descarga
errores CSV/XLSX, académico cierra matrícula anterior y crea nueva
en promoción. No hay controlador de certificados ni ruta dedicada
de Secretaría encontrada, `/vs/q10` ya comunica que boletines y
certificados no están activos. No inventar certificación ni
prometer SIMAT. **P1 alta**: conservar y corregir inscripción,
promoción/historial y listas; evaluar exportaciones autorizadas
con campos mínimos, y un flujo de solicitud/expedición de
constancias y certificados auditados, con identidad/rol y reglas
configurables de institución, sin acceso a datos de menores desde
plataforma. Antes de implementarlo, comprobar datos faltantes,
validación documental, firma/aprobación institucional y volumen;
no asumir pago obligatorio. Priorizar flujo de secretaría y
reportes operativos sobre ligas/adorno por evidencia de uso.
No agregar funcionalidad de certificados hasta diseñar el flujo,
validar datos y probar trazabilidad. Mantener superadmin para
estado, cupos, soporte y salud de colegio, no gestión académica.

### Verificación y próximos riesgos

- 599/599 unitarias (37 suites, 11.9 s; +2: carrera de
  snapshot de login y epoch de guard). Spec histórico auth 18/18.
- 160/160 integración real (10 suites, 317.9 s; +3 regresiones).
  Preparación local con `E2E_DATABASE=1` y guardia de ambas URLs;
  test HTTP real con validación de Passport fuera del bypass.
- Lint backend sin errores/avisos (0), build Nest/Prisma exit 0
  después de retirar configuración temporal usada sólo para
  reproducir migración anterior; ningún cambio de config de build.
- 60/60 Playwright locales, fixture oficial sobre base recién
  migrada, Chromium alternativo y vídeo off sólo local, 3.2 min.
  Permanece aviso de hidratación botón dentro de botón en
  StudentSubjectCard/InfoTooltip. CI frontend previo 39 errores,
  55 avisos, sin alterar lint. Sin merge/despliegue. NO-GO.

Siguiente P0: reproducir sockets /app y /recovery con JWT antiguo,
conexión ya abierta tras suspensión/reactivación, exp/role/tenant
y emisiones entrantes/salientes. Validar identidad con fuente
PostgreSQL y diseñar revocación multiinstancia sin depender de
Redis caído ni polling costoso; medir y distinguir protección
handshake vs sesiones abiertas. También guard antes de TRUNCATE
integración y logout BFF/backend, refresh malformado; intercalar
refactor frontend Materiales y aviso de botón anidado.

## 2026-12-30 01:23 COT — Ciclo 14, P0 autorización WebSocket y resiliencia Redis

Base 0f734373511ce4bc40585eebfd828532993fbcc4; main
3319d7bdb79add0dcc304a3772beaa035d2151fa. CI #114 confirmado:
599 unitarias, 160 integración, 2 Redis, 4 Nest E2E y 60
Playwright verdes; guards y lint backend verdes. Único job rojo
lint frontend, 39 errores/55 avisos heredados.

### Reproducción y decisión

Los gateways /app y /recovery verificaban firma solamente al
conectar; no issuer/audience, ni DB/epoch ni expiración en mensajes
posteriores. Prueba de transporte real con Nest, PostgreSQL local,
socket.io-client 4.8.4 (misma resolución ya existente en frontend,
sólo nuevo devDependency backend; instalación frozen-lockfile y
política de supply-chain verdes). **5/5 fallaban antes**:
- JWT de colegio suspendido/reactivado aceptado en ambos namespaces.
- JWT firmado con issuer incorrecto aceptado.
- Usuario ya conectado recibió notificaciones privadas e
  institucionales después de suspensión/reactivación.
- Dos mensajes de recuperación de sesiones revocadas persistieron
  realmente en la base (2 en vez de 0).
- Una notificación llegó a socket con JWT expirado.

No es sólo problema de conexión: bloquear handshake sin revisar
entradas y salidas dejaría sesiones existentes con datos o permisos
obsoletos. Tampoco es suficiente desconectar rooms por Redis al
suspender: Redis puede fallar y un nodo perder el aviso.

### Implementación

- AccessIdentityService compartido por Passport HTTP y sockets:
  identidad, rol, institución (incluido null), borrado lógico,
  activa, epoch y expiración cuando aplica. No cache de permisos
  ni dependencia de Redis al decidir acceso. Passport conserva
  bypass histórico sólo para fixtures NODE_ENV=test (pendiente),
  pero dependencia obligatoria y middleware socket siempre
  valida DB, incluso en test. JWT HS256, issuer/audience y exp.
- Middleware de namespace **antes** de aceptar conexión en
  /app y /recovery. Verifica Origin permitido cuando está presente:
  CORS HTTP no protege upgrades WebSocket. Cada packet entrante
  vuelve a consultar DB. Solicitud recovery del namespace legacy
  se autoriza también antes de aceptar. Rechazos desconectan
  sólo namespace, no otros canales del mismo transporte.
- Todas emisiones de notificaciones user/tenant y mensajes
  recovery pasan por entrega autorizada; reemplaza broadcast
  directo y elimina método emitToRecovery sin consumidores.
  Revalida destinatarios locales por lotes de hasta 500 IDs
  únicos (varias pestañas del mismo usuario comparten consulta),
  sin consulta si room vacío. En recuperación revalida además
  estudiante/docente vigente o Secretaría de la institución;
  sale del room un participante reasignado. Sin polling de sockets,
  sin fetchSockets RPC cross-node, sin N consultas por destinatario.
- Redis serverSideEmit distribuye una orden de entrega a otros
  servidores; cada uno consulta PostgreSQL y emite localmente.
  Local también funciona si el publicador Redis no está listo.
  No se emite broadcast inseguro si DB o Redis falla; entregas
  son best-effort (notificaciones persistidas siguen consultables).
  No almacenar token crudo en socket.data. Consultas batch añaden
  lectura de identidad para emisiones: medir fanout real antes de
  optimizar, no afirmar reducción de latencia p95 sin benchmark.
- En prueba Redis real (dos nodos) se detectó además rechazo de
  promesa no manejado al cortar publicador (ioredis publish con
  adaptador que no espera la promesa). Fachada de publicación
  explícita evita cola offline/reenvío de eventos, degrada a
  notificación local validada, captura fallo entre ready/publish.
  Suscriptor mantiene conexión y resuscripción. Adapter registra
  clientes y cierra al terminar. No tocar Redis de producción.
- Frontend toma cookie vigente en cada handshake/reconexión,
  JWT ya no viaja en query URL; conserva compatibilidad de
  recepción query legacy temporal (revisar clientes móviles
  antes de retirarla). Reutiliza coordinación de refresh con
  revisión de familia/usuario, un intento al rechazo auth,
  sin bucle ni reintento con otro login. Server disconnect
  requiere reconectar manualmente con credencial actual.
  Recuperaciones vuelve a unirse al room cuando reconecta;
  no permite enviar mensajes optimistas desconectado.
- Fuentes técnicas oficiales, contrastadas con implementación:
  https://socket.io/docs/v4/middlewares
  https://socket.io/docs/v4/server-socket-instance
  https://socket.io/docs/v4/redis-adapter/
  https://socket.io/docs/v4/client-socket-instance
  Redis es transporte, no fuente de autoridad. No publicar secretos
  ni asumir Redis confiable sin ACL/red privada en preparación deploy.

Límite explícito: socket ocioso puede quedar abierto tras suspensión
hasta próximo packet/emisión; en ese punto pierde acceso y se
desconecta. No afirmar desconexión instantánea ni cancelación de
una operación que ya pasó autorización antes de una suspensión
concurrente. No realtime garantizado durante caída de Redis:
recuperar datos persistidos por API y revisar sincronización de
mensajes tras desconexión. Probar redis restart completo y carga
multinodo mayor más adelante; evitar versiones antiguas sirviendo
tráfico durante transición del protocolo interno. No migración DB.

### Verificación

- Base: 5 fallos reproducidos en transporte real, 16.1 s.
  Primera corrección 5/5, 13.4 s. Ampliada a 8 casos con
  Origin, reasignación de docente y distribución Redis.
- Suite final: **168/168 integración (11 suites, 339.8 s)**,
  PostgreSQL 15.20 y Redis 7.4.7 locales, guardia E2E aplicada
  a ambas URLs antes de migrar; SOCKET_REDIS_TEST=1 activa
  prueba dos nodos. Prueba cluster evidencia: mismo evento
  entregado a ambos nodos una vez, no a otro colegio; tokens
  antiguos no reciben en ninguno y se desconectan; tras pérdida
  del publicador sólo entrega local autorizada. No afirmar
  prueba de caída/reinicio completo del servidor ni throughput
  de producción. Redis contador existente 2/2 real, 4.65 s.
- 602/602 unitarias (38 suites, 18.6 s; +3 prueban
  invalidación, deduplicación tabs y 501 usuarios en 2 lotes),
  lint backend código 0, build backend exit 0. 4/4 Nest E2E.
- TypeScript frontend y ESLint en 4 archivos tocados exit 0.
- Browser E2E nueva prueba (1/1, 50 s) verificó mediante
  frames reales Socket.IO y notificación API real que un JWT
  expirado desconecta, renueva y reconecta, sin token en URL
  ni pérdida de sesión. Suite completa **61/61** (3.5 min,
  Redis y PostgreSQL reales locales, fixture oficial).
  Chromium alternativo/video off sólo QA local; CI conserva
  Chromium oficial y ahora apunta sockets al backend loopback.
  Permanece aviso de hidratación por botón anidado.
- Build Next.js final exit 0; lint frontend completo (retirada
  config temporal QA) conserva 39 errores/55 avisos, no se ocultó
  ninguna regla. No se ha hecho merge ni despliegue. NO-GO.

### Siguiente P0
Guardia integración antes de TRUNCATE/migrate: exigir bandera
explícita, loopback y nombre descartable recedu_test/recedu_e2e
para TEST, runtime y direct idénticos, proteger igualmente CI,
verificar contra URLs remotas/diferentes sin ejecutar borrados.
Después resolver logout BFF→backend y refresh malformado,
auditar límites WS por conexión/usuario, origin/token query
legacy, flood de packets (middleware previo a handlers), cierre
y reinicio completo Redis; comprobar historial de notificaciones
y sincronización tras desconexión. Intercalar frontend P0
(Materiales, StudentSubjectCard/InfoTooltip y lint restantes).

## 2026-12-30 02:23 COT — Ciclo 15, P0 seguridad de entornos de prueba

Base 5d203baee8ce7099942ab1a03bb95bb6bc0db87d; main
3319d7bdb79add0dcc304a3772beaa035d2151fa. CI #115 del ciclo
anterior: guards, lint backend, unitarias, integración (incluido
Redis multinodo), E2E verdes; lint frontend pendiente.

### Evidencia

- Integración sólo exigía una URL; `DATABASE_URL_TEST` podía ser
  distinta de la URL runtime o direct, sin bandera. El setup
  ejecutaba TRUNCATE CASCADE al inicio, antes de cada caso y al
  final. Comando `test:integration:migrate` y CI invocaban Prisma
  directamente, sin validar el destino. Además 10 suites
  repetían el mismo TRUNCATE antes de cada test.
- Reproducción **sin conectarse**: guard E2E anterior aprobó
  `?host=invalid.example`, `?port=6543`, `?options=...`,
  `/extra`, `#fragment` y otras variantes. Construir pg.Client
  (sin connect) confirmó host real invalid.example y puerto
  6543 en vez de los de la URL visible; /extra cambió nombre
  real de DB. PGPORT ambiental también suplantó puerto
  implícito 5432 (construct-only: 6543). No se contactó ningún
  destino inventado. Documentación primaria de parser:
  https://github.com/brianc/node-postgres/blob/master/packages/pg-connection-string/README.md
- Redis anterior sólo verificaba host/protocolo. Construcción de
  ioredis con lazyConnect (status wait, sin conexión) confirmó
  query port=6380 con puerto omitido y path=/tmp/... de socket
  Unix en una URL aparentemente local. Bloquear también éstos.
- Documento rollback anterior sugería comandos inexistentes
  migrate down/reset --to y trataba resolve como reversión
  física. CLI 7.10.1 migrate --help confirma comandos válidos.
  Revisado con fuentes de Prisma v7 (no API nueva v8):
  https://www.prisma.io/docs/cli/v7/migrate/resolve
  https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/patching-and-hotfixing
  https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/development-and-production

### Implementación

1. Guard compartido para integración/E2E, sin dependencias nuevas.
   E2E_DATABASE=1 explícito; integración exige DATABASE_URL,
   DATABASE_DIRECT_URL y DATABASE_URL_TEST, todos mismo host,
   puerto y nombre de base descartable recedu_test/recedu_e2e
   (sufijo opcional), public; E2E conserva restricción recedu_e2e.
   Solo TCP loopback localhost/127.0.0.1/::1, usuario explícito,
   parámetros exclusivamente schema=public una vez o ninguno.
   Rechazo de rutas alteradas, fragmentos, PGHOST/PGPORT/
   PGDATABASE/PGHOSTADDR/PGSERVICE/PGOPTIONS y equivalentes,
   sin imprimir credenciales. No se relaja ninguna condición
   anterior. Si Redis configurado, redis:// loopback y sin
   parámetros/fragmentos; reutilización también en pruebas
   Redis y Socket.IO.
2. SetupFiles de Jest valida antes de importar suites; helper
   Prisma verifica antes de construir cliente; antes de cada
   TRUNCATE consulta PostgreSQL real en **misma transacción/
   conexión** (current_database, current_schema, inet_server_addr,
   inet_server_port) y aborta si no coincide. SQL TRUNCATE fijo,
   con tablas calificadas public, sin executeRawUnsafe.
   Solo 1 cleanup global por caso; se retiraron los duplicados
   de 10 suites sin quitar pruebas. Cálculo estructural: antes
   168 + 160 + 2*11 = 350 TRUNCATE; después 169 + 2*12 = 193
   (-157 / 44.9%, incluyendo 1 nueva prueba); consultas de
   verificación se añaden por seguridad. No inferir p95 ni
   velocidad producción de tiempos de CI distintos.
3. Migraciones de integración ahora command guardado
   test:integration:migrate en CI y README, valida las tres URLs
   y conexión real de cada credencial/destino distinto antes
   de Prisma. E2E guard CLI también prueba identidad real
   antes de migrar. Seed E2E ya no importa helper de mantenimiento
   que carga dotenv; revisa destino antes de crear/borrar.
   Nest E2E verifica antes de inicializar y limpiar, no ejecuta
   cleanup si setup no autorizó, cierra aplicación en finally.
   Las pruebas ignoran .env local (Nest NODE_ENV=test o flag,
   Prisma CLI flag), no heredan Redis/mail/PG del desarrollador.
   Comportamiento dotenv normal se conserva sin flag.
4. Guías pruebas y rollback corregidas para Prisma 7. No comandos
   destructivos en producción, no prometer rollback SQL mediante
   cambios de historial; restauración en copia, corrección hacia
   adelante y aprobación antes de acciones reales. No se ejecutó
   backup, reset ni despliegue real.

Límite: no autoriza túneles, forwards o proxies a una base remota
aunque su dirección local y nombre parezcan coincidir. Nombre
descartable y bandera no sustituyen aislamiento de infraestructura.
El guard es defensa ante configuración incorrecta y cliente
desalineado, no prueba criptográfica de ubicación física de una
base maliciosamente disfrazada. Pg/Prisma CLI reciben URLs revisadas;
los comandos administrativos generales fuera de flujo test aún
requieren autorización y proceso seguro.

### Verificación
- Primera corrección: 43/43 pruebas guard focalizadas, 634/634
  unitarias entonces; CLI adversarial real: migración con host
  override exit 1 antes de Prisma, Jest con TEST puerto distinto
  exit 1 (0 tests ejecutados, setupFiles), E2E direct port
  override exit 1. No conexiones a destinos inválidos. Test
  sentinel PostgreSQL demuestra que un cliente ya construido
  conserva su fila sintética pese a cambiar las tres URLs
  a destino distinto; versión final comprueba puerto y base.
- Añadimos variantes ambientales y Redis; versión final
  **643/643 unitarias (39 suites, 13.6 s, +41)**, lint backend
  0, build Nest exit 0. Prisma generate probado flag activo e
  inactivo. Sin nuevas dependencias ni migración de esquema.
- Primera integración completa 169/169 (241.0 s). Suite final
  169/169 (12 suites, 258.9 s), 2/2 Redis (1.42 s).
  PostgreSQL 15.20/Redis 7.4.7 locales, CI equivalente:
  migraciones 48 aplicadas por wrapper protegido. Se ejecutó
  con .env sintético que intentaba inyectar PGOPTIONS,
  PGPORT, PGDATABASE y Redis distinto; CLI y Nest ignoraron
  esos valores y no se consultó una base equivocada.
- E2E final: identidad real verificada antes de migrar, 48
  migraciones, 4/4 Nest E2E (8.68 s), seed dos veces (incluye
  reemplazo de institución sintética), **61/61 Playwright
  (3.2 min)** con Redis y PostgreSQL locales. Se retiraron
  .env sintético y config temporal, sin subir reportes generados.
  Permanece warning botón anidado; CI #115 confirma 39 errores
  y 55 avisos de lint frontend, no tocados. NO-GO.

### Siguiente P0 frontend (intercalar seguridad y UX funcional)

Corregir warning comprobado de hidratación y accesibilidad:
`app/(dashboard)/estudiante/gestion-academica/page.tsx`,
StudentSubjectCard (botón expandir contiene botón InfoTooltip)
y copia idéntica InfoTooltip en `docente/gestion-academica/page.tsx`.
Reproducir interfaz real en fixture, teclado y móvil; separar
controles nativos sin anidar botones, compartir componente
accesible (focus, hover, click, Escape, texto asociado y tamaño
táctil), asegurar tooltip no recortado por overflow-hidden y
que no despliegue la tarjeta al consultar ayuda. Validar
aria-expanded/aria-controls, interacción teclado, 320/390/1440,
sin regresiones de filtro de corte, nota/simulador.
Luego Materiales (duplicación/lint y precedencia filtros); P0
logout BFF/backend, refresh malformado y límites WS siguen
pendientes. Investigación colegios 30 dic ya registrada ciclo 13.

## 2026-12-30 03:23 COT — Ciclo 16, corrección del guard en CI y UI académica

Base 1d35ea82556c5c66d19dd48adb0071c2a9a4e3d1. CI #116
guardias secretos, backend lint y unitarias aprobados, pero
**integración y E2E abortaron en preflight**. No ocultar el
fallo: logs de GitHub confirman servicios Docker postgres:15
en red github_network_* y puerto 5432 publicado; el guard
local esperaba que inet_server_addr() fuese loopback, mientras
el servidor dentro del contenedor recibe por su interfaz bridge.
Diagnóstico inferido de esa topología, falta confirmación CI de
la corrección. No hubo TRUNCATE ni migración antes del rechazo.

Solución limitada al job de GitHub: pasos obtienen el identificador
exacto de job.services.postgres.id (fuente oficial:
https://docs.github.com/en/actions/reference/workflows-and-actions/contexts),
el guard consulta solo metadatos relevantes con docker inspect
del daemon UNIX local, exige postgres:15, ejecución activa, un
solo github_network_* con alias postgres, IP privada y puerto
publicado 5432. Solo en CI=true/GITHUB_ACTIONS=true/flag=1,
ID hexadecimal validado; acepta solo **esa IP exacta** como
dirección real del servidor, no cualquier IP privada ni túnel.
Las URLs siguen siendo loopback; base, puerto, esquema y
correspondencia de URLs se verifican igual. Local sin ID conserva
bloqueo de bridge. Cache de metadata solo por ID dentro del
proceso, nunca de comprobación PostgreSQL real. Error de
conexión distinguido de identidad incorrecta.
8 unitarias nuevas, guard suite 60/60, lint backend exit 0.
Simulación de metadata Docker y dirección esperada; no se afirma
Docker real en cloud local ni CI verde antes del siguiente run.

Confirmación posterior **CI #117 / 0c4cd46**: preflight de
ambos jobs pasó contra PostgreSQL Docker real, migraciones
correctas; 651/651 unitarias, 169/169 integración, 2/2 Redis,
4/4 Nest y 61/61 Playwright; guards y lint backend verdes.
Solo frontend lint sigue rojo. Se corrigió el bloqueo del
ciclo anterior sin quitar ni relajar guardia local.

### P0 UI funcional académica — evidencia y cambios

- Prueba real anterior (fixture PostgreSQL, browser, 3 auth
  setup + 2 report): 4 aprobadas, **1 nueva falla**; detectó
  nestedButtons=1 y mensaje React de hidratación/HTML inválido
  en StudentSubjectCard. También existía rama equivalente
  en SubjectEditor docente al mostrar «Solo lectura» (bajo
  filtro actual de asignaciones esa rama no se reproduce con
  fixture, no afirmar prueba real de ella).
- Se eliminan botones anidados: encabezado con dos controles
  nativos independientes, disclosure con aria-labelledby,
  aria-describedby, aria-expanded y aria-controls apuntando
  panel real; contenido explicativo activable sin expandir
  ni cerrar materias. Conserva nota, corte, ausencias, ajuste
  de docente y simulador/edición; separa cobertura en acción
  con porcentaje y materia explícitos. Móvil apila controles
  para no comprimir título (320/390), desktop usa fila.
- Se comparte InfoTooltip entre docente y estudiante (antes
  copia idéntica), portal al body evita recorte overflow-hidden;
  posición acotada al viewport, mueve arriba si falta espacio,
  texto asociado por aria-describedby desde foco, target mínimo
  32px, hover/focus, touch, Escape, click fuera, tooltip hoverable,
  listeners scroll/resize/document solo mientras está abierto,
  cleanup de timer/RAF al cerrar. Sin librería nueva.
  Criterios consultados: https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus
  https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/
- Inspección visual inicial 320/390 mostró que la barra sticky
  de tutorial, aunque permite scroll, cubría el control
  enfocado. Se añade scroll al centro **solo si el control
  enfocado queda oculto**, sin animación; se prueba hit-test
  real (elementFromPoint), no solo presencia DOM. Capturas
  posteriores de 320/390 confirman control/ayuda visibles.
  La barra guía todavía ocupa mucho viewport, siguiente
  mejora independiente P1 (compactar/collapse y scroll-padding
  ajustado sin perder progreso ni activar tours intempestivos).
- Hallazgo adicional reproducido en browser docente real:
  crear evaluación local «Borrador local QA», nota 4.25,
  cambiar período 2 y volver a todos perdía inputs sin guardar.
  El efecto setForm(initialValue) se disparaba porque fromRecord
  devuelve objeto nuevo por cada render del padre. Se quita
  efecto redundante; key existente de SubjectEditor ya incluye
  estudiante/materia/record.updatedAt, reinicia al cambiar
  identidad o versión persistida, no al cambiar filtro.
  Borrador se mantiene en memoria mientras editor montado;
  no se afirma autosave ni persistencia entre recargas.
- Se eliminan dos KPI sin consumidores (SummaryKpi/StatKpi),
  constante de tooltip sin uso, imports e iconos muertos.
  Memo de materias toma dependencia overviewSubjects usada
  realmente. No cambiar cálculo de notas ni reglas académicas.
  Lint tocado: antes 3 errores/9 avisos; después 1 error
  preexistente y 0 avisos. Pendiente effect groupOfferings
  (requiere auditar competencia, cambios grupo/período y
  respuestas asíncronas, no esconder regla).
- Primera corrección student: 9/9 (45.6 s, incluye setup);
  baseline docente cambio de período falló con evaluación
  desaparecida; corrección + teclado/touch/foco, reportes y
  docente: suite dirigida **13/13** (53.9 s), incluye escritura
  real y persistencia de nota, borrador, filtro y simulador.
  Se amplía final a cinco anchos y descripción accesible de
  nota; se corrige título estrecho visto en captura 390.

### Verificación final UI

- Full Playwright 70/70 (3.0 min), y repetición **70/70** con
  contraste final del disparador (text-rec-text-secondary):
  320/390/768/1024/1440, comprobación contraste computado
  >=4.5:1 en ayuda de cobertura (tema claro), captura visual,
  hit-test foco no oculto, ancho página sin overflow, tooltip
  dentro de viewport y contenido completo; hover, Escape,
  toque real, Enter/Space, panel aria-controls y descripción
  accesible de nota. 9 pruebas nuevas respecto 61.
  Cero logs del warning de botón anidado/hidratación en suite
  final. No afirmar certificación WCAG general ni todos los
  navegadores/temas. Fixture oficial, PostgreSQL y Redis reales
  desechables, Chromium alternativo local y vídeo off; CI
  conserva configuración oficial. Seed recreado entre suites.
- TypeScript final exit 0, Next build final exit 0. ESLint
  completo 37 errores/46 avisos (antes 39/55; -2/-9 sin
  deshabilitar reglas). 1 error restante en docente
  groupOfferings, otros módulos pendientes. CI #117 confirmó
  651 unitarias, 169 integración, 2 Redis, 4 Nest, 61 Playwright
  para commit de corrección Docker; este commit UI llevará
  CI propio, no confundir evidencia. NO-GO.

### Siguiente P0/P1 UX, tutorial y código reusable

En capturas reales 320/390px la barra sticky «Guía estudiante»
ocupa ~200px del viewport y cubría la tarjeta enfocada antes del
ajuste de scroll; 768/1024/1440 verificado. DocenteTourToolbar y
EstudianteTourToolbar son casi idénticos (diff solo rol,
módulos/provider/clase y título); ambos layouts repiten dock.
Priorizar barra compacta y expandible en móvil, accesible,
progreso y replay/voz visibles sin cubrir contenido, navegación
por módulos bajo demanda, respetar preferencias y tour
automático existente; medidas reales antes/después y teclado,
touch, reduced motion. No quitar acceso al tutorial ni
duplicar estado de recorrido. Después Materiales (lints y
precedencia filtros) y demás P0 logout/refresh, límites WS.

## 2026-12-30 04:23 COT — Ciclo 17, UX de guías interactivas

### Verificación del ciclo anterior

CI #118 (a9558b17, run 52714300801) completado: ambos guards de
secretos, lint/build backend, 651 unitarias, 169 integración,
2 Redis, 4 Nest y 70 Playwright aprobados. Único job rojo:
ESLint frontend (37 errores / 46 avisos), build frontend verde.
Sin merge ni despliegue; main permanece 3319d7bd.

### Guía compacta compartida para docente y estudiante

- Baseline reproducido con fixture oficial, PostgreSQL 15 + Redis 7
  desechables y Chromium real: a 320×760 el dock anterior mide
  237.5px en los dos roles, a 390×760 221px docente / 194px
  estudiante. La captura anterior muestra los chips y controles
  ocupando cerca de un tercio del viewport.
- Nuevo GuideToolbar genérico y wrappers tipados mínimos; se
  elimina la duplicación de los docks y las dos vistas casi
  idénticas. Progreso y botón Repetir siempre visibles, «Más»
  abre las secciones, voz, sección actual y sugerencia; «Menos»
  cierra. Links sin prefetch, estados completado/pendiente y
  activo legibles por lectores de pantalla, hit targets de 44px,
  aria-expanded/controls y Escape con retorno de foco. Se
  conservan providers, preferencias, reglas y rutas de los tours.
- ResizeObserver reserva el alto sticky real en scroll-padding
  inferior solo mientras se monta; focusin recupera el control
  académico realmente cubierto. Con altura <=480px (paisaje o
  viewport reducido) dock no sticky, de modo que no tapa contenido.
  Desactivar preferencia desmonta todo el dock, sin borde/espacio
  vacío; reactivar sigue disponible desde tarjeta del panel.
- Textos de preferencias, manual de lectura y pasos interactivos
  actualizados a Repetir/Más. Se elimina promesa incorrecta de
  disparar siempre el tour en cada primera visita: los providers
  usan un permiso de autolanzamiento inicial único, condicionado
  a la selección de formato al empezar, no a cada ruta.
- Resultado real final en ambos roles: dock compacto **69px**
  en 320/390/768/1024/1440 a 760 de altura. En 320 se liberan
  168.5px (70.9% menos alto); en 390 se liberan 152px docente
  (68.8%) y 125px estudiante (64.4%). Capturas claro y oscuro
  inspeccionadas. Indicador de Next dev visible solo en QA.
- Suite específica 4/4 (37.2s), después de corregir el selector
  de prueba que buscaba el nombre anterior de botón tras silenciar.
  Verifica contraste computado >=4.5:1 de textos del botón,
  desplegable, progreso, chips activo/pendiente y voz en claro y
  oscuro (no es certificación WCAG global), toque, teclado,
  cambio de sección, foco real con elementFromPoint tras colocar
  enlace académico debajo del dock, preferencia persistente,
  guía Driver.js real y landscape. TypeScript y ESLint de
  archivos tocados pasan. No se modifica la lógica de avance.

### Hallazgos adicionales para el backlog (sin cambios aún)

- P0 seguridad: AuthContext.logout llama clearSession bajo Web
  Lock, pero DELETE /api/auth/session solo borra cookies; no
  revoca refresh token en Nest. refresh/logout verifican JWT
  sin capturar verifyAsync, logout no comprueba type/sub/hash.
  Priorizar reproducción con API real + BFF y pruebas de sesión
  paralela/rota, revocación limitada a familia de sesión y
  respuesta controlada ante token expirado/malformado. No
  revocar sesiones ajenas ni usar credenciales reales.
- P1 tour: ambos providers programan boot por voiceschanged
  y timeout alternativo sin cancelación mutua, y el retry
  de selectores no está vinculado a la ruta vigente. Además
  onDestroyStarted marca módulo completo incluso al cerrar.
  Reproducir cancelación, navegación rápida y cierre temprano;
  corregir semántica de progreso y deduplicar ejecución sin
  romper los tres formatos.
- P1 identidad/3D (investigación inicial): BackgroundCarousel
  rota 14 fotos escritorio (2,414,776 bytes originales) o 10
  compactas (851,422 bytes), cada 5.2s incluso fuera de pantalla,
  asume escritorio desde SSR y cambia en hidratación. Nombres
  iStock y fotos de terceros sin ficha de licencias individual
  localizada en el código revisado; no afirmar infracción sin
  evidencia. Reemplazar por activos propios/atribución rastreable.
  Dos pares Lottie son byte a byte idénticos (696,068 bytes
  redundantes en disco: isometric-data-analysis.json / Isometric
  data analysis.json; businessman-rocket.json / login-character.json).
  Solo los primeros nombres tienen consumidores encontrados;
  verificar referencias externas antes de limpiar.
- Propuesta técnica: escena de entrada con manzana REC original
  y recorrido de la jornada escolar en capas/profundidad; una
  primera imagen estática responsive desde SSR y CTA/accesos
  inmediatos (nunca bloquear login con intro), animación
  progresiva controlada por scroll, no scroll-jacking. Probar
  CSS scroll-driven + transform/opacity primero, WebGL solo
  carga diferida si mejora la experiencia y pasa medición en
  dispositivos modestos. Fallback sin JS/WebGL, opción de
  reducir movimiento, nada de loops en dashboard operativo.
  Medir LCP/INP/CLS, bytes, JS, frames y CPU antes/después;
  presupuesto no empeorar baseline, verificar redes lentas
  y teclado/touch. Fuentes primarias consultadas:
  https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions
  https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html
  https://web.dev/articles/optimize-lcp
  https://web.dev/articles/animations-guide
  https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll-driven_animations
  Es una hipótesis de diseño, no una escena implementada todavía.

### Verificación y siguiente ciclo

Full Playwright **74/74** (4.5 min, fixture recién recreado,
config local Chromium alternativo, vídeo off; CI mantiene su
configuración). Suite Nest E2E **4/4** desde DB real desechable;
TypeScript y build Next exit 0. ESLint frontend global permanece
37 errores / 46 avisos previos, sin regresión; no desactivar reglas.
NO-GO hasta cerrar P0 y todos los checks. Priorizar siguiente
ciclo cierre de sesión seguro BFF + Nest y refresh malformado;
alternar luego corrección de motor de tutoriales, Materiales,
lint y diseño de marca/intro de alto impacto. Ninguna modificación
a main, producción, dependencias ni datos reales en este ciclo.

## 2026-12-30 05:23 COT — Ciclo 18, revocación de refresh y cierre de sesión

### CI anterior y reproducción

CI #119 (1a367f2, run 52722664813): 651 unitarias, 169 integración,
2 Redis, 4 Nest, 74 Playwright y demás checks aprobados, salvo
ESLint frontend (37 errores / 46 avisos previos). Build verde.
Baseline reproducido contra PostgreSQL real desechable y BFF:
- DELETE /api/auth/session borraba las cookies, pero POST
  /auth/refresh con el token anterior aún respondía 201.
- Una sesión rotada dos veces seguía renovable después de hacer
  logout con el refresh original (esperado 401, recibido 201).
- JWT malformado en Nest daba 500 en lugar de 401. La carrera
  logout/refresh original no falló en esa ejecución; el caso
  determinista de sucesor ya existente sí falló.

### Corrección P0

- Nest: validación común de refresh/logout; firma HS256, tipo
  refresh, sub entero positivo, JTI UUID v4, exp entero vigente,
  límite DTO de 4096. Error de JWT -> 401 antes de acceder a DB.
  DTO incorrecto -> 400; el BFF que envía el body construido
  por sí mismo traduce el 400 de refresh a sesión inválida (401).
- Revocación de cadena: verificar identidad y hash, bloquear
  fila User FOR NO KEY UPDATE (mismo orden que issueTokens),
  CTE recursiva con UNION por id/replacedById y userId en cada
  paso; un UPDATE parametrizado revoca todos los descendientes
  vivos. Si refresh gana primero, su sucesor queda incluido; si
  logout gana, compare-and-set de refresh falla. No invalida
  otro inicio de sesión del mismo usuario ni otro colegio; repetir
  cierre es idempotente. No nueva migración.
- Hash de refresh JWT: bcrypt limita entrada a 72 bytes, no
  cubría la totalidad de este token largo. El nuevo hash
  etiquetado sha256: se verifica en tiempo constante, conserva
  aleatoriedad del JTI, firma y validación estricta. Sesiones
  previamente emitidas con bcrypt siguen verificables y rotan
  al nuevo formato. Las contraseñas humanas mantienen bcrypt.
  Esto es allowlist de token exacto, no denylist basada en
  representación JWT. Referencias de diseño (no afirmar que
  REC implemente OAuth completo):
  https://github.com/dcodeIO/bcrypt.js
  https://www.rfc-editor.org/rfc/rfc9700.html (rotación/revocación)
  https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html
- Microbenchmark local Node 26, datos sintéticos, 20 muestras
  bcrypt coste 10 vs 1000 SHA-256: p50/p95 ms hash bcrypt
  101.31/107.45, verify bcrypt 104.70/107.66; hash digest
  0.00317/0.00762, verify digest 0.00455/0.02295. Se elimina
  trabajo CPU de bcrypt en refresh de formato nuevo; no se
  extrapola a latencia HTTP, tráfico real o porcentaje global.
- Compatibilidad: nuevo código lee ambos formatos, rollback
  directo al código antiguo no lee SHA-256 y requeriría
  reautenticación de sesiones creadas desde el cambio. Antes de
  producción, documentar despliegue sin versiones mezcladas o
  fase de lector dual; ningún deploy de este borrador.
- BFF DELETE transmite únicamente refresh HttpOnly a /auth/logout
  por URL interna y espera respuesta con timeout de 8s, no
  cachea. Revocación confirmada, sin token, inválido o no
  confirmada se distinguen. En falla aguas arriba (timeout,
  5xx/429) borra las 5 cookies y devuelve 502 localCleared=true,
  no dice que revocó servidor. Si no se obtuvo respuesta del
  BFF, el frontend muestra fallo y permite reintentar, no
  navega a un dashboard todavía autenticado.
- El cliente conserva revisión de login anterior (cabecera
  de POST session/GET de lectura), usa Web Lock y la envía al
  logout. El servidor compara prefijo estable de familia de
  browser; si otra cuenta inició sesión, 409 sin limpiar ni
  revocar cookies nuevas. No se trata la revisión como credencial.
  La UI retira estado y contenido protegido durante el cierre,
  distingue sesión cambiada, cierre local sin confirmación y
  fallo de conexión. Mensajes accesibles, retry real, destino
  por rol y navegación replace. Rutas públicas de auth no
  intentan refresh desde /logout.
- Límite explícito P0: la revocación actual invalida refresh/
  cadena, no un access JWT ya emitido hasta exp (habitualmente
  15min). Un refresh ganador no cooperativo podría dejar su
  respuesta Set-Cookie tardía aunque no pueda renovar. Priorizar
  siguiente ciclo vínculo de access JWT a familia de sesión
  estable, comprobación HTTP/Socket.IO eficiente y cierre
  de sesión viejo al cambiar cuenta; proteger pareja access/
  refresh del POST session. No invalidar todos los dispositivos
  indiscriminadamente. Evitar cache positiva sin invalidación
  fiable: en colegio suspendido/cuenta revocada la DB manda.

### Limpieza de tooling

Un informe Playwright con trazas tras el baseline rojo provocó
ESLint 3038 problemas (170 errores, 2868 avisos): escaneaba JS
generado del visor. Ignorar solo carpetas generadas
playwright-report, test-results y e2e/.auth, no código de
aplicación/pruebas. ESLint de nuevo 37/46, mismos problemas de
fuente existentes. Retirados del índice 3 artefactos regenerables
que ya estaban en gitignore: informe HTML (536060B), .last-run
(243B), tsbuildinfo (397908B), 934211 bytes del árbol actual.
Git histórico no reescrito. Los dos guards ahora bloquean
diagnósticos, storageState y caches forzados a Git; pruebas de
reglas y ambos guards locales pasan, CI sigue subiendo reportes
de fallos como artefacto temporal. next-env.d.ts conservado.

### Verificación final

- 658/658 unitarias CI-equivalentes (+7); 23/23 tests de src
  AuthService con la misma config Jest (suite separada).
- 20/20 integración Auth dirigida. Full 172/172 sin Redis y
  repetición full con PostgreSQL y Redis desechables reales:
  **173/173** (+4); 2/2 tests Redis, 4/4 Nest E2E.
- 14/14 Playwright dirigido (7 nuevos +7 renovación), después
  de corregir dos selectores de alert ambiguos por el anunciador
  de Next. Full **81/81** (5.1 min) con fixture recreado y
  Chromium alternativo local. Incluye cierre real, race con
  refresh, cuenta distinta, 401 para cookie inválida larga/corta,
  error de conexión y retry real, aviso de revocación no
  confirmada. CI conserva config oficial. Adicional: arrancado
  Next local contra upstream loopback sin servicio, DELETE real
  con cookie sintética: 502 + no-store + localCleared=true +
  revocation=unconfirmed, las cinco cookies con Max-Age=0.
  No se usaron credenciales ni datos de producción.
- ESLint backend 0; frontend 37/46 previos, incluso con trazas
  generadas gracias a la exclusión precisa de artefactos.
  Verificados guard Node/Bash positivos y negativos con índice
  Git temporal: ambos bloquean storageState sintético forzado.
- Próximo diseño de sesión: evaluar columna familyId estable
  de refresh con índice por usuario/familia/vigencia, nueva
  claim de access y refresh, validación compartida HTTP/Socket
  batch (no recorrer cadena por cada petición). Migración
  aditiva, estrategia para tokens antiguos sin claim, comprobar
  refresh sin interrupción y revocación inmediata de access
  sin cerrar otros dispositivos. Evaluar retención de sesiones
  antiguas y tokens de cambio rol/contraseña. Referencias
  https://www.rfc-editor.org/rfc/rfc7009.html
  https://www.rfc-editor.org/rfc/rfc7662.html
  Esto queda pendiente, no implementado en este ciclo.
- TypeScript frontend desde cache regenerable eliminado, build
  Next y Nest, Prisma validate: exit 0. NO-GO hasta resolver
  revocación access y otros P0/ESLint. Sin merge, producción,
  actualización indiscriminada ni acceso a datos reales.

## 2026-12-30 06:23 COT — Ciclo 19, vincular access a familia de sesión

CI #120 (5a322ca, run 52733198709) verificó 658 unitarias,
173 integración, 2 Redis, 4 Nest, 81 Playwright, build y guards;
único job rojo: ESLint frontend 37 errores / 46 avisos previos.

### Baseline y solución

- Reproducción real antes de modificar: tras logout, el access
  anterior aún devolvía 200 en /users/me, esperado 401. BFF
  POST /api/auth/session aceptaba access de estudiante y refresh
  de docente (200 en vez de 401), potencial cambio de identidad
  en la siguiente renovación.
- Esquema Prisma: migración aditiva 20261230112300_auth_session_family
  añade familyId UUID nullable y un índice compuesto por familia,
  usuario, revocación y vencimiento. Los registros anteriores no
  se borran ni se rellenan artificialmente. Se aplicó sobre las
  bases desechables ya migradas por el baseline.
- Login genera un UUID de familia por dispositivo/sesión, distinto
  del JTI rotatorio. Access y refresh incluyen sessionFamilyId;
  la rotación conserva la familia a través del CAS transaccional,
  con familia esperada en el WHERE. Refresh verifica que la claim
  firmada concuerde con la fila. Sesiones anteriores con familyId
  NULL adquieren nueva familia en primera renovación; el logout
  del refresh antiguo sigue recorriendo la cadena heredada.
- Logout usa UPDATE parametrizado e indexado por userId/familyId
  (bajo mismo lock User que emisión), sin recorrer cadena en
  nuevas sesiones; conserva CTE solo para legado. POST
  /auth/logout-access con JwtAuthGuard permite revocar una
  familia cuando el browser tiene únicamente access, incluso
  con contraseña temporal. No recibe un identificador arbitrario
  de otro usuario/dispositivo. No revocación global por logout.
- Passport y Socket.IO usan AccessIdentityService: consulta
  fresca del actor y una condición EXISTS relacional de sesión
  viva (revokedAt NULL, expiresAt futuro) en HTTP/paquete
  entrante; Socket.IO saliente agrupa IDs de usuarios y familias
  diferentes en lotes <=500, compara familia + propietario y
  caducidad, no por pestaña/socket ni cache positiva. Rechaza
  claims de familia inválidas. Se mantiene el bypass histórico
  de fixtures de Passport solo para tokens manuales sin familia
  y NODE_ENV=test; todo JWT realmente emitido se valida incluso
  durante E2E. Socket.IO no tiene bypass.
- Access antiguo sigue válido durante una renovación de su
  propia familia, de modo que no interrumpe peticiones en curso.
  Una vez confirmado logout, los access aún no expirados de
  esa familia dejan de autorizar nuevas peticiones/handshakes,
  paquetes y entregas. No afecta otra sesión del mismo usuario,
  incluyendo super admin. Un socket inactivo queda desconectado
  en su siguiente evento/entrega, no afirmar desconexión global
  instantánea ni cancelar operaciones ya autorizadas en vuelo.
- BFF verifica firma/HS256/exp/rol del access y issuer/audience
  cuando configurados. Compara sub y familia de refresh con
  access en POST session y respuesta de renovación; decodificar
  refresh solo veta una pareja incoherente, jamás autentica el
  refresh en Next (Nest mantiene su secreto y verificación).
  BFF DELETE tiene fallback logout-access solo con access
  firmado de familia válida, incluyendo refresh inválido.
  Comparte timeout global de 8s; cookies locales se eliminan
  aun ante fallo upstream con revocación no confirmada.
- Compatibilidad explícita: access legacy sin familia no puede
  atribuirse a dispositivo, sigue teniendo su vigencia normal
  hasta exp; a partir de login/refresh nuevo se garantiza la
  comprobación de familia. No mezclar nodos viejos/nuevos al
  desplegar; rollback al código viejo perdería revocación de
  access y los hashes nuevos de ciclo 18 serían incompatibles.
  Migración nullable no rompe lecturas previas; rollback requiere
  plan de reautenticación y nunca borrar filas de producción.

### Rendimiento y pruebas iniciales

- Microbenchmark SQL PostgreSQL 15 desechable con 50.000 filas
  sintéticas, 10.000 familias de cinco rotaciones: lookup exacto
  de familia viva utilizó Index Only Scan de índice nuevo
  (0.092 ms, 6 bloques hit). Lote de 500: bitmap del índice
  de revocación existente (1.982 ms, 214 bloques hit, 500 filas).
  Segunda corrida 0.060/3.919 ms. Se probó orden alternativo
  familyId/revokedAt/expiresAt/userId: 0.082/6.758 ms con índice
  recién creado (lecturas frías); no evidencia suficiente para
  sustituir el orden probado o añadir otro índice redundante.
  Son tiempos de consulta aislada, no p95 de API ni carga real.
  Datos sintéticos en transacción revertida; nada en producción.
- 661/661 unitarias (+3) incluyendo 501 familias de un usuario,
  dedupe de tabs, titular ajeno, expiración y consulta indexable.
  33/33 integración dirigida Auth + Socket.IO, transportes
  reales y dos nodos Redis. 19/19 Playwright dirigido
  (familias/logout/renew/socket-expiry), 4/4 Nest E2E.
  Incluye access-only, cuenta ajena, dos familias del mismo
  usuario, revocación de token anterior y nuevo tras refresh,
  legado NULL migrado, super admin y socket activo.
- Pendientes próximos P0: cambio de cuenta mientras hay
  peticiones Axios pendientes: el interceptor actual no lleva
  revisión de la sesión original al reintentar, podría usar
  cookies de otra sesión. Diseñar fence de familia en BFF/API
  y cliente, sin un GET adicional por cada solicitud; eventos
  de logout/identity change en tabs cooperantes sin transportar
  JWT y no exponer UI cacheada. También cambios de rol/
  contraseña, retención de sesiones viejas, GET session local
  inspecciona cookies pero no es prueba de autorización server.
  Alternar con Materiales, lints, funcionalidad escolar y marca
  3D para mantener todas las prioridades acumuladas activas.
- Inspección P0 siguiente: UsersService.update cambia role/
  institutionId/email dentro de transacción (lock User) pero
  no revoca authSession; cambiar contraseña propia/administrativa
  usa user.update directo, sin CAS de contraseña anterior ni
  revocación. Por ello se debe reproducir acceso/refresh tras
  cambio y al volver a rol anterior (y eventual restore).
  Revisar autorización de cambio administrativo bajo mismo
  lock de tenant/usuario y UX de reautenticación cuando se
  revocan sesiones. Priorizar esto y el fence de cambio de
  cuenta, sin introducir proceso de producción todavía.

### Defensa adicional de cookies heredadas y verificación

Después de la primera suite full 85/85 (4.9 min), se añade
un caso para parejas de cookies conflictivas que ya podían
existir antes de este cambio. El BFF rechaza refresh de una
familia/cuenta distinta *antes* de llamar a Nest (401, no
borra cookies del ganador). DELETE no envía el refresh ajeno;
usa únicamente el access firmado de la familia mostrada para
revocar esa sesión, o avisa que no confirmó la revocación si
no tiene credencial válida. La comprobación de decodificación
no autenticada solo sirve para vetar, no para autorizar.
Prueba real: refresh ajeno permanece sin rotar y puede
renovarse después; access original deja de funcionar. Suite
dirigida final 19/19 (45.9 s), sin el test de socket de 22 s
que sí estaba en la dirigida anterior y en la suite completa.

Backend: full **178/178** integración (+5) con PostgreSQL y
Redis reales, Redis 2/2, Nest 4/4 y unitarias 661/661.
Prueba dirigida super admin con mustChangePassword=true:
logout-access permitido y otra sesión intacta. Prisma
migración fresca probada además de upgrade sobre DB baseline.
ESLint backend 0; frontend 37/46 previos.

Full browser repetido con el código final y fixture recién
sembrado: **86/86** (4.2 min), Chromium local alternativo,
5 tests nuevos desde ciclo 18. CI mantiene su navegador y
configuración oficial. Snapshot anterior 85/85 antes de la
defensa adicional. /users/me y WebSocket prueban rechazo
real de access familiar incluso si se reinstala cookie;
GET session no sustituye autorización de Nest.
TypeScript final, build Next/Nest y Prisma validate exit 0.
ESLint sigue con los 37 errores / 46 avisos de fuente previos;
no ocultar reglas. NO-GO hasta cerrar vida de sesión en cambios
de cuenta/rol/contraseña y demás P0. Todos los experimentos
fueron desechables. No se hizo merge, deploy, force-push,
cambio de dependencias ni escritura en producción.

## Ciclo 20 — 30 dic, 07:23 COT — P0 identidad, credenciales y experiencia de cuenta

### Reproducción y solución

- En baseline con API, PostgreSQL y Redis desechables, cinco
  regresiones P0 reproducidas: tras cambiar contraseña el access
  anterior aún devolvía 200; tras cambiar rol se podía renovar
  (201); un administrador podía cambiar su propia contraseña sin
  acreditar la actual (200); PATCH /users/me quedaba interceptado
  por la ruta dinámica (403); Secretaría podía resetear contraseña
  mientras el usuario se transfería concurrentemente a otro colegio
  (200). Riesgos de acceso y privacidad, también para super admin.
- Migración aditiva `20261230122300_user_auth_version`: nueva
  columna `User.authVersion INTEGER NOT NULL DEFAULT 0`. Tokens
  nuevos llevan epoch de usuario, además de institución y familia.
  AccessIdentityService comprueba epoch en HTTP y WebSocket;
  legacy sin epoch solo sirve mientras el epoch sea cero. No se
  cambia el significado del hash ni se borra información histórica.
- Emisión de sesión, cambios de rol/colegio/correo y password,
  recuperación por email y reset administrativo serializan sobre
  la fila de usuario (actor y objetivo en orden estable para
  escrituras administrativas). Revalidación de identidad,
  alcance y familia del actor bajo lock y de contraseña/epoch
  del objetivo después de bcrypt, fuera del lock. Cambio de
  credenciales invalida refresh, access y enlaces de reset
  pendientes en la misma transacción; nombre o correo equivalente
  normalizado no reinicia sesión. Rechazo de modificación escolar
  de super admin global. No afirmar que se cancelan peticiones
  autorizadas antes de la revocación ni sockets ociosos de inmediato.
- Reset de email: emisión verificando correo actual y usuario no
  eliminado, consumo CAS del enlace aún vigente y no usado, en
  misma transacción que password, incremento de epoch y revocación
  de credenciales. Prueba de concurrencia y rollback inducido.
  Política unificada mínimo 8 caracteres (login ya lo exigía),
  máximo 72 bytes UTF-8 (bcrypt trunca), no usar código de usuario.
  Contraseñas antiguas no se reescriben automáticamente; reset
  administrativo exige nueva contraseña al siguiente acceso.
- PATCH /users/me permite únicamente nombres/apellidos, sin
  cambio de rol/colegio/identidad de login ni contraseña en un DTO
  genérico. Se agrega PATCH /users/me/password, evitando GET
  previo y problemas por identificador interno/publicId; se
  conserva endpoint histórico. Todos los cambios propios, incluido
  super admin, requieren contraseña actual. Correo institucional
  editable por administración, no por autoservicio no verificado.
- Un solo formulario accesible de contraseña para estudiante,
  docente y perfil común (incluye Secretaría/super admin),
  indicación de cierre en todos los dispositivos, notificación y
  redirección al portal correcto para volver a ingresar. Se
  mantienen IDs de Driver.js, se corrigen tutoriales/manual y
  ayuda de edición de usuario. Recuperación pública deja de
  adjuntar una cookie bearer antigua.
- Upgrade sobre DB baseline y migraciones desde cero probados
  localmente. Despliegue posterior requiere orden coordinado:
  aplicar migración antes de arrancar código nuevo; evitar mezcla
  de instancias de versiones anteriores que no comprueben epoch
  y no usar rollback de código como sustituto de reautenticación.

### Siguientes P0 detectados

- Evitar que una petición pendiente/reintento de una cuenta
  pueda ir con cookies de una cuenta distinta tras cambio de
  identidad en navegador. Llevar una referencia de familia
  estable desde AuthProvider al interceptor y validar en BFF,
  sin GET sesión por cada petición. Coordinación entre pestañas
  sin enviar JWT.
- Lecturas UsersService.findOne/findOneByPublicId hacen
  precheck de institución seguido de lookup por identificador
  sin predicado tenant; reducir consulta duplicada y probar
  transferencia intercalada. Revisar otras lecturas análogas.
- Transferencias de colegio/rol con relaciones académicas:
  diseñar política de conservación, vínculo y autorización
  basada en modelo real. No borrar histórico para simplificar
  ni afirmar que está resuelto. Revalidar estado de institución
  frente a operaciones iniciadas antes de su suspensión.
- Continuar revisión de arquitectura/Redis/dependencias y
  super admin de colegios; sostener mejoras de Materiales,
  tutoriales, responsive, marca e introducción 3D sin perder
  rendimiento ni accesibilidad.

### Verificación final

- 661/661 unitarias CI y 40/40 pruebas de fuente Auth/Users
  dirigidas; 187/187 integración (+9), con PostgreSQL/Redis
  reales desechables; 2/2 Redis; 4/4 Nest E2E. Los casos de
  baseline pasan, también rollback, enlace concurrente,
  contraseñas de todos los dispositivos, epoch legacy, no-op
  de correo/nombres incluyendo campos opcionales null.
- 3/3 Playwright dirigidas sobre cuentas sintéticas reales
  (estudiante, docente, Secretaría) y 89/89 suite completa
  (+3) con Chromium local alternativo, 6.5 minutos. Controla
  formulario, validación, notificación de reautenticación,
  ingreso con clave nueva y revocación de otra sesión.
- TypeScript frontend, build de Next y Nest, Prisma validate,
  ESLint backend y diff check terminaron en exit 0. Lint
  frontend permanece en 37 errores / 46 avisos previos; no
  bajar reglas. La primera corrida completa local se interrumpió
  por disponibilidad de recursos/red de herramientas; se
  repitió con binarios locales y concluyó correctamente.
- NO-GO hasta cerrar P0 y CI, no se tocó producción ni main.
  No hubo upgrade de dependencias en este ciclo.

## Ciclo 21 — 30 dic, 08:23 COT — P0 aislamiento del login de cada pestaña

Base verificada `60b9d91ad8465a9a6ede64b9674f0477e077ea82`.
CI #122 del ciclo anterior: 661 unitarias, 187 integración,
2 Redis, 4 Nest E2E, 89 navegador, todos esos jobs correctos;
guardas de secretos y lint backend correctos. Único job fallido:
lint frontend 37 errores / 46 avisos anteriores.

### Reproducción real

Con el fixture oficial desechable, dos usuarios reales sintéticos
(estudiante y docente), Next, Nest, PostgreSQL 15 y Redis 7,
los cuatro casos nuevos fallaron en baseline:
- Una petición con referencia de una familia anterior del mismo
  usuario obtuvo 200 en vez de 409 después de un nuevo login.
- Editar el nombre en un perfil de estudiante que seguía abierto
  después de iniciar sesión como docente **modificó el nombre
  del docente** (de Profe a Edicion sintetica directa).
- Retardar el 401 de aquella escritura, cambiar cookies al docente
  y dejar reintentar Axios volvió a modificar al usuario incorrecto
  (Edicion sintetica tardia).
- Inicio real de sesión en una segunda pestaña no ocultó la interfaz
  del anterior usuario. Los otros 15 tests dirigidos pasaron.
  Se resembró el fixture antes de la solución; no eran datos reales.

### Cambio y límites

- Una referencia de login, no credencial, usa el prefijo estable
  de `rec_session_rev`; la segunda parte cambia con cada refresh.
  Comparador compartido cliente/servidor. Axios captura la revisión
  original **sincrónicamente** al crear la solicitud protegida,
  conserva esa referencia en su retry y no acepta resultados ni
  reintentos de una referencia invalidada localmente. Si la cuenta
  cambia, no se intenta un refresh sobre otra familia.
- BFF `/api/rec` compara la referencia recibida con la cookie antes
  de consumir body/llamar a Nest (409 REC_SESSION_CHANGED, no-store);
  `/api/auth/refresh` también comprueba la referencia antes de llamar
  al backend y devuelve la versión vigente tras rotación. Mantiene
  compatibilidad de clientes API directos y enlaces nativos sin
  ese header. No es un mecanismo de autenticación/RBAC ni promete
  detener un cliente que omita deliberadamente el header. Nest
  sigue debiendo autorizar cada operación. Próximo endurecimiento
  de enlaces nativos a archivos/imagenes y bundles viejos: evaluar
  sin exponer credenciales ni romper descargas autorizadas.
- AuthProvider usa una hidratación compartida, explícitamente
  espera a asociar los paneles y detalle de Materiales al login
  antes de montar componentes que consultan datos, sin GET
  sesión por petición. Sesiones antiguas sin referencia de login
  deben volver a ingresar. Login y cierre anuncian cambio por
  BroadcastChannel y evento storage de respaldo (solo referencia
  no autenticante, entrada retirada; jamás JWT). Pestaña anterior
  se desmonta mostrando aviso y opción Continuar sin borrar la
  cookie nueva. Logout solo anuncia cierre de su propia familia.
  Socket revalida la referencia original incluso en primera
  conexión y antes de renovar; nunca adopta otra cuenta.
- Web Locks mantiene serialización de login/refresh/logout en
  navegadores compatibles; el BFF rechaza versiones de otra familia
  aun si no se recibe evento de pestañas, pero no puede cancelar
  operaciones de A ya autorizadas en vuelo antes de cambiar login.
  No se sostiene que el fallback resuelva cualquier carrera de
  navegadores/no cooperantes ni que desaparezcan archivos nativos
  ya abiertos. Sin cambio de dependencias de proyecto ni del
  esquema/backend. Se recuperó checkout en computadora cloud nueva
  e instaló lockfile congelado; recursos de tests aislados.

### Pruebas y rendimiento medido

- 19/19 Playwright dirigidas (cuatro regresiones + 15 previas de
  logout, refresh y socket), y **94/94** full navegador (+5,
  5.3 minutos con Chromium local alternativo). El quinto caso
  demuestra que una escritura correcta no genera GET de sesión
  ni refresh suplementario; un 401 dentro de la misma familia
  realiza exactamente un GET no-socket de comprobación y un
  refresh, dos intentos de escritura, y termina guardando una
  única vez en el usuario correcto. No se extrapola a latencia p95.
- TypeScript exacto y lint de frontend: 37 errores / 46 avisos
  anteriores; no se silencian reglas. No cambios de fuente backend
  en este ciclo, build Nest correcto para API E2E; CI anterior
  estable en todas sus suites salvo lint frontend.
- Pendiente P0: lecturas findOne/findOneByPublicId (precheck y
  consulta por ID sin scope simultáneo), análisis de transferencias
  e invariantes de relaciones académicas, lints y optimización.
  **Próximo ciclo** alternar con Materiales: revisar flujos reales,
  paginación y archivos, visibilidad, carga/error/estados vacíos,
  productividad docente/estudiante, pruebas responsive y de
  aislamiento; después regresar a P0. Mantener activas todas las
  prioridades, marca 3D y super admin. NO-GO; sin main ni producción.
- Build de producción Next y typecheck `tsc --noEmit
  --incremental false` con código final: exit 0. Advertencia
  preexistente de Edge Runtime obsoleto, revisar en otro ciclo.

## Ciclo 22 — 30 dic, 09:23 COT — P0/P1 Materiales de estudio

Base `5d13e1dff4d816b84c2b3c91b8687ec42b080907`.
CI #123 confirmado: 94 Playwright, 4 Nest E2E, 661 unitarias,
187 integración y 2 Redis; guardas y lint backend pasaron.
Único fallo del flujo anterior: lint frontend 37 errores/46 avisos.

### Problemas comprobados en PostgreSQL/Redis desechables

- Docente con asignaciones (grupo A, materia A) y (grupo B,
  materia B) recibía combinaciones cruzadas en listados de
  Materiales y Temarios. Lectura individual ya exigía el par
  exacto, por lo que la lista exponía títulos y enlaces que
  luego devolvían acceso denegado. Baseline del caso combinado
  falló: dos filas en lugar de una. No confundir el alcance
  institución con el de asignación docente.
- Una matrícula WITHDRAWN todavía permitía listar recursos
  privados (200, esperado 403); se elegía una matrícula con
  findFirst sin estado ni orden. Tras traslado de grupo,
  no debería seguir dando acceso por la matrícula histórica.
- La API paginaba 20 por defecto, pero los dos clientes
  descartaban meta y volvían a paginar/filtrar en memoria.
  La UI docente filtraba además sus propios materiales después
  de cortar el resultado. Fixture 30 publicaciones propias y
  25 de otro docente autorizado: la petición mine=true devolvía
  total 55/5 páginas en vez de 30/3; las publicaciones propias
  antiguas podían quedar ocultas por la primera página ajena.
- Autor trasladado de colegio seguía intentando editar/eliminar
  su material anterior: 500 por trigger tenant de PostgreSQL,
  no 403. El trigger era una defensa útil; antes de su rechazo
  el código de eliminación podía intentar borrar archivo o
  emitir notificaciones. No afirmar que el trigger se saltó.

### Implementación

- DTO de consulta validado (página/limit acotados, título/
  descripción hasta 120 caracteres, tipo/alcance y IDs
  positivos; mine=true exclusivo de rol PROFESOR). Búsqueda
  literal, case-insensitive con escape de %/_/barra invertida.
  Filtros se cruzan con alcance del actor antes de select/count;
  paginación determinista por id descendente. Par grupo/materia
  exacto agrupado por grupo, reutilizado en Temarios. Estudiante:
  matrícula ACTIVE, sin borrado lógico ni fecha de retiro,
  determinista por id descendente; conserva alcance GROUP/GRADE
  dentro de la institución. No imponer política escolar nueva.
- API lista añade nombres de materia/grupo/grado por selección
  acotada, y contexto/materias asignadas del grupo actual del
  estudiante. No cargar catálogos institucionales enteros ni
  datos personales para etiquetar una tarjeta. Update/delete
  exigen acceso de lectura y autoría antes de cualquier efecto;
  docente trasladado recibe 403, conserva archivo/registro.
  Esto no serializa aún una transferencia que comience después
  del precheck de escritura; revisar con demás invariantes P0.
- Hook compartido de listado, acciones de filtros resetean la
  página en el mismo cambio de estado, URL persistente y filtros
  por cuenta; admite alias materia de enlaces del panel. Consulta
  acotada, debounce 250 ms para búsqueda, AbortController y
  clave de resultado para descartar respuestas anteriores.
  Meta del servidor determina resultados y últimas páginas;
  al borrar última fila vuelve a la última página real.
  No oculta errores como catálogos vacíos. Reintentar sin perder
  filtros; controles permanecen disponibles durante la carga.
- Docente: filtros de grupo/materia de asignaciones reales,
  publicaciones propias desde servidor, confirmar y bloquear
  borrado repetido mientras está en curso. Estudiante: un único
  listado responsive (antes DOM móvil + desktop duplicado),
  vistas Lista/Tarjetas, textos Enlace/Documento, acciones
  diferenciadas Ver detalles/Abrir recurso y áreas táctiles
  de 44 px. Imágenes explícitas o extensiones de imagen
  reconocibles, lazy/async; no tratar cada URL de video/PDF
  como miniatura. Se conserva navegación y anchors de tutorial.
  Manual y guía dinámica sincronizados; no afirmar que videos
  tutoriales se regrabaron en este ciclo.
- Conservar materiales por grupo/grado y opción archivo/enlace.
  Mejorar descubrimiento antes de agregar herramientas nuevas:
  Colombia Aprende [catálogo REDAprende](https://colombiaaprende.edu.co/recurso-coleccion/catalogo-de-contenidos-red-aprende)
  organiza acceso de docentes/estudiantes por niveles, áreas y
  formatos; [Aprender Digital Ligera](https://movil.colombiaaprende.edu.co/)
  evidencia valor de recursos ligeros y acceso móvil. [Guía MEN
  de gestión de recursos educativos](https://www.mineducacion.gov.co/1780/articles-411089_recurso_8.pdf)
  apoya accesibilidad y pertinencia. Son referencias de práctica/
  diseño, no obligación de copiar plataforma ni migrar gradebook.
  Herramienta escolar no debe esconder recursos viejos; mantener
  enlaces/descargas y control autoral con límites de red.
- Pendientes de Materiales: resúmenes de dashboard docente/
  estudiante aún usan listStudy legado (20 filas y cuentas
  parciales). Diseñar agregación por grupo/materia y recuento
  total real sin leer toda la biblioteca; no cargar todos los
  recursos solo para contar. Revisar notificar por alcance GRADE
  (hoy notifyGroup), fan-out de notificaciones, rutas/archivos
  nativos (fence de sesión, cache/streams y borrado físico antes
  de confirmar DB), duplicados y temporales huérfanos, validez
  de enlaces/portadas, política de historial y material de
  docentes sin asignación. No eliminar datos/funcionalidad.
  Medir planes/indexes a escala antes de añadirlos. P0 en cola:
  autorización lecturas Usuarios y traslado académico, Redis,
  dependencias y lints restantes.

### Siguiente foco funcional investigado: Recuperaciones

Referencia de práctica local, no política global ni contacto:
[I. E. Francisco Miranda](https://franciscomiranda.edu.co/) y
su [SIEE 2025 publicado](https://modulo.master2000.net/recursos/uploads/92/2025/SIE2025ACTUALIZADO.pdf)
describe apoyo permanente y ventanas formales diferenciadas,
más actas de planes a familias. Ambas
[Javiera Londoño Sevilla](https://iejavieralondonobarriosevilla.edu.co/)
y Miranda enlazan Master2000; no atribuir el SIEE de Miranda a
Javiera, no asumir que es exactamente la Miranda mencionada por
Juan, no inferir política 2027 ni prometer reemplazo/integración.
En el siguiente análisis de Recuperaciones, reproducir con
datos sintéticos tres recorridos: docente detecta dificultad
y propone apoyo antes de ventana; estudiante diferente solicita
recuperación formal durante ventana; docente/Secretaría consultan
resultado/acta posterior al cierre. Verificar primero qué existe
ya, informes/exports y reglas institucionales; si falta soporte,
preferir extensión compatible/reversible. No contactar colegios.
Para marca/3D, referencia del portafolio de Juan con fallback
sin WebGL y movimiento reducido; no intro obligatoria en login.

### Verificación y medición

- Baseline: 3/3 regresiones de consulta fallaron en integración
  real. Caso adicional de autor trasladado falló con 500 tanto
  en PUT como DELETE, bloqueados por trigger, no por el servicio.
  Final dirigida 19/19, incluidas las cuatro nuevas, aislamiento
  entre dos instituciones, búsqueda literal %, paginación 30
  propias/25 ajenas y rotación de matrícula. Suite completa
  191/191 (+4) en PostgreSQL 15 / Redis 7 desechables y 2/2 Redis.
- 661/661 unitarias en CI-equivalente, 5/5 pruebas de fuente
  MaterialsService reparadas (mocks de contexto actual),
  4/4 Nest E2E, 6/6 Playwright dirigidas (Materiales + tutorial).
  Full navegador **95/95** (+1), 4.7 minutos, Chromium local
  alternativo. La nueva prueba usa 25 recursos sintéticos creados
  por API real, localiza el más antiguo en ambas cuentas, confirma
  URL página 2/3, búsqueda global, recuperación 502, estado vacío
  y una sola representación de cada recurso; comprueba anchos
  320/390/768/1024/1440 sin overflow una vez asentada transición.
- En el recorrido docente de páginas 2 y 3: exactamente dos
  GET de materiales (una por página), 0 GET de catálogos globales.
  Estudiante página 3: un GET de materiales y 0 catálogos globales.
  Límite UI 12 por defecto (6/12/24 seleccionable); no afirma p95
  ni ahorro de bytes universal. Se verificó que enlaces no se
  cargan erróneamente como miniaturas.
- Lint frontend **27 errores / 45 avisos** vs 37/46 anterior:
  10 errores de efectos React y un aviso menos, sin silenciar
  reglas. Lint backend exit 0; build Nest/Next, Prisma validate,
  TypeScript frontend final y git diff check exit 0. El build
  Next mantiene aviso previo de Edge Runtime obsoleto.
- No migración de esquema, no cambio de lockfile/dependencias,
  ningún servicio o dato real. Conserva NO-GO hasta cierre
  de P0 y CI. Todas las mejoras proceden del fixture desechable.

## Ciclo 23 — 2026-12-30 10:23 COT — Recuperaciones: matrículas, historial y acompañamiento

### Contraste con el uso escolar (P1, sin imponer política)

- El [SIEE 2025 de I.E. Francisco Miranda](https://modulo.master2000.net/recursos/uploads/92/2025/SIE2025ACTUALIZADO.pdf) y el [Ministerio de Educación Nacional, SIEE](https://www.mineducacion.gov.co/1780/w3-article-397381.html?_noredirect=1) distinguen autonomía institucional, seguimiento durante el año y estrategias de apoyo. El [Documento 11, pp. 39–42](https://www.mineducacion.gov.co/1759/articles-213769_archivo_pdf_evaluacion.pdf#page=40) presenta acompañamiento permanente y un caso con informe/acta para consejo y Secretaría. No extrapolar una escala, fechas o formatos particulares a todos los colegios.
- Rec ya permite observaciones individuales con tipo SEGUIMIENTO, mejoras propuestas y estado pendiente/atendida, sin depender de la ventana. Mantener esta capacidad en vez de duplicar otro módulo de apoyo: agregar acceso explícito desde Recuperaciones para docente y estudiante y explicar distinción en guía textual y dinámica. El vídeo no se regrabó.
- Mantener solicitud formal del estudiante en ventana definida por Secretaría, respuesta y actividades/notas por el docente asignado. El cierre conserva las lecturas, y Secretaría puede consultar el resultado sin reabrir: nuevo historial real por grupo, paginación de 12, estado/fecha/nota/docente/comentario, estados de carga/error/vacío y reintento con cancelación de peticiones antiguas. No denominarlo acta oficial ni automatizar promoción o aprobación con nota fija.
- Reducir ambigüedad en textos: COMPLETED significa proceso completado, no necesariamente que se aprobó la materia. Configuración de ventana: un hook para los tres roles, derivación de apertura/cierre por fechas mientras la pantalla permanece abierta, error de consulta explícito, bloquear escrituras de docente/estudiante si no se pudo verificar; API sigue siendo autoridad.

### P0 reproducido y corregido

- Fixture real con matrícula antigua cerrada y matrícula actual activa: el código inicial elegía el grupo histórico (y profesor incorrecto). Crear ahora exige matrícula no eliminada, activa, sin fecha de finalización y del mismo período que la ventana; materia activa y no eliminada, coherente con período (o vínculo legado sin período); docente vigente de misma institución. Criterio determinista de orden; misma función inclusiva de ventana para configuración y servicio.
- Estadísticas por estudiante incluían expedientes de otros docentes de la misma institución; agrupación por estado también contabilizaba solicitudes canceladas por soft delete. Usar un único predicado con institución, autoría docente cuando corresponde y deletedAt explícito para count/groupBy/aggregate. Misma protección en agregados por grupo y pendientes por institución; se elimina consulta redundante de vinculación sin otorgar acceso a datos ajenos.
- Edición de actividad admitía fecha límite anterior a inicio. Edición y adjunto verificaban solo el creador, no que solicitud padre siguiera visible y dentro de su scope. Centralizar autorización del expediente antes de efectos y validar fecha. Lecturas de históricos autorizadas se conservan.
- Paginación de solicitudes aceptaba entradas negativas/no numéricas/fraccionarias y podía devolver 500 de Prisma. Reutilizar DTO validado (límite 100, página positiva), orden estable fecha/id. No se alteró esquema ni estado real, ni versión de dependencias.

### Siguientes focos

- Prioridad máxima: terminar las 27 infracciones frontend restantes sin silenciar reglas y corregir consultas compartidas de usuarios (doble lectura por id/publicId), relaciones de traslado/inactividad y suspensión en curso. En Recuperaciones aún se requiere historial paginado real y filtros/contadores globales de docente/estudiante (los clientes antiguos consumen solo primera página), concurrencia de cambios de estado/ventana y archivos (persistencia, reemplazo, contenido/stream, limpieza), aislamiento de observaciones, protección de historial frente a borrado y reubicación, vínculo explícito a período/acta configurable y exportación privada solo tras revisar flujos institucionales. No introducir roles/funciones de familia, plantillas de actas ni nota de aprobación universal sin validación del flujo.
- Separar formalmente política institucional y apoyo permanente: no inventar autorización para cambiar expedientes históricos; conservar la trazabilidad y determinar futuras mejoras con evidencia. El enlace a Observaciones aprovecha el módulo existente, no afirma que sea un plan formal completo. Revisar las matrículas de dicho módulo (actualmente solo comprueba status ACTIVE en creación).

### Verificación

- CI anterior #124 (583a183): 6/7 jobs aprobados, incluidos E2E, integración, unitarias, guards y build; solo lint frontend pendiente (27 errores/45 avisos).
- Baseline del ciclo: primer intento de fixture corregido por emails sintéticos no normalizados; segunda ejecución real 5/5 fallaron (grupo histórico, stats ajenas, fecha inválida, paginación 500, recorrido formal asignado al docente equivocado). Con cambios, 5/5 en dos ejecuciones dirigidas. Se verificó adicionalmente rechazo de matrícula retirada o finalizada, solicitud padre cancelada y adjunto sin side effects, colectivos tras cierre y paginación inválida 400.
- Suite backend: 661/661 unitarias, 196/196 integración (13 suites, +5, PostgreSQL 15 desechable), 2/2 Redis real desechable, 4/4 Nest E2E; lint backend, Prisma validate y build Nest exit 0.
- Browser: 1/1 dirigido en dos ejecuciones, última confirma apoyo individual antes de la ventana por API real, solicitud formal y cierre, 13 solicitudes sintéticas con paginación 12+1, nota 2 con estado completado, recuperación 502 de historial y ventana, cinco tamaños 320/390/768/1024/1440 sin overflow. Suite completa **96/96**, 4.5 min, Chromium alternativo local. TypeScript frontend exit 0; lint frontend permanece 27 errores/45 avisos, sin nuevas infracciones ni reglas silenciadas.
- No tocar main, producción, secretos ni dependencias. Prisma ofrecía un salto mayor 7.10.1→8.0.1 en CLI; no instalar sin estudiar compatibilidad y ensayar migración aislada.
- Build Next final exit 0; 959 pruebas acumuladas en la pasada local (661+196+2+4+96). Se conserva NO-GO por lints pendientes y P0 aún abiertos.

## Ciclo 24 — 2026-12-30 11:23 COT — Usuarios: ámbito, baja, cupos y búsqueda

### P0: evidencia y correcciones

- CI #125 (4eef212): 6/7 jobs aprobados; compilación y pruebas correctas, pendiente únicamente lint frontend.
- Reproducción real: siete regresiones dirigidas fallaron contra la base inicial. La lectura de perfil comprobaba tenant en una consulta y proyectaba en otra sin tenant; se reprodujo el traslado exactamente antes de la segunda proyección, obteniendo correo/identidad del colegio nuevo. Reemplazo: una sola operación de lectura con predicado de identidad solicitada + institución + usuario actor actual (rol/epoch/familia y colegio activo), sin prelectura de tenant ni doble ida desde el controlador. El docente/estudiante solo ve su propio ID; Secretaría no ve SUPER_ADMIN agregado incorrectamente a un colegio. El guard JWT sigue siendo independiente; no afirmar una sola sentencia SQL de Prisma con relaciones.
- Baja administrativa anterior ejecutaba `tx.user.delete`, cuyo delegado NO tiene los interceptores de soft delete del servicio: borraba matrícula y recuperación por cascada. Ahora archivo explícito (`deletedAt`, epoch incrementado), retirada de matrículas activas conservando vínculo histórico, revocación de sesiones/enlaces de restablecimiento y registros push en la misma transacción. No dar de baja la cuenta propia; docente con responsabilidades asignadas debe reasignarlas antes. La búsqueda/alta y conteos de cupo de Super Admin (groupBy, transacción y relación _count) excluyen archivados explícitamente. No purgar ni reutilizar automáticamente correo de una cuenta archivada: el procedimiento para reactivarla requiere diseño posterior.
- Transferencia directa de alumno con expediente dejaba referencias cruzadas (y el listado de grupo revelaba datos del alumno ya trasladado); se bloquean mutaciones de institución con relaciones académicas, comunicaciones o historial sin una transición explícita, y cambio de rol con asignaciones activas. Perfiles sin vínculos mantienen cambios de colegio/rol permitidos y revocación anterior. La lista operativa de alumnos filtra matrícula activa, no retirada/no eliminada, período activo del colegio y usuario estudiante vigente de esa misma institución, con proyección de solo los campos necesarios. No se inventa migración de notas entre instituciones. SUPER_ADMIN es global (sin institución); alta de rol institucional requiere colegio.
- Alta individual y cada fila masiva revalidan actor/sesión y época del colegio en la transacción, tras bcrypt. Se mantiene orden de bloqueos usuario(s) antes de colegio, orden de IDs para usuario(s); Secretaría obtiene bloqueo exclusivo del colegio antes de validar/consumir cupo para evitar upgrade concurrente. Si el colegio se suspende y reactiva mientras una solicitud está en curso, el epoch anterior ya no autoriza altas/cambios. Registro push también revalida bajo bloqueo; una solicitud retrasada no vuelve a registrar token de cuenta archivada. El bloqueo no afirma cubrir todavía todos los escritores de otros módulos.
- La importación masiva anterior no aplicaba validación por elemento (array sin DTO de elementos) y podía registrar correos/roles/propiedades inválidos y devolver excepciones Prisma crudas. Validar cada fila aislada con el DTO canónico y conservar éxito parcial/índice, devolver campos inválidos o mensaje estable sin volcar stack ni SQL. Validar query de lista con DTO, page positiva y límite 100, rol conocido y colegio entero. No se alteró esquema ni dependencias.

### P1: interfaz operativa

- Búsqueda en Usuarios y accesos antes filtraba solo las 20 cuentas ya cargadas. Ahora API aplica ámbito + rol + palabras literales (nombre, apellido, correo, código) antes de paginación y devuelve total real. UI debounce 300 ms con reinicio de página, error/reintento visible, sin mostrar resultados de otra búsqueda y flag real de contraseña temporal. No descarga el catálogo completo.
- Terminología de baja (no prometer borrado físico), confirmación que conserva historial, bloquea doble envío y orienta a reasignar responsabilidades del docente. El manual textual refleja búsqueda y baja; enlaces de estudiantes/docentes coherentes. No se regraba vídeo todavía.

### Pendientes prioritarios

- Directorios de Estudiantes y Docentes aún consumen la primera página en `usersApi.list`; corregir paginación/filtros/contadores de ambos y evitar N+1 al consultar asignaciones de grupo. Auditar lista de grupos accesible por profesores de la misma institución sin asignación; no confundir pertenecer al colegio con autorización sobre el grupo. Verificar escrituras concurrentes de matrícula/asignación frente a traslado/baja y la política de conservación en cascadas de eliminación de colegio (flujo aparte, NO ejecutar en producción).
- Medir consultas e índices de lista con colegios sintéticos grandes (sin agregar índices especulativos); la validación masiva mantiene orden y éxito parcial, revisar límites/latencias de bcrypt y concurrencia sin perder cupos ni sobrecargar API. Revisar cómo reactivar una baja sin recrear historial ni reutilizar credenciales antiguas. Terminar lint frontend sin deshabilitar reglas.
- Prueba de navegador detectó que el Input común carecía de asociación etiqueta/control (el buscador no tenía nombre accesible). Se añadió useId/for, respetando IDs explícitos, lo que beneficia formularios que usan ese componente. En la confirmación de baja se asocia el perfil al ID de navegación, se cancela la carga anterior y se envía solo el publicId del perfil confirmado, no un ID nuevo con identidad antigua.
- Siguiente ciclo recomendado: directorios Secretaría + integridad de asignaciones. En Estudiantes se descarga solo la primera página de usuarios y se hace `Promise.allSettled(groups.map(listGroupStudents))` de todos los grupos; un fallo se interpreta como “sin grupo”, y `assignOrChangeStudentGroup` elimina antes de reasignar (riesgo de pérdida si la segunda petición falla). Priorizar proyección paginada con matrícula/estado de los resultados y totales reales, una reasignación transaccional con período y tenant verificados, autorización docente por grupo y selección masiva claramente limitada a página/consulta. En Docentes mantener carga de detalle cuando se expande, pero eliminar contadores falsos y primera página truncada.

### Verificación

- Baseline 7/7 fallaron con PostgreSQL real y API Nest. Iteraciones dirigidas 7/7, 7/7 y finalmente 9/9 (dos adicionales: búsqueda y restricciones rol/colegio, y se ampliaron baja/cupo/control plane/push). Se logró reproducir la carrera de proyección en una sola integración mediante instrumentación de los delegates reales, sin tocar la BD real.
- 661/661 unitarias, 205/205 integración (13 suites, +9, 236.5 s), 2/2 Redis real, 4/4 Nest E2E; Prisma validate, build Nest y lint backend exit 0.
- Dos ejecuciones dirigidas de navegador aprobadas. La primera se demoró porque el campo de búsqueda no tenía nombre accesible; corregido con etiqueta asociada. La segunda validó el código final: 22 cuentas sintéticas creadas por bulk con API real, cuenta original fuera de primera página localizada por correo, contraseña temporal visible, búsqueda de otra cuenta y reintento tras 502, baja confirmada sin perder ámbito; ancho 320/390/768/1024/1440 sin desbordamiento. El listado buscado solicitó páginas de máximo 20, no catálogo total. El bulk de 22 tardó ~9–16 segundos en dos pasadas locales (con carga de pruebas simultáneas); no extrapolar a producción, revisar latencia de alta masiva en ciclo dedicado.
- Suite navegador completa 97/97 (+1), 6.1 min en Chromium local alternativo. TypeScript frontend 0, lint frontend 27 errores/45 avisos sin nuevas infracciones ni reglas silenciadas. Total pasada local: **969 pruebas** (661+205+2+4+97).
- No cambios de esquema, dependencias, main, servicios ni datos de producción. Continúa NO-GO por P0 y lint pendientes.
- Build Next final exit 0, con aviso previo de Edge Runtime obsoleto.

## Ciclo 25 — 2026-12-30 12:23 COT — Matrícula actual y directorio de estudiantes

### P0: integridad de matrícula, control de acceso y concurrencia

- API anterior elegía el primer StudentGroup histórico sin período/estado, confundía una matrícula cerrada con la actual; SUPER_ADMIN podía buscar un período de cualquier escuela. El período se obtiene del colegio del estudiante, dentro de la transacción y bajo los mismos bloqueos que protegen cambios de cuenta y activación de período. Se revalidan rol, colegio, epochs y familia de sesión del actor; se comprueba estudiante vigente y destino de la misma escuela. POST legado mantiene rechazo de cambio implícito y PUT es reemplazo atómico. DTOs de ambos validan IDs enteros positivos, no se admite concatenación de datos externos.
- Antes Secretaría ejecutaba DELETE del grupo anterior seguido de PUT del grupo nuevo. Ahora una sola escritura transaccional, con validación del destino antes del retiro; el fallo de la inserción (trigger sintético PostgreSQL que lanza error) revierte el retiro y la auditoría. La matrícula anterior se retira con WITHDRAWN, endedAt y deletedAt, se conservan la fila y sus relaciones de evaluaciones. Se mantiene la convención previa de soft-delete para no conceder acceso mediante consumidores legados; no se afirma que todos los reportes históricos ya incluyan filas retiradas. Reingreso al mismo grupo/período restaura la fila retirada; no revive matrículas en estados históricos PROMOTED/CLOSED. Idempotencia, concurrencia, rechazo de matrículas actuales duplicadas (conflicto explícito) y registro AuditLog transaccional de los cambios.
- DELETE solo retira la matrícula actual, no las de períodos cerrados; notifica solo tras un retiro confirmado. GET grupo y materias consultan la matrícula presente y coherente con la institución, no la primera histórica. El cliente web envía el grupo esperado y el período esperado para PUT/DELETE, responde 409 si cambió la vista y vuelve a consultar. No se transfieren notas ni se inventa una regla de promoción.
- Docente sin asignación ni dirección de grupo ya no puede consultar el padrón de ese grupo, aunque pertenezca al mismo colegio. Conservan acceso Secretaría, Super Admin y el docente que dirige o tiene asignación. Se reutiliza el predicado de cuenta/colegio vigente extraído de UsersService para la nueva consulta escolar.

### P1: directorio, rendimiento y manual de Secretaría

- Antes el directorio consultaba solo 20 estudiantes y hacía un GET de roster por cada grupo, ignorando fallos mediante allSettled (podía mostrar “Sin grupo” falsamente). Ahora endpoint de directorio exclusivamente Secretaría, proyección limitada paginada (20 por defecto, máximo 100), búsqueda literal por términos en nombres/apellidos/correo/código/grado/grupo, filtro por grupo, orden estable. Totales de institución con/sin matrícula y resultados de búsqueda se calculan en snapshot de PostgreSQL, no a partir de los visibles. Sin fan-out de rosters ni descarga de todo el padrón; el catálogo de grupos se conserva para elegir destinos. Sin nuevos índices especulativos ni supuestas métricas de producción.
- Debounce 300 ms y reinicio de página/selección, paginación, período visible, bloqueo si no hay período activo, estados de carga/error/reintento separados para consulta y catálogo; no presentar error como lista vacía. Selección masiva se limita explícitamente a la página visible; verifica incluso no-ops, conservando selección fallida y errores por fila para reintentar. Confirmación de retiro diferencia baja de cuenta. Manual textual actualizado: correo/código (no documento inexistente), búsqueda global y alcance de selección, matrícula/periodo y conservación de historial. No regrabación de vídeo.
- Playwright dirigido: 22 cuentas sintéticas, búsqueda de una fuera de la primera página, conteo institucional, cambio fallido 502 que conserva el grupo, cambio posterior real, exactamente 2 PUT (fallo y éxito), **0 DELETE previos y 0 GET de rosters**, recuperación ante 502 del listado, anchos 320/390/768/1024/1440 sin overflow.

### Pendientes y riesgos observados

- P0 siguiente: otras lecturas y autorizaciones (horarios, rendimiento/notas, comunicación y promociones) aún tienen consultas StudentGroup sin estado/período; validar casos históricos y no cambiar el modelo de promoción sin pruebas. La previsualización/promoción actual usa matrículas de grupo sin acotar período y transacción usa delegates que no interceptan soft-delete; requiere ciclo dedicado. Revisar eliminación de grupo/grado/colegio que puede eliminar expedientes en cascada y políticas de reactivación; NO operar en datos reales. En paralelo conceptual, directorio Docentes sigue truncado a 20 y sus totales/asignaciones requieren proyección paginada. Mantener prioridad alta a seguridad/rendimiento/arquitectura/tutorías de todos los roles, terminar lint y continuar las demás prioridades originales.
- No migraciones, cambio de dependencias, despliegue ni cambios en main/producción. NO-GO hasta resolver P0 y CI.

### Verificación

- CI #126 (388d6b6) completó 6/7 jobs; únicamente lint frontend falló (27 errores / 45 avisos).
- Baseline nuevo: 5/5 fallaron (historial, cambio, retiro, concurrencia, directorio). 8/8 en dos ejecuciones dirigidas; prueba adicional de Super Admin incorporada en suite completa. Pruebas reales PostgreSQL/Nest, fixture desechable. Respuestas 409 por vista obsoleta y prueba de rollback, auditoría, acceso del docente, búsqueda/aislamiento/paginación probadas.
- Suite backend final: 661/661 unitarias, 214/214 integración (+9; 13 suites, 338.8 s), 2/2 Redis, 4/4 Nest E2E. Suite legada académica 19/19 dirigida aparte (no sumar al total estándar). Lint backend, Prisma validate, build Nest exit 0; TypeScript frontend exit 0. Lint frontend **26 errores / 45 avisos** (antes 27/45), sin nuevas infracciones o reglas silenciadas. Las dos pasadas dirigidas de navegador aprobaron (48.2 s y 30.7 s); la suite completa lo verifica de nuevo sobre el build final.

- Playwright completo final **98/98** (+1, 7.3 min), total estándar local **979 pruebas** (661+214+2+4+98).

- Build Next final exit 0; conserva el aviso previo de Edge Runtime obsoleto.

## Ciclo 26 — 2026-12-30 13:23 COT — Corrección post-merge y promoción/matrículas vigentes

### Integración a main solicitada por el propietario

- PR #4, 35 commits, integrada a main en b0819d365db62ba4b5e8e16dd2121b3cd04a4cc1 (ciclos 1–25). Árbol del corte 694e41917c5f2a494883a724814fdb5ccf3704b6. Rama de trabajo nueva: work/rec-final-2027-c26-29; siguiente integración al terminar ciclo 29, luego cada cuatro ciclos. No se despliega directamente ni se ejecutan migraciones/datos reales; Render rec-backend estaba conectado a rama distinta a main. No cambiar configuración de los servicios.
- Main CI #128: 5/7 jobs aprobados, integración 213/214 y lint frontend pendiente. El fallo observado fue una aserción de búsqueda de grupo por «10A» que encontró 2 en vez de 1. El código confirma que la consulta también busca en códigos CUID aleatorios de estudiantes, por lo que esa aserción podía fallar legítimamente; el log no identifica la segunda fila exacta. No se eliminó la búsqueda por código ni se relajó el test: se fijaron códigos sintéticos deterministas para los otros 25 estudiantes, se comprueba identidad exacta de la fila de grupo y se prueba por separado búsqueda de código. Prueba afectada aprobada junto a la regresión dirigida. No afirmar que main CI ya está verde: se comprobará el nuevo PR y corregirán los fallos pendientes.

### P0: promoción, matrícula vigente y acceso

- Reproducción con PostgreSQL real/API Nest: los seis casos nuevos fallaban antes de cambiar servicios. La simulación y promoción leían todas las matrículas del grupo (incluyendo cerradas, retiradas y de otros períodos); updateMany modificaba sus filas históricas, y createMany skipDuplicates podía cerrar una matrícula sin crear destino. Una fila legacy ACTIVE en período cerrado aún autorizaba horarios/observaciones y rendimiento del grupo.
- Un único predicado reutilizable para matrícula operativa: no eliminada, ACTIVE, endedAt null, período activo del mismo colegio, grupo y estudiante vigentes del mismo colegio/rol. Se usa en directorio/matrículas de Académico, rosters, horario, creación de observaciones, consulta docente con matrícula actual y rendimiento del grupo/roster. Estudiante conserva lectura propia de observaciones anteriores. Las alertas de cambios de grupo/horario solo se generan para estudiantes actualmente matriculados; destinatarios deduplicados, envíos concurrentes acotados a 20. Se retira helper pushToGroup no utilizado. No se cambia política de comunicación ni se afirma revocación instantánea de todas las lecturas en curso.
- Promoción conserva la decisión de Secretaría de quién repite, y la semántica actual de mover dentro del período activo. No automatiza aprobación ni impone criterio SIEE. DTO real con IDs/arrays validados, fuente única, destinos de grados/colegio correctos, repetidores del padrón vigente, límite explícito de 1000 alumnos por operación. Previsualización y escritura comparten el mismo plan y conteos, incluyendo fuentes múltiples hacia un destino. Conflicto 409 si el destino tiene una matrícula histórica del mismo período, si hay matrículas activas incompatibles o si cambiaron lista/período desde la simulación; no se omiten duplicados ni se pierde origen. No modifica filas de otros períodos ni de retirados. Bloqueos de usuarios en orden estable, luego colegio exclusivo, revalidación de actor/epoch/familia, recomputar plan y comparar ids exactos; actualizar únicamente los ids actuales, insertar todas las nuevas matrículas y auditar en lote dentro de la misma transacción. Pruebas incluyen dos confirmaciones concurrentes, entrada nueva tras simulación y destino histórico incompatible.
- Rendimiento/notas: el expediente selecciona matrícula actual y, sin período activo, conserva lectura del histórico cerrado cuando procede; deja de mezclar registros asociados explícitamente a otro período con el expediente/roster actual. Se conservan lecturas de registros legado sin offering por compatibilidad (no se atribuye a un período desconocido). Nota en matrícula anterior se rechaza; sin offering no se crea ningún registro parcial. Hallazgo P0 adicional: StudentAcademicRecord tiene UNIQUE (studentId,groupId,subjectId), NO incluye el período; el upsert previo podía sobrescribir un registro de otro período del mismo grupo/materia. Protección temporal 409 si existe offering de otro período (historial intacto); no es solución definitiva: priorizar migración revisable y prueba de coexistencia de períodos en ciclo 27, luego transacción de la escritura completa de notas/evaluaciones con bloqueo de matrícula/período, auditoría y pruebas de rollback/concurrencia. No modificar política de notas, pesos o escala a ciegas. Mientras se resuelve, una calificación del nuevo período que colisione con registro previo se debe rechazar, no sobrescribir.

### P1: flujo de promociones de Secretaría

- Se cargan grados (con grupos) una sola vez; se deriva destino/origen del catálogo; cancela solicitudes antiguas al cambiar origen y muestra fallo de roster explícito con reintento, no “Sin estudiantes” falso. Solo permite seleccionar grupos consultados. Requiere simulación válida de la selección exacta, con snapshot de ids de alumnos y período devuelto; cambiar selección/repetidores/destino invalida la simulación. Confirma mediante transacción real, bloquea durante operación, elimina barra de progreso ficticia y diferencia simulación de confirmación; error 409 obliga a actualizar matrícula, no reenvía automáticamente. Texto del manual actualizado a período activo y verificación de nombres/cantidad, respaldo/decisión institucional.
- Playwright dirigido comprueba fallo 502 de roster (deshabilita selección), recuperación, simulación obligatoria, invalidación al cambiar repetidor, alta concurrente real que invalida simulación (409 sin mover a nadie), nueva simulación y promoción real de dos estudiantes conservando al repetidor. Verifica responsive 320/390/768/1024/1440 sin overflow. Se utilizan tres cuentas/grupos/grades sintéticos en BD desechable, nunca escuelas reales.
- Lint frontend baja de 26 a 24 errores (45 avisos), sin silenciar reglas; mejora efectos redundantes y estado derivado de esta ruta. Seguimiento de videos/tutorial dinámico se mantiene pendiente.

### Verificación y siguiente paso

- 6/6 casos iniciales fallaron antes de la corrección. Pasadas dirigidas 7/7 y 9/9 (incluida la prueba de main, y dos escenarios adicionales de concurrencia/promoción y notas). Suite unitarias 661/661. Lint backend y TypeScript frontend exit 0; ambos servicios probados sólo local en PostgreSQL/Redis desechables. No modifica esquema, lockfile ni servicios de producción.
- Próximo: P0 **historial de notas por período** (migración y transición sin pérdida en fixtures de esquema previo, contratos Prisma/servicio/UI y transacción de notas con rollback), resolver autorización a nivel de asignatura y carreras de lectura/escritura que quedan; eliminar 24 errores lint pendientes. Directorio Docentes (primera página truncada, contadores y solicitudes) sigue P1 alta a continuación. Mantener todas las prioridades, incluidas Redis, seguridad y control plane, diseño y los tres tutoriales. NO-GO de producción hasta corregir y verificar.

- Handoff técnico para ciclo 27: el índice antiguo nace en 20260304130000_add_student_academic_records; academicOfferingId se añadió nullable en 20260320000400_phase4_academic_record_normalization. Los tres accesos por composite key están en PerformanceService (precheck y dos upserts, el segundo para nota final). Revisar scripts de backfill/seed que podían enlazar filas a offering y FK onDelete SetNull. No asignar historial sin datos concluyentes; evaluar constraint única por estudiante/oferta y constraint separada para filas legado sin oferta (Prisma nullable/índices parciales, verificar en sandbox), y protección al borrar ofertas con expedientes. Verificar invariantes grupo/materia/período/colegio entre offering, StudentGroup, EvaluationGrade y StudentAcademicRecord. Los dos upserts y metadatos de evaluaciones deben ser transaccionales; auditar explícitamente dentro de la tx, porque los delegates de transacción no heredan interceptores. Reproducir concurrente, oferta inactiva/periodo que cambia, rollback después de error de evaluación; probar coexistencia real de registros de dos períodos con mismos estudiante/grupo/materia, select correcto y conservación de filas previas antes/después de migración. Mantener protección temporal hasta que el nuevo modelo esté comprobado.

- Resultado final local: **988 pruebas estándar** (661/661 unitarias, 222/222 integración en 13 suites, +8 y 226.9 s; 2/2 Redis; 4/4 Nest E2E; 99/99 Playwright, +1, 6.8 min). Dos ejecuciones dirigidas de navegador aprobaron (41.2 s y 21.9 s). Prisma validate/build Nest exit 0, lint backend exit 0, lint frontend 24/45 (2 errores menos), TypeScript frontend exit 0. Sin pruebas en servicios reales.

- Build Next final exit 0 (aviso previo de Edge Runtime obsoleto).

## Ciclo 27 — 2026-12-30 14:23 COT — Expedientes por período y escritura atómica

### P0: integridad del historial académico

- PR #5, ciclo 26 (`239b373`), CI #129 completado: **6/7**, integración recuperada y los demás jobs aprobados salvo lint frontend. Main sigue `b0819d3`; el corte de integración será ciclo 29.
- Reproducción en PostgreSQL 15.20 desechable con migraciones previas: la unicidad por (estudiante, grupo, materia) rechazaba un registro del siguiente período. La protección temporal del ciclo 26 evitaba sobrescribirlo, pero bloqueaba el caso legítimo. Migración `20261230193000_academic_record_per_offering`: unicidad por estudiante/oferta (la oferta ya identifica grupo, materia y período), índice único parcial para registros sin oferta, y FK compuesta que exige correspondencia exacta del grupo y materia con la oferta. Restrict impide borrar/cambiar el contexto de una oferta con expedientes vinculados. No se inventa período para registros NULL, no se cambia el contenido de ninguna nota existente.
- La migración se aplica en transacción SQL; preflight rechaza discrepancias de oferta, grupo, materia, colegio o período existentes, en lugar de corregirlas automáticamente. La prueba de actualización desde esquema previo sembró una fila incorrecta permitida por FK anterior, verificó que la migración se negaba y que la fila permanecía intacta; retiró únicamente esa fila sintética y reaplicó la migración. Las notas histórica y legado, la evaluación y sus identificadores quedaron **idénticos**; la nota nueva del mismo estudiante/grupo/materia en otro período coexistió. Duplicados e intento de borrar oferta con notas rechazados. Segunda reproducción con script versionado `test/migrations/academic-record-period-upgrade.ts` (before/after, usa guardia y tres URLs de integración verificadas; snapshot de fixture exclusivamente sintético). Migración completa desde cero y `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`: sin diferencias. La constraint parcial se verifica en test real.
- Preparación de migración (NO realizada sobre datos reales): antes de un futuro staging/producción, probar snapshot sanitizado, verificar el preflight y resolver discrepancias con evidencia del colegio, backup y restauración comprobados, ventana sin escrituras porque la migración toma lock exclusivo e instala índices. No revertir agregando la antigua unicidad después de que existan registros de varios períodos: fallaría o requeriría destruir historial. Preferir corrección hacia delante o recuperación de backup si se requiere rollback previo a escrituras. No activar despliegues ni cambiar servicios. Todavía falta proteger operaciones de borrado de grupo/grado/materia que pueden alcanzar expedientes por otras FK; el flujo de eliminación institucional existente solo reordena la eliminación de registros antes de ofertas y elimina la consulta redundante de evaluaciones después de borrar ofertas, no se amplía permiso de borrado.
- Se retira reasignación indiscriminada de notas NULL a la oferta activa en dos scripts históricos de seed. Backfill de fuente de nota consulta únicamente el enrollment del período exacto y omite registros sin oferta atribuible. No se ejecutan esos scripts en ningún colegio ni se afirma que reconstruyan datos que ya se perdieron en el pasado.

### P0: guardar notas y evaluaciones

- Antes varios upserts y escrituras de plantillas/notas independientes: si una evaluación posterior fallaba quedaban cambios parciales. Ahora una transacción ReadCommitted con locks de actor/estudiante ordenados, colegio compartido, grupo y asignación docente compartidos, matrícula vigente, período ACTIVE (también lock de fila para cierre directo), grupo-materia/materia activa del colegio, y oferta activa/visible bloqueada para serializar orden de plantillas. Revalida membresía, rol, tenant, epochs y familia de sesión. Profesor sin dirección/asignación de materia no escribe; Secretaría de colegio puede guardar; Super Admin y estudiante no se añaden a los roles del endpoint. Conserva semántica previa de asignaciones de grupo/materia; falta auditar coherencia con TeacherOfferingAssignment y el ciclo de vida de esas asignaciones por período.
- Solo un upsert final de expediente por oferta, después de evaluar y calcular nota; se preservan campos opcionales omitidos en UPDATE (las ausencias no se reinician por omisión), se auditan en lote los cambios de nota/expediente y eliminaciones en la misma transacción. DTO acota hasta 100 evaluaciones, IDs positivos, tipo de evaluación válido, peso 0–100; rechazo de evaluación duplicada y ajena a la oferta con rollback. No modifica escala/pesos ni política de aprobación. Menos escrituras redundantes (2→1 upserts de expediente), más lecturas/locks explícitos en favor de integridad; aún no se afirma mejora p95/throughput sin una prueba de carga dedicada.
- API v2 compat recibe `expectedAcademicPeriodId` o `expectedOfferingId` opcional (frontend web los envía en editor simple o competencias). Una vista desactualizada no puede guardar en otra oferta/período aunque sea el mismo grupo. Frontend cancela resultados viejos de carga de grupo, bloquea guardado ante grupo/estudiante incongruente, evita cambiar grupo durante un guardado simple, reutiliza mensaje real de error y corrige contrato de respuesta de upsert. No se afirma que clientes antiguos sin campos esperados protejan toda vista obsoleta.
- Pruebas PostgreSQL/Nest: coexistencia de períodos y legacy, lectura/roster/promedio sin mezcla, rechazo de período visto desactualizado, oferta inactiva, evaluación de otro colegio y duplicada, trigger sintético que falla en auditoría después de escribir (rollback de expediente, nota, plantilla, audit), dos guardados simultáneos (una sola oferta/plantilla/nota con valor consistente), cierre de período que gana la carrera observado con espera de lock real, no guarda nada. Ajuste de prueba de FK para no confundir la violación UNIQUE previa con FK.

### P1: claridad de las notas y experiencia adaptable

- Expediente personal y roster operativo separan `legacyRecords` de `records`. Conteos, promedios, inasistencias, ligas/rendimiento derivado de notas actuales excluyen filas de período desconocido; no se duplican registros de misma materia ni se cargan como formulario actual. Componente compartido de consulta (estudiante al final y docente filtrado por asignaciones), con texto explícito, nota e inasistencias originales, observación, sin permitir edición como período actual. Manual de texto de ambos roles sincronizado. Aún falta una consulta histórica explícita de varios períodos/grupos y revisar lectura autorizada por materia (no añadir permisos nuevos); vídeo y tutorial dinámico no se regrabaron.
- Fixture E2E añade registros sintéticos no atribuidos con nota 1.25 y 9 faltas; se verifica que expediente actual sigue mostrando 3.70 y 0 faltas, histórico separado, editor docente no prellena nota antigua y POST real incluye período esperado. Primera distribución del desplegable legado antes de materias interfería con una ayuda táctil; se movió al final; primera repetición dirigida pasó 16/16 (53.3 s). Segunda repetición encontró overflow transitorio al cambiar de 768 a 1024 con panel abierto: captura mostró sidebar interpolando del ancho móvil; se elimina transición global de anchura (`transition-colors`, también reduced-motion), no se relaja la aserción estricta de scroll y se controla wrap del panel. La suite final verifica ambos roles y tamaños 320/390/768/1024/1440.

### Dependencias: decisión razonada (sin cambiar lockfile hoy)

- Registry npm consultado: CLI `prisma@latest` 8.0.1, `@prisma/client@latest` y `@prisma/adapter-pg@latest` 7.10.1 (las versiones actuales de REC). El [anuncio oficial del 25 dic](https://www.prisma.io/changelog/2026-12-25) confirma disponibilidad general para PostgreSQL y mantenimiento correctivo de Prisma 7 durante 18 meses. [Guía oficial PostgreSQL](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql) y [migración gradual](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental): cambio mayor de cliente, toolchain y gestión de migraciones, no upgrade directo compatible; la CLI nueva ya no ejecuta `prisma generate`, REC depende de ese comando, `migrate deploy`, PrismaService/delegates, auditoría y soft-delete. La guía requiere TS estricto; backend tiene strict:false. Decisión: conservar **7.10.1** en este corte, no arriesgar integridad recién reparada por una major publicada hace cinco días; evaluar una rama/ensayo independiente y migración gradual tras los P0, con medidas reales, pruebas y plan compatible de migración/backup. Pnpm latest del registry 12.31.0 frente a 12.25.1; npm latest 12.2.3, el monorepo usa pnpm. Evaluar cambios de toolchain por separado (no alterar lockfile ni usar npm para sustituir pnpm).

### Verificación y siguiente foco

- Backend final: 661/661 unitarias (41 suites); suite legada dirigida 5/5 aparte; 226/226 integración (+4, 13 suites, 194.643 s); 2/2 Redis; 4/4 Nest E2E. Prisma validate/generate, Nest build, lint backend exit 0. Frontend typecheck exit 0; lint baja de 24 a 23 errores, 45 avisos (sin reglas suprimidas; eliminación de setState síncrono redundante). Pruebas y migraciones siempre en PostgreSQL/Redis desechables.
- P0 próxima unidad **autorización y coherencia de plantillas de evaluación**: revisión estática de AcademicController/Service identifica POST /offerings/:offeringId/evaluations, PUT/DELETE /evaluations/:evalId para PROFESOR/SECRETARIA/SUPER_ADMIN con filtro de colegio pero sin comprobar asignación de la materia ni estado de período; DELETE tiene cascade a EvaluationGrade. Reproducir en API con docente no asignado, oferta cerrada, otro colegio; bloquear pérdida de notas y metadatos de períodos cerrados y carreras con guardado, usar lock común de oferta y autorización, evitar que cambiar peso/título desde un estudiante recalcule mal a otros. Verificar permisos de lectura de notas por materia y no ampliar control plane de superadmin. Pendientes también históricos completos, evitar borrados de grupo/grado con expedientes, señales de ligas acotadas a período, directorio Docentes y restantes errores lint. Mantener backlog general, investigación de colegios y pruebas de todos los roles. NO-GO de producción.

- Verificación navegador final con sidebar sin interpolar anchura: **100/100 Playwright (+1; 5.0 min)**, incluida la regresión estricta de desbordamiento durante cambio de ancho y acceso táctil. Antes 15/16 en la segunda dirigida; no se ocultó el fallo ni se relajaron aserciones. Total estándar local: **993 pruebas** (661 unitarias + 226 integración + 2 Redis + 4 Nest E2E + 100 navegador); script replay de migración y 5 unitarias legadas aparte.
- Herramientas: [pnpm 12.31](https://github.com/pnpm/pnpm/releases/tag/v12.31.0) anuncia mejoras de instalación/memoria y permisos; merece ensayo aislado con lockfile y CI, no cambiar infraestructura en el mismo commit de esquema. [npm 12.2.3](https://github.com/npm/cli/releases/tag/v12.2.3) es actualización disponible para runtime compatible, no el gestor oficial de REC.

- Build Next final exit 0 (aviso previo de Edge Runtime obsoleto). Sin cambio a main, sin despliegue ni datos o secretos reales; siguiente merge al cierre del ciclo 29.

## Ciclo 28 — 2026-12-30 15:13 COT — Evaluaciones compartidas, permisos y edición de notas

### Seguridad e integridad (P0)

- CI #130 del ciclo 27 comprobado 6/7: unitarias, integración, E2E, lint backend y dos guardas correctos; solo lint frontend pendiente. Rama PR #5 continúa desde `0093ee4`; main `b0819d3`, siguiente corte ciclo 29. Cadencia cambiada por Juan David a 50 minutos, sin alterar prioridades, reportes ni conteo de merges.
- Reproducción real en API/Nest/PostgreSQL desechable, **6/6 escenarios de regresión fallaron inicialmente**: profesor de otra materia del mismo grupo podía crear plantilla (201 en lugar de 403); período cerrado permitía crear (201); borrar plantilla calificada devolvía 200 y cascada eliminaba notas; cambiar peso compartido desde otro estudiante se aceptaba y dejaba expediente del primer estudiante obsoleto; lectura docente devolvía notas de materias no asignadas; DTO inline de evaluaciones no rechazaba input inválido.
- Se extrae un único protocolo de escritura académica para plantilla y nota: locks ordenados de usuarios/actor, colegio compartido, grupo y asignación de la materia, período activo, grupo-materia y materia del colegio, oferta activa/visible (lock de oferta NO KEY UPDATE). Los roles de escritura son Secretaría del colegio y docente asignado a materia o director de grupo. Super Admin de plataforma no edita plantillas ni consulta notas individuales. No se amplía el permiso de docentes mediante el espejo de TeacherOfferingAssignment (la asignación operativa vigente sigue siendo TeacherAssignment; revisar sincronización/ciclo completo en siguiente unidad).
- POST/PUT/DELETE de evaluación usan transacciones y revalidan el contexto después del lock; DTO real con título obligatorio recortado, tipos/categorías válidos, peso 0–100, orden entero no negativo acotado; campos ajenos rechazados. Si no se envía orden, se asigna siguiente bajo bloqueo, sin duplicar por carreras. Se conserva el comportamiento de rechazar orden explícito repetido. Auditoría transaccional compartida para creación, modificación y eliminación de plantilla (también desde editor de notas); avisos a alumnos solo tras commit y cambio real. Eliminar una plantilla con notas registradas devuelve 409; borrar una plantilla sin calificaciones sigue permitido. Renombrar una plantilla calificada mediante la gestión explícita de plantilla es posible; cambiar peso/tipo/orden con notas devuelve 409 para no alterar el cálculo ya persistido. No se impone nueva regla de aprobación ni se recalculan promedios históricos automáticamente.
- Edición de nota individual no modifica silenciosamente plantilla utilizada por otros estudiantes: cambios de título/peso/corte/tipo rechazados cuando afectarían otro enrollment; edición legítima de nota con metadatos iguales funciona. Formulario web distingue edición efectiva de metadatos y envía versión de plantilla para conflicto ante vista vieja; clientes antiguos conservan contrato, pero no pueden modificar plantilla que tenga notas ajenas. Editor de competencias envía `updateMetadata:false`; el endpoint valida oferta de cada evaluación y rechaza ambigüedad por título/corte repetidos. Fila nueva en blanco sin ID no borra nota por coincidencia de nombre; quitar nota requiere ID explícito. V1 conserva evaluación Parcial del corte correcto (si orden ocupado por otro tipo/contexto, conflicto sin reescribir); plantillas preexistentes se leen, solo crea/audita las nuevas. Campo `finalOverride` omitido preserva definitiva manual permitida, explícitamente null la quita y vuelve a calculada; omitir ausencias/observaciones no las resetea. Estas garantías se prueban con notas reales sintéticas.
- Lectura de expedientes/roster y sus agregados limita materia a asignaciones efectivas del docente; director de grupo y Secretaría conservan consulta completa del grupo autorizado; alumno solo expediente propio; sin notas individuales para Super Admin. No se aplica solo filtro visual. Listado de ofertas / detalle / evaluaciones usa contexto de colegio, materia, período y grupo autorizado; estudiante solo oferta de matrícula vigente. Si no existe período activo el listado no enumera automáticamente todo el historial, y no toma período global. Se conservan los registros no atribuibles como consulta separada y se filtran por materia de forma equivalente. No se afirma revocación instantánea de lecturas que ya empezaron ni auditoría completa de todas las rutas de la API.

### Frontend y productividad (P0/P1)

- El editor estándar omite GET de ofertas en modo simple (Playwright mide **0** durante carga/guardado/recarga; solo competencias necesita el catálogo). En competencias, carga abortable según grupo/período, error de catálogo con reintento explícito; no se hace doble GET después de guardar fila, solo nueva consulta de ofertas cuando se crea plantilla. No se muestran fallos como catálogo vacío. Error de guardado o creación visible; si guardó y falla recargar, se diferencia de escritura fallida.
- Se elimina hidratación que reseteaba todas las celdas al recibir una consulta, y el efecto que duplicaba estado de plantillas. Vista derivada del snapshot servidor + borradores locales; el editor de competencias envía **solo celdas modificadas** al salir, no reenvía otras notas ni ausencias/observaciones de una vista potencialmente vieja; evita solapamiento de guardados por fila, mantiene borrador de otra fila incluso con refresco real en curso. Rango de notas inválido se comunica (0–5), no se recorta silenciosamente. Estado de guardado con texto accesible; inputs con etiqueta de alumno/evaluación. Se distinguen nota individual y cambios de metadata compartida. Manual textual y descripción/voz del tutorial dinámico en gestión académica actualizados; no se afirma regrabación de vídeo.
- Prueba navegador real: dos alumnos comparten plantilla, intento de editar su título desde alumno individual devuelve 409, borrador queda visible y se puede recargar; nota sola se guarda (updateMetadata:false), alumno distinto retiene nota y peso. Prueba competencias real cambia política en fixture sintético, añade evaluaciones por UI con orden automático, retiene respuesta de la primera escritura mientras edita otra fila y después refresca: segunda nota borrador permanece, payload de cada POST contiene exactamente una evaluación, sin campos no editados; ambas persisten tras recarga, se restablece política y se limpian solo las notas/evaluaciones sintéticas creadas por la prueba. Sin cambios en datos de colegios reales.
- Lint frontend final **21 errores / 43 avisos** (antes 23/45); se eliminan dos efectos de estado duplicado y dos dependencias incorrectas de memo, sin suprimir reglas. TypeScript frontend exit 0. No se afirma mejora de latencia productiva de API ni nuevos resultados de carga representativa; los locks serializan seguridad/plantillas de la oferta y deben medirse antes de optimizarlos.

### Pruebas y próximos P0

- Baseline 6/6 fallidos; primera dirigida 6/6 aprobada. Segunda dirigida 8/9: test de auditoría encontraba eventos de pruebas anteriores porque el historial AuditLog es append-only y los IDs de fixture se reutilizan; se aisló por ID de evento anterior al caso, sin ignorar escrituras nuevas. Suite de regresión final **10/10**, incluyendo creación simultánea sin orden, carrera borrado vs guardado (una de las operaciones pierde; no se pierde nota), versión obsoleta de plantilla, conservación de override y rechazo de Super Admin. Full suite estándar y navegador final se registran abajo.
- Siguiente foco P0 ciclo 29 **integridad de asignaciones y ofertas**: inspección de `assignSubjectToGroup` comprueba grupo y materia por separado, Super Admin tiene scope global (puede asociar materia de otro colegio); la sincronización de GroupSubject/TeacherAssignment con oferta y TeacherOfferingAssignment usa `findFirst` del período activo por scope (global para Super Admin), múltiples escrituras best-effort y catch que oculta fallos. Reproducir explícitamente cross-tenant, período incorrecto, fallo intermedio y concurrencia; usar escuela del grupo/materia/docente comprobada, transacciones/locks compatibles (usuarios→colegio→grupo/materia→oferta) y autorización. `deleteGroupSubject` y `deleteTeacherAssignment` pueden desincronizar relaciones; preservar notas/historial, evitar permiso canónico obsoleto. Revalidar CI y realizar merge autorizado de ciclo 29 si no hay fallo funcional/seguridad/guardas; no desplegar ni migrar producción. También P0 próximo: política de calificación escuela-wide acepta objeto de pesos sin validar claves/números y puede cambiar interpretación de notas de período previo; reproducir y diseñar reglas de vigencia/versionado sin imponer SIEE. Revisar borrado de grupo/grado, permiso de lectura histórico y derivadas de ligas. Mantener demás prioridades (directorio Docentes, lint, Redis, deps, tutoriales, 3D, UX) sin perder contexto. Decisión Prisma7 del ciclo 27 permanece. NO-GO de producción.

- Referencias de criterio de seguridad verificadas: [OWASP API1:2023, autorización de objetos](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/) y [guía de autorización de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html). Un permiso genérico de rol/tenant no sustituye validar el objeto (oferta/materia/matrícula) y la acción en servidor. El hallazgo de REC se fundamenta en las regresiones propias, no en asumir que toda recomendación genérica se aplica.
- Backend final: **661/661 unitarias (41 suites), 236/236 integración (+10, 13 suites, 299.906 s), 2/2 Redis, 4/4 Nest E2E**; 5/5 unitarias legadas dirigidas aparte. Lint backend final exit 0 (ajuste de formato de una prueba y repetición de 77/77 de servicio académico), Prisma validate/generate, Nest build y migración desde cero exit 0. No hay nueva migración ni cambio de dependencias.

- Browser: primera dirigida 9/9 (antes de completar flujo competencias), dos dirigidas posteriores 10/10 (1.1 min cada una, la última con código definitivo), suite completa final **102/102** (+2; 6.8 min). Total estándar **1005 pruebas locales** (661 unitarias + 236 integración + 2 Redis + 4 Nest E2E + 102 navegador). Next build final exit 0 (aviso previo Edge Runtime obsoleto); TypeScript frontend exit 0; lint frontend 21/43 exacto. No se cambió main ni se desplegó. Próxima integración solicitada al finalizar ciclo 29.

## Ciclo 29 — 2026-12-30 16:03 COT — Currículo, asignaciones docentes y corte de integración

### Integridad y seguridad (P0)

- CI #131 del ciclo 28: 6/7 jobs aprobados, único fallo lint frontend (21 errores/43 avisos conocidos); PR #5 desde `59f5e9a`, main `b0819d3`. Reproducción antes de modificar código en PostgreSQL/Nest desechable: **7/7 regresiones fallaron**. Super Admin podía vincular grupo de A con materia de B (201), una vinculación válida de A podía tomar período activo de B, triggers sintéticos que fallaban al crear oferta/espejo devolvían éxito pese a cambios parciales, retiro de materia eliminaba vínculo/permiso de forma incoherente, retiro docente podía dejar espejo operativo y DTO inline no rechazaba entrada inválida consistentemente.
- DTO real para asignar materia/grupo y docente/grupo/materia, IDs enteros positivos y whitelist. Se conserva el permiso existente de Secretaría/Super Admin para configurar catálogo/asignación (NO se amplía a notas); escuela autoritativa del grupo, se comprueba materia y docente del mismo colegio. Revalida identidad/rol/epoch/familia de sesión, cuenta y colegio activos; locks usuarios en orden → colegio exclusivo → grupo/materia → período activo exacto (también excluye cierre directo). Se reutiliza el protocolo de autenticación/bloqueo del ciclo 28, sin duplicar roles de edición de notas. No usa scope global como selección de período.
- Asignar materia/crear currículo, oferta y sincronizar docentes válidos de la pareja es una transacción explícita. Se elimina catch best-effort que ocultaba errores. Si no hay período activo se permite configurar la relación y asignación global sin crear oferta ni usar período de otro colegio. Asignar docente valida rol/cuenta/escuela; si la relación grupo-materia nunca existió la crea coherentemente (compatibilidad API anterior), si fue retirada explícitamente requiere reactivar materia primero. Reutiliza mismo GroupSubject/AcademicOffering y TeacherAssignment, crea espejo actual por lote, actualiza punteros legacy actuales y audita cambios en transacción. No reescribe evaluación, estudiante, nota ni período anterior. Repetición/concurrencia resulta en una sola relación/oferta/espejo. No se crea automáticamente matrícula ni política al activar período; provisión de ofertas a partir de currículo vigente al rollover sigue P0 próximo (hoy la activación no materializa automáticamente).
- Retirar materia desactiva GroupSubject, desactiva únicamente ofertas no cerradas de la pareja, retira TeacherAssignment operativo y espejos no cerrados, conserva ofertas/expedientes/notas y espejos históricos de períodos cerrados. Reasignación explícita vuelve a activar el mismo vínculo y oferta actual, sin revivir automáticamente docentes retirados. Retiro docente usa pareja y teacherId, no solo puntero legacy que podría apuntar a período cerrado; elimina espejo operativo incluso en ese caso, conserva el histórico de cierre. Auditoría de vínculos/offerings/asignaciones/espejos (en lote cuando corresponde) atómica. Lecturas de materias, grupo/roster y horario respetan isActive; horario no crea/edita nuevas entradas con relación desactivada. Listas de asignaciones limitadas a Secretaría/Super Admin con contexto real o profesor propio, docente activo y materias/grupos del colegio. Ofertas del docente: período activo del colegio del docente por defecto; sin período no enumera todo histórico automáticamente, oferta en curso retirada no se presenta operativa; consulta explícita de oferta histórica sigue separada. No se afirma que todos los catálogos legados ya hayan sido reparados ni revocación instantánea de lecturas iniciadas.
- Reproducciones finales en API: cross-tenant Super Admin 403, selección del período del colegio correcto y caso sin activo, rollback completo con dos triggers de error, retire/reactive sin pérdida del registro real, espejo legacy de período cerrado retenido y espejo activo revocado, dos confirmaciones concurrentes idempotentes, carrera nota vs retiro (si se confirma nota se conserva; si se retira primero se niega guardado), IDs inválidos/campos ajenos 400. Pasadas 7/7 y **10/10**. No migración nueva, no modificar datos reales; la base local se instala desde cero con migración ya probada del ciclo 27.

### P1: Secretaría, comprensión y recuperación de fallos

- Confirmación de retirar materia en Resumen explica que se retiran asignaciones docentes/oferta actual, **no** notas ni historial. Botón bloqueado mientras responde, mensaje del servidor si fallo y no retira visualmente una fila hasta éxito. Individual de materia confirma éxito real/error y actualiza cache cargada sin duplicar. Directorio docente utiliza idempotencia de la API en vez de bloquear por cache posiblemente vieja, deduplica la fila, no inventa una lista completa si no estaba consultada. Retiro docente confirma alcance y preservación de historial; error visible, bloqueo durante operación. Fallos consultando materias/asignaciones tienen reintento y no se muestran falsamente como cero resultados. Manual de Secretaría actualizado (Académico y Docentes); no se afirma regrabación de video. Browser dirigido prueba fallo 502 al quitar, conserva relación visible, reintento real con retiro de docente y reactivación sin permisos restaurados; anchos 320/390/768/1024/1440. Segunda pasada añade fallo/reintento del listado docente.
- Mantiene todas las prioridades: próxima unidad P0 materializar en activación el currículo/asignaciones vigentes de *ese* colegio con transacción/locks, sin copiar calificaciones ni matrículas automáticamente; contrastar tipo de período y autonomía escolar. Reparación de inconsistencias legadas requiere preflight de relaciones cross-tenant y revisión con evidencia (no adivinar, no borrar histórico). También falta proteger borrado de grupo/grado con notas y revisar política de calificación por período. Directorio Docentes P1/P0 rendimiento sigue truncado a 20, y `getTeacherLoadSummary` todavía descarga asignaciones y cuenta en JS; verificar agregación DB y excluir vínculos inconsistentes/sensibles (mismo tenant docente–grupo–materia), directorio paginado con métricas institucionales como Estudiantes. Mantener restantes prioridades, incluida UI/UX/tutoriales, Redis, deps y experiencia 3D. NO-GO de producción.

### Comprobaciones de corte

- Confirmación de despliegue previo al merge: PR #5 base main `b0819d3`, rama `work/rec-final-2027-c26-29`, 3 commits antes de este ciclo y mergeable=true. Único workflow `.github/workflows/ci.yml` sin acciones de despliegue/release; Render conectado a repo Rec en rama `fix/audit-2026-11-11-critical` (auto deploy en esa rama, NO main); consulta de proyectos Vercel por repo devuelve ninguno en cuenta conectada. No cambiar configuración ni servicios, no migrar ni tocar base real. GitHub CI final exacta y merge se verifican después de terminar las pruebas locales.

- Referencia técnica de diseño de concurrencia: [bloqueos explícitos de PostgreSQL 15](https://www.postgresql.org/docs/15/explicit-locking.html). El bloqueo por fila de colegio es compartido para notas y exclusivo para cambiar configuración; mantiene compatibles las referencias FK que solo requieren key-share. La compatibilidad se verifica con la carrera real de retiro/guardado. No se han ensayado p95 de alta masiva ni carga de varios colegios en esta unidad. No se eliminan horarios, materiales o temarios existentes al retirar una materia; revisar su visibilidad histórica y el flujo de reorganización sin cascadas destructivas.
- Backend final: **661/661 unitarias (41 suites), 246/246 integración (+10, 13 suites, 340.192 s), 2/2 Redis, 4/4 Nest E2E**; lint backend exit 0, Prisma generate/migración local desde cero y Nest build exit 0. TypeScript frontend exit 0; lint frontend se mantiene 21 errores/43 avisos (ninguno nuevo, sin suprimir reglas). Playwright dirigido 5/5 en ambas pasadas (53.5 y 42.2 s); suite completa y Next build pendientes de concluir en el momento de este apunte.

- Resultado final navegador **103/103 (+1; 7.4 min)**. Total estándar **1016 pruebas locales**, 661 unitarias + 246 integración + 2 Redis + 4 Nest E2E + 103 navegador. Next build exit 0 (aviso previo Edge Runtime obsoleto), TypeScript exit 0; lint frontend permanece 21/43, backend exit 0. Preparar commit y esperar CI funcional/seguridad del SHA exacto antes del merge solicitado.

## Ciclo 30 — 2026-12-30 16:53 COT — Activación de períodos, currículo vigente y panel de plataforma

### Corte anterior confirmado

- PR #5 quedó integrada por merge commit `57613d6732fc4d39fcd55792119d33ef2a10ad15` (árbol exacto `408063469f2d9239cbdf2fbe8e4d16fba565cabc`). CI de main #133 run 52844584277: 6/7 jobs correctos, incluyendo pruebas funcionales, integración, E2E, guardas y lint backend; solo lint frontend **21 errores/43 avisos** confirmado directamente en log. Nuevo trabajo aislado `work/rec-final-2027-c30-33`, desde ese merge, y siguiente corte autorizado al terminar ciclo 33. No despliegue ni mutación de servicios o bases reales.

### Integridad del cambio de período (P0)

- Reproducidos cuatro fallos iniciales en Nest/API/PostgreSQL desechable: activar por Secretaría no materializaba ofertas y docentes, crear activo por plataforma tampoco; un trigger sintético de fallo en el espejo docente no provocaba rollback porque el espejo no se escribía; reactivar un período con oferta retirada dejaba el puntero docente apuntando al anterior. **4/4 regresiones fallaron en baseline**, primera dirigida 14/14 tras aprovisionamiento. Segunda dirigida 17/18: el test de retiro usaba una ruta incorrecta (404; URL real `/academic/teachers/assignments/:id`); se corrigió el test, sin relajar sus aserciones. La suite ampliada final 21/21 incluye otros casos.
- Un único protocolo de transición de período para ambas API. Reutiliza revalidación de actor/rol/tenant/epochs/familia de sesión y orden de locks usuario → colegio exclusivo → catálogo de ese colegio. Activar o crear activo cierra otros períodos solo del colegio y materializa, en la misma transacción, ofertas del currículo operativo vigente (GroupSubject) y espejos de docentes válidos (TeacherAssignment). Se valida que grupo, grado, materia y período sean del colegio. Inconsistencia cross-tenant en currículo activo/oferta destino devuelve 409 con mensaje genérico, sin copiar ni borrar relaciones corruptas. Materia archivada/retirada, docente archivado/no profesor o de otro colegio no gana ningún permiso. Un vínculo docente sin currículo válido no inventa materia; sigue pendiente diagnosticar relaciones legadas en el directorio.
- Aprovisionamiento SQL parametrizado **8 sentencias por colegio** (preflight, locks de catálogo, seis escrituras set-based con auditoría en CTE), sin consultas/escrituras fila a fila. Oferta nueva conserva horas semanales del vínculo; oferta ya existente desactivada/archivada no se revive automáticamente. En el período que vuelve a ser operativo se retiran espejos obsoletos y desactivan ofertas sin currículo vigente, sin borrar evaluaciones o notas. Se actualiza el puntero legacy de docente solo para asignaciones del colegio y se reconcilia espejo actual, preservando espejos de otros períodos cerrados; la activación repetida no duplica filas, no reintenta inserts existentes y no añade auditorías falsas. Filtro de docentes en lectura anidada de ofertas evita filtrar nombres de otro colegio desde punteros legados corruptos. No se cambia la semántica actual de un período activo por colegio ni la autorización individual de notas del Super Admin.
- Cambio de período no copia estudiantes/grupos matriculados, calificaciones ni plantillas; no implica promoción automática. Los registros previos siguen intactos; prueba compara expediente/nota/relación histórica exactos. Si el colegio quiere continuar alumnos entre períodos del mismo año, requiere flujo explícito de matrícula con vista previa y confirmación de Secretaría (no autorización de plataforma para promover o leer notas). Se registra fecha de cierre automático, se limpia al reactivar y se auditan creación/activación/cierre/retirada de borrador, junto con cambios de currículo, oferta y asignación. Cierre usa el mismo lock que activación y notas. Borrado plataforma se limita a **borrador nunca activado y sin dependencias**; se bloquea fila de período FOR UPDATE antes de verificar referencias para que no pueda destruir matrícula, notas, temarios, recuperaciones u otra historia por cascada. Carrera borrar borrador vs activar permite exactamente un resultado válido; nunca desaparece período confirmado. Pruebas concurrentes de activar dos períodos con currículo mantienen un solo activo y punteros coherentes.
- Medición dirigida final con PostgreSQL 15.20, Redis 7.4.7 y Nest local, datos ficticios: 20 grupos × 10 materias (200 ofertas, 20 docentes) **193 ms** en activación y **105 ms** en repetición; 100 grupos × 10 materias (1000 ofertas, 20 docentes) **283 ms** y **217 ms**. Son muestras sintéticas individuales de duración HTTP completa en este entorno, no p95 ni garantía productiva; el número de sentencias de aprovisionamiento no aumenta con cardinalidad. No se añade índice sin medir, no se cambia esquema ni dependencias en este ciclo.

### UX del Super Admin y controles reales

- Antes el panel de períodos vivía dentro de un contenedor visible solo en desktop: en móvil el botón no mostraba la función. Extraído a componente dedicado con un colegio seleccionado, independiente del ancho. Consulta cancelable, estado vacío solo tras éxito, error local con reintento, controles deshabilitados ante consulta fallida/operación pendiente, bloqueo de duplicados. Si la creación fue confirmada pero falla actualizar la lista, informa claramente éxito de escritura y lectura desactualizada; reintentar consulta no repite POST. Formularios con etiquetas y fechas, confirmación de activar/cerrar o borrar borrador, explicación de preparación curricular sin copiar matrículas/notas. Gestión de período activo/cerrado conserva historial; solo borrador tiene acción eliminar. Formato de fecha UTC evita desfase de día en Colombia. Panel recibe foco al abrir, permite cerrarlo y volver al botón de origen.
- Corregido desbordamiento real de Super Admin a 320 px (primera Playwright dirigida falló tras completar exitosamente el flujo API/UI). Ajustados anchos, padding, controles de provisión/filtrado y panel; segunda dirigida 1/1 (13.1 s), anchos **320/390/768/1024/1440** sin desbordamiento. Fixture aislado de plataforma con login real, colegio sintético separado y secretaría propia. Falla 502 en lectura, POST y refresco posterior al POST exitoso; conserva formulario/estado, reintenta lectura sin segundo POST extra, confirma vía sesión real de Secretaría que existe oferta activa, docente y ninguna evaluación. No se usan colegios reales. Se eliminan dos efectos duplicados de página/filtros del panel de plataforma; página efectiva derivada y cambios de filtro por evento. Lint dirigido de los dos componentes y prueba exit 0; lint frontend total baja de 21 a **19 errores/43 avisos** sin supresiones. Manual textual Secretaría actualizado con paso tras activación; no se afirma nuevo video ni tour de plataforma.

### Investigación de flujos (P1) — 30 dic, evidencia adicional

- El [SIEE de la I.E. Concejo de Medellín, p. 25 de su cartilla pública](https://www.concejodemedellin.edu.co/images/Documentos/CARTILLA_IECM_-_Manual_-_SIE.pdf) describe tres períodos ponderados 33/33/34 para una jornada, cuatro de 25% para otra y dos de 50% en CLEI 5/6. En contraste, el [SIEE 2026 de Corazonistas Bogotá](https://www.corazonistabogota.edu.co/circulares/sistema-de-evaluacion-2026/) establece cuatro períodos ponderados 20/20/30/30 con componentes propios de nota y nivelaciones. El [Decreto 1075 compilado, fuente oficial](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=77913) enmarca el SIEE institucional, evaluación y seguimiento; no se presume una regla única de corte/promoción para todos. Son ejemplos reales de configuraciones diferentes, no obligación de implementar una de ellas literalmente ni validación jurídica completa.
- Conclusión de producto: REC actualmente tiene un único activo por colegio, útil para un calendario homogéneo, pero **no basta para todos los colegios con jornadas/CLEI distintos**. Separar año lectivo, calendario/jornada y períodos/cortes a futuro merece diseño y migración prudente; no quitar índice ni permitir múltiples activos globales sin redefinir alcance de matrícula, horario, materiales, recuperaciones, notas, permisos y transacciones. No usar pesos fijos ni recalcular periodos anteriores con política global nueva. Para no obligar a matricular uno a uno cada corte, priorizar asistente opcional de continuidad dentro de mismo año/calendario: propuesta de grupos/estudiantes válidos, excluye retiros/archivados, detecta conflictos, muestra conteos y permite confirmar con Secretaría; no copiar notas, no promocionar ni aplicar reglas institucionales por suposición. Diferenciar cambio de período de cambio de año/promoción. La investigación justifica mantener activación segura y no automatizar política escolar todavía.

### Siguiente unidad (P0/P1)

- Directorio Docentes y carga real: `secretaria/docentes/page.tsx` usa `usersApi.list("PROFESOR")` y filtra en cliente una sola página (el total y búsqueda pueden ser falsos); verificar meta real de `ListUsersQuery` y reutilizar patrón de directorio Estudiantes/Usuarios. Reproducir >20/>100 docentes y búsquedas externas a página, errores, selección masiva acotada y no perder borradores/estados; evitar descargar censo innecesario o seleccionar docentes ocultos. `getTeacherLoadSummary` descarga todas las filas TeacherAssignment, reduce en JS y luego consulta usuarios por IDs sin comprobar tenant de usuario: reproducir fuga de nombre/ID cross-tenant en fixture corrupto. Agregar en DB con joins que obliguen mismo colegio docente–grupo–grado–materia, currículo vigente y docente activo; verificar estabilidad de orden, límites, cardinalidad y métrica útil. Revisar también lecturas/permisos ligados a TeacherAssignment sin GroupSubject activo (incluyendo `academicSubjectScope`, materiales/temarios/horarios), no convertir puntero/caché en grant y no borrar historial para reparar inconsistencias.
- P0 pendientes próximos: DTO y validación server-side de fechas/rangos/metadatos de períodos en ambas API (UI ya valida rango; no confiar en UI); política de calificación validada/versionada por período/jornada, preservación y acceso histórico de informes y protección de borrado de grupo/grado; diagnóstico de relaciones legadas y flujos de material/temario al cambiar período. No afirmar que todos los módulos o políticas están resueltos. Mantener Redis, versiones razonadas, arquitectura frontend/backend, seguridad, productividad, tutoriales, ligas, imágenes/3D y preparación staging. Próxima integración tras ciclo 33. **NO-GO producción** mientras queden P0/lint/validaciones finales.

- Verificación final estándar: **1028 pruebas locales aprobadas** = 661/661 unitarias (41 suites; 20.466 s) + 257/257 integración (13 suites; 275.304 s) + 2/2 Redis real + 4/4 Nest E2E + 104/104 Playwright (7.1 min). Dirigida final ampliada períodos/rollover 21/21 (28.284 s), regresión móvil Super Admin 1/1 corregida tras fallo de ancho inicial. Prisma validate/generate, las 51 migraciones desde cero con guardas y conexiones locales verificadas, Nest build y Next build exit 0, TypeScript frontend exit 0; lint backend exit 0, lint frontend 19 errores/43 avisos (antes 21/43; dirigido a archivos modificados exit 0). No se cambió lockfile/esquema, no se probó producción. Aviso previo de Edge Runtime de Next sigue pendiente.

## Ciclo 31 — 2026-12-30 17:43 COT — Directorio docente, carga y permisos basados en currículo

### Estado y reproducción

- Desde PR #6 `ef644f20a1eea562a71a60e615c800a06ca95889`, rama `work/rec-final-2027-c30-33`; main sigue `57613d6732fc4d39fcd55792119d33ef2a10ad15`. CI #134 confirmado 6/7, único fallo lint frontend 19 errores/43 avisos; pruebas, guardas y lint backend aprobados. Siguiente merge autorizado al terminar ciclo 33.
- Reproducción API/Nest/PostgreSQL sintético: 3/3 regresiones iniciales fallan (carga docente contaba vínculos cross-tenant, retirados, archivados o sin currículo; lista docente mostraba permisos obsoletos; límite/DTO de carga no aplicados). Reproducción navegador real con 105 docentes: respuesta API `meta.total=105`, la página original mostraba **20 docentes**, sin paginación/búsqueda integral. Regresión móvil/escritorio nueva falló en baseline y pasó en primera dirigida corregida (19.1 s).
- Tras corregir resumen/lista/permisos académicos, nueva prueba de material confirmó lectura directa de un material con vínculo retirado **200**; primer intento POST era 400 por omitir `visibility` (DTO estaba bien); se completó payload de prueba, no se relajaron aserciones. En la primera corrección de autorización directa apareció otro defecto real: **OR vacío dentro de AND de Prisma se elidió**, y GET lista devolvió material del docente sin ningún par válido (no fallo de frontend). Se reprodujo y se corta explícitamente antes de ejecutar consulta sin pares. Lista de temarios también devuelve vacío explícito. Prueba ampliada de curriculum retirado niega crear, consultar y borrar material/temario por docente obsoleto; conserva filas históricas.
- Ampliación P0 corroboró dos escenarios adicionales: profesor con vínculo retirado todavía accedía a horarios, desempeño/observaciones y permitía escritura de feedback; feed institucional incluía nombre de docente de otro colegio y vínculos retirados. Se añadió control de rol y límite del feed (ruta antes solo JWT). Baseline ampliada 2 fallos/6 aprobadas; dirigida final **8/8** (13.518 s). Pruebas con dos colegios, rol/usuario, currículo activo/retirado, ausencia de vínculo, materia archivada, puntero/espejo legacy, y roles de plataforma. No se eliminan datos legados.

### Backend / seguridad / consultas (P0)

- Se define predicado SQL parametrizado reutilizable `teacherCurriculumScope` de la relación operativa Docente–Grupo–Materia: usuario profesor activo, mismo colegio en docente/grupo/grado/materia, materia no archivada, colegio activo, y unión por **par exacto** con GroupSubject vigente; no se toma academicOfferingId (puntero legacy) como grant. `readTeacherCurriculum` devuelve pares/estado, `hasTeacherCurriculum` verifica EXISTS con una fila para lectura de grupo/grado/subject. Se admite diagnóstico (no permiso) de vínculos inválidos por falta de currículo dentro del mismo colegio, sin revelar IDs/nombres de otro colegio. Se mantiene dirección de grupo como permiso existente independiente, no se amplía privilegio.
- `getTeacherLoadSummary` sustituye descarga de todas las asignaciones y segundo lookup de usuarios por **una agregación DB**, COUNT y orden estable (cantidad desc, teacherId asc). DTO opcional limit 1–100 validado, sin romper cliente previo que consulta todo; panel solo pide top 8. Medición real local con 105 docentes y 1050 vínculos sintéticos: top 8 **48 ms, 556 bytes** de JSON frente a 7456 bytes de la respuesta compatible sin límite (92,5% menos transferencia de esta respuesta). No se midió latencia previa con igual fixture ni p95 productivo; el DB retorna solo 8 agregados al panel, antes la API traía todas las filas de asignación y luego IDs de usuarios. El panel lo denomina asignaciones por docente, no carga horaria.
- `listTeacherAssignments`: docente solo currículo válido; Secretaría/Super Admin configuración puede identificar fila sin vínculo activo con campo `curriculumActive:false` y retirarla sin tocar historia. Oculta vínculos cruzados y sujetos archivados. `academicSubjectScope` de lectura de notas/oferta usa currículo vigente; lista de espejos de docente no otorga acceso operativo desde espejo stale, incluso sin pares válidos; se mantiene consulta explícita metadata de períodos cerrados, sin usarla como grant para notas.
- Materiales/temarios: lectura de listado y detalle, creación/subida y edición/borrado del autor pasan por par vigente. No se permite OR vacío como filtro de seguridad; no se activa ni borra automáticamente material anterior. Contexto de estudiante usa matrícula del período ACTIVO del colegio (no fila histórica ACTIVE de período CLOSED). Avisos se dirigen a destinatarios actuales, únicos y del colegio mediante helper común. Prueba verifica material anterior no consultable por matrícula cerrada, material vigente sí visible, notificación no llega desde grupo anterior al estudiante que continuó en otro grupo. No se declara atomicidad de creación de material y enlace a la oferta: sigue best-effort y merece transacción/procedencia en ciclo posterior.
- Horarios y desempeño agregado utilizan EXISTS de currículo real para docente no director, incluyendo lectura de grupo, estadística y ranking de grado; observaciones/feedback usan mismo criterio al crear/leer grupo o alumno, y docente autor retirado ya no edita o elimina observación histórica. No se toca historial ni lectura del alumno propio. El feed de actividad institucional ahora **solo Secretaría**, servicio y guard, límite positivo acotado; consulta docentes vigentes mismo colegio y filtra alumnos/recuperaciones/grupo por relaciones tenant-coherentes. Corrige texto de registro de cuenta (no afirma matrícula) y enlace a directorio válido. No se extienden permisos de plataforma para datos individuales.
- Nota de compatibilidad: pruebas positivas legadas con TeacherAssignment directa sin GroupSubject no representaban configuración válida tras ciclos 29–30. Se añaden explícitamente vínculos reales al fixture desechable que debía representar docente asignado, sin cambiar expectativa 201/200 ni aflojar seguridad. Nest E2E inicial tras extender desempeño obtuvo 403 correcto para fixture sin currículo; se completa ese fixture y se repite, sin relajar prueba de roles.

### Frontend, productividad y QA (P0/P1)

- Secretaría/Docentes usa API existente `/users` con role=PROFESOR, page/limit=20 y q validada. Debounce 300 ms, resultado atado a búsqueda, no muestra página previa como nueva, error separado del catálogo de grupos, reintentos; total real incluso >100 y búsqueda busca en todo colegio. Grupos catálogo completo mediante API paginada previa y cancelación de consulta de grupos. Selección masiva limitada a página visible; filtros/página limpian selección, borradores de grupo/materia por ID docente se conservan. Bloqueo de acciones durante escritura/refresco/error, confirms masivos, procesamiento secuencial para no saturar lock exclusivo del colegio (20 máximo seleccionable por página, cada operación idempotente; endpoint masivo transaccional a evaluar después). Fallos conservan selección fallida y mensaje por docente, reintentar no repite éxito; caché de filas deduplica pares y reconsulta al desplegar. Se marca vínculo sin materia vigente como no operativo.
- Dashboard corrige censo docentes y estudiantes: consulta 1 fila + meta de total real en vez de array truncado a 20. Carga top8 DB evita ordenar/recortar arreglo en cliente, key por teacherId (no nombre duplicado). Si no hay respuesta no inventa censo vacío. Manual textual Secretaría actualiza búsqueda, paginación, asignación por página, reintento y vínculos retirados. No se grabó vídeo distinto.
- Fixture navegador dedicado catálogo 105 docentes/105 grupos/105 materias. Verifica 20 visibles de 105, página2 con 502/reintento sin datos falsos, búsqueda de docente #001 fuera de primera página y página de 100, preservación de borradores y selección sin docentes ocultos, escritura real con fallo 502 y reintento, persistencia al recargar, bulk parcial 2 docentes (1 falla) y reintento solo fallido, anchos 320/390/768/1024/1440. Nótese que la ruta API de registro retorna 201 idempotente, el mensaje masivo indica asignaciones confirmadas, no afirma todas nuevas.

### Pendientes próximos (P0/P1)

- Recuperaciones: revisar `ensureGroupViewAccess` que todavía usa TeacherAssignment sin currículo y StudentGroup sin período activo. Distinguir acceso grupal operativo vs historial personal de recuperación solicitado/asignado (no retirar derecho a consultar propio historial ni imponer criterio de SIEE); probar stale/tenant/cierre/rol y relaciones de profesor en solicitudes/actividades.
- Super Admin y privacidad: revisar rutas aún globales de observaciones individuales por alumno y agregados/ranking que puedan incluir nombres de menores, además de datos anidados legacy de feedback. No afirmar que el control plane ya está completamente separado. Mantener solo métricas operativas de colegios; conservar historia/auditoría y aplicar scope explícito por rol. Feedback create/update y material create/enlace a oferta aún requieren atomicidad de autorización vs escritura, bloqueo común y pruebas de concurrencia; actualizar feedback fortalezas/mejoras con transacción, verificar notificaciones a actuales. No mutar producción.
- Períodos: DTO/validación de rango y metadatos server-side; políticas de calificación versionadas, protección de borrado de grupo/grado, continuidad curricular de alumnos y calendarios por jornada (evidencia de colegios ya registrada 30 dic). Directorio más ergonomía para >100 grupos: selector remoto/filtrado si medición demuestra coste; no descargar directorios completos. Auditoría de Redis, frontend/backend, refinamiento visual/3D, tres tutoriales y preparación staging permanecen en backlog, prioridad según solicitud. Nueva investigación diaria al siguiente día local. NO-GO producción y siguiente corte al ciclo 33.

### Hallazgo adicional sobre carga y horarios (P1, fuentes del 30 dic)

- [Decreto 277 de 2025, fuente oficial](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=259896) y [comunicado del Ministerio de Educación](https://www.mineducacion.gov.co/portal/salaprensa/Comunicados/423797:Gobierno-del-Cambio-comprometido-con-el-bienestar-y-la-dignificacion-de-la-labor-docente): en establecimientos educativos oficiales, la organización de jornada/tiempo académico y actividades complementarias es distinta del número de materias o grupos. No asumir esta regla como idéntica en privados ni dar asesoría jurídica, ni codificar un límite universal de horas por docente.
- [Gestión académica, Colegio Santa Lucía](https://www.colegiosantalucia.edu.co/gestion-academica/): coordinación elabora carga y horarios según intensidad de las asignaturas y revisa diseño curricular; [PEI 2025 Colegio Cooperativo Comunal de Funza, apartado asignación académica](https://codefunza.edu.co/images/colegio/PEI2025.pdf#page=181) articula perfiles, cursos, horas y horarios en matriz de logística para reducir reproceso. [Circular oficial del Colegio de Santa Librada](https://www.santalibrada.edu.co/wp-content/uploads/2022/02/Circular-011-CORRECCIO%CC%81N-Asignacio%CC%81n-acade%CC%81mica-GRUPOS-v2-Secundaria-y-Media.pdf) muestra que en cursos compartidos se acuerda quién registra valoración atendiendo intensidad; es un ejemplo institucional, no regla universal, y no se extraen datos identificables de docentes.
- Recomendación propia: conservar métrica de vínculos grupo–materia como censo operativo (ya correctamente rotulado), **separarla** de minutos/clases realmente programados, intensidad prevista y actividades complementarias. Futuro control de horario debería comparar `GroupSubject.weeklyHours` con bloques efectivos de `WeeklyScheduleEntry`, distinguir materias sin horario, solapamiento de docente/grupo y clases compartidas, y admitir distintas jornadas/calendarios/longitudes de bloque. No multiplicar horas previstas por todos los docentes de una materia compartida ni inferir salario o carga laboral legal; proponer alertas verificables configurables y vista previa/exportación para coordinación. Considerar responsable de valoración en co-docencia como opción institucional auditable, no retirar automáticamente permisos legítimos ni duplicar registros. Aporta productividad real frente a añadir indicadores decorativos.

### Rendimiento Prisma/PostgreSQL medido y migración aditiva (P0)

- Al comprobar el plan multiinstitución no se asumió que agrupar en SQL bastaba: el índice único actual comienza por teacherId; la consulta de pares grupo–materia del colegio hacía un Index Only Scan de ese índice **1000 veces**, con 146.390 bloques compartidos hit. Ensayo local con PostgreSQL 15.20, 40 colegios, 20.500 TeacherAssignment totales, objetivo 100 grupos/10 materias/105 docentes/1000 vínculos, top 8. Primera comparación de índice experimental local, revertido al cierre, mediana de cinco EXPLAIN ANALYZE (BUFFERS) **323,951 ms → 11,979 ms**, mismos resultados. Se justificó índice B-tree adicional por orden **groupId, subjectId, teacherId**, no quitar unicidad teacher-first ni índices existentes. Esto también beneficia conciliación del par grupo–materia, retiro y consultas de pertenencia por grupo; no se afirma una ganancia numérica en esos otros caminos sin medirlos.
- Se añade `20261230225800_teacher_assignment_pair_index` y su representación Prisma. Única sentencia `CREATE INDEX CONCURRENTLY` para no bloquear escrituras ordinarias durante construcción; no usar IF NOT EXISTS que ocultaría índice inválido, no envolver en transacción. [PostgreSQL 15 CREATE INDEX](https://www.postgresql.org/docs/15/sql-createindex.html) y [guía Prisma Migrate/pgfence](https://www.prisma.io/docs/guides/integrations/pgfence) explican el coste/locks y creación concurrente; se verificó compatibilidad con Prisma **7.10.1 real** por migrate deploy, no por suposición ni docs de Prisma 8.
- Upgrade real desde las 51 migraciones del SHA anterior en DB desechable con las 20.500 asignaciones pobladas: mediana **258,141 → 11,629 ms (22,2×)**, hits 146.390→9.310 (~93,6% menos), ninguna lectura de disco en estas muestras calientes. Prisma deploy de migración aditiva exit 0, índice `indisvalid=true/indisready=true`, huella y número exacto de filas preservados, mismo top 8. Se versiona y repite script `test/migrations/teacher-assignment-pair-index.ts before|after <snapshot-file>` con las guardas y query fragment real de producción: segundo ensayo **337,199 → 13,364 ms (25,2×)**, los mismos 20.500 registros (incluidos IDs, punteros y fechas) y ocho resultados idénticos. Ambos replay dieron `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`: No difference detected. Medición de plan y muestras locales sintéticas (no latencia HTTP productiva/p95). Se conserva el costo de mantener un índice extra en escrituras, justificado por evidencia, no por índice ciego.
- Preparación futura: construcción concurrente puede esperar transacciones largas o dejar índice inválido tras fallo; revisar volumen y locks en staging, verificar validez en catálogo y plan de recuperación. Si falla antes de aplicarse, resolver solo tras inspección/limpieza del índice inválido (drop concurrente en ventana autorizada); si se quiere revertir después de aplicado, nueva migración para retirar índice, no modificar historial. No se ejecutó contra producción ni se cambió configuración de despliegue.

- Verificación final con migración nueva aplicada desde cero (52 migraciones, guardas locales): **1037 pruebas locales aprobadas** = 661/661 unitarias (41 suites, 11.432 s) + 265/265 integración (13 suites, 227.832 s) + 2/2 Redis + 4/4 Nest E2E + 105/105 Playwright (5.6 min). Dirigida final ampliada 8/8, dos dirigidas de directorio 1/1 (19.1 y 21.0 s), dimensiones 320/390/768/1024/1440. Nest E2E corregido tras adecuar fixture curricular, no omitir aserciones. El primer build navegador al reensayar la migración incluía config temporal del replay y dio TS6059; retirados exclusivamente archivos temporales y recompilado desde cero con código definitivo. Prisma validate/generate, Nest build, Next build, TypeScript frontend y lint backend exit 0; lint frontend sigue **19 errores/43 avisos** sin supresiones ni nuevos errores en archivos modificados. Replay de índice previo→nuevo verificado adicionalmente, sin tocar datos de producción. Aviso Edge Runtime de Next pendiente, dependencia Prisma permanece 7.10.1.

## Ciclo 32 — 2026-12-30 18:33 COT — Recuperaciones, historial, privacidad y concurrencia

### Reproducción y criterios

- Base exacta PR #6 `2ec25993f430887af2269763ad4a68fe5516947b`, árbol `23f5bc5adf26c51ad2e938a22b6ec166c14d66c2`; main `57613d6732fc4d39fcd55792119d33ef2a10ad15` sin cambios. CI #135 comprobado: 6/7, todos los guardas, lint backend, unitarias, integración y E2E success; único fallo lint frontend 19 errores/43 avisos. Próximo merge autorizado al terminar ciclo 33.
- Cinco regresiones HTTP/WebSocket dirigidas en PostgreSQL 15 local **5/5 fallaron inicialmente**: plataforma consultaba estadísticas, actividades, mensajes y observaciones de alumnos (200), podía escribir mensajes (201) y borrar feedback (200); al probar con adjunto privado real también se verificó el acceso indebido. Una asignación retirada aún daba 200 en lista/estadística grupal sin solicitudes propias y permitía aprobar/enviar mensajes. Con matrícula retirada aún se permitían mensaje y aprobación. En el primer fixture de corrupción se intentó crear una fila con docente/estudiante de otro colegio y los triggers existentes la rechazaron correctamente (no se deshabilitaron); se reprodujo la relación de **materia** ajena que esos triggers no validan: creación real 201 y lectura de solicitud inválida 200. También se comprobaron registros hijos históricos de autores/actividades ajenos. En socket real, admin conectado al namespace privado, nuevo join con materia corrupta y entrega incluso después de corrupción: `[true,true,1]` vs esperado `[false,false,0]`. Segunda baseline 5 fallos reales, primera dirigida corregida 5/5.
- Dos regresiones de configuración separadas: 10 POST concurrentes (dos por colegio, cinco colegios) para primera configuración dieron dos HTTP 500 por cálculo global `MAX(id)+1` y check-then-create. Subida de horario con `text/html` fue 201 y entre tres subidas simultáneas de dos colegios hubo 500. Después del cambio: 10/10 config y 3/3 archivos válidos, HTML 400, unicidad por periodo y bytes exactos por colegio.
- Browser real con 23 solicitudes creadas vía cookies/BFF: estudiante mostraba solo **20**, el KPI decía total 20 y la completada de página 2 desaparecía incluso al filtrar. Regresión inicial falló. El docente usaba idéntico cliente truncado y dependía de asignaciones vigentes para acceder al historial. También se encontró por inspección que el chat creaba mensajes optimistas sin ACK y borraba el borrador aunque no hubiera conexión o autorización; Configuración de Secretaría congelaba `config.active` al cargar y sugería automáticamente siete días cuando no existía fecha final. No se extrapola la ventana formal a todas las actividades de apoyo ni se impone una duración SIEE. La plataforma mantiene su papel de administrar colegios, no acceso a expedientes privados.

### P0: seguridad e integridad

- Nuevo `recoveryRequestTenantWhere` y `canReadRecoveryRequest`: exigir coherencia de colegio en grupo, grado, materia, estudiante y docente, y no eliminado. Lectura histórica preserva participantes/materias archivados dentro del colegio; Secretaría institucional ve casos de su colegio, estudiante solo propios, docente solo solicitudes asignadas. Grupo operativo requiere dirección/currículo válido o, únicamente para docente, existencia de historial propio (siempre filtrado por teacherId); sin esa relación se rechaza, no se concede acceso a la clase completa. Se añade endpoint paginado `/recovery/requests/assigned` y resumen propio para docente, incluso si ya no tiene grupos vigentes. Super Admin no accede a stats individuales, actividades, chat, adjuntos ni observaciones de alumnos, ni a desempeño académico grupal/ranking por grado por rutas de aplicación; conserva administración de instituciones. No afirmar control plane completamente separado: auditar otras rutas académicas/metadata y relaciones anidadas.
- Para operaciones de estudiante/docente, además de actor/solicitud y ventana formal abierta se verifica con consulta parametrizada exacta matrícula del colegio **ACTIVE**, no finalizada/archivada, período académico activo, materia vigente no archivada y par docente–grupo–materia, con vínculo GroupSubject del período actual o legacy sin puntero. Las filas antiguas no se eliminan ni se convierten automáticamente en otra solicitud. Secretaría puede resolver explícitamente históricos institucionales; orientación académica continua fuera de ventana sigue en Observaciones. Adjuntos y mensajes de filas hijas de otro colegio no se leen ni modifican, ni se entregan via socket. Compartimos predicado de historia entre HTTP y SocketAccessService, incluidas entregas a rooms ya conectadas; no se confía en Redis para autorización. El servicio de mensajes valida body no vacío y máximo 2000 para ambos namespaces (DTO HTTP no era suficiente), devuelve ACK de error de dominio y elimina comprobación repetida y segunda consulta de solicitud. Notificación genérica de mensaje sin vista previa del contenido de conversación; destinatario debe seguir siendo usuario no archivado del mismo colegio.
- Se conserva el control DB ya existente de estudiantes/docentes de tenant en RecoveryRequest; hallazgo pendiente: trigger no comprueba todavía materia/grado ni todos los hijos. El servicio ahora falla cerrado, no se borran/reparan automáticamente registros inválidos. Importante: **RecoveryRequest aún no contiene academicPeriodId**; no se infiere procedencia histórica por fecha o por la matrícula actual. Caso legacy con el mismo par y estudiante en nuevo período podría mantenerse operacional; diseñar vínculo nullable, pruebas de upgrade y mecanismo explícito de continuidad de acuerdo con SIEE. No declarar resuelta carrera entre autorización y escritura de solicitudes/actividades/mensajes: los checks son frescos pero no atómicos con todo write. Priorizar siguiente ciclo: locks de institución/usuario/solicitud en orden constante, transacción + auditoría explícita (interceptores de Prisma no envuelven delegates dentro de transacción), estado/cancelación condicional, notificar después de confirmación; reproducir cierre/retiro simultáneo. Mantener facultad de Secretaría y no modificar notas ni historia.
- Descargas de horario y adjuntos: `Content-Disposition: attachment` (Express evita encabezado manual de filename), `Cache-Control: private, no-store`, `nosniff` conservado en BFF. Horario solo tipos coherentes con selector PDF/PNG/JPG/Word, tope 10MB; MIME legado no permitido se sirve como datos opacos descargables, jamás HTML inline. Adjunto preserva formatos históricos permitidos y usa la misma protección. No afirmamos comprobar contenido real ni antivirus (MIME declarado por cliente no es garantía), queda validar firmas/escaneo, path con raíz confinada, retención y almacenamiento multiinstancia de archivos. No borrar archivos anteriores al reemplazar (lectores pueden estar descargando); limpiar únicamente nuevo archivo cuando publicación falla. Verificadas descargas reales con encabezados y bytes, no producción.

### Configuración Prisma/PostgreSQL y eficiencia

- `activeRecoveryWindow` hace **una consulta SQL con LEFT JOIN** y misma instantánea del período activo/config (antes dos consultas duplicadas por servicio). Devuelve id del período académico incluso si todavía no tiene ventana. UI de Secretaría distingue falta de período activo de ventana sin configurar y envía expectedAcademicPeriodId; si durante la edición cambia el período, backend 409, no escribe en el nuevo y UI exige refrescar. Mantener compatibilidad con clientes legados que omiten expectedAcademicPeriodId; nueva interfaz sí lo envía. Configuración y horario usan `upsert` con unique academicPeriodId dentro de `withInstitutionPeriodLock`, revalida actor/sesión/colegio y coordina cambios de período; no se realiza I/O de archivo bajo lock DB y se rechaza publicación si período cambió durante la subida. Desaparece el cálculo global de IDs manual. Sigue pendiente expectativa explícita del período de pantalla en multipart horario antes de pulsar publicar.
- Migración aditiva de reparación de secuencias `20261230234000_recovery_setting_sequences`. No cambia modelo ni filas. PostgreSQL ya tenía secuencias desde migración 20260401, pero el código anterior asignaba IDs manuales; solo cambiar a default sería inseguro con datos previos. Lock corto en ambas tablas con lock_timeout 5s; `ALTER SEQUENCE RESTART WITH` transaccional al máximo entre MAX(id)+1 y high-water de secuencia real, nunca retroceder. [PostgreSQL 15 ALTER SEQUENCE](https://www.postgresql.org/docs/15/sql-altersequence.html) y [funciones de secuencia](https://www.postgresql.org/docs/15/functions-sequence.html); [Prisma v7 upsert](https://www.prisma.io/docs/orm/v7/reference/prisma-client-reference); [OWASP File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html). En upgrade real guardado de 52→53 migraciones, 20 RecoveryConfig y 20 RecoverySchedule sintéticas con ids manuales 5000–5019 / 8000–8019 y high-water config 10000; **40 filas idénticas** antes/después, nuevos IDs **10001/8020**, Prisma diff sin drift. Script reproducible `test/migrations/recovery-setting-sequences.ts before|after <snapshot-file>`, exige flag y tres conexiones locales reales. Primer ensayo detectó institución por defecto creada por migración, no datos externos: la verificación correcta exige settings vacíos; replay final pasó. Nuevo DB desde cero 53 migraciones. Preparación futura: coordinar migración y arranque de API **sin coexistencia de escritores antiguos MAX+1** (quiesce de configuración/horario únicamente), confirmar secuencias y permisos, reintentar si lock_timeout. No retroceder secuencia ni modificar datos de producción, no ejecutar deploy.
- `currentRecoveryRequestIds` set-based: página acotada, misma validación actual usada para flag y write, sin N+1 por solicitud. `statsByGroup`/docente asignado obtienen totales/estados/tasa de **un groupBy, antes 3 queries**; stats alumno dos queries (groupBy + avg), antes 3. Medición de alternativas equivalentes reales PostgreSQL local, 20 colegios, 10.000 solicitudes, objetivo 500 y página 20; siete muestras después de warmup, IDs/estado idénticos: validar 20 por separado secuencialmente vs conjunto **520,22→28,37 ms (18,3×)**; no afirmar que baseline anterior hacía 20 comprobaciones (no las hacía), es comparación de diseño para nuevo flag. Agregación previa de tres consultas con filtros equivalentes, concurrentes, vs una: mediana **9,74→7,09 ms** (27,2% menor en ensayo), 3→1 round-trips; no latencia productiva/p95. Script guardado `test/performance/recovery-page-scope.ts`, datos sintéticos y mismos resultados en cada muestra. Redis no se introduce como cache de permisos ni se añade dependencia.

### UX y QA (P0/P1)

- Estudiante y Docente muestran páginas de 20 con total real y filtrado **servidor**, navegación Anterior/Siguiente, estado de carga/error/reintento separado y contadores completos del resumen en vez de contar página visible. Docente puede elegir todas sus solicitudes (incluido histórico) o grupo vigente; puede consultar histórico si ya no tiene asignaciones. Se muestra grupo y caso de solo consulta; no se permite operar en UI matrícula/asignación retirada aunque ventana abierta. Backend autoriza siempre. Hook reutilizable con claves por usuario/grupo/estado/página, AbortController para no contaminar datos por respuestas tardías, navegación limpia; solicitudes, grupos/materias y detalle con errores honestos. Formularios previenen doble envío al crear solicitud y conservan borradores de mensaje por id. Chat espera ACK del servidor y deduplica id con eventos en tiempo real, no inventa envío optimista, retiene borrador tras fallo y ofrece actualizar mensajes (evitar repetir ante ACK perdido). No se promete delivery offline ni exactamente una vez si se perdió ACK; pendiente idempotency key de mensaje.
- Configuración Secretaría usa reloj compartido: cambia de próximo a activo y finalizado sin refresh, no forzar siete días; Activar ahora prepara inicio y exige fin elegido, extensión posterior al cierre actual; fallo de red y caso sin período activo explícitos, reintento. Hora local del dispositivo indicada; definir zona institucional configurable en futuro. Horario maneja 404 vs red, reintento, tipo/tamaño, estado publicación, preview de PDF/img y descarga del resto; object URL con ciclo de vida, archivo nuevo fallido no pierde selección. Manual textual de 3 roles y guía dinámica (texto/voz existente) Docente/Estudiante actualizados; no se grabó vídeo. Se respetan anchors Driver.js, responsive, teclado, labels, mensajes accesibles. Reducido lint frontend de 19→11 errores, mismos 43 avisos, sin supresión (se eliminan efectos de setState y reloj impuro de las 4 pantallas).
- Pruebas browser: caso histórico previo de Secretaría y ventana cerrada, 23 solicitudes de docente/estudiante (primera y segunda página, filtro de completada más antigua, red 502 y retry, 320/390/768/1024/1440), chat real en dos contextos, confirmación de un único mensaje en DB, retirar asignación real via API y prueba de borrador conservado ante 403, ambos roles aún consultan histórico y acciones deshabilitadas. Restaura asignación de fixture. Secretaría reloj simulado explícitamente en browser sobre ventana API real (próximo→activo→finalizado), activar ahora no inventa cierre ni guarda automáticamente, fallo de red de horario distinguido, rechaza HTML, publica PNG sintética, verifica bytes y encabezados BFF y responsive. Primeros intentos dirigidos tras corrección encontraron localizadores ambiguos (comentario duplicado en p/textarea, estado de conexión junto a botón y alert global de Next), ajustados a elementos semánticos exactos, no se relajaron aserciones. Dirigidas corregidas 3/3 en 40,3 s y repetición exacta 3/3 en 45,1 s.

### Pendientes siguientes (P0 y merge ciclo 33)

- Cerrar atomicidad de recuperación (período/config, crear/status/cancelar/escrituras, adjuntos y mensajes); añadir pruebas de carrera y auditoría transaccional, diseñar procedencia explícita por período sin inventar backfill ni política SIEE. Backend aún permite escritura de legacy con mismo par en otro período si sigue vigente; confirmar qué continuidad quiere un colegio y mantener salida de Secretaría. Revisar trigger DB de materia/periodo/hijos, permisos de observaciones anidadas y atomicidad de fortalezas/mejoras/enlace material-oferta.
- Dashboard docente/estudiante todavía usan `listGroupRequests/listMyRequests` que descartan meta, métricas y tendencias truncadas; Docente hace 1 request recuperación por grupo. Aprovechar resumen propio y agregar actividad semanal acotada a DB, pendientes recientes y error explícito; medir N+1 y consultas, no descargar historial completo ni falsificar censo. Pendientes de fechas/políticas de grados y periodos, protección borrados, Redis y dependencias (Prisma 8 es mayor, no actualizar a ciegas), 11 lint restantes, flujos funcionales, imágenes/3D, tutoriales y preparación staging. Siguiente integración autorizada ciclo 33: verificar SHA, CI, auto-deploy Render/Vercel y conflictos antes de merge, mantener trabajo serial. Producción NO-GO.

### Investigación adicional de procesos institucionales (P1, 30 dic COT)

- [MEN, Sistema Institucional de Evaluación de los Estudiantes](https://www.mineducacion.gov.co/1780/w3-article-397381.html?_noredirect=1): autonomía institucional para definir SIEE, incluyendo criterios según nivel/grado. No existe una única duración universal para una recuperación.
- [Colegio Militar General Santander, SIEE 2026, sección 6](https://colmilgeneralsantander.edu.co/assets/docs/siee-2026.pdf#page=21) prevé refuerzo durante el proceso y recuperación de dificultades de un período en la primera semana del siguiente; además nivelación y remedial de fin de año. [Colegio Jorge Eliécer Gaitán, SIEE 2026, sección 6.1](https://coljgaitan.edu.co/wp-content/uploads/2026/03/SIEE-Col-Jorge-Eliecer-Gaitan-2026.pdf#page=15) contempla recuperación del período inmediatamente anterior, registro en informe posterior y ajustes según necesidades educativas. [I.E. José Celestino Mutis, Apartadó](https://iejosecelestinomutis.edu.co/actividades-de-recuperacion/) describe nivelaciones durante el período siguiente y refuerzo de primaria antes de jornada. [Colegio Stella Maris, SIEE 2026, p. 9](https://colegio-stellamaris.edu.co/wp-content/uploads/2026/01/SIEE.pdf#page=9) realiza superación dentro del período vigente y no cambia valoración final de otro período. Son ejemplos reales de prácticas **distintas**, no obligaciones aplicables a todos los colegios.
- Conclusión propia: una futura relación de RecoveryRequest con período no debe significar automáticamente que solo se puede atender mientras ese mismo período esté activo. Separar **período académico evaluado** (origen de la dificultad/resultados, relación histórica) de **ventana de recuperación operativa** (autorización, calendario institucional, responsables, puede ser posterior). Modelar la política/continuidad explícita por colegio y permitir apoyo a una dificultad previa sin alterar expediente de otro período ni ampliar accesos de docente retirado. No inferir por fechas superpuestas ni imponer notas, ponderaciones, número de intentos o siete días. Secretaría/coordinación configura apertura y cierre, puede autorizar continuidad/reasignar responsable con audit trail; docente ve tareas pendientes propias y estudiante ve qué período/materia está recuperando, fechas, evidencias y resultado. Incentivo funcional: reducir trabajo manual y evitar que el cierre académico borre apoyo pendiente. Priorizar atomicidad y trazabilidad antes de añadir nuevos tipos de plan o reglas de calificación. Es una decisión de diseño fundamentada para siguiente unidad, no una funcionalidad que afirmemos ya implementada.

**Verificación final local:** 1048 pruebas aprobadas = 661/661 unitarias (41 suites, 14,993 s) + 274/274 integración (13 suites, 242,894 s) + 2/2 Redis real + 4/4 Nest E2E + 107/107 Playwright (6,0 min). Repeticiones dirigidas 3/3 en 40,3 y 45,1 s. instalación frozen lockfile, Prisma 7.10.1 generate/validate, 53 migraciones desde cero y replay 52→53 con preservación/ausencia de drift, Nest y Next production build, frontend TypeScript, lint backend, guard Node/shell y tests de reglas de secrets aprobados. Lint frontend **11 errores/43 avisos** (antes 19/43), sin supresiones ni nuevos errores/avisos de las pantallas corregidas. Aviso Next Edge Runtime pendiente. Los únicos archivos temporales de Playwright/replay quedaron fuera del índice; ninguna base real, cuenta real, deploy ni cambio de configuración de infraestructura. El repo sigue NO-GO hasta resolver backlog P0 y lint restante.

## Ciclo 33 — 30 dic 2026 (19:23 COT): escrituras de recuperación atómicas y formularios que no inventan datos

Base del corte: PR #6, rama `work/rec-final-2027-c30-33`, SHA `9db270987ac39dd77b5dcf73524cff619fbb1c61`, main `57613d6732fc4d39fcd55792119d33ef2a10ad15`. CI previo #136 6/7, solo lint frontend 11 errores/43 avisos, Next build/TypeScript, pruebas y guardas correctos. Corte solicitado cada 4 ciclos; no es despliegue ni aprobación de producción.

### P0: reproducir carreras y corregir autorización/escritura

- Pruebas dirigidas con HTTP y PostgreSQL 15 desechable, otra conexión mantiene la mutación sin confirmar, inicia operación de recuperación y confirma: **3/3 baseline fallaron** (cierre de ventana permitía crear HTTP 201 en vez de 400; retiro de matrícula permitía aprobar HTTP 200 en vez de 403; cancelación de estudiante borraba una solicitud que otro proceso acababa de aprobar, HTTP 200 en vez de 403). Se reprodujo el error real, no solo una hipótesis de código. Después del primer cambio 3/3 aprobadas. Se amplió a cinco carreras: mensaje durante baja del currículo y creación mientras se archiva materia directamente; **5/5 dirigidas aprobadas**. En todas se comprueba resultado, registro conservado/ausente y ausencia de notificación indebida. Los 2 casos añadidos posteriormente no se contabilizan como baseline reproducida.
- Creación, cambio de estado, cancelación de solicitud y mensaje HTTP/Socket pasan ahora por transacción ReadCommitted. Reutilizamos la validación de actor/sesión/épocas y locks de escritura académica: usuario(s) por ID ascendente → institución compartida (configuración, período y currículo usan exclusiva) → materia vigente compartida (protege también borrado lógico directo) → fila de solicitud con `FOR NO KEY UPDATE`. Creación bloquea estudiante, no todas las cuentas del colegio; los otros writes bloquean participantes para coordinar retiro de matrícula, cambios de identidad y solicitud concurrente. Primera lectura de la solicitud identifica a participantes dentro del tenant, no otorga permiso de escritura; después de adquirir locks se relee y se aplica acceso operativo vigente o intervención histórica de Secretaría. Si cambió identidad de la solicitud, conflicto explícito; si se canceló, 404. No se hace I/O de Firebase/Socket/archivos durante la transacción. Se mantiene mismo permiso de Secretaría y política histórica, sin imponer origen del período académico; no se infiere procedencia.
- Borrado de solicitud en tx explícitamente lógico `deletedAt`, no `delete` físico (los interceptores globales PrismaService no se aplican dentro de tx). Auditoría CREATE/UPDATE/DELETE de expediente en la misma transacción, con actor/colegio, estado, identidad de referencias, puntaje, fechas y presencia de comentario; no duplicar texto privado de motivo/comentario en audit log. Contexto HTTP IP/agente cuando está disponible. Las notificaciones se crean sólo tras commit, incluido mensaje y cancelación; en unidad, fallo de auditoría rechaza operación y no notifica. No se cambian transiciones de negocio ni se promete entrega exacta de notificaciones; posible orden de entrega distinto tras commits concurrentes, falta outbox/idempotencia. El chat conserva ACK del ciclo anterior y ya no depende de permiso de una lectura obsoleta.
- Consulta/lock selectivo y parametrizado, no Redis como fuente de verdad ni lock global. Fuentes: [PostgreSQL 15 locks de filas](https://www.postgresql.org/docs/15/explicit-locking.html), [aislamiento READ COMMITTED](https://www.postgresql.org/docs/15/transaction-iso.html), [integridad con locks explícitos](https://www.postgresql.org/docs/15/applevel-consistency.html), [Prisma 7 transacciones](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions). El costo de locks/round trips adicionales se justifica para evitar corrupción: **no se midió una ganancia de velocidad**; medir latencia y contención con varios colegios, varias solicitudes por docente y conexiones limitadas en siguientes ciclos. Todas las operaciones siguen en infraestructura local desechable.
- Pendiente importante: actividades crear/editar/eliminar y adjuntos aún necesitan el mismo lock del expediente + relectura del hijo; archivo fuera de transacción y publicación atómica, limpiar solo archivo nuevo fallido, proteger raíz y contenido. Borrados directos de grupo/grado (actualmente hard delete con cascadas) pendientes de protección contra pérdida académica. Diseñar vínculo explícito período evaluado vs ventana operativa según evidencia SIEE c32, sin backfill inventado. No declarar todas las carreras de recuperación cerradas.

### P0/P1: frontend más seguro y entendible

- Extraído `useKeyedQuery` genérico de recuperación existente, sin duplicar lógica: resultado asociado a identidad/clave/revisión; aborta al cambiar identidad/reintentar; deriva carga/error del resultado, evita setState síncrono y respuestas tardías. Sigue exportando alias anterior en recuperación. En crear material, grupo→materia se filtra por par real de asignación docente; al cambiar grupo se borra materia anterior, no se muestran materias de otros grupos; envío requiere par exacto válido, no inventar asignación vacía ante error 502. Reintento conserva formulario; labels asociados a selects/título/URL y select materia deshabilitado hasta escoger grupo. No confía exclusivamente en UI: API ya valida par/currículo.
- Política de notas: antes, GET fallido mostraba valores por defecto y permitía sobrescribir configuración real (SIMPLE), incluso sin haberla leído. Componente monta editor solo con respuesta satisfactoria asociada al usuario, estados carga/error honestos y botón reintentar; no existe botón Guardar en caso de error. Distingue modo persistido (etiqueta Modo actual) de modo seleccionado (aria-pressed), bloquea cambios mientras guarda. Se agrega señal AbortSignal a lectura API. No se altera la política ni pesos del colegio sin guardar, ni se cambian reglas de puntuación del backend. Faltan política versionada/concurrencia entre dos editores y confirmación de cambios con repercusión académica; continuar P0.
- Lint frontend **11→9 errores**, mismos 43 avisos, sin supresiones, TypeScript aprobado. Quedan horario docente (2), dashboard docente (2)/estudiante (2), temarios docente/estudiante (1 cada uno) y registro masivo (1). Priorizar dashboard: hoy N+1 por grupos y truncamiento de recuperación, métricas/tendencias incorrectas; usar agregados reales, API acotada, estados honestos y aprovechar hook genérico. Revisar registro masivo: validación derivada vía efecto, catálogos duplicados e invalidación; rol inválido convertido a undefined/default; no autoasignar roles erróneos, pruebas con CSV/Excel y 100+ usuarios. Todavía hay P0 backend/Redis/dep/frontend y P1/P2 acumulativos.

- Primera integración completa posterior al cambio: 279/280, 12/13 suites; la nueva aserción de auditoría encontró 6 filas en vez de 3 porque la limpieza desechable reiniciaba IDs de institución/usuario/solicitud, pero AuditLog (sin FK) conservaba referencias sintéticas a IDs reutilizados. No se quitó ni relajó la aserción de exactamente una auditoría por mutación. Se corrige `test/helpers/db-cleanup.ts` para limpiar AuditLog junto con las demás tablas exclusivamente después de verificar flag, URLs y conexión real desechable en la misma transacción; no es operación de producción ni migración. Repetición completa iniciada desde DB local nueva.

**Verificación final local:** 1.057 pruebas aprobadas = 662/662 unitarias (41 suites, 23,76 s) + 280/280 integración (13 suites, 435,36 s) + 2/2 Redis 7 real + 4/4 Nest E2E (11,85 s) + 109/109 Playwright (10,3 min). Dirigidas de carreras baseline 3/3 fallaron, corregidas 3/3, ampliadas 5/5; suite Recovery completa tras limpieza de auditoría 19/19 (33,92 s). Browser real adicional 3/3 recuperación (1,4 min) y en suite completa 2 regresiones nuevas: material con segundo grupo/materia/asignación creados por Secretaría vía API real, 502→reintento, par inválido no seleccionable, cambio de grupo borra materia, responsive 320/390/768/1024/1440, 2 GET exactos; política de calificación 502 oculta editor/guardar, reintento obtiene política real, selección no cambia modo persistido ni emite PUT. Fixture nuevo grupo/materia/asignación sintéticos limpiados, no se publicó material ni cambió política durante esta última prueba. Instalación frozen lockfile, Prisma 7.10.1 generate/validate, 53 migraciones desde cero en bases guardadas, backend/Next production build, TypeScript, lint backend, secret guards. Lint frontend 9/43, antes 11/43; no supresiones ni cambios de reglas. Aviso Edge Runtime y advertencia pg query concurrente siguen pendientes. CI exacto debe verificarse antes del merge.
**Preflight de integración a main:** 30 dic 19:40 COT, repositorio sigue main `57613d6` y rama base `9db2709`; único workflow CI sin deploy. Render rec-backend autoDeploy yes pero ligado exclusivamente a `fix/audit-2026-11-11-critical`, previews desactivados; búsqueda Vercel del repositorio devuelve 0 proyectos en la conexión disponible. No se confirma auto-deploy de main, ni se hicieron cambios de infraestructura. Mantener verificación exacta del SHA y protecciones de GitHub; merge autorizado al cerrar ciclo 33, nunca forzado ni deploy deliberado. Tras integrar, comenzar rama c34–37 y revisar CI de main. Producción continúa NO-GO hasta cerrar funciones, seguridad, lint y demás backlog.

## Ciclo 34 — 30 dic 2026 (20:13 COT): actividades y archivos de recuperación sin carreras, con reintento seguro

**Base verificada:** merge de PR #6 realizado 19:55 COT, main `46b4994268031e7c598117dd4d04635db1012812`, árbol `5f63adc6c6631ec0add859185dbdef1c957353df` idéntico a HEAD probado `50da318`; nueva rama `work/rec-final-2027-c34-37` desde main exacto. CI main #138 run 52874367967 concluido 6/7 (ambas guardas, unit, integración/Redis, E2E, lint backend); único fallo lint frontend preexistente 9 errores/43 avisos, log job 163687612387 también comprueba build Next y TypeScript correctos. No despliegue. Próximo corte c37.

### Seguridad/integridad P0 — reproducir antes de corregir

- Seis pruebas HTTP nuevas sobre PostgreSQL local guardado **6/6 fallaron en baseline**: crear actividad mientras otro proceso rechazaba solicitud (201 vs 400), editar después de cancelación concurrente (200 vs 404), borrar tras retiro de currículo (200 vs 403), reemplazar adjunto mientras cerraba ventana (201 vs 400), cuerpo HTML declarado PDF (201 vs 400), puntero DB de una actividad hacia archivo de otro colegio (200 vs 404). Datos sintéticos; no acceso a archivos reales ni corrupción de producción. Los cuatro casos concurrentes mantienen la mutación sin confirmar en segunda conexión y arrancan solicitud antes del commit. Después de implementar, dirigidas **6/6** aprobadas; luego se añadieron dos: rollback real cuando falla auditoría de publicación (trigger sintético solo en DB guardada) y horarios nuevos por período/lectura legacy limitada, **8/8** aprobadas. Se verifica estado/ausencia de escrituras y notificaciones, bytes previos conservados y eliminación del candidato no publicado; no solo códigos HTTP.
- Crear actividad, cambiar estado/nota o fechas, borrar y publicar adjunto pasan por el mismo `withRequestWrite` de c33, más relectura/lock de fila hija `FOR NO KEY UPDATE` con identidad exacta. Orden usuario(s)→colegio compartido→materia→expediente→actividad, escrituras de configuración/currículo con colegio exclusivo, retiro matrícula con usuario bloqueado; revalidación actor/sesión, parentesco, matrícula/currículo y ventana. No se autorizan por lectura vieja; Secretaría sigue gestionando histórico. Antes de escribir archivo, preflight para evitar uso de disco no autorizado; se vuelve a autorizar tras el I/O. La actividad se sigue eliminando físicamente por el endpoint existente, que borra metadatos de adjunto por FK; no se cambia política ni se borra archivo previo en disco (puede haber lectores). Debe diseñarse archivo lógico/retención y protección de actividades evaluadas según SIEE, no confundir con soft-delete de solicitud.
- Auditoría de CREATE/UPDATE/DELETE para actividad y CREATE/UPDATE de publicación en transacción (actor, institución, referencias, estado, score/fechas y metadata MIME/fecha; sin textos de título/descripcion, nombre de archivo ni ruta privada). Reutiliza `auditRecoveryRecord` para expediente/actividad/adjunto. Si falla audit, rollback total y no notificación; eliminación notifica solo después de commit. Push de nueva actividad genérico, sin duplicar título académico privado. El archivo nuevo se escribe fuera del lock DB; publicación exclusiva en tx. Si falla, releer si algún registro apunta a UUID: borrar solo si se confirma sin referencia; ante error/conexión incierta (commit puede haber ocurrido) conservar para reconciliación. No eliminar archivo vigente ni anterior; no se promete exactly-once ni entrega ordenada de notificación. Pendiente outbox/idempotencia y limpieza con retención comprobada.

### Almacenamiento/archivos P0

- Nuevo helper `recovery-files.ts` compartido: máximo 10 MB, no vacío, allowlist MIME y comprobación **plausibilidad de firma binaria** (PDF/PNG/JPEG/WebP/OLE/ZIP; texto sin NUL salvo BOM UTF-16). No es antivirus, análisis completo o detección de documentos Office exactos (OLE y ZIP comparten firmas), no descomprimir ZIP. Nombre de disco generado UUID + extensión canónica; nombre descargable sin ruta/control/sufijo engañoso, mantiene nombre base/acentos y acota longitud. No ejecutar archivos ni Inline; siguen encabezados c32 attachment/no-store/nosniff.
- Descarga limitada al directorio exacto de la actividad, o del período en horarios nuevos. Se valida ruta relativa de una sola componente bajo directorio elegido por servidor, rechaza traversal/otro activity ID/absoluta, normaliza separadores Windows de legado. Comprueba directorios reales sin seguir alias, `O_NOFOLLOW` y `O_NONBLOCK`, archivo regular, lectura acotada y comprobación de tamaño, permisos de nuevo archivo 0600, directorios nuevos 0700, escritura exclusiva `wx` con limpieza de parcial. Pruebas reales en tempfile confirman rechazo de symlink de archivo/directorio y tamaño excedido; HTTP confirma no divulgar archivo de otra institución incluso con referencia DB manipulada. No afirmar defensa contra control arbitrario del sistema de archivos por atacante local ni comportamiento idéntico en todos los OS; probado Linux.
- Horarios nuevos se guardan en `schedules/period-<id>/`, no en carpeta global plana; archivos legacy directos `schedules/<file>` conservan lectura únicamente si no existe otro período apuntando al mismo path (si referencia ambigua, rechazar sin borrar). Para archivos legacy cuyo puntero se alteró y no quedan referencias comparables no es posible inferir titularidad; documentar inventario/migración no destructiva a almacenamiento por tenant/período tras autorización de despliegue. Reutiliza protección publicación/limpieza. No se altera esquema ni archivos existentes. Fuentes: [OWASP File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), [Node.js fs](https://nodejs.org/api/fs.html), [PostgreSQL row locks](https://www.postgresql.org/docs/15/explicit-locking.html). Pendientes validación de paquete Office real, escaneo y procesos aislados si colegio requiere, storage multiinstancia/presigned/retención, límites por colegio, respaldos y reconcile sin perder archivos vigentes; no agregar servicios ni gastar ahora.

### UX P0/P1

- Hallazgo: se creaba la actividad por POST real y después se adjuntaba archivo. Si falla la segunda llamada, el formulario quedaba como si no se hubiese creado nada y permitir reintento del POST duplicaba tarea. Ahora al confirmar actividad se cierra/limpia formulario, se asocia el archivo pendiente al ID ya creado, la carga tiene su propio estado y se puede reintentar en esa actividad sin repetir el POST. Guarda archivo seleccionado en memoria durante error de red, no inventar éxito: publicación separada, muestra “Adjunto pendiente” y botón Reintentar adjunto. Reemplazar archivo fallido conserva selección y publicación anterior. Ref de envío impide doble clic, guardas de carga por actividad, formulario y acciones bloqueados mientras corresponde; labels concretos, tipo/10MB, mensajes alert/status, temporizador de notificaciones no deja un éxito viejo ocultar el fracaso nuevo.
- Browser real: primer ensayo de regresión llegó a creación, fallo 502 y reintento exitoso; en reemplazo posterior el test confundió toast anterior aún visible con nuevo commit y leyó archivo viejo mientras la segunda petición estaba en vuelo. Corregida UX (limpia éxito al empezar nueva subida y reinicia temporizador) y aserción espera la respuesta real HTTP 201 antes de comparar bytes; **repetición dirigida 1/1** (25,1 s), prueba final completa pendiente. Se comprueba una sola actividad en DB/HTTP, un POST create, cuatro POST adjunto (dos 502 simulados en navegador, dos reales publicados), bytes originales/revisados, 320/390/768/1024/1440 sin overflow. No afirmar idempotencia de POST create si se pierde la respuesta del servidor o se recarga navegador: falta idempotency key persistente; se resuelve caso de respuesta create confirmada y upload fallido.

### Siguiente unidad P0 (c35)

- Auditoría de dashboard: `app/(dashboard)/docente/page.tsx` calcula totales y tendencia con `listGroupRequests` por cada grupo (N+1, máximo 20 solicitudes/grupo, oculta fallos con catch [] y no incluye historial de asignaciones retiradas). Estudiante usa `listMyRequests` limitado a 20; ambos ya tienen endpoints de estadísticas por rol y páginas reales de c32, falta usarlos en panel y tendencia/recientes. Separar KPIs de historial personal completo de pendientes operativos vigentes, usar agregados SQL acotados por 6 semanas con zona institucional o contrato UTC explícito, traer recientes/pending limitados y errores honestos. No descargar todo el historial. Reutilizar useKeyedQuery y reloj estable para los cuatro lint de dashboards; corregir conteos de materiales paginados y evitar filtrado O(asignaciones×materiales) mediante agregados por par real, en unidad separada. También comprobar umbral estudiantil `promedio < 7` (no imponer escala o criterio universal; revisar configuración y SIEE real antes de cambiar), "Sin grupo" vs 502, feedback y asistencia. Probar >20 histórico, varios grupos, baja de asignación, errores 502, conteo de requests y responsive.
- Continuar backlog P0 demás (hard deletes grado/grupo y preservación de expediente, política de notas/versiones, Redis/arquitectura/deps), pedagogía/UX de cada rol, tutoriales, propuesta 3D/identidad y preparación staging sin deploy. Mantener cambio de actividad/adjunto ya comprobado. No declarar lista producción.

### Contención de escrituras: medición real, no promesa de velocidad

- Nuevo script `test/performance/recovery-write-contention.ts`: exige bandera/3 URLs locales y verifica conexión real, DB desechable nueva, 12 colegios × 12 estudiantes y solicitudes distintas; servicio real de actividades con notificación persistida local y externos no-op; 12 escrituras por ejecución, concurrencia 6, un warmup por topología y 5 muestras alternadas (60 mediciones por topología, total **144 actividades y 144 auditorías** exactas). Comando desde backend: `pnpm exec ts-node --project tsconfig.json test/performance/recovery-write-contention.ts`. Primer intento usando tsconfig.seed no admite decoradores Nest (TS1206, sin escritura); repetición con tsconfig del backend y DB nueva aprobada. Ensayo después de terminar suites/build, PostgreSQL local 15, mismo pool y carga. Mismo docente: mediana lote **485,37 ms**, p50 **130,79 ms**, p95 **243,38 ms**; separados entre colegios: lote **230,74 ms**, p50 **78,77 ms**, p95 **120,79 ms**. Es comparación de topologías con implementación actual, no mejora ante versión anterior ni latencia productiva. Confirma costo de serialización por participante/docente y que no se introduce un único lock global; investigar lock compartido para participante no actor que solo requiere lectura, orden estable/seguridad antes de optimizar, revisar pg advertencia de query concurrente, medir p99 y pool a mayor escala. No relajar aislamiento ni auditoría para mejorar cifras.

**Verificación final local:** **1.080 pruebas** = 676/676 unitarias (42 suites, 14,82 s) + 288/288 integración (13 suites, 349,43 s) + 2/2 Redis real (2,64 s) + 4/4 Nest E2E (4,19 s) + 110/110 Playwright (8,2 min). Seis fallos observados baseline, 6/6 y 8/8 dirigidas corregidas; browser dirigido 1/1 después de 502/reemplazo con espera del commit. Instalación frozen lockfile, Prisma 7.10.1 generate/validate y 53 migraciones desde cero en 3 DB desechables guardadas, build Nest y Next, frontend TypeScript, lint backend sin avisos, guardas de secretos Node/shell y reglas. Lint frontend permanece **9 errores/43 avisos** preexistentes, sin supresiones ni nuevos. Pendiente CI del SHA exacto de la nueva PR; ningún despliegue/migración real. No se habilitaron cuentas ni se borraron archivos originales. Producción NO-GO.

### Gate adicional de lanzamiento (comprobado 30 dic 21:12 COT)
- La seguridad transaccional de archivos de c34 **no garantiza durabilidad del almacenamiento**. El servicio conectado Render rec-backend sigue Free, una instancia, rama antigua `fix/audit-2026-11-11-critical`, autoDeploy commit, previews off; start configurado `npm run start:render` no existe en scripts del main actual. La [documentación oficial Render Free](https://render.com/docs/free#local-files-lost-on-redeploy) confirma pérdida de cambios de filesystem en spin-down/redeploy y sin disco persistente en Free. Revalidado servicio y [arquitectura de almacenamiento](../audit/STORAGE_ARCHITECTURE.md)/[guía servidor](../operations/servidor.md): material y recuperación escritos en `uploads/` local; respaldo solo PostgreSQL/Neon no contiene bytes. No asumir target de despliegue, no cambiar rama/config de servicio, no contratar/upgrade ni desplegar.
- **Gate NO-GO para colegios reales hasta probar durabilidad/restauración**: en entorno sintético guardado y después de prioridades actuales, probar material y adjunto vía UI/API, guardar tamaño/hash, recrear contenedor con volumen de uploads persistente remapeado y verificar mismas descargas/bytes. Pausar escrituras para backup consistente de PostgreSQL + archivo de uploads, restaurar ambos a target local fresco aislado y comprobar mismas referencias/bytes. Probar recuperación si falta uno de los dos, guía de permisos/retención y estrategia de proveedor sin pago/decisión no autorizada. No convertir el Free actual en target real, no manipular datos/servicios alojados. Es gate separado de CI y merges de código cada cuatro ciclos.

## Ciclo 35 — 30 dic 2026 (21:03 COT): paneles docente/estudiante con métricas completas, menos consultas y guías fieles

**Base verificada:** PR #7 borrador, rama `work/rec-final-2027-c34-37`, SHA `928357e0bd107fde57c0380844126d7dca8d17f7`, árbol `07f403c8adaa6f5684abc7f48db7e48382360d01`; main `46b4994268031e7c598117dd4d04635db1012812`. CI PR #139 exacto concluido 6/7 (único lint frontend 9 errores/43 avisos preexistentes, build/TS correctos). No merge hasta c37 ni despliegue.

### P0: reproducir datos falsos y corregir contrato de recuperación

- **Baseline browser real**, cookies/BFF/API y DB sintética: 23 solicitudes pendientes creadas y 25 materiales propios publicados. Ambas cabeceras mostraban **20 en lugar de 23**; docente mostraba **20 materiales en lugar de 25**. La prueba de navegador falló en las siete aserciones (tres conteos y cuatro grupos de peticiones a listas antiguas). No bastaba incrementar limit de forma arbitraria. Revisando las dos páginas se comprobó que las funciones de tendencia, cobertura, tasas, riesgo, tarjetas, localStorage y gráficas de 6 semanas no se renderizaban desde el rediseño; eran cómputo y código muerto, incluso el tutorial prometía gráficas que ya no existían. No reintroducir un gráfico innecesario para justificar llamadas sin uso. El umbral `promedio < 7` calculaba un “riesgo” no mostrado y sin política institucional validada; se elimina con el resto de derivados muertos, no cambiar calificaciones ni inventar umbral. [Decreto 1075 de 2015, Gestor Normativo](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=77913), art. 2.3.3.3.3.5: cada establecimiento define su escala de valoración y equivalencia nacional; antes de alertas de riesgo exigir política SIEE explícita.
- Nuevo `GET /recovery/dashboard-summary` únicamente docente/estudiante, actor propio extraído de JWT (sin ID manipulable), histórico agrupado por estados con scope explícito y registros no eliminados, más cola PENDING vigente (matrícula vigente, asignación exacta, período activo), cuatro más antiguas orden estable por fecha e ID. No descargar motivos, correos, mensajes ni todo el expediente; nombre del alumno solo para docente autorizado, nulo para estudiante. Distingue pendiente anterior no operativo, muestra historial completo y apertura/cierre formal independientemente de elegibilidad actual; no dice que pendiente histórico desapareció. Se reutiliza la consulta de scope operacional de c32 para página/escritura/resumen, mismo control de materia/grado/colegio/rol y vínculos, no inventar procedencia de período evaluado. Tres consultas DB en snapshot consistente RepeatableRead: groupBy de historia, ventana y count de cola actual + LIMIT 4. Autorización de escrituras sigue siendo servidor y locks c33/c34. No se añade índice sin evidencia. Pruebas directas con 2 grupos activos del docente, 27 pendientes vigentes, historia total 32; estudiante 23 vigentes, historial 29; legacy, soft-delete, relación ajena y tenant externo excluidos, Secretaría 403 en endpoint de roles personales. Cerrar ventana no borra cola y retirada de currículo reduce únicamente vigentes a 4 del otro grupo; el historial queda intacto.
- Pendientes visibles son vigentes en matrícula/currículo, no permiso automático de operar: ventana cerrada se indica y antecedentes se remiten a Secretaría. El badge legacy sidebar conserva semántica previa (total PENDING histórico) por compatibilidad; hacer coherente en otra unidad sin obligar a perder historia. Vista de “4 que más tiempo llevan esperando” es cola de trabajo informativa, el vínculo Gestionar abre pantalla completa; falta selección profunda por caso sin paginar todo.

### P0/P1: recursos precisos y arquitectura frontend

- Nuevo `GET /materials/dashboard-summary` de roles docente/estudiante. No más `listStudy()` que descartaba meta ni descarga masiva de texto de temarios; dos groupBy DB con scope mismo colegio/grado/materia no archivada/autor coherente. Docente suma solo propias publicaciones en pares vigentes (no todos los recursos ajenos del colegio); estudiante cuenta sus asignaturas y material visible de grupo o grado (`GRADE`, reutiliza predicado exacto de lista) y temarios de su grupo, como la pantalla actual. No contar material GROUP ajeno de otro grupo del grado. Contexto del grupo/materias viaja en ese mismo resumen con IDs reales de materia, evitando dos llamadas y corrigiendo enlace anterior que usaba id de relación GroupSubject como materia. Si no existe matrícula vigente, contexto nulo y conteos cero verdaderos; lectura fallida no se confunde con no tener grupo. Resumen consistente RepeatableRead, no lee contenidos ni URLs, los datos no dependen de caché Redis. Prueba HTTP con más de 20 recursos, docente 27 propios en 2 grupos, estudiante 27 visibles incl. grado y autor otro, 6 temarios, distinto colegio aislado y soft-delete excluido; retirar par reduce docente a 25 e historial de recursos no se borra; retirar matrícula deja contexto nulo. El criterio de visibilidad de temarios en pantalla estudiante todavía permite revisar estados de borrador/archivo; investigar política de publicación por institución en unidad aparte.
- Paneles reescritos en unidades reutilizables `useDashboardSummaries`, `useDashboardSchedule`, `DashboardRecoverySection`, `DashboardScheduleSections`, `DashboardFailure` sobre `useKeyedQuery` con clave por rol/usuario/grupos y AbortSignal; fallos parciales y reintentos independientes (recuperación, material/asignación, registro y horario), no convertir 502 a cero o “sin asignar”, no contaminar otra cuenta. El estudiante ya no hace llamadas a group y listStudentSubjects redundantes en panel. Reloj estable por minuto con useSyncExternalStore, snapshot SSR nulo, se muestra horario en Colombia; no Date.now en render. Horario docente filtra materias propias + bloques generales por grupo e identifica grupo; agenda consulta horizonte 30 días y muestra hasta 5, fan-out existente por grupo acotado a 4 grupos a la vez, no se afirma eliminado N+1 de horarios (queda optimizar endpoint agregado); eventos y clases en estados honestos. Se preserva navegación, anchors y orden de tutorial de ambos roles. Eliminados muchos componentes, estados/efectos, imports y métricas muertos (no se renderizaban) y filtrados repetidos; interfaz limpia con datos que sí utiliza el usuario.
- Tutorial dinámico/voz y manual textual docente y estudiante actualizados: cabecera con totales correctos, “Hoy” no tendencia fantasma, distinción recuperaciones vigentes e historia, materia/grupo real, reintentar y agenda 30 días. Conserva anchors Driver.js y flujo, sin inventar barra de cobertura ni radar inexistente. Video: no hay MP4/WebM/VTT en public, componente depende de NEXT_PUBLIC_TUTORIAL_VIDEO_URL; no se verificó video externo, no se afirmó grabación. Programar guion/capturas sintéticas y QA de versión cuando se defina material de vídeo.
- Browser dirigido 1/1 y repetición 1/1: 23 solicitudes y 27 materiales docentes (25 propio grupo + 2 segundo grupo), alumno 26 visibles (GRADE sí, GROUP ajeno no), cuatro filas operativas, parámetro materia ID real, no requests a listas de recuperación/materiales/temarios antiguas, tope 1–2 GET de resumen (React StrictMode en dev puede iniciar y abortar primero; no prometer 1 universal), varios grupos, 502 recuperación docente y materiales alumno con retry, retiro asignación real baja vigentes a 0 y siguen 23 en historial de ambos, responsive 320/390/768/1024/1440. Limpieza de fixture/renovación de asignación, sin datos reales. Lint frontend de **9 errores/43 avisos a 5 errores/2 avisos** (cuatro errores y 41 warnings eliminados por reemplazar derivados muertos/efectos, ningún disable ni cambio de reglas). Restan horario docente 2, temarios profesor/estudiante 2, registro masivo 1; warnings formatDateTime no usado y ContactMessage window.location. Continuar c36: resolverlos con pruebas, revisar carga masiva rol inválido/duplicados y dependencias o atomicidad/deletes según prioridad. No declarar GO producción.

- **Regresión adicional detectada en suite completa**: primera pasada del browser después del cambio dejó la ventana de recuperación activa por fixture anterior sin fechas. Al abrir la guía compacta en ambos roles, el aviso flotante de recuperación (z-index 50) se superponía a la guía sticky: “Silenciar voz” no recibía taps, y captura del test de foco mostró que el aviso tapaba los enlaces de la guía. Cuatro pruebas de guía fallaron (dos timeouts y dos aserciones de cobertura); se interrumpió esa pasada cuando ya se habían registrado fallos, no se reporta como suite completa. Se corrige el componente real: respeta el espacio inferior medido por GuideToolbar (`--rec-guide-scroll-space`) en posición predeterminada, arrastre, resize y restauración; observa cambios de altura de la guía al expandir/contraer y reubica sin tapar controles. Respeta preferencias de movimiento reducido en transición/pulso. No se esconde aviso ni se eleva artificialmente la guía para volverlo inaccesible. La nueva regresión comprueba geometría no solapada con ventana activa explícitamente simulada por respuesta de config en test de UI (independiente de fixture previo), conserva las cuatro pruebas de navegación/foco/silenciar. El test de dashboard restaura fechas previas o cierra ventana sintética si antes no existía config (no hay DELETE de config); no deja estado activo accidental. Repetición dirigida y suite final pendientes.

- Primer ensayo de reparación del dock: 3/5 dirigidas (ambos controles táctiles y dashboard ya pasaban); las dos pruebas de foco siguieron fallando porque al revelar enlace encima de la guía, el aviso flotante reubicado lo cubría. Captura y hit-test confirmaron zona cubierta (no falló por locator obsoleto). Segunda corrección usa listener de foco/scroll con requestAnimationFrame para desplazar el aviso a una posición sin intersección con el elemento enfocado, no moverlo mientras se arrastra o usa sus propios controles, mantiene reserva de guía y preferencias de movimiento reducido. **5/5 dirigidas aprobadas** (1,2 min) con escenario ventana activa explícito, sin eliminar ninguna aserción de interacción/foco/contraste ni desactivar el aviso. Lint final local sigue 5/2 y TS aprobado. Repetición completa iniciada desde fixture nuevo.

**Verificación final local:** **1.083 pruebas aprobadas** = 676/676 unitarias (42 suites, 50,31 s) + 290/290 integración (13 suites, 426,85 s) + 2/2 Redis 7 real (1,48 s) + 4/4 Nest E2E (3,95 s) + 111/111 Playwright (8,9 min, repetición completa final después de reparar guía). Dirigidas HTTP 2/2 dos veces, navegador dashboard 1/1 dos veces y dashboard + guía activa 5/5 final. Primera puesta a punto de E2E falló antes de seed porque Prisma Client no se había generado (TS2305); se corrigió orden en executor local, no se omitió guardia. Ambas builds Nest/Next, TypeScript, Prisma 7.10.1 validate/generate, 53 migraciones desde cero en bases locales guardadas, lint backend, reglas y guards de secretos. Lint frontend final **5 errores/2 avisos**, previo 9/43; sin supresiones ni cambios de configuración de lint. CI exacto de commit en PR #7 se verificará; no despliegue ni datos reales. Producción NO-GO.

**Medición real del servicio local:** `test/performance/recovery-dashboard-summary.ts`, ejecutado después de suites/build en PostgreSQL guardado nuevo, `pnpm exec ts-node --project tsconfig.json test/performance/recovery-dashboard-summary.ts`: 20 colegios ×12 grupos ×30 solicitudes (7.200 filas); objetivo docente de 12 grupos, 7 repeticiones alternadas tras warmup. Comparación del patrón anterior (12 llamadas paralelas reales listGroupRequests con página 20, cada una verifica permisos y devuelve filas) vs nuevo dashboardSummary (1 llamada, agregado exacto y 4 vistas previas). Conteo corregido **240→360**; mediana tiempo del servicio **243,79→106,70 ms** (56,2% menor en este ensayo); payload JSON mediano **117.009→808 bytes**, 99,3% menor (144,8×); 12→1 llamada. No son latencias HTTP/productivas ni comparación de resultados equivalentes: la versión anterior descartaba páginas y descargaba detalles innecesarios. Verificado assert conteos, cuatro previews y datos sintéticos; no se añade índice ni relaja aislamiento, no hay dependencia nueva.

## Ciclo 36 — 30 dic 2026 (21:53 COT): registro masivo seguro, horarios sin respuestas cruzadas y cierre de lint frontend

**Base verificada:** PR #7 borrador, rama `work/rec-final-2027-c34-37`, SHA `3f6a2a5d746a51491564f681af2f3796c119577a`, árbol `bc36036c18e7b303039ab52cfab3c5bcaab1e552`; main `46b4994268031e7c598117dd4d04635db1012812`. CI PR #140 exacto 6/7; único fallo frontend lint 5 errores/2 avisos (job 163732670704), build/TS y pruebas de seguridad/función correctas. No merge hasta c37, no despliegue, no secretos ni datos reales.

### P0/P1: reproducción real en código anterior y registro masivo

- Baseline sobre checkout independiente del commit exacto anterior (backend y frontend originales, PostgreSQL/Redis locales guardados, navegador real y cookies): **3 pruebas, 5 aserciones fallidas por defectos reales**. Un CSV con rol NO_EXISTE mostraba `ESTUDIANTE` y ✓; seleccionar esa fila dejaba Registrar habilitado; el nombre entre comillas «Ana, María» se partía en «"Ana» y desplazaba columnas. No se creó la cuenta inválida en baseline. Un grupo con director pero sin asignación de materia no aparecía en horario; se observaron 4 peticiones de detalle (entries, events, notes, subjects) y peticiones de catálogo de grupos. Una actualización parcial de horario real devolvió 200 y dejó inicio 540 > fin 480. El primer intento de configurar baseline con node_modules enlazado fuera de raíz de Turbopack falló en el entorno; se repitió con checkout y dependencias dentro de la raíz, DB distinta y código anterior, sin atribuir ese fallo a REC.
- El código anterior de registro masivo usaba `usersApi.list()` (sólo página 20) para duplicados, convertía cualquier rol desconocido en undefined (API le asigna estudiante por defecto), permitía que selección explícita saltara la validación, no ofrecía una vista real de más de 20 filas y simulaba progreso con intervalos incluso en fallos. Eliminados esos derivados/efectos y la falsa barra. Nuevo parser `lib/bulk-import.ts`: CSV coma/punto y coma, BOM, comillas escapadas, saltos incrustados y fila física correcta; JSON y XLSX con encabezados verificables, límites explícitos de 200 usuarios y 2 MB, hoja razonablemente acotada, no leer binario Excel como texto. Rol explícito permitido (estudiante/docente/Secretaría) o error, no usar default de API; nombre/apellido 1–50, correo normalizado, duplicados case-insensitive dentro del archivo y contraseña opcional con mínimo 8 caracteres y máximo 72 bytes de bcrypt, conservar espacios. Se reutiliza comportamiento real de API: sin contraseña se genera temporal para cualquiera de los tres roles; no imponer dominio del colegio porque la API no lo exige. Registros inválidos nunca se envían, aunque alguien seleccione una fila; se puede corregir rol y otros campos por teclado, elegir sólo las válidas de la página o todas válidas, paginar, filtrar errores, descargar CSV/XLSX con número original de fila. Se carga ExcelJS al usar Excel, no al entrar. Se conserva resultado por fila y contraseñas temporales en memoria de la pantalla, no se reenvían éxitos ni se inventa progreso, se advierte perder acceso al resultado al cargar otro archivo. Un 502/intervalo no confirmado no se trata como cero ni se reintenta automáticamente la creación; verificar correos y Usuarios, la API preserva éxito parcial y restricciones/quota.
- Nuevo POST de lectura `/users/bulk/preflight` HTTP 200, sólo SECRETARIA, DTO 1–200 cadenas de máximo 254, consulta IN de correos exactos normalizados y sólo devuelve existentes de su institución (incluye archivados que reservan correo, nunca datos de otros colegios ni roles plataforma). `currentSchoolUserScope` verifica institución, actor, versiones y sesión. El resultado es un indicio, no autorización ni reserva; unicidad y alta transaccional siguen siendo responsabilidad del servidor, una dirección ajena no se enumera y podría fallar guardado. Primer ensayo integración detectó explícitamente que el interceptor soft-delete ocultaba un correo archivado; se añadió OR explícito de ambos estados, no se desactivó globalmente el interceptor. La prueba usa 25 cuentas adicionales (más de 20), correo normalizado, archivado, otro colegio, inválidos/201 filas, actor docente/alumno/superadmin denegados y ausencia de escrituras. No endpoint de lista global, no dependencia nueva.
- Manual de Secretaría ahora describe columnas reales de la plantilla (no códigos/grupos que no acepta), corrección, límites y contraseñas temporales; matrícula/asignación después. Pruebas parser puro (CSV UTF-8 con BOM, comillas, punto y coma, CRLF, números físicos, roles, duplicados, bytes, errores, XLSX con hueco), browser real con 502 preflight y reintento, más de 20 filas, rol inválido no seleccionable, duplicado existente y dentro del archivo, selección de una única válida con nombre que contiene coma, POST exacto, verificación real del usuario y resultado fila fuente, sin reenvío, reemplazo de archivo reinicia selección/campos y cinco anchos. Sólo fixture sintético.

### P0/P1: horario coherente y menor fan-out

- Nuevo `GET /schedule/my-groups` sólo docente autenticado: snapshot RepeatableRead, actor vigente, currículo activo exacto reutilizado + grupos dirigidos de su escuela (aunque no dicte materia), valida grado/institución y no descarga catálogo total. Devuelve id, nombre, grado e indicador de dirección. `GET /schedule/groups/:id/overview` sólo docente con acceso al grupo: comprobación de autorización y snapshot único de entradas/eventos/notas/materias activas, incluyendo `deletedAt:null` explícito, sin repetir llamadas y permisos del detalle ni transferir otros grupos. Mantiene endpoints anteriores para clientes compatibles. UI usa `useKeyedQuery` con AbortSignal por actor/grupo, error con reintento y carga honestos; no pintar datos del grupo anterior mientras cambia, ni confundir 502 con horario vacío. Nueva lectura **4 requests de detalle → 1**, catálogo docente acotado sin descargar grupos no asignados/direccionados; no afirmar latencias de red reales. Las ediciones recargan el snapshot (no mezclar mutation local entre grupos), se deshabilita cambiar grupo durante guardado o borrado.
- El backend rechazaba sólo si ambas horas o fechas venían en el update; ahora valida rango final contra los datos existentes y minutos 0–1439/1–1440. UPDATE compara inicio/fin leídos y fila no eliminada + grupo/dirección, para impedir que dos cambios parciales válidos individualmente dejen un intervalo invertido; conflicto concurrente 409 o error de rango 400, sin modificación inválida. No imponer prohibición de horarios paralelos (pueden existir subgrupos, requiere política real). Avisos de eliminación después de la escritura (soft-delete actual del root Prisma), no anunciar eliminación fallida. Quedan P0 de concurrencia general de cambios de director/actor/currículo, locks transaccionales y reglas de solapamiento por institución para otra unidad; no afirmar que todas las escrituras horario estén protegidas como recuperación.
- UI: hora y día Colombia con reloj SSR estable, editor datetime-local explícitamente en Colombia (independiente de huso del dispositivo), próximo evento excluye ya finalizados, sábado/domingo si hay bloques, rango visual hasta 00–24 en caso necesario, etiqueta «bloques» y no contar cada descanso como clase. Etiquetas asociadas e inputs requeridos, gestión de dirección también en móvil, diálogo nativo con foco y Escape, error de borrado visible y permanece el registro (antes helper capturaba error y confirmaba éxito de todas formas); botones para reintentar/confirmar conservan la intención. Browser con director sin clase, demora y cambio de grupo, 502 y reintento, sábado temprano, eliminación 502 y reintento, evento 08:00 Colombia desde navegador Asia/Tokyo guardado 13:00Z, cinco anchos, cero llamadas a antiguas listas de horario o catálogo. API comprueba dos colegios, grupo con currículo retirado, grupo director puro, grupo sin relación, rol ajeno 403, datos archivados no incluidos, rangos parciales y carreras. Tutorial dinámico conserva anchors, describe bloques y horas, no gráficas.

### P1: temarios, navegación y contacto

- Profesor: cambio de grupo actualiza materia en el mismo evento según pares asignados, permite elegir explícitamente una materia, formulario no envía par inválido, identidad y carga cancelables, estado de fallo con reintento. Tras crear, filtra al grupo nuevo y muestra el resultado en vez de mantener filtros que lo ocultaban. El campo libre «Periodo» de creación/edición no existía en DTO ni se enviaba: eliminado control engañoso y texto aclara vínculo a oferta activa sólo cuando existe; la vinculación persistida de período sigue pendiente como se explica abajo. Guías de formulario dinámico/voz corregidas para no pedir un dato que no se guardaba.
- Estudiante: `useSearchParams` dentro de Suspense; la carga de grupo/materias/temarios tiene clave por identidad, no por query string; no confunde fallos de red con falta de matrícula, 502 y reintento. Cambiar filtro materia actualiza URL con History API nativa (incluye otros parámetros/fragmento), sin navegación servidor ni volver a descargar listas; enlace desde panel usa id real, materia inexistente no se inventa. Justificación técnica: [Next.js Native History API](https://nextjs.org/docs/app/getting-started/linking-and-navigating#native-history-api) y [useSearchParams](https://nextjs.org/docs/app/api-reference/functions/use-search-params). Browser crea un temario con un grupo de otra materia, selección 0 bloquea crear, verifica par nuevo, y comprueba enlace estudiante/filtro, reintento y llamadas a API/RSC.
- Contacto público: `mailto:` como enlace nativo accesible con validación al activar, no usar router interno ni declarar correo enviado; conserva mensaje y texto de ayuda. Sin supresiones de ESLint ni reglas debilitadas.
- **P0 descubierto pendiente c37, antes de merge**: leer `materials.service.ts` create/update/list/getSyllabus y dashboardSummary. La API student list/get mantiene OR por grado aunque pantalla estudiante filtra a grupo y dashboard cuenta grupo actual; permite recuperar contenido de otro grupo del mismo grado por API. Además lista/detalle no discriminan BORRADOR/ARCHIVADO y create/update notifica incluso borradores. La UI enseña «borrador/activo» pero la publicación real no se aplica. Comprobar con regresión HTTP antes de corregir: borrador no debe divulgarse ni notificar a alumno, ámbito exacto de materia/grupo vigente; decidir tratamiento de archivados sin borrar contenido ni perder historia institucional y no imponer política SIEE incompatible. Alinear lista, detalle y ambos dashboards; comprobar roles, otro grupo mismo grado/otro colegio, currículo retirado, estado, transición y notificaciones. `Syllabus.academicPeriodId` existe, create hace segundo paso best-effort a academicOfferingId sin fijar academicPeriodId, UI antiguo `period` nunca llegó; revisar relación real, etiquetas y no inventar procedencia de legacy. También update duration/content no permite borrar al enviar undefined desde UI, revisar semántica. Prioridad máxima privacidad/integridad y coherencia c37, no merge con fallo funcional/seguridad. Mantener todas las prioridades e investigación SIEE diaria tras medianoche, gate de archivos Render Free no resuelto, producción NO-GO.

### Medición local y evidencia de QA (c36)

- `test/performance/bulk-registration-preflight.ts`, PostgreSQL 15 desechable guardado, 20 colegios × 500 estudiantes (10.000), consulta de 200 emails con 20 activos del colegio, 1 reservado archivado, 10 ajenos y 169 inexistentes; 7 muestras por variante tras warmup, sin otra suite ejecutándose. Comando `pnpm exec ts-node --project tsconfig.json test/performance/bulk-registration-preflight.ts`. Patrón anterior real de primera página: una llamada, **5/21 coincidencias**, mediana 8,84 ms, JSON respuesta 6.567 B. Alternativa descargar padrón activo completo (servicio paginado real): 6 llamadas, 20/21, 49,69 ms, respuesta 162.903 B. Preflight exacto: **21/21 sin divulgar 10 ajenos**, una llamada, mediana 2,64 ms, respuesta **581 B** (91,2% menos respuesta que la primera página incorrecta; 99,6% menos que seis páginas). Cuerpo de petición exacta 5.624 B, no confundir reducción de respuesta con reducción equivalente del tráfico total; no medir latencia HTTP/productiva ni suponer consultas previas equivalentes. No índice, migración ni dependencia nueva.
- Estado local a las 22:17 COT antes de publicar borrador: instalación frozen lockfile, Prisma 7.10.1 generate/validate, 53 migraciones nuevas en entornos locales guardados; build Nest aprobado; lint backend y frontend y frontend TypeScript verificados con códigos de salida cero, **frontend 5 errores/2 avisos → 0 errores/0 avisos**, sin cambios de reglas ni supresiones. Dos guardas de secretos Node/shell y reglas correctos. Unitarias **676/676** (42 suites; primer intento 675/676 por mock de evento sin fechas reales, corregido fixture sin debilitar aserción); integración **294/294** (13 suites, 415,006 s, incremento 4; primer intento 292/293 detectó archivado omitido, reparado; adicional carrera de rango), Redis real 7 **2/2**, Nest E2E **4/4**. Dirigidas Playwright inicialmente 2/4 por locators de rol con prefijo de fila y nombre de select envuelto, reparados con selectores exactos/rol; repetición dirigida **4/4** (38s). Después, filtro estudiante se pasó a History API nativa y regresión mide también RSC. Primera suite completa de este estado **114/115** (11,0 min) con todas las nuevas regresiones aprobadas: único fallo en guía compacta estudiante (tap Materiales, el enlace recibió el tap, el dock se cerró y trace registró solicitud RSC pendiente sin respuesta durante el límite de 5s; concurrentemente corrían integración y otros procesos, no confirmar causa sin repetir). No quitar aserciones, no aumentar timeout ni ocultar aviso. Repetición serial completa en entorno fresco y build Next iniciados sin las otras suites pesadas; resultados exactos se anotarán en PR/estado siguiente. **No se declara toda la suite verde todavía.** Se conserva el código en borrador con CI exacta y sin merge (c37). Producción NO-GO. Los riesgos de publicación/ámbito de temarios y archivos persistentes quedan abiertos.

**C36 cierre posterior al commit:** PR #7 SHA `2fbde5e8d0d38c4069381f2e343e3d8dc37b55ac`, CI #141 run 52892808666 exacto **7/7 success**. Unit 676/676, 68,51% líneas (CI); integración 294/294, Redis 2/2, Nest E2E 4/4, Playwright 115/115 7,3 min; ambos lint/build y guardas. Repetición local serial 115/115 (9,8 min) y Next build/TS; 1.091 pruebas locales aprobadas. Guía que había expirado esperando RSC en 5s bajo carga concurrente pasó sin modificar prueba ni timeout. Informe entregado 22:29 COT.

## Ciclo 37 — 30 dic 2026 (22:43 COT): publicación de temarios, privacidad, procedencia académica y corte de integración

**Base verificada:** PR #7 borrador, rama `work/rec-final-2027-c34-37`, HEAD `2fbde5e8d0d38c4069381f2e343e3d8dc37b55ac`, árbol `9ca947ee013bef02da764da01dd785a98a9549da`; main `46b4994268031e7c598117dd4d04635db1012812`; CI #141 exacto 7/7. Merge autorizado cada cuatro ciclos; verificar SHA exacta/CI/auto-deploy antes de corte. Producción NO-GO; no modificar datos reales, servicios, configuración ni desplegar.

### P0: evidencia real antes de corregir, decisión de producto

- Reproducción HTTP sobre backend c36, PostgreSQL/Redis desechables guardados, test dirigido real (no mock): grupo propio y otra sección del mismo grado, materia sin vínculo vigente, archivado, colegio externo y borrador real. **Cuatro registros indebidamente visibles** (borrador propio, otro grupo mismo grado, materia no vigente y archivado); lista devolvía 4 antes de publicar y 4 después, detalle de los cuatro HTTP 200, resumen estudiante 2 antes de publicar y 2 después, debía 0/1. Crear borrador avisaba al estudiante (1); editar borrador 2 acumulados; dos PUT simultáneos de publicación 4 acumulados, DELETE 5 y desaparecía físicamente la fila; academicPeriodId nulo pese a oferta activa real. Fixture externo no divulgado en este caso. Test baseline falla en la comparación agregada (14 líneas esperadas vs 26 recibidas), conservado como regresión con el mismo contrato esperado. No es un incidente confirmado con colegios reales.
- Criterio con fuentes primarias: [Guía de Secretaría Educación Medellín, planeación por grado/área/período](https://www.medellin.edu.co/wp-content/uploads/2025/07/GUIA-BASICA-PARA-EL-MANEJO-DE-LIBROS-Y-REGISTROS-EDUCACION-FORMAL-1.pdf#page=24); [I.E. Liceo Efe Gómez: formatos docentes](https://www.inego.edu.co/institucional/documentos-institucionales/formatos-docentes) separa planeación de área, aula, evaluación y recuperación; [PEI Colegio Manuel Fernández de Novoa](https://www.colmafen.edu.co/images/documentos/pei_2025.pdf#page=144) prevé validación institucional de planes y control de cambios. [Classroom](https://support.google.com/edu/classroom/answer/6020265?hl=es) distingue publicar, programar y guardar borradores con clases destinatarias; [Moodle](https://docs.moodle.org/405/en/Common_module_settings) diferencia recursos ocultos de disponibles y vistas por grupos. Inferencia de diseño, no obligación normativa uniforme: mantener planificación interna y versiones retiradas, publicación explícita con grupo/materia vigente, estudiantes no deben recibir borradores ni avisos prematuros. No imponer cuatro períodos, escala, fechas fijas ni una única versión activa por materia; una institución puede requerir contenidos anteriores publicados para apoyo/recuperación. No inventar autorización por grado (el modelo Syllabus no tiene la opción GRADE de StudyMaterial); compartir plantilla o duplicar a otra sección requiere intención explícita.

### Correcciones API, arquitectura y experiencia

- Predicado de alcance estudiante único `studentSyllabusVisibility` para list, detail, dashboard y nuevo `GET /materials/syllabi/student-overview` exclusivamente ESTUDIANTE: matrícula/grupo vigente, materia vigente de ese grupo, ACTIVO, coherencia grupo/grado/materia/autor por escuela. Lectura snapshot RepeatableRead; detalle busca directamente con predicado, fuera/oculto sin revelar existencia (404), no grupo => lista/overview vacío legítimo. Permanecen rutas anteriores compatibles (list array). Docente conserva sus propios planes en pares curriculares exactos y puede leer publicados de colega del par, no borradores/archivos de otros; Secretaría conserva historial institucional. No se añade permiso plataforma, lectura administrativa global existente del superadmin requiere auditoría transversal separada. Profesor sigue sin poder publicar sólo por ser director. El dashboard docente cuenta propios planes, el alumno sólo publicados de su grupo/materias, no confunde registro académico o currículo histórico.
- Crear/editar/retirar en transacción con lockAcademicStaff (actor versión/sesión, institución compartida con orden de locks existente) y readTeacherCurriculum del par exacto dentro del tx; cambio de estado serializado por autor, dos PUT de ACTIVO sobre borrador producen un único aviso al estudiante; no avisar borradores/archivado ni cambios redundantes. Publicación o edición real de tema publicado avisa sólo tras escritura confirmada y a matrícula vigente; lote de notificaciones 20 simultáneas en helper compartido. Ruta DELETE compatible ahora **archiva** con `{deleted:true,archived:true}` (retiro público, no hard delete); el autor puede volver a publicar, Secretaría conserva el registro. UI usa update ARCHIVADO y conserva fila, acciones y guía explícitas. Cerrar período no elimina documentos ya publicados que siguen disponibles para el grupo/materia si matrícula/currículo vigente; política de archivo por colegio y futuras versiones/aprobación interna no impuestas.
- Procedencia: create consulta período activo y oferta coherente activa del par en transacción, guarda academicPeriodId y academicOfferingId en la misma inserción (si no hay oferta o período, no inventa vínculo). Legacy con relación de oferta anterior coherente muestra su período real; sin vínculo o relaciones inconsistentes => etiqueta nula, no rellena usando período actual ni backfill. Update no cambia período original. Respuesta explícita con ids, texto y nombres grupo/materia/período, sin serializar relaciones completas ni credenciales; detalle conserva grupo mínimo. UI elimina selector de todos los estados al alumno (sólo publicado), etiqueta «Sin período vinculado» si necesario, permitir limpiar duración/contenido enviando cadena vacía. Detalle docente/alumno descarga sólo el registro autorizado (3 GET→1, sin padrón total de grupos/materias) con useKeyedQuery/cancelación por actor+id; overview estudiante unifica grupo/materias/temarios en una lectura (3 GET→1) con reintento real, URL por materia sin nuevo GET/RSC. Manual y guía dinámica/voz alineados (archivar reversible, publicar significa visible a alumnos, no estado inexistente, período institucional). Reutilización de parser/serializador en cuatro pantallas, mantiene formato legacy y acentos, rechaza falsos encabezados de prototipo; conserva texto libre en modo original al editar.
- Regresión adicional real en navegador (primer dirigido 3/4): el POST enviaba `## Objetivos\nContenido de prueba` pero respuesta persistía `## ObjetivosContenido de prueba`; el docente publicaba esa cadena mutilada y alumno veía campo único concatenado, no sección. Trace de request/response confirma causa en SanitizeInputPipe global, que eliminaba LF/CR/tab de todas las cadenas incluso contenido legítimo. Solución **opt-in sólo en propiedades DTO top-level validadas `content` de CreateSyllabusDto/UpdateSyllabusDto** mediante MultilineText; normaliza CRLF/CR a LF, conserva LF/tab, sigue recortando extremos y rechazando claves peligrosas a cualquier profundidad, NUL/DEL y demás controles retirados. Query/nombres/campos anidados no habilitados mantienen sanitización previa; no desactivar controles globales ni aceptar HTML confiable (se renderiza texto React). Prueba de pipe con DTO real, control profundo, CRLF/tab y otros controles; integración de materiales ahora instala el mismo SanitizeInputPipe que producción y verifica persistencia exacta. No reconstruir saltos de los datos antiguos que ya se perdieron; otros campos de prosa y credenciales sufren sanitización global y deben auditarse explícitamente otra unidad, no flexibilizar por nombre de clave indiscriminadamente.

### QA adicional y despliegue (verificación previa al corte)

- Primera dirigida Playwright 3/4 detectó pérdida real de formato LF (ver trace y corrección del pipe). Segunda dirigida 3/4: contenido y estado ya correctos, el locator del listado se ejecutó antes de completar navegación y coincidió con h1/h2 del detalle. Se corrige la aserción para esperar URL real y heading level 3 del listado (sin alargar timeout ni relajar contenido). Tercera dirigida **4/4** (38,3 s): borrador no disponible incluso URL directa, publish en formulario, reintento del alumno, contenido estructurado exacto y período, selector de estado alumno retirado, 5 anchos, 502 archivado mantiene estado público y diálogo con error, reintento explícito archiva, autor conserva registro; sin listas de catálogo y sin nueva petición/RSC al cambiar filtro. También regresión de parser compartido, encabezados desconocidos y legado. Primer full integración del código anterior a pipe específico 296/296, se repite con sanitizer de producción y pruebas exactas antes del corte.
- No confundir typecheck general del backend con build oficial: ensayo `tsc --noEmit --project tsconfig.json` incluye scripts legacy y specs sin tipos Jest, produce errores preexistentes en ellos; Nest build real con tsconfig.build y suites Jest/CI son los gates establecidos. Backend lint, build y unit actual 677/677 (42 suites) y frontend lint/TypeScript sin errores. No cambiar configuraciones para esconder fallos.
- Verificación read-only de destinos conectados (30 dic 22:51 COT, revalidar justo antes de merge): Render rec-backend repo REC, autoDeploy commit sólo rama `fix/audit-2026-11-11-critical`, plan Free, 1 instancia, previews generación off y pullRequestPreviewsEnabled=no. Vercel equipo accesible: filtro repo `teka369/R.E.C-plus` cero proyectos, listado 11 proyectos sin REC. GitHub workflow únicamente ci.yml, sin acción de deployment. No cambiar servicios ni su configuración; no se confirma auto-deploy de main. Storage de adjuntos local efímero sigue gate pendiente. Producción NO-GO.
- Próximos P0/P1: revisar eliminación hard de grupos/grados/cascadas hacia notas, matrículas, temarios y recuperación; bloquear destrucción histórica y diseñar baja/archivo reversible con pruebas de carreras y cleanup sintético. SanitizeInputPipe también recorta credenciales (incluido import masivo de c36), otros textos multilínea; auditar por contrato real con tests, no ampliar excepción genérica. Revisar alcance de SUPER_ADMIN acceso global a datos académicos en endpoints antiguos (temarios incluido), separar operación escolar de plataforma; revisar conteo de cobertura activa por materias distintas para no contar varias versiones de una materia como cobertura extra. Vista paginada de temarios/horario histórico según carga real. Mantener todo backlog original; no alterar datos de ninguna institución existente.

**Verificación local exacta antes de publicar commit c37 (23:00 COT):** instalación frozen lockfile, Node 26.15.1/pnpm 12.25.1, Prisma 7.10.1 generate y 53 migraciones desde cero en DB desechables guardadas. Nest build, lint backend y frontend **0 errores/0 avisos**, frontend TypeScript, guardas secretos Node/shell y reglas. **677/677 unitarias (42 suites), 296/296 integración (13 suites, 261,596s, código final con SanitizeInputPipe real y contenido multilineal), Redis 7 real 2/2, Nest E2E 4/4 y Playwright dirigido 4/4**. Repetición Playwright completa en fixture nuevo, tras finalizar integración para evitar contención de CPU; build Next al final, pendientes de resultado exacto. Se inicia CI del commit borrador para conservar cambios y tener gate independiente; sólo merge si CI funcional, guardas y verificación final correctas. No despliegue. Documentar comprobación exacta del merge y QA final en PR/body y siguiente ciclo para no resetear CI por un commit de documentación aislado.

**C37 cierre posterior al commit y merge (30 dic, 23:20 COT):** PR #7 integrada con merge commit `6865c9b85e83f809570fe093ef1c96c69ffc692f`, árbol exacto `7953fa4305c3fb2e1397e04ee52e359bb63c02b7`. CI exacta PR #142 (run 52898006947) y main #143 (52899179335) 7/7 success; main 677 unitarias, 296 integración, 2 Redis, 4 Nest E2E y 117 Playwright (7,3 min); 1.096/1.096. Local misma cobertura y build/TS/lint. Nueva rama `work/rec-final-2027-c38-41` desde main verificado. Siguiente corte c41. Sin despliegue, datos reales ni gasto.

## Ciclo 38 — 30 dic 2026 (23:33 COT): integridad del catálogo académico, protección de historial y pruebas de concurrencia

**Base exacta:** main y rama nueva `work/rec-final-2027-c38-41` en `6865c9b85e83f809570fe093ef1c96c69ffc692f`, árbol `7953fa4305c3fb2e1397e04ee52e359bb63c02b7`. CI #143 verde. No merge antes de c41. Producción NO-GO; no acceso ni cambio de datos reales, sólo PostgreSQL 15.20 y Redis 7.4.7 en loopback desechables con guardas vigentes.

### P0: evidencia, criterio y correcciones

- **Reproducción real previa a corregir:** prueba HTTP dirigida a backend anterior, base sintética guardada con 53 migraciones. El DELETE de grupo devolvió 200 y eliminó matrícula real, nota final 4,7, temario archivado, material y recuperación con deletedAt; se emitió 1 aviso de grupo eliminado antes de confirmar escritura. DELETE de grado devolvió 200 y desapareció también su otro grupo vacío asociado. 10 diferencias en la comparación agregada; aislamiento de otro colegio 404 y docente 403 sí funcionaban. El resultado esperado 409 + historial intacto (+ ningún aviso) es la regresión usada. No se ha verificado pérdida real de datos de colegios.
- El catálogo no es propietario descartable de los registros escolares. [Guía Secretaría Educación de Medellín, conservación de registros, p.18](https://www.medellin.edu.co/wp-content/uploads/2025/07/GUIA-BASICA-PARA-EL-MANEJO-DE-LIBROS-Y-REGISTROS-EDUCACION-FORMAL-1.pdf#page=18) y [registro escolar, p.44](https://www.medellin.edu.co/wp-content/uploads/2025/07/GUIA-BASICA-PARA-EL-MANEJO-DE-LIBROS-Y-REGISTROS-EDUCACION-FORMAL-1.pdf#page=44) recomiendan mantener los registros de matrícula y valoración, incluso con procedimiento de custodia al cierre de la institución; [Decreto 1075 compilado, Función Pública](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=77913) contiene la obligación de registro actualizado. Inferencia de producto, no asesoría legal: permitir eliminar sólo configuración sin registros; conservar el grupo con historial y no inventar una opción de archivo que aún no existe. Antes de diseñar retiro reversible, definir alcance en matrículas, currículo, horarios, recuperación, históricos y reportes.
- [PostgreSQL 15 FK y acciones referenciales](https://www.postgresql.org/docs/15/ddl-constraints.html#DDL-CONSTRAINTS-FK), [Prisma 7 acciones](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations/referential-actions), [P2003](https://www.prisma.io/docs/orm/v7/reference/error-reference): RESTRICT apropiado entre registros independientes. Confirmados 15 FK CASCADE reales previos, no sólo leyendo Prisma. Migración atómica `20261231043500_protect_academic_catalog_history`: Group→Grade y 14 referencias directas a Group pasan a RESTRICT, mantiene ON UPDATE CASCADE y las restantes relaciones sin alterar. Preserva incluso vínculos inactivos, archivados y soft-delete; no eliminar filas, columnas, rehacer relaciones ni asignar historia nueva. Nuevo índice `Group_gradeId_idx` porque la clave única (nombre,gradeId) no tiene gradeId al inicio. Evitar escaneo de todos los grupos al borrar grado; sin prometer aceleración de toda la app. Cambiar FK implica validación/locks DDL, preparar ventana y rollback antes de producción, no aplicar en base real ahora.
- API: `withCatalogRemoval` reutiliza lockAcademicAssignmentManager (actor, rol/tokens, institución destino y versión; escuela exclusiva NO KEY UPDATE), luego SELECT ... FOR UPDATE de grado/grupo y comprobación en nueva snapshot ReadCommitted de **todas** las relaciones con un predicado, sin filtrar estado. El bloqueo de fila excluye key-share de un FK concurrente: si el hijo se confirma primero lo conserva con 409; si la eliminación gana, la BD rechaza la referencia nueva. P2003 → 409 claro, P2025 → 404, otras excepciones no se disfrazan. Sólo cuando no hay referencias: elimina la configuración e inserta audit log en la misma transacción; si falla la auditoría no anuncia éxito. Sin notificar supuestas bajas o notas: eliminados casts imposibles de Grade a studentId en crear/editar/eliminar y aviso de grupo previo al borrado. Se conserva respuesta del modelo y permisos existentes (incluido alcance administrativo SUPER_ADMIN sobre catálogo real), no se amplían roles. Grupo con sólo director puede eliminarse si carece de registros asociados (la asignación operativa desaparece explícitamente con su configuración); no implica borrar datos del usuario.
- Secretaría UI: diálogo nativo común de grado/grupo, foco inicial Cancelar y Escape, copy claro sobre qué se permite y cuándo es irreversible, error de 409/502 visible en diálogo y reintento sin ocultar fila ni fingir cascada. No retirar grupos al eliminar grado; actualizar sólo elemento confirmado y limpiar selecciones locales, notificar éxito y enfocar mensaje. Manual textual y aviso de Resumen consistentes. Sin añadir imágenes/animaciones pesadas.
- Fixtures: un grupo por cada uno de los 14 FK con su único hijo para que ningún FK esconda la ausencia de otra protección. Pruebas de aislamiento, historial, 404/403/409/200, auditoría y bloqueo observado PostgreSQL en ambas direcciones. Regresión anterior que exigía cascada reemplazada por la condición de integridad explícita; no bajar cobertura ni saltar guardas. Playwright prueba DELETE real y conflicto antes de retirar exclusivamente grupos sintéticos de nombres permitidos en fixture `e2e-recedu`; herramienta sólo test, comprueba guard E2E_DATABASE, URL runtime/directa loopback, DB identidad en la transacción y nombre/ID/escuela exactos; eliminación ordenada de hijos, sin desactivar FK. Seed reproducible de tres instituciones sintéticas permitidas y Nest E2E limpian explícitamente con esas guardas; no crear un endpoint de bypass. Ajuste de orden del purge institucional existente (grupo antes de grado, no agregar borrados nuevos).
- Reproducción de upgrade: el replay guardado `test/migrations/academic-catalog-history.ts` crea 29 filas de ejemplo en 16 tablas con los 15 FK CASCADE (incluye datos históricos/archivados), guarda digest de filas completas, aplica migración mediante guardia oficial; 29/29 filas idénticas por digest después, 15 FK RESTRICT validados y nuevo índice válido. Fresh E2E aplica 54 migraciones desde cero.

### Riesgos P0/P1 siguientes

- **Nuevo P0 encontrado revisando el código de compatibilidad:** `InstitutionsService.delete` hace purge de usuarios, matrícula, notas, materiales, recuperaciones y estructura en transacción; ruta `DELETE /institutions/:publicId` SUPER_ADMIN bajo JWT/RolesGuard, pero no recibe actor para bloquear sesión/escuela, ni confirmación del servidor. UI `super-admin/page.tsx` exige escribir el nombre sólo en frontend, confirma «eliminada con todos sus datos»; `usersCount` omite SECRETARIA y borrados, no constituye prueba de ausencia de historial. La protección c38 impide cascada por borrar grupo/grado, **no impide explícita destrucción por esa ruta institucional**. Prioridad c39: reproducir en colegio sintético, investigar suspensión/archivo y custodia sin borrar historia, no autorizar purgas reales. Ver [OWASP Transaction Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) y guía Medellín anterior: decisión de producto segura, considerar sólo eliminación de institución realmente nunca utilizada (incluyendo historial de usuarios archivados y datos), suspender/reanudar conservando datos y revocando sesiones, confirmación/autorización/auditoría server-side. Diferenciar retiro comercial legítimo y exportación/retención legal; no improvisar política de borrado masivo ni datos reales. Auditar transferencias, acceso plataforma y locking actual con test. También revisar `updateGroup` permite cambiar gradeId de grupo con historial (puede cambiar interpretación de registro pasado), no corregir a ciegas ni introducir cambio de identificadores. Próximos P0 conservados (exactitud de passwords en sanitizer, Redis y backend, seguridad superadmin, storage gate Render, performance, pruebas UI, etc.). Producción NO-GO.

### Verificación local y medida acotada

- Defensa API independiente del DDL: se repitió la regresión HTTP completa (incluido 409 con historial y 200 para configuración vacía) con el backend corregido sobre otra base local guardada migrada sólo hasta c37 (53/CASCADE). **1/1 aprobada**: aun antes de instalar nuevas FK el predicado y locks preservan la historia. Direct SQL se protege definitivamente al instalar la nueva migración.
- Benchmark `test/performance/academic-catalog-grade-index.ts` con 100 colegios sintéticos, 500 grados poblados, 20.000 grupos y un grado sin grupos. Misma base desechable antes y después de migración, ANALYZE, warmup + 7 muestras de `SELECT 1 FROM "Group" WHERE "gradeId"=? LIMIT 1`, búsqueda análoga a comprobar referencias al borrar grado. Antes mediana **1,546 ms**, Seq Scan filtró 20.000 filas, 182 shared buffer hits. Después **0,018 ms**, Index Only Scan `Group_gradeId_idx`, 2 hits; cero shared reads en ambos. ~98,8% menor tiempo de ejecución de esa consulta sintética y 98,9% menos buffer hits, no latencia API ni rendimiento productivo. No se midió comportamiento frío, contención ni DDL en una BD de colegio.
- Primer QA backend completo 300/300 integración, 13 suites, 317,256 s; Redis 7 real 2/2. Se añade última regresión de fallo de auditoría y se repite dirigida y completa para el estado definitivo. Unitarias 681/681 (42 suites); Nest E2E 4/4; seed E2E guardado repetido dos veces conservando reproducibilidad, build Nest y frontend lint/TypeScript correctos. Primer lint backend 6 errores de formato en mock unitario; se corrigen con ESLint sin supresiones, repetición 0/0. Primera invocación Playwright dirigida no arrancó por sintaxis CLI (`--project chromium` consume nombres de archivo como proyectos); corregido comando, no test ni timeout. Se registrarán resultados del commit exacto y CI en PR.
- Browser real dirigida de los seis archivos afectados: **8/9** inicial, todas las regresiones anteriores y limpieza guardada pasan; única falla nueva comprobada al cerrar modal con Escape: el botón disparador quedaba sin foco. Se corrige de verdad (ref al disparador; restaurar tras cancelar, al éxito enfocar anuncio en vez de fila eliminada), sin cambiar la aserción ni timeout. Repetición dirigida del nuevo flujo **1/1 (10,0 s)**: Escape/foco, 5 anchos, 409 de grupo y grado, filas intactas, 502 visible/reintento, éxito de grupo vacío y grado sin grupos, 5 DELETE en navegador exactos. Lint dirigido 0/0, se repite full browser serial. Integración final dirigida **5/5**, incluida reversión de eliminación por fallo real de escritura de auditoría (trigger sintético, eliminado al terminar), operación SUPER_ADMIN sobre escuela destino, aislamiento, 14 dependencias independientes y carreras; full integración de último estado iniciada antes de publicar.

## Ciclo 39 · 31 dic 2026 · P0 — baja institucional segura (administración global)

### Evidencia y decisión
- En el checkout de c38, prueba HTTP con SUPER_ADMIN autenticado y colegio **sintético desechable**: un único DELETE con confirmación (ignorada por el API anterior) devolvió **200** y eliminó el colegio, una cuenta de estudiante archivada, su matrícula retirada, el grupo y el período cerrado. Los cinco conteos pasaron de 1 a 0; el evento DELETE institucional no se registró. Primer ensayo recibió 401 por preparar la identidad en beforeAll (el setup de integración limpia entre pruebas); se corrigió el fixture a beforeEach y se reprodujo la pérdida, no se descartó la autenticación. No es un incidente de producción.
- En PostgreSQL anterior, 5 referencias directas a Institution tenían CASCADE y User tenía SET NULL. Un DELETE fuera de la ruta podía eliminar estructura o desasociar cuentas. Los cupos activos del panel deliberadamente excluyen Secretaría y usuarios archivados: cero cupos **no** equivale a registro sin uso.
- Criterio: un error administrativo no debe destruir el expediente ni las cuentas de un colegio. Se elimina exclusivamente el registro vacío (sin cuentas, grados, grupos, materias, períodos ni política de notas). Si existe configuración o historial, suspender/reanudar y conservar información. No se define una política legal de retención, purgas automáticas ni exportación de expedientes. Fuentes primarias: [Guía Medellín de libros y registros de educación formal](https://www.medellin.edu.co/wp-content/uploads/2025/07/GUIA-BASICA-PARA-EL-MANEJO-DE-LIBROS-Y-REGISTROS-EDUCACION-FORMAL-1.pdf#page=44), [OWASP autorización transaccional](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html), [PostgreSQL 15 constraints](https://www.postgresql.org/docs/15/ddl-constraints.html), [row locks](https://www.postgresql.org/docs/15/explicit-locking.html) y [consistencia de aplicación](https://www.postgresql.org/docs/15/applevel-consistency.html). Son fundamentos de diseño, no una declaración de cumplimiento legal.

### Cambios API/DB/arquitectura
- Se elimina el purge programático de todas las dependencias institucionales y sus consultas/arrays de identificadores. Un predicado canónico verifica seis relaciones sin excluir archivados, y se reutiliza para anunciar elegibilidad en el censo; **tres consultas fijas**, no N+1, sin leer cuentas personales. La elegibilidad del censo es orientativa; el API vuelve a comprobarla en la transacción.
- Nuevo `lockPlatformAdministrator` reutilizable: SUPER_ADMIN global sin institución, identidad actual y no archivada, versión de autenticación vigente, sin cambio de contraseña pendiente, familia de sesión activa; lock de usuario en orden antes del colegio. Tanto PATCH (incluye suspensión/reanudación y edición) como DELETE revalidan antes de escribir. JWT anterior sin familia requiere volver a iniciar sesión para estas operaciones sensibles.
- DELETE /institutions/:publicId exige DTO `{ confirmationName: nombreExacto }`, comprueba nombre actual bajo SELECT FOR UPDATE, predicado con snapshot ReadCommitted, y devuelve 409 si cambió nombre o tiene dependencias, 404 si no existe, 400 si no se aportó confirmación válida. Solo entonces elimina el registro vacío y audita en la **misma transacción** (actor, institución, publicId, nombre y estado previos), sin purgar ningún otro modelo. P2003 también 409. FOR UPDATE bloquea KEY SHARE; si una referencia entra primero, se ve y conserva; si gana DELETE, FK impide crear un huérfano. No es protección contra un DBA que borre explícitamente todas las dependencias.
- PATCH conserva la revocación de sesiones y aumento de authVersion al suspender, reactivación no resucita tokens anteriores; auditoría de cambios de institución, con valores administrativos antes/después, atómica con edición, revocación y suspensión. No datos de estudiantes ni credenciales en la auditoría. No se amplían permisos de Secretaría.
- Migración aditiva `20261231052900_protect_institution_history`: 5 CASCADE y 1 SET NULL pasan a RESTRICT (ON UPDATE CASCADE se mantiene); todos los campos y filas intactos. Transacción DDL con 6 constraints validadas, índices existentes en claves referenciantes. Replay en DB local de c38: **10/10 filas idénticas** (incluye cuenta archivada, matrícula retirada y nota 4,7); 6 FK válidas. API corregido sobre DB antigua de 54 migraciones: prueba HTTP 1/1, 409 y cinco conteos intactos antes de DDL. Nuevo test de replay guardado `test/migrations/institution-history.ts`, snapshots por digest, DB desechable y guard dentro de la transacción. No aplicar DDL real; preparar despliegue coordinado backend/migración y ventana de locks. Frontend viejo contra API nuevo falla de forma segura si no aporta DTO; frontend nuevo contra API viejo no muestra borrar si falta elegibilidad.
- Ajuste de limpieza de fixtures E2E: sólo base local con guard y tres colegios de prueba permitidos; teardown explícito de materias, periodos y política de notas antes de institución; Nest E2E elimina política sintética. No alterar producción ni desactivar constraints. Segundo seed confirmado.

### UX y QA
- Super Admin: cupos ocupados etiquetados correctamente, ayuda concisa, acción Suspender/Reactivar explica revocación y conservación, confirmación antes de cambio, censo reconsultable. Instituciones con referencias muestran datos protegidos, sin botón destructivo. Sólo registro vacío dispone de diálogo nativo con nombre exacto, foco inicial en Cancelar, Escape y restauración de foco; tras éxito foco al encabezado y actualización de listado, no fingir borrado ni mostrar error detrás de modal. 502/409 visibles y reintento sin perder entrada, recarga de lista explícita si cambió la entidad. Asegura mismo flujo en tarjeta/tabla, 320, 390, 768, 1024 y 1440 sin overflow del diálogo.
- Primer QA dirigido: 8/8 backend (7 nuevas regresiones + caso de catálogos c38) pasa, incluye 7 colegios con dependencias aisladas (Secretaría, archivado, grado, grupo legacy, materia, periodo, política), las 6 FK comprobadas por SQL; cuenta nunca queda sin institución; nombre incorrecto/obsoleto, 400/401/403/404/409/200, aislamiento, actualización de estado con revocación, espera real observada por FK y usuario revocado mientras espera lock; trigger sintético prueba rollback de DELETE y suspensión si falla auditoría. Agregada nueva carrera inversa (API elimina primero, FK rechazará el alta simultánea) para verificar antes del cierre.
- Browser dirigido **13/13 (1,1 min)**: matriz roles, flujo de período anterior y nuevo flujo real con dos DELETE (502 simulado sólo red y 200 real), nombre incorrecto, foco, anchos, 409 real tras crear período entre apertura y confirmación, censo actualizado, suspensión/reanudación y período conservado. Nest E2E 4/4, build de Nest, unitarias 681/681, TS y lint frontend/backend previos sin errores. Se repetirá estado exacto final tras extraer helper compartido y añadir replay/regresión final.
- Carrera inversa **1/1**: trigger de auditoría sintético detiene la transacción real DELETE de un registro vacío, se observa espera del INSERT de materia por FK, al confirmar DELETE el segundo escritor recibe P2003, quedan cero hijos y un único evento auditado. El trigger desaparece en finally. Replay del script guardado repetido desde checkout c38 con DB vacía desechable independiente: digest **10/10 idéntico**, 5 CASCADE/1 SET NULL → 6 RESTRICT validadas. Primera integración completa 309/309 (14 suites, 373,06 s; con ejecución browser dirigida parcial concurrente), Redis 2/2. Revisado y extraído helper de plataforma para reutilización; PATCH resuelve publicId después de revalidar actor para no filtrar existencia a identidades vinculadas, se elimina wrapper redundante. Añadidas aserciones cuerpo malformado/force y cuenta global históricamente vinculada, reejecutar QA exacto.

### Siguiente P0 de administración global (c40)
- **Corroboración real adicional**: en la DB sintética dos colegios, SUPER_ADMIN válido obtiene 200 en GET /users y ve estudiantes de ambos, GET /users/:publicId de alumno también 200. Observaciones individuales y notas directas correctamente 403: preservar controles buenos, no dar por hecho que todos los módulos están expuestos. `RolesGuard` retorna true incondicional para SUPER_ADMIN incluso cuando la anotación no lo contempla; en `UsersService` hay alcance global explícito para directorio/perfil/edición y tests históricos lo esperan. El panel de plataforma actual no usa directorio general de alumnos/docentes; confirmar consumidores y necesidades de soporte. Limitar a plano de control de instituciones, cuentas de Secretaría necesarias para provisión/continuidad y perfil propio, sin acceso rutinario a estudiantes ni docentes; diseñar cambios con pruebas por rol/institución, no retirar flujos de apoyo legítimos sin alternativa segura.
- `RestoreService`: prueba real PATCH /admin/restore/users/:id sobre cuenta archivada en colegio suspendido devuelve **404**, no restauró, cupo sigue 1, ni password ni código en respuesta. Causa comprobable: el wrapper unique de PrismaService oculta cualquier deletedAt aunque se pidió explícitamente. El código genérico luego haría update y audit por separado y retornaría todo el registro del modelo (incluye campos de credenciales User si se llegara a ejecutar). **Riesgo latente de exposición/integridad**, no reportarlo como fuga confirmada. No arreglar el wrapper global para habilitar indiscriminadamente restore. Revisar si esas 11 rutas sin UI tienen utilidad real, diseñar restauración explícita según tipo, estado y actor bajo `lockPlatformAdministrator`/locks de colegio y usuario, respetar cupo, historial y sesiones, respuesta proyección mínima y auditoría atómica. Investigar con prueba HTTP sintética antes de cambiar. No conceder permisos operativos de Secretaría a plataforma.
- Segunda prueba de alcance real en DB sintética: confirme 404 de restore también para cuenta archivada en colegio activo (sigue archivada), GET directo de material docente privado devuelve 200 al SUPER_ADMIN. Directorio global y perfil alumno 200, notas/feedback 403 se confirman; por tanto abordar el mínimo privilegio por flujo, no asumir exposición universal.
- QA exacto posterior: Prisma validate, lint backend 0/0, 681 unitarias aprobadas (42 suites). Una repetición integral 308/309 encontró un P2028 real en la **segunda** activación idempotente de 100 grupos/1.000 ofertas: transacción superó 5.000 ms (5.044 ms), en el último insert de mirrors. No se rebaja el test ni aumenta timeout a ciegas. El primer full 309/309 había pasado. Se investigó en DB sintética independiente con el mismo tamaño: 1.000 ofertas y 1.000 mirrors intactos, 2 ejecuciones idempotentes normales; pasos de reconciliación 127/33 ms (DELETE/INSERT) y EXPLAIN ANALYZE 6,462/1,309 ms; bajo configuración de diagnóstico local sin hash/merge joins 147/24 ms y EXPLAIN 10,347/4,967 ms. No se reprodujo el timeout de 5 s en ese entorno, ni se estableció causa del fallo intermitente. No se cambia código de rollover sin evidencia; repetir suite serial sin interrupción, conservar P0 de instrumentación/contención y reintento si vuelve a ocurrir. No se trata de fallo del nuevo flujo DELETE/UPDATE institucional, cuya suite completa pasó. Nada se aplicó en producción.

### C39 corrección adicional P0 — rendimiento de activación de período, comprobada
- La repetición completa de fc5c (309/309 en 329,854 s + Redis 2/2) pasó, pero repetición dirigida aislada con 100 grupos volvió a fallar P2028 al iniciar período (8.103 ms vs 5.000). No tratarlo como mero flake ni aumentar timeout. Activé auto_explain **sólo en DB local desechable**, restablecido al terminar. Reproducción real: UPDATE de ofertas antes del paso de docentes ejecutó **8.550,251 ms, 6.202.311 shared buffer hits**, sin cambiar ninguna oferta. El plan estimaba 1 fila cuando había 1.000 y repitió todo el currículo 1.000 veces: 999.000 pares descartados, e índices Grade/Subject consultados 1.000.000 veces. Causa raíz confirmada en PostgreSQL 15 con estadísticas de catálogo pequeño antes de importación masiva.
- Reparación: usar el índice único GroupSubject(groupId,subjectId) directamente en ambos LEFT JOIN de ofertas y asignaciones, reutilizando catálogo y propietario ya unidos. Mantener filtro de materia archivada, currículo activo, grade/tenant y usuario docente, conservar las ofertas explícitamente desactivadas/archivadas, no copiar ni cambiar notas/matrículas. Para reconciliar mirrors del período se calculan pares obsoletos/faltantes por EXCEPT (HashSetOp observado), en vez de anti-joins correlacionados que podían comparar cada par con todo el currículo; audit de cambios en misma transacción, sin cambiar lock ni timeout 5 s. Se endurece la misma prueba de 100 grupos: ANALYZE con catálogo aún pequeño antes de crear 1.000 pares para provocar estadísticas obsoletas reales (no ANALYZE después de la carga).
- Resultado en la misma DB sintética: consulta problemática 8.550,251 → **4,997 ms**, 6.202.311 → **9.012 shared hits** (aprox. 99,94% menos tiempo y 99,85% menos hits, comparación de consultas diagnósticas específicas, no latency productiva). 1 búsqueda indexada por cada oferta, no 1.000 escaneos del currículo. La segunda reconciliación de mirrors con materialización intermedia hacía 170,501 ms y 499.500 comparaciones; EXCEPT final 20,266 ms, HashSetOp, cero cambios en idempotente. HTTP 405 ms activación / 250 ms repetir, 200/200, 1.000 ofertas y 1.000 mirrors exactos, sin matrículas copiadas; prueba reforzada 1/1 real con instrumentación y carga concurrente local. No afirmar mejora de todo el aplicativo; conservar P0 de rendimiento medido a otras escalas.
- Se preserva el commit de baja institucional y se agrega corrección separada en el mismo PR borrador. Repetir las pruebas del contexto del período y CI del SHA final completo, sin merge hasta c41 ni despliegue.

## Ciclo 40 · 31 dic 2026 · P0 — separar administración de plataforma de datos académicos

### Evidencia y decisión de producto
- C39 comprobó HTTP real con dos colegios sintéticos: SUPER_ADMIN podía listar alumnos de ambos en GET /users, consultar perfil individual y materiales privados docentes (200). Las notas/observaciones ya tenían controles que daban 403 y se conservan. `RolesGuard` daba permiso incondicional a SUPER_ADMIN, incluso cuando el decorador limitaba el endpoint a docentes o Secretaría. Inspección adicional: matrículas, promociones, director/horario/asignaciones/carga docente y mensajería podían aceptar el rol de plataforma; los endpoints de restore genérico devolvían 404 aun con cuenta archivada real local porque el wrapper unique oculta deletedAt. Si se corrigiera sólo ese wrapper, devolver registro íntegro expondría campos de cuenta y modificar/auditar fuera de transacción; **riesgo latente, no fuga verificada**.
- Conforme al alcance pedido (plataforma administra colegios, Secretaría opera docentes y estudiantes), controlar el ciclo de vida de la institución, sus cuentas de Secretaría y configuración de colegio; no acceso rutinario a datos personales o expedientes del alumnado, ni operar en nombre del docente. Seguimos [OWASP autorización/minimum privilege](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [Azure multitenant control plane](https://learn.microsoft.com/azure/architecture/guide/multitenant/considerations/control-planes) y [Ley 1581 de Colombia](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981) como criterios de acceso limitado. No es asesoría ni una certificación de cumplimiento. El panel sólo usaba instituciones/períodos y perfil propio; no tenía un flujo de directorio ni restore genérico que se pierda al limitar éstos.

### API, integridad y rendimiento
- RolesGuard usa la anotación explícita sin comodín; exige SUPER_ADMIN global sin colegio, los roles institucionales no se amplían. Acota los módulos materiales/temarios/ligas, horarios y rendimiento desde sus controladores e igualmente los permisos de lectura/escritura relevantes en servicios. Impide plataforma en matrícula/promoción/roster y asignación, director y carga docente; conserva configuración de catálogo (sin personas) y períodos explícitos y tests de aislamiento de referencias. Mensajería institucional, notificación a usuarios y actividad quedan en el plano de datos; perfil propio y notificaciones propias de plataforma permanecen. No permitir acceso a alumno/docente mediante UUID/número ni devolver sus códigos. No incluir docente/alumno en directorio de plataforma.
- UsersService: listado de plataforma sólo Secretaría de colegio explícito y paginado, sin búsqueda por código ni retorno de código/contraseña; perfil propio permitido y cuenta de Secretaría dentro de alcance no retorna código. Antes de consultar público ID se aplica nuevo alcance, y vuelve a comprobar bajo lock de actor/usuario y colegio. Plataforma sólo crea Secretaría, actualiza su perfil, da baja y restablece credenciales; no crea otros superadmins mediante API genérica, no cambia identidad de rol/colegio de Secretaría, no transfiere alumnos/otros docentes ni opera registros masivos. El bootstrap administrativo sigue separado. No hay traslados genéricos entre colegios: mantener expediente histórico y diseñar flujo explícito si se requiere. Se elimina rama de traslado ya inalcanzable; preserva control de cambio de rol y cuota en Secretaría, tests de contención adaptados sin rebajar garantías (alta versus cambio de rol concurrentes). Cambio de contraseña propia siempre requiere contraseña actual.
- Alta/provisión institucional recibe actor y revalida sesión/versión con `lockPlatformAdministrator` bajo transacción y audit de creación. Varios hashes se calculan **fuera** de la transacción, validando 72 bytes bcrypt con política existente, normalización/duplicados de email y 1–10 cuentas iniciales (límite por solicitud, no por institución). Inserción por lote con `createManyAndReturn` y audit por cuenta atómico, sin credenciales en el log ni retorno de código/contraseña. Contraseña asignada por plataforma se marca temporal (cambio pendiente al ingreso). Colegio sin cuentas permitido como registro vacío. Restore de colegio legado archivado: devuelve suspendido, revoca sesiones y tokens reset, incrementa authVersion, audit atómico → requiere Reactivar explícito. Restore de Secretaría archivada en colegio activo: valida tipo/tenant/estado, locks actor + usuario en orden estable y colegio, invalida contraseña anterior con valor aleatorio no entregado, marca cambio pendiente, revoca sesiones/reset/push, audit atómico sin credenciales; nuevo reset explícito para volver a entrar. Permite ruta legacy con id y nueva pública con publicId. Bloquea los otros nueve restores genéricos de datos académicos mediante 403 claro, hasta que exista un flujo institucional por tipo que respete sus invariantes; no descongela el wrapper global ni modifica/borrar expedientes.
- Endpoint paginado `GET /institutions/:publicId/secretarias` muestra las cuentas administrativas (incluidas archivadas) del colegio seleccionado, sin ids internos, código ni hash. No amplia scope a otros roles. Sin alteración de esquema ni migración nueva; 55 migraciones previas intactas.
- UI Super Admin: panel responsive de cuentas de Secretaría, apertura desde tarjeta/tabla, lista paginada por colegio, estados activa/archivada/cambio pendiente, error de lectura/reintento, restaurar con confirmación (credenciales viejas invalidadas), restablecer con contraseña temporal y confirmación explícita, no mostrar ni guardar la contraseña en UI después de enviar. Se explica cambio al ingreso, foco al cerrar, y máximo 10 cuentas iniciales en provisión. Evita espacios extremos/control en nuevas contraseñas desde estas pantallas; **queda pendiente contrato exacto de credenciales en SanitizeInputPipe y compatibilidad de login/refresh/reset de todas rutas**, no se afirma corregido.
- QAs: primer 51/51 focalizado en usuarios/lifecycle/restore; después 137/137 4 suites (plataforma, académica, cross-tenant, materiales) en implementación intermedia. 681/681 unitarias después de adaptar expectativas de comodín, directorio, secretario, material/ficheros y calendario. Browser dirigido 3/3 real (nuevo alta y restore, c39 baja y períodos), 29,9s: panel con 502/reintento y 5 anchos, crea colegio, primera contraseña requiere cambio, archiva y restaura, reset y login nuevo, contraseña anterior rechazada, foco retorno; sin usar datos reales. Nest build, Prisma validate, lint/TS; repetir estado exacto final.
- Próximas prioridades P0: exactitud de passwords (sanitizador global normaliza blancos/controles incluso secreto; no cambiar únicamente creación sin login y recuperación coherentes y plan compatibilidad); revisar el resto de operaciones de control plane de períodos con actor/DTO/audit (p.ej. updatePeriod), identidad global vinculada legacy y permisos de catálogo no personales, sockets y arquitectura general; mejorar añadir/archivar cuenta en panel con endpoint scope público (actualmente hay alta inicial, consulta/restore/reset y API de administración de Secretaría). No declarar GO producción. Merge programado siguiente ciclo 41 con CI exacta y verificación auto-deploy, no forzar ni desplegar.
- Repetición backend final exacta (código, 55 migraciones previas, sin cambio de esquema): Prisma validate, lint 0/0, **681/681 unitarias (42 suites, 10,497 s); 316/316 integración (15 suites, 259,582 s); Redis real 2/2**. Siete casos nuevos de plataforma/restore/provisión. Lint y TypeScript frontend sin errores. Playwright dirigido previo 3/3, full navegador fresco final y CI en curso.
- Diagnóstico P0 de credenciales para siguiente ciclo **reproducido HTTP con las mismas global pipes de main.ts**, DB local sintética, no valores secretos impresos: alta 201 con blancos externos, bcrypt compara exacto false, versión recortada true; login con valor introducido 201, login con recorte 201 y con NUL añadido 201. La normalización convierte valores distintos en el mismo secreto. Es comportamiento previo, no se afirma cuenta real comprometida. Diseñar manejo exacto sólo de hojas de credenciales en body (DTO directo, anidado provision y arrays bulk); impedir claves peligrosas recursivamente, mantener normalización de texto/query, validar bytes bcrypt y controles explícitamente para contraseñas nuevas, revisar compatibilidad de credenciales almacenadas históricamente normalizadas. Probar login/creación/reset/cambio propio/bulk/provisión con pipe real, no cambiar a ciegas ni tolerar alias en nuevas credenciales. Mantener seguridad y UX y pruebas de rol.

### C40b — cerrar la trazabilidad de soporte de Secretaría
- En la revisión final de cuenta de Secretaría, las nuevas rutas estaban limitadas y restore/provisión ya eran atómicos, pero el alta adicional, edición, baja y reset vía UsersService todavía no auditaban el actor de plataforma. Se añade helper reutilizable de audit mínimo, dentro de la misma transacción y después de validar el target, sólo para acciones de soporte de Secretaría por SUPER_ADMIN: CREATE, UPDATE (nombres de campos, nunca valores), ARCHIVE y PASSWORD_RESET; sin nombres/email/código/hash o contraseña en evento. No altera permisos ni genera notificaciones. Cada revocación y mutación queda sujeta a rollback si audit falla.
- Nueva prueba HTTP verifica secuencia de cuatro eventos con actor, colegio y publicId correctos y ausencia de secretos; trigger sintético falla audit PASSWORD_RESET y debe conservar hash, epoch y sesión anteriores, luego reset normal y sesión previa inválida. Repetición dirigida y full/CI exactos en curso; interfaz idéntica al primer commit C40.
- QA dirigida de cuentas/restore/provisión exacta posterior a auditoría: **46/46 (2 suites, 64,66 s)**, incluye rollback real de reset y cuatro eventos administrativos; sin reactivar las sesiones anteriores ni divulgar valores. Guardas del repositorio y revisión de SHA antes de publicar sólo en borrador.

## Ciclo 41 · 31 dic 2026 · P0 — credenciales exactas, migración compatible y administración segura

### Evidencia, criterio y contrato
- C40 reprodujo con las mismas global pipes de main.ts (HTTP y PostgreSQL sintético): alta con blancos exteriores 201, bcrypt del valor introducido false / versión recortada true, y las tres variantes original/recortada/NUL añadido autenticaban 201. El sanitizador de prosa alteraba contraseñas silenciosamente; además bcrypt trunca después de 72 bytes. No es evidencia de cuenta real comprometida.
- Fuentes primarias revisadas: [OWASP almacenamiento de contraseñas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [bcrypt.js API y límite UTF-8 de 72 bytes](https://github.com/dcodeIO/bcrypt.js/), [NIST SP 800-63B-4 autenticadores](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/). Conservamos bcrypt y factor 12 para emisión de la API en este cambio acotado; Argon2id merece evaluación y transición separada según capacidad/compatibilidad. No declaración de cumplimiento de NIST. Los secretos nuevos conservan exactamente cada carácter imprimible (espacios exteriores, emoji, Unicode); no normalización ni truncado. C0/C1/DEL, Unicode malformado y valores de sólo espacios se rechazan explícitamente. Máximo 72 **bytes UTF-8** en emisión y verificación exacta; no confundir con caracteres.
- Nuevo helper compartido de normalización de texto, utilizado en sanitizador y **sólo** verificador legacy. Pipe conserva hojas string de password/currentPassword/newPassword/confirmPassword en body (DTO directo, anidado, array raw de bulk y propiedad body explícita). No omite recorrido de objetos malformados ni rechazo recursivo de constructor/prototype/__proto__; query y texto/multilínea siguen su contrato anterior. Main y nueva suite HTTP comparten las mismas pipes y orden.
- Migración aditiva `20261231071000_password_exact`: columna booleana NOT NULL DEFAULT false, sin modificar hashes, IDs, fechas, roles, cuentas archivadas o sesiones. Todas las altas, restablecimientos, cambios propios, provisiones, restauraciones y principales scripts de emisión fijan true explícitamente en el mismo write. Una contraseña anterior mantiene el verificador histórico (incluyendo espacios/control normalizados y, cuando existía, truncación anterior); no sabemos contraseña original desde hash ni intentamos inferirla. Se convierte a exacta al cambiar/restablecer deliberadamente. Por eso no se declara cerrada la compatibilidad heredada indefinidamente: plan posterior de rotación gradual y hashing moderno, sin bloquear masivamente cuentas. Se conserva una comparación bcrypt por intento, sin fallback para secretos nuevos. Límite exacto de 72 incluso al verificar; contraste unitario demuestra que bcrypt solo aceptaba candidato con sufijo después de 72 bytes.
- Bloqueo/epoch: el modo se verifica junto con hash/versión al emitir sesión y cambiar contraseña; revocación anterior se conserva. Los enlaces de reset exigen coincidencia literal de password/confirm; fallos no consumen enlace. Frontend usa helper de política reutilizado entre aprovisionamiento, panel de Secretaría, alta, importación, reset y cambio propio; permite espacios significativos, mensaje explícito de caracteres/bytes. No normaliza la contraseña al mostrar la inicial (preserva espacios). BFF y backend siguen autoridad; no depender de UI.
- Scripts: bootstrap global requiere email/contraseña explícitos, ya no contiene una credencial predeterminada potencialmente sensible ni promueve un usuario existente automáticamente. Si una credencial de la versión histórica se llegó a usar en una cuenta real, debe rotarse por su propietario; quitar el literal no elimina el historial y no hemos usado ni consultado cuentas reales. No reescribir Git. Creaciones CLI de docente/Secretaría sin valores predeterminados y sin imprimir la contraseña; scripts principales marcan modo exacto, validan bytes y controles, usan bcrypt; el dev bootstrap verifica base local REC, no eleva ni traslada identidades y no busca el primer colegio arbitrario. Pendiente auditar scripts históricos de fixtures/importación por invariantes de tenant, reservas de cupos y paths; no ejecutar herramientas de mantenimiento en producción.
- Despliegue futuro (no ejecutado): aplicar primero DDL aditiva con ventana/observación de lock, antes del backend nuevo; coordinar la versión de todos los emisores/verificadores y frontend para que no convivan escritores viejos de contraseñas. Una reversión de binario anterior después de emitir secretos exactos podría romper acceso de usuarios que usan espacios significativos; no revertir automáticamente la columna ni el modo ni relajar comparación. Preparar forward fix / recuperación de contraseña si procede. Ensayado replay local de 55→56 migraciones, cuatro filas sintéticas (usuario activo, archivado, sesión, reset) y todos los usuarios preexistentes iguales mediante digest, flags false y columna NOT NULL; sin tocar DB real.

### QA inicial
- Prisma generate/validate 7.10.1 OK; 691/691 unitarias (43 suites, 11,23s), incluye normalización body/query y límites bcrypt. Se ajustaron fixtures de unit de cambio propio a contraseñas válidas por DTO y se exige flag true; no se debilitan aserciones de conflicto/revocación.
- HTTP con pipes de entrada reales: **8/8** (19,50s), alta individual, Unicode 72 bytes y alias >72, rechazo controles/malformados/espacios y clave peligrosa, login legacy y rotación/revocación (incluye >72 bytes histórico), confirmación literal de reset, bulk raw parcial, provisión anidada y reset administrativo. Backend lint y frontend lint/TypeScript verdes; CLI política smoke 5/5. Replay aditivo confirmado. Se repite CI exacta y QA integral antes del corte de merge.

## Ciclo 42 · 31 dic 2026 · P0 — coherencia y auditoría de períodos académicos

- Reproducción HTTP real del c41 con pipes de main y datos locales sintéticos: PATCH plataforma con fechaFin anterior a fechaInicio + campo no reconocido → 200, rango inválido persistido y 0 eventos UPDATE; POST período activo invertido → 201 y cerró período previo, mientras otro colegio permaneció ACTIVE. No se afirma incidente real. Separadamente, un SUPER_ADMIN legado vinculado a colegio activo recibió login 201 y después catálogo/perfil 403; corregir contrato de identidad en próximo ciclo, no se comprobó fuga.
- El [Ministerio de Educación: orientaciones SIEE](https://contenidos.mineducacion.gov.co/ntg/men/pdf/orientaciones_fortalecimiento_SIEE.pdf#page=22) sitúa los períodos como hitos de seguimiento de aprendizaje y deja la periodicidad al SIEE de la institución. [Autonomía escolar y SIEE](https://www.mineducacion.gov.co/1780/w3-article-397381.html?_noredirect=1). No imponemos número/duración de períodos ni bloqueo sobre solapamientos por calendario sin analizar necesidades; una fecha final anterior al comienzo es una inconsistencia universal, mismo día permitido (p.ej. recuperación).
- Ambas rutas de creación/edición usan DTO clases comunes con whitelisting, campos obligatorios válidos, límites razonables de nombre/código, enum de tipo real y fechas ISO de calendario o timestamps con zona explícita. Rechazan null inesperado, fecha imposible, texto vacío y propiedades no autorizadas; no dependen del navegador. Funciones comunes de crear/editar validan rangos (también combinado desde campos parciales bajo lock), código único en su colegio, estado y ciclo de vida. Se conserva la diferencia existente deliberada: Super Admin crea período activo cerrando anterior y preparando materias y asignaciones; Secretaría crea DRAFT. No copiar matrículas/notas, no tocar otros colegios. Activación de legado con rango invertido se bloquea antes de cerrar el anterior: corregir fechas explícitamente; cierre conservador sigue posible.
- Una sola transacción y el lock de colegio/actor ya usado por activación serialize altas/ediciones/cierres. Revalida identidad/epoch/sesión y escuela activa, exige Super Admin global y no contraseña pendiente. Audit CREATE/UPDATE incluye actor, colegio y fechas antes/después con mismo commit; falla del audit revierte cambio/cierre. Notificación de edición académica usa colegio del período real, no scope global vacío. Aún sin cambio de esquema: evaluar CHECK PostgreSQL y estrategia explícita de datos históricos inválidos (NOT VALID también comprueba filas al modificarlas, por lo que no imponerlo ciegamente). No se consulta ni modifica producción.
- Panel móvil Super Admin: validación de campos compartida para crear/editar, límite de nombre/código alineado, mensajes concretos y aviso si un período legado tiene fechas invertidas (botón Activar deshabilitado mientras no se corrija; API mantiene autoridad). Prueba Playwright existente ampliada para edición real desde móvil y fecha actualizada.
- QA local inicial: Prisma generate/validate 7.10.1, 691/691 unit 43 suites, TypeScript build backend y lint backend. Siete nuevas regresiones HTTP con pipes reales, 7/7: invalid create/update, legado invertido y otro colegio, DRAFT/scope/duplicado/rol, auditoría exacta y rollback, dos fechas parciales concurrentes vía APIs distintas (sólo 1 commit válido) y revocación actor posterior a autenticación con espera real de row lock (401, cero cambios). No se confundió primer probe de defecto con prueba de corrección. Full CI del SHA final y QA de navegador pendientes.

## Ciclo 43 · 31 dic 2026 · P0 — coherencia entre rol e institución en identidades

- Baseline constatado en el probe HTTP del c41: una fila SUPER_ADMIN asociada a colegio activo recibía login 201 y luego 403 al consultar perfil/catálogo. El código de refresh no distinguía ese rol de un rol institucional y la comprobación común de identidad también aceptaba ese par si el colegio estaba activo; un rol institucional sin colegio podía recibir tokens pero no completar la autorización. No se investigó ni se afirma un incidente real.
- Un único predicado reutilizado en creación/edición de usuarios y autenticación exige SUPER_ADMIN global (institutionId null) o rol institucional reconocido con identificador de colegio entero positivo. Login inválido usa el mismo mensaje de credenciales inválidas; refresh devuelve 401 sin generar sesión sucesora. Se revalida bajo el lock de usuario antes de persistir sesión. La validación común de identidades rechaza pares incoherentes para JWT HTTP y socket (individual y batch), incluso cuando los claims coinciden con una fila histórica incoherente. Los guards de autorización y las comprobaciones de colegio activo, versión y familia permanecen intactos. Sin consultas nuevas ni nuevas dependencias.
- No reasignamos, promovemos ni borramos filas históricas, no alteramos hashes ni revocamos indiscriminadamente sesiones válidas. Antes de corregir una identidad histórica, verificar quién es el titular y su rol/institución legítimos, usar una operación explícita auditada que incremente authVersion y revoque sesiones/enlaces pendientes; nunca convertir automáticamente usuarios en administradores globales. Se pospone el CHECK DB hasta contar con inventario no destructivo y plan de corrección para los registros existentes. NOT VALID tampoco es inocuo para updates de filas inválidas. No se consultó ni modificó producción.
- QA inicial en checkout exacto c42 (0a72566), dependencias del lockfile idéntico, Prisma 7.10.1 regenerado, Node 24.24.0 disponible localmente (CI oficial ejecuta Node 26): 698/698 unitarias (43 suites, 16,853 s); 49/49 focalizadas, incluye 7 regresiones. Se agregan dos pruebas reales HTTP y WebSocket: credenciales correctas con par incoherente, refresh de sesiones anteriores, JWT histórico firmado, cookies, handshake y controles válidos. PostgreSQL/Redis locales no disponibles tras reinicio del entorno; se delega la ejecución real a CI del PR con sus servicios sintéticos y guardas, sin afirmar resultado hasta confirmar SHA. Próximo foco una vez verde: integridad relacional de fechas/identidad histórica y/o operación académica con evidencia.
- Lint backend inicial: sólo dos errores del predicado nuevo (comparación enum/string); se corrigieron mediante comparación de valores string y se verificó lint focalizado 0/0. TypeScript build (tsconfig.build.json) 0 errores antes y después. El tsc general no es el comando de build del repositorio e incluye fixtures Jest sin tipos globales; no se declara verde esa invocación.
- CI #152 sobre 58415cf9: 6/7; unit, lint y E2E pasan. Integration: 332/334, fallaron exactamente dos escenarios (auth.identity esperaba 401 para token sin familia pero fixture con bypass test obtuvo 403 del guard de ruta; institution-lifecycle esperaba login 201 de una fila SUPER_ADMIN vinculada, contrato anterior intencionalmente cambiado). No se retiran pruebas ni se aceptan regresiones: se añade validación de forma rol/colegio al JWT antes de cualquier bypass de fixtures (también protege en runtime normal), se conservan pruebas para legado con/sin familia real, login rechazado y las 3 rutas de lifecycle con token histórico firmado y rechazo 401. Cinco nuevas unitarias directas JwtStrategy pasan (4 pares inválidos y control válido familiar); lint focal y TypeScript build 0. CI completa se repite en el nuevo SHA. La validación de identidad en PostgreSQL y el test de Socket real del primer SHA no fallaron.
- CI #153 sobre 6c5e3905: la suite de lifecycle ya pasa; integración 333/334 (16/17 suites), persistía 403 para el docente sin colegio. Causa real: TenantBoundaryGuard se ejecuta como APP_GUARD antes del JwtAuthGuard y extrae el JWT válido firmado independientemente; devolvía 403 ante rol institucional sin scope y consultaba colegio para SUPER_ADMIN vinculado. El mismo predicado común se aplica ahora en ese primer guard: devuelve 401 y evita lookup ante identidad incoherente, mantiene 403 para intento cross-tenant de identidad válida, conserva autorización y epoch en escuela activa. No se cambia la expectativa del test HTTP ni se introduce una excepción de prueba; se corrige la capa que realmente devolvía 403. Unit guard 10/10 (tres casos incoherentes), lint focal y TS build 0. Antes de este último ajuste se repitió full local 703/703 (44 suites, 12,932 s), lint completo verde. Repetir CI exacta del tercer SHA antes de concluir.

### QA final c43 (31 dic 12:58 COT, evidencia GitHub)
CI #154 exacta sobre 3acaac2e9dcbdfec922f0f1f1c87c7ea7abab226: 7/7 verde, 705 unit (44 suites), 334 integración (17 suites), 2 Redis, 4 Nest y 120 Playwright (7,8m): 1.165 pruebas. 56 migraciones y lint/build/guardas verdes. Local árbol exacto: 705/705 (17,524s), lint backend 0, TS build 0; comunicado al propietario. No producción.

## Ciclo 44 · 31 dic 2026 · P0 — emisores de cuentas históricos y semillas locales

- Inspección del entry point documentado `seed:json`: `seed-from-json.js` escribía directamente con Prisma, sin institutionId y sin aplicar una allowlist efectiva a role (una fila JSON podía intentar SUPER_ADMIN). `seed-secretaria.js` buscaba cualquier Secretaría global y creaba una cuenta sin colegio si no la encontraba. Los scripts individuales `create-teacher.js` y `create-secretaria.js` podían elegir el primer colegio arbitrario y omitir estado y cupos. Todos podían consumir DATABASE_URL desde .env sin verificar destino real. No se ejecutaron los scripts originales ni se leyó el fichero histórico de usuarios; son defectos de código, no evidencia de un incidente real.
- Se reutiliza un único módulo de fixtures local para las cuatro entradas. Se exige destino PostgreSQL loopback con nombre local reconocido, no NODE_ENV=production, sin overrides de routing ni query ambigua, flag QA y base desechable en test. Verifica current_database, inet_server_addr/port y schema tanto en preflight como en la transacción. INSTITUTION_ID explícito, positivo y colegio activo/no archivado, no selección arbitraria ni cambios de datos de otro colegio. El JSON es explícito, 1–200 filas/2 MB, sin campos de scope, roles institucionales permitidos, validación de nombres/correo y contraseña exacta, correo normalizado, detección de duplicados del lote y de correos históricos ambiguos o incompatibles. No hay SUPER_ADMIN, contraseñas explícitas, se conserva mínimo 12 del alias de Secretaría; no se imprime credencial ni datos personales.
- No se cambia contraseña ni rol de una cuenta existente compatible, no se restaura automáticamente archivada ni se reasigna. La prevalidación de estado/cupo evita hashing innecesario, se hashea bcrypt fuera del bloqueo; se comprueba de nuevo identidad del colegio, duplicados y cupos (SECRETARIA exenta como UsersService) en ReadCommitted con el mismo lock FOR NO KEY UPDATE de operaciones API. Se agrupó lectura de coincidencias, conteo de cupo y createMany atómico, sin skipDuplicates que oculte conflictos; una violación global de unicidad revierte el lote. Salidas del CLI cuentan creados/existentes o error seguro; no devuelven excepciones Prisma que puedan contener datos sensibles. Sin migración ni datos reales. README documenta alcance, entrada explícita y alternativa API para colegios reales.
- QA local exacto: 18 nuevas unitarias por CLI real con destinos ficticios no contactados (rechazo de remoto, parámetros de routing, producción, ID ausente/ambiguo, SUPER_ADMIN, ámbito inyectado, dup normalizado, contraseña/JSON), 18/18. Full unit 723/723 (45 suites, 27,25s), node --check de 5 archivos JS, lint focal 0, guard de secretos 0. Cuatro pruebas de integración nuevas invocan los CLI reales contra PostgreSQL sintético (éxito/idempotencia, colisión cross-tenant/archivada/rol, capacidad+estado+dos scripts de Secretaría, concurrencia último cupo). El entorno local sigue sin PostgreSQL/Redis; CI oficial debe ejecutar integración real y resto de la matriz.
- Seguimiento c45: identificados otros scripts diagnósticos históricos `create-feedback.js`, `uniqueness-checks.js`, `deletion-cascades-check.js`, `message-and-notification-checks.js` que crean usuarios sin scope; algunos crean/borran entidades y se conectan por .env sin guard. Auditar propósito frente a suites modernas y proteger/reemplazar entradas de mutación antiguas con pruebas, sin ejecutarlas contra datos reales. Considerar CHECK DB de rol/colegio/calendario después de inventario y plan de legado, no forzar reasignación ni DDL de producción. Merge del corte c42–45 tras CI y controles autorizados.
- CI #155 (6a19bbd5): las 723 unitarias y ambos lint/build pasaron. Integración 334/338; las cuatro nuevas pruebas CLI fueron rechazadas por la comprobación de conexión real porque PostgreSQL del servicio GitHub Actions ve la IP de su bridge Docker. No permitir arbitrariamente redes privadas ni sustituir el guard por un flag: se reutilizan `withCiPostgresService` y `assertConnectedDatabaseTarget` ya probados por el repo, que verifican Docker local del runner, ID exacto del servicio, imagen, red/alias/puerto, y la IP real del contenedor autorizado. Solo NODE_ENV=test y base desechable; en desarrollo se mantiene loopback estricto, no producción. Se agregó prueba contra identidad CI simulada; 27/27 unitarias focalizadas (nuevas CLI + guard CI oficial), node --check y lint focal. Repetir matriz exacta.

### QA final c44 (31 dic 13:23 COT)
CI #156 exacta sobre 1e714ab3e627d04ef901ceaa22649f077831befd: 7/7 verde, 724 unitarias, 338 integración, 2 Redis, 4 Nest, 120 Playwright (6,8m); total 1.188 pruebas. Las cuatro nuevas pruebas CLI PostgreSQL reales pasaron. Local 724/724, lint 0. PR body y reporte enviados.

## Ciclo 45 · 31 dic 2026 · P0 — retirar diagnósticos mutadores sin guard y corte 42–45

- Auditoría de cuatro entradas antiguas `create-feedback.js`, `uniqueness-checks.js`, `deletion-cascades-check.js` y `message-and-notification-checks.js`: abrían Prisma desde DATABASE_URL de .env, escribían usuarios sin colegio con contraseñas fijas, ignoraban el modelo actual de períodos y restricciones, y uno borraba materias/grupos suponiendo cascadas obsoletas. No se ejecutaron los originales. Se retiró el código mutador, conservando los cuatro nombres con un aviso de migración fail-closed (exit 1) que no carga Prisma, dotenv, red ni ejecuta automáticamente suites destructivas. Señala comandos concretos con guard de integración y README. Se conserva el historial Git.
- Reemplazo real: integración security-fixes crea feedback vía HTTP (autor y matrícula), cubre fortalezas/mejoras normalizadas persistidas y consulta personal; dos nuevos escenarios HTTP ejercitan envío, bandejas, notificaciones y lectura solo por destinatario, incluido aislamiento del otro colegio. Prisma-relations comprueba P2002 real y preservación de filas para matrícula, materia-grupo, asignación docente legacy y relación docente-oferta canónica. El contrato actual de impedir eliminación de grupo con historial ya se prueba en academic/prisma-relations; no se restaura la cascada anterior. Cuatro nuevos unit tests invocan cada CLI con destino ficticio y modo production, verifican salida no cero, sin secretos, y ruta de suite existente.
- Coordinación: se verificó PR #10 independiente (notas/asistencia/simulador, frontend y performance); no se modifica esa rama ni ninguno de sus archivos. PR #9 sigue siendo el corte backend/scripts. Preparar merge solo tras CI exacta, SHA de main, conflictos/protecciones, y verificación infraestructura. Render rec-backend actualmente rastrea otra rama; Vercel no mostró proyecto REC en cuenta consultada; revalidar inmediatamente antes de merge. No cambiar configuración de despliegue ni conectarse a producción.
- QA local: Prisma generate 7.10.1, TS build 0, lint backend completo 0, guard secretos, node --check de 5 JS, 728/728 unitarias en 46 suites (32,894s). 4/4 focales CLI. Integración nueva y matriz completa pendientes de CI GitHub con PostgreSQL/Redis desechables; no ejecutadas localmente.

## Ciclo 46 · 31 dic 2026 · P0 — retirar escritores históricos de períodos y ofertas

- Base main bdebc282c8fb999924173e45ba73b8face72ed8c (CI 160 verde), rama work/rec-final-2027-c46-49. Comparación con head c45 sin cambios de archivos. PR #10 independiente abierta; no se altera ninguno de sus archivos.
- Confirmado por inspección estática: `seed-active-period.js` elige primer colegio sin ID y cierra períodos antes de upsert sin transacción; los dos seeds (incluido el de colegio fijo) reasignan recuperaciones sin filtro tenant y silencian errores. `fix-ta-missing-offering.js` usa IDs fijos y altera el período de vínculos actuales y relaciones docentes sin autorización ni transacción. No se reprodujeron mutaciones, no se ejecutó código antiguo ni se consultó datos reales.
- Los tres nombres se conservan como entradas fail-closed reutilizando el helper de c45; exit 1, sin cargar Prisma/dotenv ni lanzar suites por su cuenta. Ofrecen reemplazo autenticado para operaciones vigentes y separan la reparación histórica, que exige procedencia comprobada; no mueve filas ni inventa períodos. README documenta rutas reales y suites con guard. Las regresiones unitarias de los tres CLI amplían la suite existente; la matriz académica e integridad ya verifica activaciones, rollback, aislamiento, historial, relaciones docentes y ofertas. No se modifica un mensaje antiguo de performance que referencia el seed porque ese servicio pertenece a la PR #10 independiente; coordinar después de su integración.
- No hay equipo de ejecución adjunto en esta wake; edición por conector sobre archivos exactos, validación estática y CI GitHub pendiente. No se declaran pruebas locales ni integración aprobada antes de CI. No tocar producción ni despliegues.

### QA final c46
CI 161 exacta c4dd79305450915353bca225fe1827561b2a650d: 7/7 verde, 731 unit, 341 integración, Redis 2, Nest 4, Playwright 120/120 (7,0m); total 1.198. No QA local.

## Ciclo 47 · 31 dic 2026 · P0 — retirar escritores antiguos de matrícula, dirección, currículo e historial de notas

- Inspección estática sobre c4dd7930: assign-student-to-group tomaba el primer alumno y primer grupo sin institución/período; assign-director-and-groupinfo usaba IDs por defecto sin verificar pertenencia, escribía valores de muestra y datos desnormalizados; create-subjects-and-assign buscaba materia global por nombre y grupo arbitrario; find-teacher consultaba identidades globales y creaba una cuenta sin colegio con credencial de ejemplo. No se ejecutó el código antiguo. Se retiran las cuatro entradas mediante helper fail-closed; conserva orientación hacia API autenticada y semillas locales protegidas del c44.
- backfill-academic-v2 recorría todas las instituciones sin alcance explícito y asignaba políticas por defecto, clasificaba origen de definitivas por media simple y tolerancia, incluso sin notas válidas, y asignaba cortes según título. La comparación no garantiza la ponderación/política SIEE ni la procedencia histórica: retiro no destructivo, exit 1 sin DB, **sin sustituto automático**. No se cambia ninguna nota, política ni corte, y no se toca el servicio performance ni los archivos de PR #10 independiente. Conservar histórico sin clasificar de nuevo; cualquier reparación demanda evidencia específica, revisión de autorización y pruebas.
- README y reporte backend corrigen instrucciones; 6 regresiones CLI nuevas, incluyendo ambas invocaciones de la entrada TS (node y node -r ts-node/register). La primera prueba local de ts-node detectó ausencia de tipos node en config TS6; se declara referencia explícita solo en la entrada y pasan las 13 regresiones de la suite completa. Se agregó prueba HTTP de datos del grupo con fixture de dos colegios: docente asignado no director, docente ajeno y estudiante no pueden escribir; director actual sí, exdirector revocado no; verifica persistencia y ausencia de escritura en otro colegio.
- Hallazgo para próximo ciclo de backend: materials.getGroupInfo exige tenant pero no pertenencia al grupo para docente/alumno; updateGroupInfo verifica director antes de múltiples escrituras no transaccionales. Auditar el contrato real de ligas y visibilidad (no asumir que toda información del grupo deba ser pública dentro del colegio); evitar pérdida parcial de highlights/métricas/enlaces y escritura después de revocación concurrente. No modificar por conjetura; preservar política/lecturas intencionadas y probar rollback/alcance con datos ficticios.
- QA local sobre rama exacta: Prisma generate 7.10.1, lint completo backend 0, tsc build 0, node --check 5 JS, guard secretos OK; 737/737 unitarias (46 suites, 27,615s); suite CLI 13/13 (5,221s). Node 24.24 local, CI Node 26. Sin servicios PostgreSQL/Redis locales; nueva integración HTTP y toda la matriz esperan CI exacta. Coordinación: PR #10 sigue independiente, HEAD a035620f, no se editan archivos suyos. Próximo corte c49, no producción.

### QA final c47
CI 162 exacta 8086797b5972a31b6edcbeb7dc889db72c5e17ad: 7/7 verde, 737 unit/46, 342 integración/18, Redis 2, Nest 4, Playwright 120/120 (7,1m), total 1.205; 56 migraciones.

## Ciclo 48 · 31 dic 2026 · P1 UX/identidad visual — primera escena propia de entrada pública

- Se retoma el hallazgo visual documentado anteriormente: BackgroundCarousel era exclusivo de la portada y alternaba 14 fotografías de escritorio (2.414.776 bytes fuente, primera 456.110) o 10 compactas (851.422 bytes fuente, primera 244.464); SSR asumía escritorio, hidratación cambiaba a móvil; temporizador 5,2 s continuo incluso con movimiento reducido y fuera de pantalla. No todas las fotos tenían ficha individual de licencia. No afirmar infracción ni bytes reales de transferencia; inventario exacto reproducido por archivos, no medición de red. Los activos originales se preservan para revisión posterior de otros usos.
- Reemplazo real en portada: escena propia de manzana vectorial decorativa, perspectiva CSS en horizonte y profundidad por capas, tres momentos de jornada institucional (Secretaría, docentes, estudiantes) con texto real en orden de lectura, sin simulación de colegio ni métricas ficticias. SVG inline y CSS, 6.687 bytes de fuente en dos nuevos componentes, sin imágenes de fondo, librerías, WebGL, red extra ni componente cliente de carrusel. En soporte de scroll-driven animation y viewport desktop mueve solo la manzana suavemente por scroll nativo; resto estático, reducido/desactivado por prefers-reduced-motion. No scroll-jacking, sin timers y contenido visible desde SSR; se elimina el retraso artificial de heroReady y el texto duplicado, manteniendo entrada a login, Secretaría, contacto, ayuda y panel autenticado. No es un cambio global de logo ni final de 3D completo: siguiente fase perfeccionar identidad vectorial y narrativa según evidencia.
- Contraste calculado colores sRGB: CTA texto/fondo 10,18:1, texto detalle tarjeta 7,73:1, rol 6,88:1, título blanco vs tono más claro fondo 7,37:1, caption 7,87:1. Preservar foco y enlaces; añadir verificación de geometría y teclado en 320/390/768/1440; prueba sin JavaScript, cuatro reduced-motion y progreso scroll desktop. Verificar CI, no afirmar capturas o LCP/INP/CLS/FPS sin correrlos: el binario chromium local es un wrapper sin ejecutable y Playwright install chromium --only-shell devolvió 403 del CDN. Local lint frontend completo y TS noEmit OK, guard secretos y diff check OK. CI incluye browser real. Medición de bytes transferidos, LCP/INP/CLS y FPS móvil real queda pendiente; el inventario fuente y retirada del interval no sustituyen esas mediciones.
- PR #10 independiente a035620f, no modifica ninguno de sus archivos. C49 próximo corte y merge autorizado bajo CI exacta y revisión deploy; P0 pendiente groupInfo atomicidad/alcance real y demás prioridades. No producción.

### QA final c48
CI 163 exacta 20ad32ece6a6b68a3187dcd9f76b9d69babd6338: 7/7 verde; 737 unit, 342 integración, Redis 2, Nest 4, Playwright 126/126 (8,1m, incluidas seis nuevas de portada), total 1.211; 56 migraciones. No medición real de transferencia/Web Vitals.

## Ciclo 49 · 31 dic 2026 · P0 — actualización atómica de información de grupo, corte c46–49

- Reproducción por inspección: updateGroupInfo comprobaba director en una consulta independiente, luego upsert de resumen, deleteMany/createMany de cada hijo fuera de transacción, seguido de nueva lectura. Fallar último hijo podía dejar resumen y métricas parcialmente cambiados, y la comprobación de dirección no serializaba con reasignación concurrente. No se tocó ningún registro real.
- Encapsulado en transacción ReadCommitted. Se conserva rol PROFESOR y se reutilizan los locks canónicos de identidad/sesión/colegio (usuario antes de institución), revalidación de actor/estado y epoch; luego Group por id+colegio con FOR NO KEY UPDATE, verifica director vigente después de esperar (el UPDATE que reasigna director obtiene el mismo lock). Se escribe raíz e hijos de forma atómica y devuelve la representación desde el mismo tx; lecturas y capacidad de decisión de ligas no se alteran. No bloquea otros colegios; sin migración, sin nueva dependencia. La autorización de escritura sigue siendo distinta a la visibilidad por grado; investigar por separado si la visibilidad de ligas es apropiada, con reglas reales y privacidad, sin cambiarla por conjetura.
- Se agregan 3 casos unitarios (identidad revocada, grupo ajeno/no existente, fallo hijo); refuerzo de aserción lock y escritura. Dos pruebas HTTP PostgreSQL desechable: fallo sintético de último hijo mediante trigger acotado comprueba rollback de resumen/highlights/métricas/links; carrera de reasignación observa espera de row lock en pg_stat_activity, confirma 403 al exdirector y documento intacto. No se usa producción ni se debilitan guardas.
- QA local: Node24, Prisma generate 7.10.1, unit foco 56/56 2,082s, total 740/740 (46 suites, 28,233s), lint backend completo cero, tsc build cero, diff check. No PostgreSQL/Redis local; CI exacta pendiente.
- Coordinación: PR #10 notas/asistencia/simulador actualizada a e18c79d0, sin archivos en común. Proyecto paralelo del usuario avanza bandeja de recuperaciones Secretaría, no modificar esa área. Verificación preliminar infraestructura Render rec-backend rastrea rama fix/audit-2026-11-11-critical, no main; Vercel equipo consultado repoUrl vacío. Revalidar inmediatamente antes de merge c46–49, con CI exacta verde y estado main, no cambiar infraestructura ni datos reales.

### QA final c49 y corte c46–49
CI PR #165, 53051777306 sobre 737195b518797fc88f5c171914078eca7ec58e67 y CI main #169, 53053103727 sobre merge 52a18e882a7796c7682bfecd00850ff3fb89a929: ambos 7/7 verde, 740 unit/46, 344 integración/18, Redis 2, Nest 4, Playwright 126, total 1.216, 56 migraciones. PR #11 cerrada y fusionada normalmente. Sin producción.

## Ciclo 50 · 31 dic 2026 · revisión e integración del trabajo paralelo de Secretaría

- PR #12 bandeja de recuperaciones pendientes, head 004113babdde0ce3d1b75cc104346cb97a39270e. Revisión independiente del alcance tenant/rol del listado y conteo, consulta parametrizada literal, cuerpo en vez de URL, límite de términos/página, snapshot RepeatableRead, no caché, origen histórico separado de asignación actual, UI móvil con cancelación de consultas obsoletas y reintento; no se duplica trabajo ni se modifica el contrato de recuperación.
- CI PR #170 53053263557 y main #171 53058723405 sobre merge f6eb440b1e6d4a06b42ea04e058de961e93565ee: ambas 7/7, 740 unit, 346 integración, Redis 2, Nest 4, Playwright 126, total 1.218, 56 migraciones. No ejecución local DB; integración normal preserva autoría. Rama propia sincronizada fast-forward; sin producción.

## Ciclo 51 · 31 dic 2026 · revisión e integración de notas, asistencia y simulador

- PR #10 original e18c79d07554841428ff1f7e7d394578d9a32937. Revisión de SIMPLE ponderado por pesos positivos coherente con escritura, cero presente, override definitivo solo en resumen, corte vacío no hereda global, asistencia acumulada por materia y período sin inventar corte, simulador con pendientes explícitos. Se preserva COMPETENCY. Merge normal de main actualizado en rama PR; head a0bbd50c4ad5b1ca14a0fc580326d9b979ef8f6b, tree 1b5a5e6fdd1e12ba0b59748a3046780f9392ed58, sin cambiar implementación.
- Local 741/741 unitarias (46 suites, 23,778s), 3/3 Playwright puros (sin browser), lint/TS ambos verdes. CI PR #172 53065924649 y main #173 53067161083 sobre merge 3b69d59f7068b130ad3f9628dc6736ef2c391b19: 7/7 ambas, 741 unit, 346 integración, Redis 2, Nest 4, Playwright 131/131, total 1.224, 56 migraciones. #10 y #12 cerradas merged, autoría preservada, rama propia c50–53 fast-forward exacta. Render rec-backend otra rama; Vercel equipo consultado no mostró vínculo REC. No producción.

## Ciclo 52 · 31 dic 2026 · P0 — contrato seguro de información de grupo

- Base main exacta 3b69d59f7068b130ad3f9628dc6736ef2c391b19, sin PR independiente abierta. Confirmadas rutas reales /docente/ligas y /estudiante/ligas: consumen performanceApi (cálculo automático), no las tres operaciones GroupInfo de materialsApi; estas últimas permanecen como contrato histórico, sin llamadores de UI actuales. PerformanceService ya restringe detalle de grupo a Secretaría del colegio, director/docente asignado o estudiante matriculado, clasificación a grado del actor. GroupInfo histórico tiene alcance de lectura más amplio dentro del colegio; no se revoca acceso por inferencia en este ciclo. Siguiente revisión: documentar y alinear visibilidad de texto libre con alcance justificado o deprecar contrato histórico sin perder datos; verificar móvil y estado al cambiar grupo en ligas reales. Se observó que selector docente puede mostrar respuesta del grupo anterior si cambia rápidamente y no hay cancelación; además ranking tiene hasStats que no filtra ni diferencia adecuadamente grupos sin datos. Evaluar por separado según política de clasificación, no cambiar cálculo SIEE ni recuperar datos inventados.
- Confirmado: highlights/links null pasaban IsOptional y provocaban TypeError al acceder length; @Type(String) aceptaba/coaccionaba valores no textuales; metrics podía aceptar arrays por ValidateNested. Nuevo contrato explícito: omitir colecciones conserva, [] borra; null/valores no textuales/arrays mayores de 100 se rechazan 400; límite resumen 5.000, highlight 1.000 y enlace 2.048 caracteres. Metrics exige objeto si presente, conserva límites y compatibilidad null omitido/{} limpia, no se cambia escala. Las cadenas de enlaces no se reinterpretan ni se renderizan en la UI actual. Sin esquema, datos o dependencias nuevos.
- Serialización compartida: cero se mantiene número en GET/PUT/listado de liga; texto histórico vacío/no numérico/no finito se conserva como cadena. Regresiones unitarias de ambos lectores y 17 casos con pipes reales (formas, límites, cero, omitido/limpieza). Nueva prueba HTTP PostgreSQL sintético: 400 sin cambio parcial, cero en escritura/detalle/listado, otro colegio no lee, omisión conserva y []/{} limpia. Se preserva la autorización director y atomicidad c49.
- QA local: Prisma generate 7.10.1, TS build cero, 92/92 unitarias focalizadas (3 suites, 3,64s), full final 758/758 (47 suites, 31,326s), lint backend completo cero tras corrección de await del test, diff check y guard secretos. No PostgreSQL/Redis local; nueva prueba HTTP y matriz oficial pendientes hasta CI exacta. Node24 local, CI26. Sin producción.

### QA final c52
CI #174 53072952947 exacta b02f7e18dbfa8ed63e1428d2a20a53172bad346b: 7/7 verde, 758 unit/47, 347 integración/18 (incluida regresión HTTP de GroupInfo), Redis 2, Nest 4 y Playwright 131/131 (7,1m), total 1.242, 56 migraciones.

## Ciclo 53 · 31 dic 2026 · P1 — ligas coherentes con el grupo y el dato disponible

- El trabajo paralelo corrigió la protección Lint en #15 (main e61ec998b594683e8bf9ba7b5c2d048b1101e04c). La matriz conserva lint y build de ambas apps, y el check exacto Lint falla si la matriz no es success. Se incorpora mediante merge normal de main; no se editan reglas ni se debilita CI. #14 independiente de notas/guardado docente recibe revisión separada, sin tocar sus cinco archivos.
- Antes: el selector docente disparaba lecturas independientes sin cancelación; podía pintar métricas de otro grupo con ranking atrasado, refrescar varias veces, mostrar dato anterior después de fallo o conservar ranking previo sin gradeId. Estudiante tenía fallo de carga persistente y resultados sin pertenencia actual; además ambos asignaban posición a filas con hasStats=false, contradiciendo el mensaje «si no hay notas, no hay posiciones».
- Lecturas del grupo y clasificación vinculadas a actor, grupo, grado y revisión, con AbortController en axios, limpieza en efecto, resultado indivisible, sin render de clave obsoleta incluso entre cambio de selección y limpieza. Asignaciones/matrícula también cancelables y acotadas al actor; retry conserva contexto, no hay lecturas de ranking cuando no hay grado. Se distingue error, carga y grupo sin matrícula. Solo se clasifican filas con hasStats ya definido por backend, se indica cuántos grupos no tienen datos suficientes, cero válido se conserva y no se altera fórmula, orden de los grupos elegibles, permisos, notas o recuperación. No se introducen dependencias.
- Dos regresiones Playwright sobre rutas reales, sesión fixture y respuestas sintéticas interceptadas: cambio rápido con dos respuestas retenidas, fallo/reintento, grupo sin grado, fila sin notas; estudiante fallo/reintento y ausencia de posición ficticia. Local lint frontend completo y TS noEmit cero, descubrimiento Playwright, guard secretos y diff check. Sin binario Chromium local, verificar ejecución real en CI. No producción.

### QA final c53, integración de #13, #14 y #15
- CI #179 sobre cfecf586 falló únicamente las dos Playwright nuevas por locator de alerta ambiguo con el anunciador de Next; se filtró por el texto de error real, no se relajaron expectativas. CI PR #181 53079690807 exacta 8ce1a46f47c550a6fa044a69db24bdd583c67f76 y main #182 53080842069 sobre merge ac4208478fefe0fd835178f99ebcb7b59a3cf914: ambos 8/8, 758 unit/47, 347 integración/18, Redis 2, Nest 4, Playwright 133/133, 1.244 pruebas, 56 migraciones. Lint requerido de #15 pasó; la matriz de ambas apps y reglas se preservan.
- #14 revisión independiente del trabajo paralelo: navegación exacta grupo/materia, validación del shortcut, borrador por contexto, lock síncrono SIMPLE, lectura después de POST confirmado y respuesta ambigua sin afirmar éxito. Detectado caso adicional COMPETENCY: fallo ambiguo del POST dejaba dirty y otro blur podía reenviar. Corregido en la misma PR: fila incierta bloqueada, comprobación GET y comparación por ID de evaluación, valores coincidentes o distintos explícitos, el usuario decide usar servidor o reenviar notas revisadas tras discrepancia. Confirmados siguen reintento solo lectura. Regresión real con POST persistido y respuesta abortada y POST abortado antes de alcanzar servidor; no reenvío automático.
- CI #180 sobre ece0c70c9e704ceed1560678c07198011bd61359: 8/8, 1.226; merge normal de main en rama #14 sin conflicto, combined 177ba1483a7b0d06b942bd9a23905d8c1e020946 tree 4aa28d8643679c4c36e70922df49969e34b56e50. CI #183 53080946430 y MAIN FINAL #184 53081991231 sobre merge 8ec5a6186686d371a82177e1329a1d943f017164: 8/8 ambas, 758 unit, 347 integración, Redis 2, Nest 4, Playwright 135/135 (7,3m PR, 7,5m main), total 1.246, 56 migraciones. #13/#14/#15 cerradas merged; rama c54–57 desde main exacta; autoría preservada. No producción ni datos reales.

## Ciclo 54 · 31 dic 2026 · P1 — identidad REC vectorial coherente

- Inventario y revisión visual de los originales: logo.webp y logo2.webp de 1920×1920, 73.270 y 86.816 bytes fuente; el primero contiene arte visible en sólo 864×920 px dentro de 1920 px y ambos incluyen wordmark pequeño; repetía R.E.C al lado, sufría filtro de inversión/matiz en oscuro y el shell autenticado usaba casa genérica. Se conserva la manzana, dos hojas y órbita tierra reconocibles, no se sustituye por otra marca ni se borran originales.
- Nuevo maestro SVG original de 1.249 bytes, contorno cálido para conservar la órbita sobre claro/oscuro, rojo #de4d3f, verde #32a656, tierra #5b3a31. Se renderizó el vector con Sharp local a 140, 32, 16 px sobre blanco y slate oscuro, inspección visual directa: silueta, hojas y anillo reconocibles, sin caja blanca, sin inversión. Derivado apple touch PNG 180×180 opaco de 7.856 bytes; favicon usa mismo SVG. Ambos activos suman 9.105 bytes fuente vs 160.086 de los WebP originales (no es medición de transferencia ni mejora LCP). Originales quedan en repositorio para referencia; no se cargan desde vistas nuevas.
- RecMark compartido, texto accesible de firma en home, navbar escritorio/móvil, footer y enlace inicio sidebar autenticada (24/32 px colapsado/expandido), mantiene href, etiquetas y tours. Se ajusta geometría del header colapsado para que símbolo y toggle no solapen. Texto de marca con token legible, colores no se alteran en oscuro. SVG y metadatos estables, sin dependencias de runtime nuevas. La escena conceptual c48 y OG social textual no se modifican en este ciclo; siguiente iteración visual puede alinearlos. Actualizada guía de identidad.
- Local: lint completo frontend y TS noEmit cero, 4 Playwright nuevos descubiertos (320 claro, 390 oscuro, 1440 oscuro y shell docente autenticado colapsado/móvil), guard secretos y diff check. Render local del vector, no navegador local; CI oficial ejecutará pruebas reales de carga, dimensiones, tema, enlaces, drawer/sidebar, PNG y ausencia de solicitudes WebP históricas. No afirmar captura de página, LCP/INP/CLS ni resultados de CI hasta verificarlos. Base main 8ec5a618, sin otra PR nueva observada al iniciar. No producción.


### Corrección de ciclo 54 — identidad completa R.E.C Education, pendiente de aprobación visual

- El propietario rechazó la primera simplificación por estética infantil y pérdida de EDUCATION. El primer commit había pasado CI PR #185 53084953795 sobre 00e4a67bb25e2ee44611a437bc951ffa98f4bddc (8/8, 1.250 pruebas, 139 Playwright, 56 migraciones), pero no se confunde éxito técnico con aceptación de marca.
- Se redibuja el SVG maestro con volumen tonal del rojo, hojas facetadas sin contorno grueso y órbita tierra/bronce con una banda continua, cara lejana y cercana; conserva los motivos de la identidad original, contraste sobre ambos fondos, sin librería nueva. Render del SVG revisado a 340, 48, 32 y 16 px sobre crema y slate; apple touch PNG regenerado 180×180. Se incorporan dos exportaciones vectoriales completas autónomas con fondo transparente, nombre exacto R·E·C EDUCATION trazado y versiones clara/oscura.
- RecWordmark compartido con texto real y accesible R.E.C Education, firma apilada bajo la manzana en portada y horizontal en barra, drawer y footer con EDUCATION en segunda línea. El sidebar y favicons mantienen símbolo utilitario. Pruebas existentes añaden aserciones de palabra EDUCATION visible, nombre accesible y posición debajo de la manzana; se conservan enlaces, roles, ausencia de peticiones de WebP y estabilidad móvil. No afirmar mejora de tiempo de carga sin medición.
- Local lint frontend completo y TS noEmit aprobados antes de incorporar exportaciones estáticas; Playwright 4 casos descubiertos. Preview claro/oscuro enviada al propietario. Mantener PR #16 en borrador y **no integrar el logo sin visto bueno visual**. No producción.

### Segunda corrección de c54 — dirección editorial, mismo ciclo

- Feedback adicional 31 dic 23:40 COT: la versión dimensional aún parecía generada por IA. Se abandona ese planteamiento y se redibuja el símbolo en geometría plana intencional: dos lóbulos de la manzana también son las páginas de un libro abierto, con espacio negativo central y una órbita ascendente en tierra. Hojas, rojo y nombre original reconocibles. No degradados, biseles, brillo, sombras ni efectos 3D dentro del logo.
- Maestro de 1.720 bytes, exportaciones SVG 7.645 bytes por variante, PNG 180×180 de 6.100 bytes. Render visual inspeccionado de ambas firmas completas a 370×433 y del símbolo a 48/32/16 px sobre crema y slate; la separación es transparencia real. Las exportaciones mantienen el nombre R·E·C / EDUCATION y el componente de texto real permanece sin cambios. Nueva vista enviada al propietario. Pendiente aceptación explícita, no integrar la marca anticipadamente. El código y CI de la iteración anterior no prueban ni sustituyen el nuevo SHA.

### Tercera corrección de c54 — dirección dimensional elegida, anillo continuo

- Feedback 31 dic 23:45 COT: el propietario prefiere la propuesta dimensional anterior y solicita mayor realismo, sombras y una órbita sin corte. Se conserva su dirección y nombre; se reemplazan las dos mitades de anillo ajustadas por **un solo anillo elíptico completo**, renderizado una vez, con una máscara que oculta únicamente su cara posterior al cruzar la fruta. Borde y cara comparten una geometría, sin costuras. Sombra de contacto suave recortada dentro de la manzana, luz radial natural, profundidad tonal y hojas con venas discretas, sin trazos brillantes artificiales.
- SVG maestro 5.179 bytes, exportaciones completas de 11.104 bytes cada una, Apple touch PNG 21.864 bytes 180×180. Render real inspeccionado visualmente a 400×468 claro/oscuro y símbolo a 48/32/16, se comprobó la eliminación de corte de la órbita. No se altera RecWordmark, UI ni pruebas: sigue el nombre completo visible debajo de la manzana y en barra/drawer/pie. Vista enviada al propietario.
- CI de primera corrección #186 53089041865 exacta sobre 09980d21 pasó 8/8 antes de esta entrega; #187 sobre diseño editorial descartado aún ejecutándose. La nueva CI del SHA continuo debe pasar 8/8; no confundir resultados entre versiones. Borrador pendiente de confirmación visual final. Sin producción.


### Aceptación de identidad c54
- 31 dic 23:49 COT, el propietario aprobó visualmente la versión dimensional de órbita continua sobre fd516c0b03c2d079ef75de7af085e19bb89753cc y solicitó continuar/corregir. Se elimina el bloqueo visual; el corte técnico c57 sigue sujeto a CI exacta 8/8. CI #186 53089041865 (09980d21) y #187 53090008671 (ef5d6b27, editorial descartada): 8/8 cada una. #188 53090489090 sobre fd516c0b en ejecución al iniciar c55; no confundir los resultados anteriores con los del símbolo aprobado.

## Ciclo 55 · 31 dic 2026 (23:53 COT) · P0 — privacidad de GroupInfo legado, no de clasificación agregada
- Revisión sobre PR #16 exacta fd516c0b tree 248125b472dff2c11cee9f2c25d733a2c3b4f579, main 8ec5a618; no nueva PR independiente observada. Código consumidor real: docente/estudiante/ligas usan `performanceApi` para detalle de grupo y agregado del grado, no `materialsApi.getGroupInfo` ni `listGradeLeagues`; estas operaciones manuales legadas permanecían expuestas sólo por colegio y admiten texto libre y enlaces. Las reglas existentes de performance autorizan detalle por grupo propio, docente asignado/director o Secretaría. Como los documentos manuales podrían contener datos personales o enlaces privados, no son equivalentes a un ranking agregado del grado. No afirmar que haya habido exposición real ni leer datos de producción.
- Reproducción local de 4 regresiones unitarias sobre el código anterior: **4/4 fallaron**. Queries reales del servicio tenían únicamente id/gradeId + institutionId, sin filtro de matrícula, dirección, currículo ni coherencia grado/colegio. El listado podía saltarse cualquier control de detalle. Se conserva el endpoint y forma de respuesta, sin borrar datos: misma política de grupo en ambos lectores, Secretaría ve todo su colegio; alumno sólo matrícula operativa vigente; profesor directo de grupo o asignación del currículo activo exacto. Coherencia grado/colegio; 404 tanto grupo inexistente como no visible, listado 200 [] si ninguno accesible (misma forma cross-tenant previa). El listado manual de grado ahora devuelve sólo documentos de grupos autorizados, **no** todos los de un grado por el mero derecho al ranking; la clasificación agregada no cambia. Se conserva autorización de edición exclusiva del director y atomicidad c49, numérico cero c52. Misma snapshot RepeatableRead para permiso y datos; no afirmar revocación retroactiva de una lectura ya iniciada.
- readTeacherCurriculum permite un grado explícito en el SQL parametrizado existente, deduplica IDs de grupos antes de leer, evita traer documentos no autorizados o consultas por grupo; no se altera consulta de otros usos. Sin esquema, redis, nuevas dependencias ni infraestructura. Cuatro regresiones pasaron con el fix, suite Materials 60/60. Nueva prueba HTTP de dos colegios y grupos compañeros/otro grado con textos/enlaces sintéticos, Secretaría, docente asignado/director sin materia, retiro de dirección y currículo, alumno traslado/periodo cerrado y retención de documentos. Backend local tsc build y ESLint completo aprobados, Jest unit 762/762, 47 suites. No hay PostgreSQL/Redis local en esta sesión; verificar prueba HTTP real por CI, no afirmar resultado antes de ejecutarla.
- Hallazgo P0 para **c56**, separado del control de acceso: `useLeagueReport` carga detalle y ranking en paralelo; ambos recomputan y escriben el mismo GradePerformance del grupo. Probe unitario sintético temporal sobre el servicio real (mock DB con snapshot anterior promedio 3, aprobación 50, ausencias 4; dato actual promedio 4, asistencia 80, ausencias 2). Primera lectura score **83,5**, reducción 50%, tendencia POSITIVA; segunda lectura de los mismos hechos, con el resultado anterior como snapshot persistido: score **81**, reducción 0%, tendencia EN_RIESGO, prueba de idempotencia 1/1 falló, contadores 2 upsert + 2 deleteMany + 2 createMany de top estudiantes. Probe temporal retirado después de reproducir; sin alterar fórmula ni tests existentes en c55. En c56 convertir a regresión permanente: estabilizar deltas si sus hechos no cambiaron, señal neutra cuando cero, preservar escala/pesos y semántica de comparación justificada, evitar reescrituras idénticas, asegurar transacción/serialización en recomputación y coherencia para solicitudes paralelas. Estudiar costo de fan-out por grado y no inventar mediciones. Los nombres individuales calculados/persistidos por GET no se retornan a estas vistas; revisar necesidad antes de cualquier eliminación. No usar producción.


### QA definitivo ciclo 55
- CI #188 53090489090 exacta fd516c0b (identidad anterior ya descartada) 8/8, 1.250 pruebas. CI #189 53091191071 exacta 93fe56bb970704496bf559f1936145a7ec81e8a6 8/8, 762 unit/47, 348 integración/18 (nueva prueba HTTP de permisos pasa), Redis 2, Nest 4, Playwright 139/139 (7,1m), total 1.255, 56 migraciones. Sin producción. Próximo c56 corregir el probe de puntuación y escrituras en GET.

### Sustitución final de identidad — 1 ene 2027, refinamiento de c54 (fuera de numeración de ciclos)
- El propietario descartó la manzana, luego los símbolos corporativos demasiado abstractos y figura humana (recibidos como artificiales). Solicitó una marca académica cálida, moderna, profesional, elaborada y reconocible por estudiantes y docentes. Tras investigación sectorial (Aula, Khan Academy, Renaissance, y casos de escudos académicos), se elaboró Bitácora: cuaderno, lápiz y amanecer en escudo. El propietario aprobó la dirección 00:28 COT, solicitó comparar sol relleno y contorno, mejorar realismo y completar la última versión. Se mantiene esta composición y se elige sol dorado mate relleno por legibilidad. Proporciones/márgenes revisados, hombros y filete uniformes, papel con capas y sombra de lomo lógica, mina/caras/férula/goma y sombra de contacto del lápiz; sin brillo plástico, sin raster generativo. Referencias de criterio documentadas en DESIGN-SYSTEM.
- Assets vectoriales originales maestro universal 4.154 bytes, micro 694 bytes, lockups claro/oscuro independientes 12.645/12.679 bytes; PNG touch 180×180. Render real Inkscape de contorno vs relleno, exportaciones claro/oscuro, 64/32/16; micro reduce reglas y conserva motivos, no se comprime toda la firma. Fuente Fraunces / Manrope en WOFF sólo glifos necesarios (2.064 +1.880 bytes), SIL OFL licencias y nombres modificados para subsets, tipografía real en el frontend, no CDN ni librería de iconos agregada. Vista comparativa y final enviada.
- Se cambia RecMark/RecWordmark en navbar, drawer, portada, footer y sidebar (micro donde corresponde), sin cambiar enlaces/aria ni navegación. Se reemplaza antigua manzana decorativa de AcademicJourney por el maestro, conserva movimiento nativo y reduced-motion; OpenGraph estático 1200×630 y Twitter reutiliza misma imagen en metadata, sin otra función edge que repita composición. Se preservan archivos WebP originales fuera de uso. E2E de marca amplía comprobación de fuentes cargadas, favicon/touch, PNG social real y tema; E2E hero conserva todas las aserciones y comprueba el nuevo símbolo. No se altera paleta semántica general ni endpoints, no producción.
- Local instalación frozen-lockfile pnpm 11.25.0 (lock intacto) con Node24.24, CI utiliza 26/12.25.1. Navegador local no disponible: wrapper Chromium sin binario, descarga Playwright 403; QA real de navegador por CI oficial. No se inventan capturas ni resultados.
- Local ESLint frontend completo y TypeScript noEmit: cero; Playwright --list 10 casos en brand/hero. Smoke servidor Next real en loopback: / HTTP 200, cuatro imágenes REC en SSR con ruta nueva, favicon micro y apple touch en metadata, OG y Twitter misma URL estática, las cuatro variantes SVG, dos WOFF y PNG social HTTP 200 con MIME correcto. No navegador local ni medición Web Vitals; CI verificará full suite.
- Aprobación explícita 1 ene 00:36 COT: «ese es el logo definitivo, colores definitivos ... colores predeterminados ... continúa con tus ciclos». Se adoptan cinco primitivas exactas de marca en tokens light/dark y variantes por rol derivadas (bosque, oro, crema, salvia, coral); superficies y pie coherentes, errores/avisos/info conservan significado. Se corrige texto de botones y paneles primarios para usar foreground semántico por tema (no blanco sobre salvia en modo oscuro); CTA con foreground independiente y oro de hover sobre pie bosque. Cambios solo CSS/clases, no lógica, rutas, roles ni datos. E2E amplía verificación de los cinco hex aprobados en ambos temas y seis pares de contraste 4,5:1 (no afirmar auditoría WCAG integral).


### QA definitivo de identidad Bitácora
- CI #190 53095907195 exacta 027108286150f730782e1cfac5e1d95c580cafb3, 8/8 SUCCESS, 762 unit/47, 348 integración/18, Redis 2, Nest 4, Playwright 139/139 (8,7m), 1.255 pruebas, 56 migraciones; aprobación visual final previa confirmada. No producción. Adaptación completa de colores por componentes/roles quedó explícitamente en prioridad media-alta; base aprobada instalada, mantener orden máxima → alta → media-alta → baja y no seguir rediseñando logo.

## Ciclo 56 · 1 ene 2027 (00:53 COT) · P0 — estabilidad, atomicidad y coste de ligas
- Baseline PR #16 exacta 02710828 tree c2c447d4a51ffcd376777f290f1c873703bd3252, main 8ec5a618; no PR paralela nueva observada. Reproducción permanente del probe c55 sobre código anterior: primer GET con promedio previo 3, aprobación 50, ausencias 4; hechos actuales nota 4, asistencia 80, ausencias 2 calculaba score 83,5, reducción 50%, tendencia POSITIVA. Segundo GET con hechos idénticos: aserción real unit 1/1 falló, score 81. El servicio reescribía el snapshot como su propia referencia, pérdida de delta y signo 0 tratado negativo; además upsert + deleteMany + createMany se repetían en cada consulta y el detalle/ranking se llaman en paralelo desde useLeagueReport. Sin afirmar incidente en una escuela real.
- Fix: cada indicador mantiene su último cambio observado dentro del período activo cuando **su propio dato** no cambia. Al variar se calcula delta respecto al valor anterior (sin inventar delta si faltan datos); variación cero es neutra. Reducción se basa en ausencias totales, y conservarla no depende de cambios en notas. Se conserva escala, pesos, threshold y agregado existentes; p.ej. ante cambio real a nota 3,5, score 79, reducción 50% permanece. Este comparativo no es una comparación entre períodos ni implica ventana temporal. UI docente/estudiante nombra últimos cambios, explica recarga, aprobación en puntos porcentuales (pp) y reducción en %, sin cambiar la presentación del ranking.
- Read authorization, hechos y persistencia comparten snapshot RepeatableRead acotada por grupo/período y colegio/grado coherentes. Root GradePerformance y top children atómicos; si ambas partes idénticas no upsert, no delete/create, no churn de updatedAt ni IDs. Si cambia sólo top, primero actualiza raíz para serializar por unique grupo/período, luego sincroniza hijos; no exposición de nombres individuales en respuesta, empate estable por ID, mejor asignatura con desempate por ID. Si RR pierde carrera P2034 o primer insert compite por unique P2002, reintenta transacción completa hasta 3 veces, 409 amable si agotado; no reintenta error ajeno. Referencias primarias [Prisma v7 transacciones](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions) y [PostgreSQL RR y serialización](https://www.postgresql.org/docs/18/transaction-iso.html). No locks explícitos de escuela/nota, no alteración de datos académicos originales.
- Ranking: listado inicial acotado al colegio/grado y autorización, concurrencia máxima 4 grupos por solicitud (probe 9 grupos peak 4), revalida alcance de grado dentro de snapshot de cada grupo y exige mismo período activo, si cambia conflicto, no mezclar períodos. No afirma snapshot única de todos los grupos ni revocación retroactiva de consulta ya iniciada; JWT al ingreso, relación de grupo/grado en cada snapshot. Cada recompute selecciona sólo campos necesarios (no observaciones de alumno), cuenta materias en BD, agrupa recuperaciones por status en BD no descarga histórico completo, no consulta matrícula/evaluaciones cuando todos tienen nota final, y para pendientes usa sólo alumnos/ofertas sin final (cero es nota válida). Probe unitarios verifican ausencia de ambas llamadas para nota final, fallback para nota faltante, conteo recovery y límite peak; no inventar latencia de producción.
- Regresión HTTP PG desechable: lector detalle y ranking simultáneos con trigger sintético delay 180 ms de transición raíz 3→4, alumno y Secretaría, peer sin registros con materialización concurrente; misma puntuación 83,5, un top y una raíz peer, dos recargas sin modificación exacta del registro ni IDs hijos, alumno no puede ver detalle peer, otro colegio 403 en detalle/ranking. Fixture adicional con enlace/oferta/nota legado a materia del colegio ajeno demuestra que no participa en la nota ni filtra nombre y permanece intacto: filtro de institución también en facts y conteo curricular. Cambiar nota a 3,5 y provocar fallo de INSERT top en trigger acotado comprueba rollback raíz/hijos, luego reintento sin trigger obtiene 79 con reducción 50%, nueva fila top y recarga idéntica. No toca datos reales. Test unitario de carrera P2034 simulada y retry acotado, signo cero, delta independiente, desempate/top-only, periodo cambiante, fallback nota cero, fanout 4. E2E mock docente y alumno conserva todas aserciones existentes y comprueba caption + pp tras refresh, sin nuevas rutas ni dependencias/prisma schema. Local Node24/pnpm11 frozen lock (CI Node26/pnpm12); Prisma generado; unit suite Performance 41/41, Jest completo 771/771 en 47 suites. Spec legado Performance completo 5/5 (incluida persistencia sin escritura ante permiso denegado). Pendiente CI real PostgreSQL/Redis/Playwright, no afirmar resultado antes de verificar.
- Próximas P0/altas (tras corte c57): auditar fórmula de escala/umbral de nota inferida frente a política SIEE real por oferta/institución, asistencia promedio actualmente usa progresoMateria (no confundirlos); no cambiar métrica sin evidencia o inventar dato. Evaluar actualización por eventos/caché si se justifica y carga real sintética de consultas. Prioridad media-alta de adaptación visual Bitácora por pantalla/ruta, no anteponer al P0.
- Local final: backend ESLint completo y TypeScript build noEmit cero; 771/771 unitarias en 47 suites (9 nuevas), Performance 41/41, spec legado 5/5. Frontend ESLint completo y TypeScript noEmit cero, 2 Playwright ligas descubiertos (sin alterar aserciones base). Guard secretos y diff check aprobados. La prueba de integración nueva y ejecución real de navegador permanecen pendientes de CI; no PostgreSQL/Chromium local. No afirmar latencia ni throughput reales.

### QA definitivo ciclo 56
- CI #191 53098120969 exacta f786fb12e7e2e38d856139d20debd12eba55407b tree 6e1c7520d10b9d7c2ca813ea9ef31c8c59ba6044, 8/8 SUCCESS, 771 unit/47, 349 integración/18, Redis 2, Nest 4, Playwright 139/139 (8,0m), total 1.265 y 56 migraciones; concurrencia, rollback y aislamiento HTTP aprobados. Sin producción.

## Ciclo 57 · 1 ene 2027 (01:53 COT) · P0 — escala y aprobación institucional de ligas, corte c54–57
- Baseline PR #16 exacta f786fb12, main 8ec5a618, 7 commits delante y 0 detrás, 62 archivos, sin PR nueva observada. CI #191 verde; protección pública de main activa, exige Secret guard (Node script), Tracked secrets and uploads guard, Lint, Unit Tests, Integration Tests, E2E. Render rec-backend conectado a fix/audit-2026-11-11-critical (no main), búsqueda Vercel por URL repo en team autorizado devuelve cero proyectos. Revalidar antes de integrar, no desplegar ni tocar datos reales.
- Defecto confirmado en código: InstitutionGradingPolicy tiene gradeScaleMax y passingThreshold persistidos por institución; AcademicService y PerformanceService académico v2 usan por defecto 5 y 3. Ligas infería escala por promedio observado y umbral por máximo observado: nota 4 en política 0–10/7 daba normalización 80 en vez de 40 y un 100% de aprobación; 3,2 en política 0–5/3,5 daba aprobación 100% en vez de 0. Las 3 nuevas regresiones iniciales fallaron en baseline (2 valores incorrectos, 1 política no leída). No consultar datos reales ni afirmar incidentes históricos.
- Se lee sólo escala y umbral con filtro institutionId, en la misma snapshot RR que permisos, hechos, período y persistencia. Default existente 5/3 si no hay fila, no inferir por notas. Valores no finitos, escala <=0 o umbral fuera de rango devuelven 409 explicativo sin guardar snapshot engañoso. Aplica al detalle, ranking y lectores legados del mismo recompute; ranking ancla los valores al inicio y los revalida en cada grupo junto al período, no devolver una tabla con diferentes criterios si cambian entre snapshots (las snapshots ya confirmadas no se revierten; no prometer una única snapshot global). No cambia pesos, notas, configuración, esquema ni DTO. El delta de aprobación refleja un cambio del indicador, incluso si se modificó umbral, no necesariamente una mejora de notas.
- Límite de alcance: la API de edición de notas sigue validando 0–5 en DTO legado; la corrección de cálculo no constituye soporte integral de entrada 0–10 ni cambio del SIEE. Revisar consistencia del resto de boletines y políticas por otra unidad. Además progresoMateria es Float opcional 0–100 independiente de los contadores de inasistencia; no se encontró un registro de sesiones efectivamente impartidas/asistencia por sesión ni mapeo confirmado de ese campo desde UI. Ligas lo presenta como asistencia promedio; **no puede verificarse como tasa de asistencia real** sin denominador y definición de negocio. No inventar 100%, dividir por horarios planeados, borrar datos ni alterar arbitrariamente el peso; registrar explícitamente el problema y diseñar trazabilidad/semántica de asistencia con estados sin datos y pruebas en siguiente P0/alta.
- Regresiones locales Performance 50/50 (9 nuevas parametrizadas: escala/umbral propio, límite inclusivo, fallback 5/3, políticas inválidas y cambio de política durante ranking). Nueva integración HTTP con dos instituciones sintéticas, misma nota 4, criterios distintos (normaliza 40 / 80, aprobación 0 / 100, score 18 / 61), detalle y ranking y nota original intacta. PostgreSQL/Chromium local no disponibles; CI oficial debe ejecutar integración y E2E antes de merge.
- Local: backend TypeScript build noEmit y ESLint completo con --max-warnings=0, Jest 780/780 en 47 suites (Performance 50/50), secret/upload guard y diff check aprobados. Sin dependencias nuevas ni alteración de lockfile. CI exacta pendiente antes del corte.

### QA definitivo y corte ciclo 57
- PR #16 head dadf13c330faa2aed1b397386e63c8105e62cdad tree 4eb534fccb1e99d61af5249ae068511275b61144, CI #192 53104302104: primer intento falló Users integration antes de ejecutar casos (setup cleanTestDb, transacción 5s vencida a 13,878s; 38 fallos derivados, 312 pass; Academic y E2E sí pasaron). Reejecución del job fallido, sin modificaciones ni relajar pruebas/guardas, 350/350 integración y run SUCCESS, 8/8 check-runs exactos. Merge normal autorizado, main d4e175330e5fce8c95f2dcc50f3491acd749e9cf mismo árbol, padres 8ec5a618 y dadf13c3; CI #193 53106240841 push main primera ejecución 8/8 SUCCESS, 780 unit/47, 350 integración/18, Redis 2, Nest 4, Playwright 139/139 (6,9m), 1.275 pruebas, 56 migraciones. Render otra rama y Vercel 0 proyectos en team consultado por URL repo; sin despliegue deliberado ni datos reales. Rama c58–61 creada desde main. Si se repite timeout de limpieza, investigar locks/I/O de runner y proteger guarda, no silenciar fallo.

## Ciclo 58 · 1 ene 2027 (02:53 COT) · P0 — evidencia de progreso y ausencias
- Baseline work/rec-final-2027-c58-61 = main d4e17533 tree 4eb534fccb1e99d61af5249ae068511275b61144, sin PR paralela nueva observada. Revisión de fuentes: StudentAcademicRecord.progresoMateria es Float opcional validado 0–100 por DTO, distinto de inasistenciasJustificadas/inasistenciasInjustificadas (Int acumulados por estudiante y oferta; default 0). Docente gestión académica guarda ambos contadores por materia, no por sesión (confirmado e2e/attendance.spec.ts). WeeklyScheduleEntry y ScheduleEvent son planificación/agenda, no prueba de que una clase ocurrió ni de asistencia. No se encontró escritor de progreso desde UI web actual, ni denominador de sesiones reales. Ligas calculaba asistenciaPromedio y porcentajeCursoMayorAsistencia a partir de progresoMateria; en UI docente/alumno se rotulaban "Asistencia"; desglose convertía ausencias/no datos a cero. No hay evidencia de que progreso sea una tasa de asistencia ni se debe deducir una por horario proyectado. Un valor 0 de contador tampoco certifica asistencia perfecta.
- Fuente institucional primaria consultada: [Decreto 1075 de 2015, art. 2.3.3.3.3.6, p. 100 (MEN)](https://contenidos.mineducacion.gov.co/ntg/men/pdf/decreto_1075_de_2015.pdf#page=100) y [orientación SIEE MEN](https://www.mineducacion.gov.co/1780/w3-article-397381.html?_noredirect=1). El establecimiento define sus criterios de promoción y el porcentaje de asistencia que incide en ella. Inferencia de producto: separar una medición verificable de asistencia de progreso de materia y del ranking; no fijar umbral nacional ni convertir la liga en requisito de promoción. No afirmar cumplimiento legal integral.
- Reproducción 2/2 unitarias baseline fallaron: grupo que pierde todos sus registros devolvía cero ausencias, reducción 100% (5 puntos del puntaje por datos desaparecidos); progreso 0/null/80/110/NaN sin evidencia de cobertura y sin distinguir tasa. Fix: sin filas académicas ambas sumas y reducción null, score 0 sin notas/progreso, no recompensa por datos ausentes. Si hay registros se suman contadores como registrados, no asistencia confirmada. Se aceptan progresos finitos [0,100], 0 real válido, null y datos legado fuera de rango/NaN no participan sin modificar fuente. El agregado conserva nombres originales/scoreBreakdown.asistencia como compatibilidad para clientes viejos; metadato aditivo metricEvidence en detalle y ranking con fuente SUBJECT_PROGRESS, media, mayor media por materia, conteo de registros con progreso y total de registros usados (no matrícula esperada ni sesiones), attendanceRate null. Mismos pesos, sin migración, consulta extra, cambios de nota o política; se mantiene snapshot y autorización.
- Docente/estudiante: helper común evita divergencia, progreso registrado y ausencias diferenciados, tasa no medida, cobertura numerador/denominador de registros, nombre correcto del factor y columna de ranking, dato base/normalizado sin datos si faltan vs 0.00 registrado, aporte 0 mantiene fórmula, explicación de que matrícula/registros alteran totales. Contrato anterior sigue funcionando (alias explícitamente como progreso), metadato nuevo prevalece incluso cuando null. No se introducen posiciones ficticias. Se preserva diseño/anchors/roles. No cambiar peso por conjetura.
- HTTP ampliado sobre fixture real c56: provee fuente y cobertura 1/1 en detalle y ranking, excluye materia ajena, peer sin registros tiene null y 0/0, conserva todos los checks de concurrencia/rollback, tras retiro de única matrícula operativa no hay reducción, puntos ni posición; alumno pierde permiso de detalle, ambos registros históricos intactos. Dos PW existentes docente/alumno amplían afirmaciones de progreso 0% válido vs null, ausencia no medida, columnas, trazabilidad, compat, y mantienen carrera/refresco/errores. Local Performance 52/52, frontend tsc/ESLint cero, Playwright --list 2; sin PostgreSQL/Chromium local (wrapper Chromium no tiene binario), CI real obligatoria.
- Siguiente diseño posible (no implementación/decisión irreversible): si se pide módulo de asistencia, modelar clase impartida/no impartida/cancelada vinculada a oferta y fechas timezone, matrícula válida al momento, estados presencia/ausencia justificada/injustificada/sin marcar, permisos exactos, auditoría de correcciones y registro idempotente; tasa con denominador de sesiones efectivas verificadas y cobertura, reglas SIEE configurables y sin penalizar falta de datos. Distinguir horas vs clases y rangos de matrícula, no inferir de contadores históricos. La reducción acumulada no demuestra mejora cuando cambia población; evaluar comparabilidad por cohorte/período antes de usar ranking para decisiones educativas. Próxima P0/alta: cotejar cálculo de nota provisional de ligas (media simple de evalGrades) vs modo/pesos institucionales oficiales del propio código y validar DTO escala 0–5, sin modificar notas ni política por conjetura.
- Local final: congelado lockfile Node24/pnpm11 (CI Node26/pnpm12), Prisma generado, backend TypeScript build noEmit y ESLint completo cero, Jest 782/782 en 47 suites (2 nuevas), Performance52/52, spec legado 5/5 aparte; frontend typecheck/ESLint cero, dos PW descubiertos, secret/upload guard y diff check aprobados. Probe adicional temporal ejecutado sobre baseline real: ausencias 0/0, reducción100, score5 con conjunto vacío; aserción null 1/1 falló. Restaurado código y pruebas, las dos regresiones permanentes pasan de nuevo, probe no se conserva. CI exacta pendiente. No hay DB real local ni navegador instalado. Revisión React: cálculo compartido barato y puro derivado durante render, no efecto nuevo, no solicitud adicional, no dependencia agregada, conserva cabeceras/labels y controles; no afirmar auditoría accesibilidad completa.

### QA definitivo ciclo 58
- PR #17 exacta c5c13da7d72351b81883d299f3058b5893be0ec8 tree a092cc3f5900893da6945435ec247b0e2defcef6, [CI #194](https://github.com/teka369/R.E.C-plus/actions/runs/53110606786) 8/8 SUCCESS primer intento, 782 unit/47, 350 integración/18 (Academic 55,069 s, retiro con fuentes intactas), Redis 2, Nest 4, Playwright 139/139 (9,0m), total 1.277, 56 migraciones. Main d4e17533 intacto; no producción.

## Ciclo 59 · 1 ene 2027 (03:53 COT) · P0 — nota provisional con el cálculo académico real
- Baseline PR #17 c5c13da7, main d4e17533, sin nueva PR paralela observada. En liga, si notaFinal es null, media aritmética de notas de evaluaciones ignoraba porcentajes y modo de calificación. Escritura autoritativa ya usa computeWeightedPromedio (SIMPLE: pesos positivos renormalizados, media si no hay peso positivo) o computeCompetencyFinal (COMPETENCY: media redondeada por categoría, pesos institucionales de categorías con nota, null si no hay denominador). v2 académico estudiante/grupo ya ponderaba SIMPLE, pero COMPETENCY todavía usaba media simple en provisional. Frontend KPI/cobertura/cortes usaba pesos de evaluaciones aun en COMPETENCY, y boletín mostraba definitiva global en un corte seleccionado.
- Tres regresiones locales fallaron en código previo: notas 2/4 y pesos 80/20, modo SIMPLE y COMPETENCY, liga devolvía 3 en vez de 2,4 (aprobación equivocada al umbral 3); categoría sin peso y nota sin categoría devolvía 4,5 en vez de null. Probe Playwright puro previo: caso 2/5 + evaluación sin categoría devolvía 3,8 en vez de 4,4. Se comparte un único dispatch de backend computeGradeForPolicy entre escritura de definitiva, provisional v2 estudiante/docente y liga, reutilizando cálculos existentes, mismos pesos/defaults y sin persistir nota desde lectores. v1 conserva cálculo simple histórico. NotaFinal no nula, incluido 0 y override, sigue autoritativa en liga/resúmenes. No reinterpreta pesos ni modifica entradas. League policy selecciona modo/pesos de la misma fila y RR; batch fallback selecciona dos campos más por evaluación en la misma consulta, sin extra round-trip y sin leer evaluaciones si notas finales ya existen. Ranking fija modo y compara pesos efectivos de cinco categorías si COMPETENCY, además escala/umbral/período (409 si cambian). No se promete snapshot global ni se revierten snapshots anteriores.
- La vista web docente y estudiante utiliza helper de cálculo por modo; normaliza categorías, pondera sólo la selección de corte, conserva definitiva registrada sólo en todos los cortes; caso de categoría sin peso/sin categoría permanece sin nota. KPI, cobertura, resumen docente y boletín estudiante utilizan las mismas reglas; etiqueta distingue Nota final, Promedio provisional y Promedio del corte. Sin cambios de estilos, rutas ni nuevas peticiones. Ligas y cabecera general no deben confundirse: liga es agregado de registros por alumno/materia, overview agrupa medias por alumno y usa matrícula total para aprobación, se preservan denominadores actuales y no afirmar que ambos indicadores numéricos serán idénticos con varias materias.
- Regressions: Performance 58/58 (6 adicionales: tres defectos, dos cambios de modo/pesos entre snapshots, un caso v2 COMPETENCY equivalente a SIMPLE). Se amplía HTTP c57 dos instituciones sintéticas con misma pareja 2/5 y pesos de evaluación 80/20; SIMPLE 2,6/10 umbral7, score11,7; COMPETENCY categorías 20/80 =>4,4/5 umbral3,5 score64,6. Detalle, ranking, v2 alumno y grupo coinciden por materia; v1 conserva 3,5; nota/evaluaciones intactas, override 0 se mantiene. E2E puro académico 4/4 (una nueva) y caso navegador de estudiante con mock de política de competencia, definitiva0, corte1 4,4, corte2 sin datos; no afirmar navegador local.
- Seguimiento P0 c60: UpdateGradingPolicyDto sólo enum + IsObject y AcademicService valida Math.round(sum)=100, no comprueba cada categoría conocida ni valores finitos 0–100; por inspección podría aceptar peso -10 y 110 o claves ajenas, y los cálculos actuales consumen esos datos. Reproducir contra API sintética y proteger la escritura sin descartar políticas históricas ni recomputar notas silenciosamente; decidir tratamiento explícito de política inválida existente. GradeScaleMax/passingThreshold figuran en modelo pero endpoint y UI Secretaría GradingPolicyConfig sólo editan modo y pesos; DTO notas/override 0–5. No ampliar arbitrariamente a 0–10 ni declarar soporte completo. Conservar auditoría y prioridades. Sin producción.
- Local final: lockfile congelado Node24/pnpm11, Prisma generado (CI Node26/pnpm12); backend build TypeScript noEmit, ESLint cero, Jest 788/788 en 47 suites, Performance58/58 y spec legado 5/5 separado. Frontend pruebas puras PW 4/4 con config temporal sin navegador, TypeScript y ESLint verde; guard/diff OK. Prueba HTTP y navegador completas pendientes de CI. Sin cambios de dependencias/esquema. No desplegar.

### QA definitivo ciclo 59
- PR #17 exacta 3b1e2ab332dfaaea17ccc5177fc885ec35332ed8 tree 1b1bb99a9b925646b1e766b86ba0e311d2c94080 [CI #195](https://github.com/teka369/R.E.C-plus/actions/runs/53116714880) 8/8 SUCCESS primer intento, 788 unit/47, 350 integración/18 (Academic 55,29s), Redis2, Nest4, Playwright 141/141 (7,6m), 1.285 pruebas, 56 migraciones. Main d4e17533 intacto; sin producción.

## Ciclo 60 · 1 ene 2027 (04:53 COT) · P0 — integridad, aislamiento y reparación de la política de competencias
- Baseline PR #17 exacta 3b1e2ab3 tree 1b1bb99a9b925646b1e766b86ba0e311d2c94080, main d4e17533, sin nueva PR paralela. UpdateGradingPolicyDto sólo validaba enum y objeto (IsOptional dejaba pasar null); servicio verificaba Math.round(sum)=100. Reproducción unit real del servicio con Prisma simulado: 4/5 regresiones fallaron (pesos -10/110, total 99,7, categoría UNKNOWN40, null explícito aceptados y llegaban a upsert; string '0' rechazado previamente). Esto podía producir notas fuera de rango o contribuciones no reconocidas. No se probó contra datos reales.
- Parser común backend usa enum existente: sólo categorías conocidas, números finitos 0–100, suma 100 con tolerancia 1e-8 para error de coma flotante, sin redondear 99,7; mapa parcial válido significa peso 0 en categorías ausentes, consistente con computeCompetencyFinal. Se acepta decimal válido (60,1/39,9) y canoniza cinco claves sólo al escribir cambio efectivo, sin forzar enteros que el contrato no exigía. DTO distingue omitido de null; supplied inválido en cualquier modo -> 400 antes de transacción. Default 30/30/30/5/5 sólo si no existe fila; modo SIMPLE no consume pesos de competencias, permite guardar modo sin reemplazar configuración histórica; activar COMPETENCY con mapa inválido previo y sin corrección explícita -> 409. No ampliar escala de entrada ni hardcodear nuevas reglas de promoción.
- Escritura política: transacción usa lockAcademicAssignmentManager (revalida identidad/rol/colegio/sesión, lock exclusivo del colegio incompatible con lock compartido de grade writes), misma disciplina de locks que asignaciones. Lee política después del lock y upsert filtrado institución; no-op semántico no escribe ni genera auditoría (partial histórico equivalente se conserva). Cambios reales registran before/after modo/pesos y actor/colegio en AuditLog de forma atómica; no recalcula, borra ni cambia notas. No se introduce migración/dependencia. Lectores/cálculos de oferta, v2 académico y ligas usan parser común; política COMPETENCY activa inválida -> 409 con explicación, no puntaje/nota inexplicable ni materialización; acceso a esos cálculos se recupera al reparar. No se reemplazan pesos inválidos por defaults; GET configuración conserva valor histórico inválido sólo para Secretaría que puede repararlo (otros roles reciben null si inválido, no reciben claves desconocidas), y devuelve forma canónica de válido parcial sin mutar BD. En SIMPLE, histórico inválido inactivo no afecta notas.
- UI Secretaría: mismo parser/total exacto, faltantes válidos se muestran cero; GET fallido sigue bloqueo previo; política inválida muestra advertencia/impide guardar COMPETENCY hasta preparar propuesta predeterminada explícita, la diferencia guardada/propuesta es visible, no hace petición hasta guardar. SIMPLE puede continuar sin modificar pesos. Sin cambio de colores/estructura/logo. Validación e2e pura 5/5 y prueba navegador nueva (mock de configuración histórica inválida, botón guardado bloqueado, propuesta editable, payload 100, respuesta); no claim navegador local.
- Regresiones HTTP en CI con dos colegios sintéticos: 400 pesos negativos, por encima de 100, suma redondeada, clave ajena, boolean/null/string, null/array; 403 docente o institución ajena extra (TenantBoundaryGuard antes de DTO), 400 campo extra no reconocido; decimal parcial válido y no-op preservan segundo colegio; trigger AuditLog falla y revierte política; histórico inválido inyectado sólo en test, GET de reparación disponible, 409 liga/ranking/v2/edición activa, ningún snapshot engañoso ni alteración notaFinal/override; SIMPLE sigue funcionando, restauración explícita válida recupera cálculos, audit count esperado. No afirmar resultado hasta CI.
- Validación local: Backend unit focalizado Academic + Performance 152/152 (13 nuevas), TypeScript build noEmit cero; frontend TypeScript/ESLint verde, 5 pruebas puras pasando sin navegador, 8 Playwright descubiertas en 2 archivos. No PostgreSQL local ni binario Chromium. C61 corte cada cuatro ciclos, revalidar PR/HEAD/CI/main/protecciones/Render/Vercel y CI push main. Prioridad máxima siguiente: revisar seguridad de mutaciones académicas y completitud con evidencia (p.ej. pesos de evaluación y plantillas, defaults/política histórica); no rediseñar identidad, adaptación gradual media-alta pendiente.
- Local final: backend ESLint completo y TypeScript build noEmit, 801/801 unit en 47 suites (Academic+Performance 152/152), spec legado 5/5 separado; frontend lint/TS cero, 5 pure PW y 8 casos descubiertos, lockfile frozen Node24/pnpm11, guard/diff OK. Real HTTP/navegador pendientes. Siguiente defecto concreto a revisar c61: CompetencyGradeView crea plantillas por categoría pero CreateAcademicEvaluationDto y createEvaluation no reciben termSlot; formulario y grid ignoran filtro de corte. Confirmar y corregir selección de corte de forma acotada (mantener null histórico sin inferir, proteger metadata con notas), no bloquear corte de integración si exige rediseño mayor.

- CI #196 primer intento sobre c4e6ec8a: Unit y lint/guard verdes; Integration 350/351, fallo de una expectativa nueva: enviar institutionId ajeno devuelve 403 en TenantBoundaryGuard (ver código), no el 400 que esperaba el test. Se corrige a 403 exacto y se añade caso separado de whitelist 400 para otro campo extra; no se relaja lógica ni autorización. Ejecutar CI nueva exacta.

### QA definitivo ciclo 60
- PR #17 exacta 9fd939a9337f426a7bbbfbedbe542fe2fb350ec5, árbol 5e5c5391f8d493568a3dfd163c85ce341f513216, [CI #197](https://github.com/teka369/R.E.C-plus/actions/runs/53124216417) 8/8 SUCCESS: 801 unit/47, 351 HTTP integración/18 (Academic 43,805s), Redis2, Nest4, Playwright143/143 (8,7m), total 1.301 y 56 migraciones. Rollback, reparación y autorización de política probados sin afectar notas reales. Main d4e17533 sin cambios.

## Ciclo 61 · 1 ene 2027 (05:53 COT) · P0/alta — corte de evaluaciones y consolidación de reportes docentes
- Baseline main d4e17533, #17 9fd939a9. Se detectó la PR #18 de Juan David/flujo paralelo docente (28bcfd8094e46f66f57c2a1a1cdff45e40911a0d, base exacta d4e17533, ocho archivos sin conflicto con cambios #17), [CI #198](https://github.com/teka369/R.E.C-plus/actions/runs/53126184004) verificada 8/8. Revisados diff y contratos de cálculo, asignaciones, archivo XLSX, límites, fixtures y manejo de sesiones. Se integra su árbol preservando el commit original como segundo padre y su rama; la validación combinada es obligatoria antes del corte normal. No se toma CI independiente como equivalente a CI combinada.
- Defecto reproducido por dos aserciones unitarias inicialmente fallidas: createEvaluation no enviaba termSlot a Prisma incluso al suministrar un corte, DTO no declaraba ese campo. Competencias sólo creaba plantillas por categoría; las notas resultaban sin corte en los resúmenes filtrados. Se acepta termSlot opcional entero 1–4 o null sólo al crear; omitido conserva null, sin inferir por orden ni migrar históricos. Se persiste dentro de la misma transacción y auditoría existente. No se amplía updateEvaluation ni cambian reglas de edición de notas, permisos, escala, pesos o cálculo de final. HTTP sintético prueba null omitido/explícito, 0/5/fracción/string/boolean 400, oferta ajena 403, corte 4 persistido y auditado, update de corte vía API de plantilla sigue rechazado.
- Docente competencias: selector explícito de corte de la nueva evaluación, por defecto el corte del filtro superior si es específico (si todos, Sin corte); etiquetas en lista y encabezado tabla. La rejilla sigue mostrando todos los cortes, con aviso claro de que el filtro sólo cambia el resumen general. No desmontar/ocultar celdas pendientes, no reenviar metadata al guardar notas. Prueba real existente de carrera/refresh/reconciliación extendida con plantillas de cortes 2 y 3, columnas visibles y lectura posterior desde v2, sin quitar sus aserciones previas de protección de borradores. Futura mejora opcional: filtro de rejilla sin ocultar borradores, fuera de este corte.
- PR #18: menú Reportes, grupo/materia/corte, cobertura y aprobación sobre matrícula, diferencia 0/null/definitiva/override, exportación XLSX bajo demanda de todo el grupo (no sólo búsqueda filtrada), comprobación de asignación/matrícula/sesión justo antes de liberar archivo, sin correos/IDs internos/observaciones ni históricos en el libro. Conserva protección de API existente, no crea endpoint ni dependencia. Simplificado validador duplicado utilizando parser de competencias de c60; mantiene fallback explícito de categorías sólo para versiones anteriores de la respuesta, sin inferir por número de columna. Ampliada regresión con evaluación null que no aparece en corte por su orden histórico. Revisar auditoría futura de permisos y coste de consulta en grandes grupos; el archivo contiene nombres y notas, sólo uso interno.
- Local: instalación frozen Node24/pnpm11, Prisma generado con guard local, backend TypeScript/ESLint verdes, 802/802 unit 47 suites, frontend TypeScript/ESLint verdes, 7/7 Playwright puras y 149 casos descubiertos en 39 archivos. Sin PostgreSQL/Chromium local completo; CI debe ejecutar la suite HTTP/navegador. Sin migraciones ni dependencias nuevas, sin producción. Revalidar protección, exacto árbol, checks y referencias antes del corte.

### QA definitivo y corte ciclo 61
- [CI #199](https://github.com/teka369/R.E.C-plus/actions/runs/53129234724) exacta PR #17 combinada d1d66847569b49b953cd5227202431cfb67ad85d, árbol 13514e03e56e38d912eda672676463e81222b4e1, 8/8 SUCCESS primer intento. PR #18 original como segundo padre preservado. Main protegido, 6 ahead/0 behind, 36 archivos, Render rec-backend rama distinta y búsqueda Vercel por repo sin proyecto asociado. Merge normal autorizado: main 6940855fa61e288155fb91e6fffefaf87c050d4c mismo árbol, padres d4e17533 y d1d66847; #17 y #18 cerradas e integradas por GitHub. [CI #200](https://github.com/teka369/R.E.C-plus/actions/runs/53130548909) push exacta main 8/8 SUCCESS primera (802 unit/47, 352 integración/18, Redis2, Nest4, Playwright149/149, 9,2 min, 1.309 pruebas, 56 migraciones), nueva rama work/rec-final-2027-c62-65 exacta main. Sin producción.

## Ciclo 62 · 1 ene 2027 (06:53 COT) · P0 — consistencia y minimización de consultas académicas
- Baseline main/branch exacta 6940855f, CI #200 verde; refs sin PR paralela nueva. Lectura de grupo y estudiante (v1/v2) ejecutaba autorización, matrícula, registro, notas, política y período como consultas independientes. Un guardado concurrente podía mezclar la definitiva anterior con evaluación/política posterior y, para grupo, rotular con otro período; no es un incidente observado en producción. Dos nuevas aserciones de transacción inicialmente fallaron (0 llamadas en ambos lectores). La FK compuesta StudentAcademicRecord->Offering YA blinda grupo/materia; no se propone otra ni se afirma defecto de esa FK. Group.gradeId es FK simple, en datos históricamente inconsistentes la lectura del estudiante podía devolver nombre de grado de otro colegio; se añade filtro explícito de grado del mismo colegio también en matrícula activa/cerrada.
- Cada lectura usa una sola transacción RepeatableRead, incluidas autorización y consultas del currículo/matrícula, con cliente transaccional exclusivamente y filtros explícitos de soft-delete donde se requerían. No muta registros, no añade locks explícitos, no convierte lectura en escritura; no promete revocación instantánea después de iniciar snapshot ni una snapshot entre peticiones diferentes. La lectura de período activo toma máximo dos filas, falla 409 si hay dos activos históricos en ese colegio (no elige uno arbitrariamente ni corrige datos), ancla matrícula/registro al período único. Si no existe activo conserva comportamiento: grupo sin matrícula operativa y metadata del último cerrado v2, estudiante con matrícula histórica cerrada según reglas existentes. V1 conserva cálculos/contrato anterior; solo se evita presentar dos períodos activos como uno.
- Proyección Prisma: StudentAcademicRecord 17 a 12 campos escalares usados, catálogo sólo id/nombre, EvaluationGrade de grupo 8 a 2 campos escalares (más template proyectado), StudentGroup de grupo 8 a 2 (más estudiante id/nombres/apellidos/email que el contrato actual usa). Filtro materias asignadas se aplica en SQL, además de defensa en respuesta. Se elimina un findMany academicOffering redundante en estudiante v2 con período/evaluaciones (recordOfferingIds ya limitados al período), derivando sólo cortes 1–4 de hechos; grupo vacío omite consulta de registros, sin activo también matrícula. Se añade lookup de período en v1 de grupo y BEGIN/COMMIT de snapshot; no afirmar mejora de p95/throughput sin medir en PG. Orden determinista de matrícula/evaluaciones. No cambios de API pública, pesos, notas, esquema, dependencias ni producción.
- Regresión unitaria usa cliente tx distinto y comprueba que autorización/metadata/período/política/matrícula no salen por el cliente raíz; dos períodos activos rechazan antes de leer notas, vacío no trae registros, busca período exacto, se elimina lookup repetido. 62/62 Performance y 804/804 total 47 suites. Integración HTTP sintética: writer bloquea únicamente EvaluationGrade en PG desechable y se comprueba por pg_stat_activity que ambos GET (docente grupo, estudiante propio) esperan tras su primera lectura; cambia definitiva, nota y umbral atómicamente; ambas respuestas deben ser anteriores coherentes, siguientes nuevas coherentes, no escrituras del GET. Caso de dos períodos activos y dos matrículas: 409 v1/v2; colegio B intacto y reparación explícita en fixture recupera grupo; no se toca producción. Caso de FK simple grado ajeno en fixture: estudiante 404, secretaría 403, dato corrupto sigue intacto. CI real pendiente, no afirmar prueba PG local.
- Local Node24/pnpm11 frozen, Prisma generado apuntando a DB test de loopback, backend TS/ESLint cero y 804 unit/47; la máquina no tiene PostgreSQL/Chromium completo. Git diff/guard antes de publicar. Siguiente corte c65. Mantener P0/alta, revisar validación de escala/umbral institucional en lectores/edición sin alterar SIEE por conjetura. Paleta global aprobada sigue media-alta.

### QA definitivo ciclo 62
- [CI #201](https://github.com/teka369/R.E.C-plus/actions/runs/53135723753) exacta PR #19 051440ca19c7c2a20c1a5fb9deb9e6ad0d5355b4 árbol 6e972201333d71768ce7c077da4b52af1cbdf88d, 8/8 SUCCESS primera: 804 unit/47, 355 integración/18 (cross-tenant 42,186s, escenarios PG de snapshot escrituras y períodos/grade ajeno), Redis2, Nest4, Playwright149/149 (8,9m), total 1.314, 56 migraciones. Main 6940855f intacto, no despliegue.

## Ciclo 63 · 1 ene 2027 (07:53 COT) · P0 — límites de escala y preservación de notas
- Baseline #19 exacto 051440ca, main 6940855f, sin PR paralela nueva. Defecto: leagueGradingPolicy valida escala/umbral, getInstitutionGradingPolicyWithWeights (gestión académica v2 y escrituras) sólo pesos; DTO de nota/override validaba 0–5 aunque política almacenara máximo menor. Reproducción local real del servicio con mocks completos: 6/6 regresiones fallaron, tres lectores v2 devolvieron política inválida (0, threshold > máximo, NaN), tres solicitudes de parcial/v2/override 4,1 en escala 4 se resolvieron. Ningún dato real consultado.
- Un validador de escala/umbral compartido por ligas y gestión: escala finita positiva y umbral finito en [0,max]; política almacenada inválida devuelve 409 sin sustituir defaults, no datos/materializaciones/escrituras falsas. Default 5/3 únicamente sin fila, v1 lectura conserva contrato histórico sin usar política, no se amplía soporte de captura. DTO 0–5 se conserva con constante compartida; dentro de la transacción previa a cualquier cambio de notas, cada parcial canónico/v2 explícito y finalOverride no-nulo debe satisfacer min(5,gradeScaleMax), 400 si no; v2 tiene precedencia sobre parciales y notaFinal legado sigue sin ser ajuste. La política de escala 0–10 puede leerse para cálculo/boletín/ligas, pero la API/editor de captura siguen hasta 5 a propósito: no declarar soporte integral de escala mayor ni cambiar reglas SIEE. No se añaden endpoints para modificar escala, ni se cambian valores históricos ni pesos.
- Guardados que sólo contienen asistencia/progreso/observaciones o v2 vacío conservan exactamente notaFinal, finalSource, finalOverride y finalUpdatedAt anteriores (incluyendo 0, pendiente, importada o ajuste manual); no recalculan ni reescriben esas columnas. Recalcular después de un cambio de nota o ajuste debe producir definitiva dentro de la escala; si no hay override válido y persisten evaluaciones fuera de escala, 409 y rollback atómico con motivo; no borrar ni clamp de notas históricas. La corrección explícita conjunta de notas/ajuste recupera la escritura. No se pretende remediar automáticamente datos históricos de otra escala ni decidir equivalencias de notas. Sin nuevos locks/queries de escritura ni migración.
- Grupo v2 expone gradeScaleMax y gradeInputMax (aditivos); editor docente en SIMPLE y COMPETENCY utiliza límite real para capturar y mostrar mensaje, distingue valor histórico de nueva captura. SIMPLE marca edición de nota/metadata y envía sólo filas nuevas o modificadas más eliminaciones explícitas; no reenvía notas intactas al cambiar observaciones/asistencia, tampoco las que exceden límite posterior. Las notas históricas visibles no se recortan ni se bloquea formulario por nota intacta fuera del límite; cambios deliberados sí deben respetarlo. Competencias conserva guardado selectivo, la validación usa límite de captura, preview/confirmación no trunca histórico por límite de edición. Conserva borradores/lectura posterior y el contrato antiguo cuando backend omite campo.
- Tests: Performance 68/68, total 810/810 unit en 47 suites (6 nuevas); backend y frontend TypeScript y ESLint completos sin errores; PW150 casos en 39 archivos descubiertos. HTTP PG sintética: escala4/umbral2,5, máximo exacto, override cero, 400 tres variantes sin tocar notas/audits, 409 Readers + write política inválida y otro colegio con escala5, atención histórica 4,8 y nota4,6 preservada incluido timestamp, recálculo rechazado sin audit ni cambio, corrección explícita, escala10 sigue entrada máx5 con v2 metadata compatible. Nuevo Playwright mock editor bajo max4: observaciones no reenvían histórica 4,6, edición4,2 inválida y posterior3,8 manda sólo esa fila. No afirmar validación PG/browser hasta CI oficial; local sin PostgreSQL/Chromium completo. Sin producción. Próximo c64 considerar ambigüedad de múltiples períodos activos en escritura (c62 arregló lecturas), comprobar pick arbitrario en currentEnrollment + lockActiveAcademicOffering en legacy sin expected period y corregir bajo lock; además KPI docente director all usa stats de materias dirigidas aunque editor recorta a asignadas, investigar con evidencia. Corte c65 prioritario, paleta aprobada media-alta sin rediseño.

### QA definitivo ciclo 63
- [CI #202](https://github.com/teka369/R.E.C-plus/actions/runs/53141652844) exacta PR #19 8148e2b480539b764cd97bbd225c1d7bf18c93df, árbol 9a3ea137551b6b4f78334831506506aed3f870f6, 8/8 SUCCESS primera: 810 unit/47, 356 integración/18 (cross-tenant 45,044s), Redis2, Nest4, Playwright150/150 (7,3m), total 1.322, 56 migraciones. Prueba HTTP de escala/históricos/rollback y prueba navegador de límite y payload selectivo verdes. Main 6940855f intacto, sin despliegue.

## Ciclo 64 · 1 ene 2027 (08:53 COT) · P0 — período único para notas, evaluaciones y ligas
- Baseline #19 exacta 8148e2b4, main 6940855f, sin nuevas PR. c62 ya rechazaba lectura académica ambigua. Confirmado en código: upsertStudentAcademic seleccionaba findFirst currentEnrollment antes de verificar sólo el período de ese registro, withEvaluationWrite validaba sólo período explícito de oferta, y activeLeaguePeriod seleccionaba findFirst y materializaba snapshot. Tres nuevas regresiones baseline con mocks completos resolvieron indebidamente (notas incluso expectedAcademicPeriodId, plantilla con oferta explícita, liga); ningún dato real. No se infiere que exista corrupción real.
- Dentro de la disciplina ya existente de bloqueos (usuarios→colegio compartido→grupo/asignación→período→materia/oferta), se consulta y bloquea hasta dos filas ACTIVE del colegio, orden id para lock consistente, FOR SHARE; período único obligatorio, 409 si hay dos o ninguno, o si el ID esperado discrepa. lockUniqueActiveAcademicPeriod devuelve un contexto tipado del período/colegio bajo lock, lockActiveAcademicOffering recibe ese contexto (no repite la consulta de período), ambas rutas lo usan. Notas anclan matrícula vigente a período exacto antes de consultar oferta; expectedAcademicPeriodId u offeringId no evaden la ambigüedad. Creación/actualización/borrado de plantilla en ambos períodos se rechazan antes de mutar o auditar. No cambiar permisos ni bloquear colegio ajeno. Transiciones autorizadas tienen lock exclusivo de colegio, preservado; sonda histórica de cierre concurrente usa patrón de SQL actualizado y exige observar bloqueo real + 409 + cero escrituras. No se añaden locks globales, no se promete protección frente a escrituras directas fuera de la disciplina del API.
- Para el hallazgo de c62 de posible Group.gradeId FK simple ajeno, se exige que el grado del grupo pertenezca al colegio en lockAcademicGroupAccess, tanto profesor como Secretaría; dato inconsistente queda intacto, no se modifican notas ni templates. uniqueActivePeriod comparte validación de ambigüedad con readActiveOverviewPeriod y liga. Liga usa select id take2 en snapshot RR existente para detail, ranking y legados que materializan datos; conserva 404 sin activo en liga y ninguna snapshot engañosa en ambigüedad. No cambia fórmula, peso, escala, historial, esquema o dependencias. Sin reparación automática ni elegir período por fecha/id; se deja a Secretaría cerrar explícitamente con endpoint existente. Sin producción.
- Regresión HTTP PG sintética: dos períodos ACTIVE, misma matrícula/oferta por período, notas 4 y 2, evaluación con nota y plantilla sin notas en ambos; legacy y v2 con IDs, override, create/update/delete, liga detail+ranking 409, todas las filas, estados y auditorías intactos/sin snapshot; otro colegio escribe normalmente; cierre explícito por Secretaría recupera escritura vigente y preserva histórico, IDs obsoletos siguen 409. Se extiende prueba de FK grado ajeno para escritura de nota y plantilla 403, no nuevos registros. CI real pendiente. Pruebas unitarias enfocadas Academic+Performance 164/164.
- Siguiente c65: corte normal cada 4 ciclos tras CI exacta y protección/no despliegue. Candidato UI de alta prioridad con evidencia estática: en panel docente para director, groupStats de Todos los cortes usa stats de servidor para todas las materias permitidas (incluye materias que dirige pero no enseña), mientras selecciona sólo materias asignadas localmente; en cortes calcula sobre mismas materias que editor. Reproducir con fixture director/scope y corregir KPI sin cambiar permisos, denominador matrícula completa, cero/sin notas y política competencia. Si se identifica P0 previo, priorizarlo y mantener corte seguro. No rediseñar logo aprobado, paleta integral media-alta pendiente.
- QA local definitivo: instalación frozen Node24/pnpm11, Prisma generado con guard de DB loopback, backend TypeScript y ESLint completos, 813/813 unitarias en 47 suites (3 nuevas; Academic+Performance 164/164), frontend 150 casos Playwright descubiertos en 39 archivos. Sin PostgreSQL/Chromium local completo; CI ejecuta regresiones reales. Guard/diff antes de publicar.

### QA definitivo ciclo 64
- [CI #203](https://github.com/teka369/R.E.C-plus/actions/runs/53148617417) exacta PR #19 7855ae50bc91795f9a42a3ac5b1cb5537f22e1b7, árbol c1c04a957baa2b6a65f67e6684c9f55050f6eb9a, 8/8 SUCCESS primera: 813 unit/47, 357 integración/18 (cross-tenant 47,712s, escenarios PG ambiguos/recuperación/cierre concurrente/FK grado ajeno), Redis2, Nest4, Playwright150/150 (8,9m), total 1.326, 56 migraciones. Main 6940855f intacto. Sin despliegue.

## Ciclo 65 · 1 ene 2027 (09:53 COT) · Alta — alcance coherente del resumen docente y corte c62–65
- Baseline #19 exacta 7855ae50, main 6940855f, sin PR paralela nueva. Confirmado: academicSubjectScope permite al director consultar todas las materias del grupo; el editor sólo muestra las que enseña y están activas en catálogo. Antes, groupStats en Todos los cortes utilizaba números de stats de servidor (ámbito de dirección), mientras los cortes y riesgo utilizaban asignaciones locales y podían incorporar una asignación desactualizada que ya no figura en catálogo. Reproducción local ejecutando extracto exacto de useMemo y helpers de HEAD anterior con fixture sintético tres matriculados: all baseline promedio3,67/aprobación67%/cobertura100% y riesgo2 (contradictorio); sólo materia visible = 1,00/0%/67% y riesgo2. Corte1 baseline3,67/67%/100% por materia archivada incluida; corrección3,00/33%/67%. Corte2 sin notas sigue null/0 cobertura. No afirmar error en datos reales ni cambiar permisos del director.
- VisibleSubjectIds es intersección de asignaciones vigentes del docente y catálogo activo retornado por overview. Aplicado para KPI all y cortes, resumen/row/ausencias del estudiante, disponibilidad de cortes y defensa del guardado actual. Legacy sin período conserva filtro previo de asignaciones, no se borra y no entra en KPI. helper compartido averageAcademicRecords y summarizeTeachingGroup usan displayAverage actual (definitiva incluyendo override cero sólo para all, ponderación por evaluación/categoría, no nota null, media de cada estudiante y después media de estudiantes con nota); denominador de aprobación/cobertura sigue matrícula completa, no media de asignaturas ni filtro seleccionado. Stats servidor queda intacto para director/otras pantallas, sólo threshold y comprobación total utilizado aquí. Si stats.totalStudents difiere de longitud de matrícula, no se inventa KPI, muestra mensaje de verificación; no hay paginación en ese contrato. Label Mis materias y tooltip cobertura con alcance explícito. Sin cambiar política SIEE, solicitudes API, notas, esquema ni dependencias.
- Prueba pura 6/6 (una nueva con tres matrículas, cero, sin nota, legado, definitiva, ponderación SIMPLE y competencias y todos/corte vacío; resultado exacto); regresión Playwright nueva mock real de UI director y asignación obsoleta, comparación all/corte1/corte2, estudiante cero y sin notas, mismatch de matrícula. 152 casos descubiertos en 39 archivos. TS/lint ambos proyectos, tests backend y guard/diff antes de publicar. CI real debe validar; sin PostgreSQL/Chromium completo local.
- Corte c65 cada cuatro ciclos autorizado: revalidar PR #19, exacto SHA, CI 8/8, compare main 0 behind, protección y Render/Vercel para no despliegue productivo inesperado; merge normal conservando historial y verificar árbol exacto, CI push main, rama c66–69. No producción. Paleta Bitácora ya aprobada, testear aplicación por pantallas en prioridad media-alta sólo después P0/alta; no rediseñarla.
- Local definitivo: frozen Node24/pnpm11, Prisma generado con guard de test loopback, backend 813/813 unit en 47 suites, frontend TS/lint cero, cálculos puros 6/6 y 152 Playwright listados. CI combinado y corte pendientes.

### QA definitivo y corte ciclo 65
- [CI #204](https://github.com/teka369/R.E.C-plus/actions/runs/53155626360) exacta PR #19 327ee65e03a3760483077655457708f60cfcb3a6, árbol 87f338d5b095ff3339e755b1cd709d0098bffaa5, 8/8 SUCCESS primera. Merge normal autorizado con protección, main 10133a568f1ffcc0a83394d6c10d42eef08de677 mismo árbol, padres 6940855f y 327ee65e. [CI #205](https://github.com/teka369/R.E.C-plus/actions/runs/53157049499) exacta main, 8/8 SUCCESS primera: 813 unit/47, 357 integración/18, Redis2, Nest4, PW152/152 (9,1 min), total 1.328, 56 migraciones. Nueva rama work/rec-final-2027-c66-69 exacta main; sin despliegue intencional (Render rama distinta, Vercel sin proyecto asociado encontrado).

## Ciclo 66 · 1 ene 2027 (10:53 COT) · P0 — período único para recuperaciones
- Baseline main y rama exacta 10133a56, ninguna PR paralela nueva. La selección de período de recuperaciones no compartía la protección contra dos períodos ACTIVE de c62/c64: activeRecoveryWindow elegía por fecha/ID LIMIT 1, configuración/horario findFirst y bandeja Secretaría findFirst etiquetaba fechas y asignación corriente contra una fila arbitraria. Reproducción unitaria de servicio con mocks completos para dos períodos: 8/8 regresiones fallaron en baseline (resolvieron en vez de 409, incluso al indicar un ID y cuando aparecía la ambigüedad después de preparar archivo). No es evidencia de un incidente real.
- Las tres selecciones ahora limitan a dos filas del mismo colegio y llaman uniqueActivePeriod; 409 si más de una, sin escoger/rectificar por fecha. La ventana conserva LEFT JOIN de una sentencia y cero períodos/null window; config y horario conservan sin activo 400/404 según operación, check explícito de período esperado, etapas y revalidación de publicación. No se toca I/O del archivo antes de preflight válido; si el segundo chequeo bajo lock detecta ambigüedad, se usa la limpieza ya existente del archivo no publicado. Se conservan locks de colegio compartido para operaciones docente/alumno y exclusivo para configuración/cambio de período. Resumen e inbox ya eran snapshots RepeatableRead; resumen consulta ventana primero para fallar antes de agrupar. Inbox no inventa bandas o asignación contra uno de dos activos; conteos/historial personal y acción explícita de Secretaría sobre histórico no dependen de ese período y siguen disponibles. No se altera el modelo de origen de RecoveryRequest, política académica, permisos, fechas, esquema ni dependencias.
- Regresión HTTP PG sintética: dos ACTIVE con ventanas y matrícula distintas, 12 rutas/variantes (lectura y escritura de config, archivo, creación alumno, edición docente, resumen de ambos roles, bandeja con/sin filtro) devuelven 409; comprobar config/horario/archivo/solicitudes/auditorías/notificaciones intactos, conteo/histórico preservados, otro colegio funciona, acción histórica explícita y cierre autorizado de período recuperan flujo y stale ID sigue 409. Unitario adicional verifica descarte staged si cambia de único a ambiguo entre preflight y publicación. Sin acceso a producción.
- QA local congelado Node24/pnpm11, Prisma generado con guard loopback, TypeScript backend/ESLint completo cero, 59/59 Recovery+Settings y 821/821 unitarias en 47 suites (8 nuevas); guard y diff sin problemas. Límite: sin PG/Chromium local, CI oficial pendiente. Se ejecutó aparte src/recovery/recovery.service.spec.ts (fuera del patrón CI unit): 7 fallos/4 pasan, exactamente mismos casos y mensajes en baseline y cambio; mocks legados no representan validación MIME/tenant/transaction actual. No contar como nuevas regresiones ni omitir pruebas existentes de CI; deuda explícita de suite legacy a revisar con fixtures realistas, sin rebajar permisos.
- Siguiente candidato P0 c67: materials.service.ts createStudyMaterial autoriza y crea fuera de transacción, luego intenta enlazar offering por findFirst ACTIVE y silencia cualquier fallo; createSyllabus bajo lock académico pero selecciona findFirst ACTIVE. Reproducir selección ambigua y carrera autorización/retirada de currículo en creación de material; acotar nueva unidad a creación, unificar lock existente y enlace atómico, verificar semántica no período/oferta (legado permitido) antes de cambiarla. No introducir requisito de oferta por conjetura; post-commit notificaciones y preservación de archivos. Revisar backlog externo sin duplicar; corte c69, orden máximo→alto→media-alto→bajo y adaptación paleta final pendiente.

### QA definitivo ciclo 66
- [CI #206](https://github.com/teka369/R.E.C-plus/actions/runs/53162337688) exacta PR #20 cf8b3843c991f44b45204b8d233546ce1ba6da8f, árbol 1d0741b3afffbe5b56eccbe3417e7882e60f573e, 8/8 SUCCESS primera: 821 unit/47, 358 integración/18 (recovery-workflow25,732s, incluida regresión de los 12 conflictos y recuperación tras cierre), Redis2, Nest4, PW152/152 (8,0min), total1.337, 56 migraciones. Main 10133a56 intacto. No producción.

## Ciclo 67 · 1 ene 2027 (11:53 COT) · P0 — creación íntegra de materiales y temarios
- Baseline PR #20 exacta cf8b3843, main 10133a56, ninguna PR paralela nueva. createStudyMaterial comprobaba asignación y creaba sin transacción, luego seleccionaba primer período activo por fecha, intentaba otro UPDATE y silenciaba cualquier error. createSyllabus bajo bloqueo elegía por ID más reciente. Cuatro regresiones unitarias nuevas fallaron en el baseline (dos ACTIVE se aceptan en ambas rutas; error de consulta de oferta se silencia después de crear material; no usa cliente transaccional para escribir vínculo). No se afirma incidente real. Se mantienen autorizaciones existentes, no se modifica lógica de edición/eliminación ni política de publicación.
- Ambas altas ahora en transacción ReadCommitted y disciplina existente lockAcademicStaff (identidad autenticada y colegio compartido), ensureTeacherAssignment en el mismo tx, helper interno publicationProvenance con consulta acotada de hasta 2 ACTIVE del colegio, uniqueActivePeriod falla 409 ambigüedad, sólo oferta exacta vigente y no borrada. La ausencia real de período/oferta sigue permitida por contrato previo; se guarda null explícito sin inventar contexto ni enlaces a oferta retirada. Selección y única inserción material con offeringId son atómicas; temario conserva ambos vínculos y su estado. Se elimina 1 UPDATE best-effort y su catch, las consultas de período/oferta proyectan id; se añaden transacción y lecturas de lock para integridad (no afirmar mejora p95). La autorización se reevalúa tras espera del lock; configuración/cambio de período y currículo usan colegio exclusivo. Validación de uploadToken intacta, no I/O de archivos bajo lock, notificación sólo después de commit, borrador no notifica. No cambio de esquema, dependencias ni históricos.
- Tres escenarios HTTP PG sintéticos: dos activos y ofertas distintas 409/409 sin material/temario ni aviso; otro colegio funciona; tras cierre explícito de fixture se enlaza oferta única, se verifica aviso una vez por nueva publicación activa; oferta retirada o ningún período mantienen creación permitida sin inventar vínculo, material histórico intacto. Carrera de retiro de currículo con lock exclusivo institucional y sonda pg_stat_activity observa la espera real FOR SHARE; tras confirmación del retiro, 403 y cero publicaciones/avisos. Inyección de fallo PG desechable mediante trigger acotado a título sintético al persistir el enlace: 500, no queda fila huérfana ni aviso; tras quitar trigger publica normalmente. Sin datos reales ni despliegue.
- QA local frozen Node24/pnpm11, Prisma generado guard loopback, TS backend y ESLint completo cero, Materials64/64, unit825/825 en 47 suites (4 nuevas). Diff y guard antes de publicar. Local sin servicio PG/Chromium, CI pendiente.
- Siguiente candidato P0: getStudyMaterial valida sólo group.institutionId en detalle; listStudyMaterials sólo group/subject tenant, mientras dashboard ya exige grado, materia no borrada y docente del mismo colegio. Verificar si FKs permiten datos cruzados (grupo A, materia/docente B, grade de B), lectura detalle/archivo y list/count, preservar visibilidad GROUP/GRADE y comportamiento histórico de autor archivado, filtros coherentes con dashboard y sin alterar datos. StudyMaterial soft-delete ya interceptado por Prisma root, comprobar antes de añadir filtros por duplicado; tx requiere filtro explícito. No confundir con cambios de baja física. Corte c69 y marca final intacta; no producción.

### QA definitivo ciclo 67
- [CI #207](https://github.com/teka369/R.E.C-plus/actions/runs/53169468705) exacta PR #20 f42426746ae0e0b23b0fb69cfbfb325a5b864081, árbol 0e334b4cd68eed2d3b8a10cce68f1af111fddf94, 8/8 SUCCESS primera: 825 unit/47, 361 integración/18 (materials24,92s, ambigüedad, carrera de retiro de currículo y rollback real de vínculo), Redis2, Nest4, PW152/152 (9,0min), total1.344, 56 migraciones. Main 10133a56 intacto. Sin producción.

## Ciclo 68 · 1 ene 2027 (12:53 COT) · P0 — aislamiento de materiales con referencias incoherentes
- Baseline PR #20 f4242674, main 10133a56, refs sin PR paralela nueva. StudyMaterial tiene FK simples a grupo/materia/docente y Group a Grade; además existe trigger trg_study_material_tenant (20260401000000) que verifica autor y grupo en INSERT/UPDATE de material, no materia/grado ni transferencia posterior de usuario. No certifican coherencia institucional de referencias históricas. El detalle sólo verificaba el colegio del grupo y la lista grupo + materia; dashboard ya tenía comprobaciones del grado, materia no borrada y autor del colegio. Reproducción unitaria de servicio (mocks de fila incoherente y consulta filtrada): cinco regresiones baseline fallaron (detalle y archivo accesibles, view y download se resolvían, filtros de lista/total faltantes). Ninguna lectura de datos reales ni evidencia de explotación observada.
- Helper publicationTenantScope reutiliza el predicado ya existente de dashboard en lista/count/detalle. SQL exige grupo y grado del mismo colegio, materia del colegio y no retirada, y autor perteneciente al colegio; autor archivado coherente sigue visible (no añade filtro de borrado al autor). StudyMaterial deletedAt null explícito para claridad, conserva interceptor root. Lista conserva búsqueda literal, paginación, filtro mine y pares reales docente; detalle usa consulta filtrada antes de recuperar el contenido; sólo si no hay resultado consulta id mínimo (interceptor conserva invisibilidad de borrados) para mantener semántica 403/404 existente, no obtiene título/URL/ruta de archivos de fila no autorizada. Conserva audiencia GROUP/GRADE, asignación docente y lectura Secretaría. No añade restricción por asignatura/periodo no documentada, ni modifica el contrato de dashboard (docente own y alumno materias vigentes). Archivo y contadores pasan por el mismo control; no se promete bloquear una revocación concurrente posterior a esa lectura ni cambiar manejo de rutas de archivo/baja física. Sin cambios de esquema o datos históricos, no cambio de SIEE.
- Regresión HTTP PG sintética con 2 colegios: materia ajena, autor trasladado posteriormente, grado ajeno y materia retirada, material borrado, grupo privado, grado compartido, autor archivado mismo colegio y archivo sintético. CI #208 integración falló en preparación al intentar insertar autor ajeno directo: trigger existente P0001 (defensa válida). Se corrige fixture para verificar explícitamente rechazo directo, crear con autor del colegio y transferir después (mismo patrón test previo de traslado), sin desactivar trigger ni ajustar la producción. Verificar listas de tres roles y conteo/paginación/búsqueda, dashboard del alumno, colegio B, 48 rechazos detalle/archivo/contadores para cuatro filas incoherentes por tres roles, 404 borrado, 403 privado/ajeno, bytes legítimos y contadores normales, todas las filas incoherentes y archivo intactos. Limpieza sólo del directorio sintético de la prueba. No producción.
- Local frozen Node24/pnpm11, Prisma guard loopback, backend TS y ESLint completo cero, Materials69/69, 830/830 unitarias en 47 suites (5 nuevas). Diff/guard antes de publicar. Sin PG/Chromium local; CI real pendiente.
- C69 siguiente corte autorizado cada4. Candidato P0 con evidencia estática: recomputeGroupPerformance en performance.service.ts calcula derivedSignals con studyMaterial.count where groupId, syllabus.count groupId+ACTIVO y recoveryRequest.groupBy groupId, dentro de transacción donde interceptores root no garantizan filtros de borrado. La métrica puede contabilizar referencias cruzadas/retiradas que lectores ya rechazan. Reproducir con datos sintéticos, usar coherencia publicación como helper común y recoveryRequestTenantWhere existente, preservar política histórica de solicitudes y fórmulas (no imponer período nuevo si no existe contrato), comprobar cero/null, no cambiar ranking/nota, no afirmar que un incidente ocurrió. Corte c69 tras CI exacta, protección, verificación no despliegue, main CI y nueva rama c70–73. Orden estricto, marca final intacta.

### QA definitivo ciclo 68
- [CI #209](https://github.com/teka369/R.E.C-plus/actions/runs/53177640848) exacta PR #20 ee7d90ec6c5d300c1535e9d151764cb7d648ac82, árbol dbee91dcce2b272d85e8e5be843b266755ca60f1, 8/8 SUCCESS: 830 unit/47, 362 integración/18 (materials23,758s; 48 rechazos HTTP reales y filas/archivo intactos), Redis2, Nest4, PW152/152 (9,1min), total1.350, 56 migraciones. #208 falló fixture por trigger P0001 de autor ajeno; segundo head sólo corrige fixture y bitácora sin relajar defensa. Main 10133a56 intacto. No producción.

## Ciclo 69 · 1 ene 2027 (13:53 COT) · P0 — señales derivadas de ligas coherentes con las fuentes
- Baseline exacta PR #20 ee7d90ec, main 10133a56. En recomputeGroupPerformance bajo RepeatableRead, los agregados studyMaterial.count, syllabus.count y recoveryRequest.groupBy sólo acotaban groupId (status ACTIVO en temario). Tres regresiones unitarias fallaron en baseline por ausencia de predicados institucionales/softdelete. No es evidencia de incidentes de producción.
- Se extrae sin cambiar su semántica publicationTenantScope de MaterialsService a common; se reutiliza en los mismos lectores y agregados para exigir grupo/grado/materia/autor del colegio, materia no borrada, archivo del autor permitido. StudyMaterial deletedAt null explícito y status ACTIVO para temarios. Para recuperación se usa recoveryRequestTenantWhere existente (grupo/grado, alumno/docente/materia del colegio y deletedAt null, conservando participantes/materias históricas archivadas). No se introducen condiciones de origen de periodo ni de matrícula actual para el histórico, no se añaden consultas por fila ni se cambian fórmula, promedio, aprobación, puntuación de ranking o denominador. La tendencia puede corregirse al excluir datos inválidos; no se promete que todas las métricas sean mediciones de asistencia ni que la liga sea apta para datos reales.
- Regresión HTTP PG sintética con dos colegios: material/temario de materia ajena/retirada y autor trasladado posterior a creación, archivo material, borrador/archivado; recuperaciones de materia ajena, alumnos/autores trasladados posteriormente y soft-delete. Se conservan los triggers; fixture legítimo autor archivado/materia retirada para recuperación histórica. Señales esperadas 50% recuperación, 2 recursos/materia, 100% temarios activos; promedio 4, score y desglose y ranking intactos; grupo vacío null/0/0 y colegio B 0/1/0. Comparación filas originales después de lectura. CI PG pendiente, no acceso producción.
- Local frozen Node24/pnpm11, Prisma guard loopback, TS/ESLint backend completo cero, 833/833 unitarias 47 suites; 3 regresiones nuevas, diff/guard. Sin PG/Chromium local. Corte autorizado cada4 sólo tras CI exacta y revisión de protección y rama de despliegue, verificar CI push antes de declarar cierre.
- C70 candidato P0 temarios: listSyllabi Secretaría filtra sólo group.institutionId y getSyllabus Secretaría devuelve antes de validar coherencia (docente, materia, grado); detalle docente valida asignación/autor tras recuperar la fila. Contrastar alcance de histórico legítimo (materia retirada, borradores y archivados mismo colegio de Secretaría), autor transferido y referencias cruzadas con datos sintéticos; no imponer restricciones de historial sin contrato. Mantener marca aprobada y orden de prioridades.

### QA definitivo y corte ciclo 69
- [CI #210](https://github.com/teka369/R.E.C-plus/actions/runs/53185079321) PR #20 head 4e886ca90980f5d2bac241ba85745dd64645e270 y [CI #211](https://github.com/teka369/R.E.C-plus/actions/runs/53186521686) main dcef21e8e88633c79f6172169d922c80a7bf37fd: ambas 8/8, 833 unit/47, 363 integración/18 (cross-tenant32,462s/49,447s), Redis2, Nest4, PW152/152 (8,0/7,5min), total1.354, 56 migraciones. Protección seis checks, 5 ahead/0 behind, única PR activa; Render rec-backend rama distinta de main, búsqueda Vercel repo0, sólo CI sin deploy. Merge normal autorizado #20 cerrado merged, árbol exacto b360077b6b3bf5903b8f9903adeff2870dce1743 y padres 10133a56+4e886ca9. Rama work/rec-final-2027-c70-73 exacta main. Sin despliegue deliberado ni producción.

## Ciclo 70 · 1 ene 2027 (14:53 COT) · P0 — aislamiento de lista/detalle de temarios
- Baseline dcef21e8 main y rama c70–73, sin otra PR abierta. listSyllabi Secretaría sólo filtraba group.institutionId; getSyllabus recuperaba fila completa y permitía Secretaría tras la misma comprobación. FK simples no garantizan coherencia de grado, materia ni autor. Tres regresiones unitarias baseline fallan: filtro de lista ausente, detalle incoherente devuelve respuesta, lectura del contenido docente antes de verificar currículo. No evidencia de incidente real.
- Se separa publicationTenantIdentity (colegio grupo/grado/materia/autor, sin condición de vigencia) de publicationTenantScope (mismo límite, materia no retirada). Secretaría conserva temarios históricos legítimos de materia retirada, autor archivado, borradores y archivados; se filtra en SQL lista y detalle por identidad coherente; en ausencia solamente lee id para distinguir 403/404. Docente lee inicialmente identidad mínima para conservar 403 currículo retirado/ajeno, luego consulta detalle con mismo scope y audiencia (propio o ACTIVO) de la lista, en RepeatableRead; no descarga contenido antes de comprobar asignación, no añade filtros por período ni cambia reglas de alumno. Listas docente mantienen pares exactos y alumno sólo ACTIVO de grupo/materias actuales; helper compartido sin cambiar dashboard/ligas. Una consulta adicional acotada para detalle docente, no se afirma mejora de latencia. No cambios de escritura, esquema, contenido o procedencia histórica.
- Regresión HTTP PG sintética dos colegios: mezcla FKs materia/grado externos, autor inicialmente válido trasladado posteriormente, autor archivado coherente, materia retirada, borradores propios/ajenos y archivados, temario legítimo colegio B. Comprueba listas y detalles de cinco actores, 403 Secretaría para filas incoherentes/ajenas, 404 alumno, docente sin acceso por currículo o publicación, overview estudiante, 404 inexistente y todas las filas intactas. No desactiva triggers ni toca producción.
- QA local frozen Node24/pnpm11, guard Prisma loopback, TS/ESLint backend completo cero, 836/836 unitarias 47 suites (3 nuevas); diff/guard antes de publicar. Sin PG/Chromium local; CI oficial pendiente.
- C71 candidato P0 observaciones Feedback: listFeedbackByGroup Secretaría/docente sólo groupId+group.institutionId, listFeedbackByStudent Secretaría/alumno igual, docente sólo allowedGroupIds+studentId. FKs simples, trigger trg_feedback_tenant protege alumnos y autores al INSERT/UPDATE, no traslado posterior de User ni materia/grado ajenos. Reproducir lista/conteo/paginación de referencias incoherentes, conservar sujeto opcional null y materia/autor/alumno archivados mismo colegio, histórico alumno y permisos docentes actuales; no alterar política de acceso entre asignaturas ni escritura/notificaciones todavía. Marca final intacta, prioridad estricta.

### QA definitivo ciclo 70
- [CI #212](https://github.com/teka369/R.E.C-plus/actions/runs/53192144931) PR #21 head 0506cc7b2bb2bea3d7bc1b81ba2b418764fbab3d, árbol 2428e55cd3503f55617d2bb1d943cf6912044bbf: 8/8 SUCCESS primera, 836 unit/47, 364 integración/18 (materials28,211s), Redis2, Nest4, PW152/152 (8,1min), total1.358, 56 migraciones. Main dcef21e8 intacta, sin producción.

## Ciclo 71 · 1 ene 2027 (15:53 COT) · P0 — aislamiento de observaciones académicas y totales
- Baseline exacta PR #21 0506cc7b, main dcef21e8. listFeedbackByGroup Secretaría/docente y listFeedbackByStudent Secretaría/alumno sólo comprobaban colegio del grupo; docente por estudiante sólo groupIds autorizados. Trigger trg_feedback_tenant valida estudiante/autor contra grupo al INSERT/UPDATE pero no cambios posteriores User ni grade/subject FKs. Cinco regresiones unitarias fallan en baseline (where no excluye incoherencias en cada rama). Sin evidencia de incidente real.
- feedbackTenantWhere exige grupo/grado, alumno/autor del mismo colegio, materia opcional null o del colegio. Respeta histórico coherente de sujetos/participantes archivados; no filtra por deletedAt de materia/usuario ni exige matrícula vigente para Secretaría/alumno. Docente mantiene permiso de grupo y por estudiante sólo matrícula vigente + currículo del grupo, no cambia política de lectura entre asignaturas ni exige ser autor. Autorización, consulta y total comparten transacción RepeatableRead; mismo filtro en count/list, conserva DTO con strengths/improvements en ramas existentes y raw en docente por estudiante. Orden createdAt DESC con id DESC como desempate para paginación consistente con datos estables; no promete snapshot entre páginas distintas. Dos lecturas agregadas sin N+1. Sin tocar altas, edición, borrado, avisos ni schema.
- Regresión HTTP PG sintética dos colegios, materia/grado ajenos, alumno/autor transferidos posterior a INSERT con trigger vigente, materia nula, autor/materia/alumno archivados mismo colegio, otra observación histórica en grupo anterior, notas strengths/improvements, B. Listas, totales y páginas 1/2 por cinco permisos, 403 no autorizado, tras retiro de matrícula docente por estudiante vacío pero historial propio conservado, filas intactas. Datos/fechas artificiales; no producción.
- QA local frozen Node24/pnpm11 reutilizando almacén previo (mismo lockfile y verificación supply-chain), Prisma guard loopback, backend TS/ESLint completo cero, 841/841 unitarias 47 suites (5 nuevas). Diff/guard antes de publicar. Sin PG/Chromium local, CI oficial pendiente.
- C72 candidato P0 actualización de observaciones: updateFeedback lee fila completa sin coherencia de referencias, ejecuta deleteMany/createMany de strengths/improvements antes de feedback.update y sin transacción; si trigger P0001 rechaza autor/alumno por traslado o falla UPDATE/child queda mutación parcial. Reproducir con PG sintético (incluido trigger acotado de fallo raíz, nunca desactivar protecciones), acotar autorización con scope y lockAcademicStaff ya existente si aplica, persistir hijos/raíz atómicos y aviso sólo postcommit, conservar semántica de autor/currículo e históricos válidos; no ampliar a borrado físico o política de producto. C73 corte usual. Marca intacta.

### QA definitivo ciclo 71
- [CI #213](https://github.com/teka369/R.E.C-plus/actions/runs/53198206813) PR #21 head 679fd2f3c35e3faa51cb7acbbdd9a92a1a93dcb0 árbol a0acf5f3583ce43c7df2aa6727a0ccb2e3514926: 8/8 SUCCESS primera, 841 unit/47, 365 integración/18 (cross-tenant48,583s), Redis2, Nest4, PW152/152 (9,1min), total1.364, 56 migraciones. Main dcef21e8 intacta, sin producción.

## Ciclo 72 · 1 ene 2027 (16:53 COT) · integridad de edición de observaciones (T-016)
- Baseline exacta PR #21 679fd2f3, main dcef21e8. updateFeedback borraba/recreaba fortalezas y mejoras fuera de transacción antes de update de cabecera. Tres nuevas regresiones fallan en baseline: error de inserción de mejora o UPDATE raíz conserva cambios parciales de lista; fila incoherente resuelve en vez de 403. No incidente real observado. T-016 reservado a C72 por expediente de auditoría (clasificación Alta allí; riesgo de pérdida de integridad priorizado en flujo previo).
- Se exige autor profesor y feedbackTenantWhere coherente en preflight mínimo (studentId), fallback id para distinguir 404/403; en transacción ReadCommitted lockAcademicStaff usa orden existente de identidad (autor y alumno) y colegio compartido, vuelve a comprobar alcance y currículo exacto bajo lock, conserva semántica histórica sin exigir matrícula vigente para editar. Todas las operaciones root y children usan tx: omitir lista conserva filas/IDs, lista vacía elimina sólo sus puntos, reemplazo preserva orden. UPDATE vuelve a exigir alcance y usuario/autor. Aviso externo sólo tras commit; no se cambia mecanismo best-effort ni se afirma revocación instantánea posterior al commit. Sin cambio de creación, baja física, política, dependencias ni esquema.
- Regresión HTTP PG sintética aislada: dos triggers de inyección acotados a texto sintético, fallo en inserción FeedbackImprovement (después de fortalezas) y fallo de actualización cabecera (después de ambas listas), rollback total de cabecera/hijos/IDs y cero aviso. Trigger de integridad existente intacto; alumno transferido tras creación se rechaza antes de mutar (403); colegio ajeno, currículo retirado y ausencia de id; éxito ordenado, limpiar sólo mejoras conserva fortalezas e IDs, aviso por éxito. No datos reales ni producción.
- QA local frozen Node24/pnpm11 reutiliza store, Prisma guard loopback, backend TS/ESLint completo cero, 844/844 unitarias 47 suites (3 nuevas); diff/guard antes de publicar. Sin PostgreSQL/Chromium local, CI oficial pendiente.
- Auditoría actualizada recibida: rama pública [docs/auditoria-rec-2027-01-01](https://github.com/teka369/R.E.C-plus/tree/docs/auditoria-rec-2027-01-01/auditoria-rec) commit 063d78ecfeb94fd044ef081461f60be0aa804fef, [seguimiento #22](https://github.com/teka369/R.E.C-plus/issues/22), 59 pendientes (9 máximas, 28 altas, 19 media-altas, 3 media-bajas; T-064/T-065 ya verificadas en main). Mantener ID y evitar duplicar T-016 al verificar corte. No copiar expediente al flujo funcional ni mezclar rama documental. Incorporar las tareas junto con existentes respetando máximas primero y límites del piloto; T-022 siguiente máxima móvil, validar contexto exacto del repo privado y contrato servidor, sin tokens reales, publicación móvil ni merge no autorizado. C73 corte REC normal con verificación exacta, no producción. Mantener marca definitiva y adaptación paleta media-alta.

### QA definitivo ciclo 72 y corte 73
- [CI #214](https://github.com/teka369/R.E.C-plus/actions/runs/53206094476) PR #21 head b497c02925a8ead704dbc04b1852e8e685dfc837, árbol 5193a851ea6538a86988f7673485d6999955efc9, y [CI #215](https://github.com/teka369/R.E.C-plus/actions/runs/53212864222) main dd39e578070ddba71359287edcf5a5622af86573 mismo árbol: ambos 8/8, 844 unit/47, 366 integración/18, Redis2, Nest4, PW152/152, 1.368 pruebas, 56 migraciones. Merge normal PR #21, T-016 integrada; no despliegue real. Rama c74-77 desde main exacta.
- T-022: cambio aislado en app móvil (PR borrador, no integrada); auth en handshake sin credencial en query, reconexión con token renovado, cuatro pruebas sintéticas incluidas dos de transporte real. Sin CI nativa ni distribución. El fallback servidor aún se conserva; verificar clientes instalados antes de retirarlo. No duplicar T-022.

## Ciclo 74 · T-001 (Máxima) · información previa y política de tratamiento
- Base dd39e578 y expediente F-001/T-001 exacto rama de auditoría 063d78ec. No hay ruta legal pertinente en el árbol base, ni enlace desde Contacto, login/acceso-secretaría o pie. Contacto general no es un canal formal de derechos.
- Se prepara ruta pública estática /privacidad, revisión informativa sin fecha efectiva, noindex y estado pendiente explícito. Enlaces accesibles antes de inputs en ambos accesos y Contacto, además del pie; sin casilla de consentimiento, sin nueva captura de datos, sin afirmar responsable ni tercero activo no confirmado. Advertencia de no entregar datos de menores en contacto general.
- [Expediente T-001](../security/T001-PRIVACIDAD-REVISION.md): fuentes primarias Colombia, inventario inicial, borradores de política y aviso, procedimiento de aprobación/versionado y prueba de canal. El cierre legal/publicación necesita datos reales del responsable, confirmación del canal y aprobación; no se declara GO real ni cumple la parte de entrega de consulta ficticia todavía. T-041/T-042 dependen de ello. QA nuevo Playwright para 4 orígenes y SSR móvil sin JS, pendiente CI.

### QA definitivo ciclo 74
- [CI #216](https://github.com/teka369/R.E.C-plus/actions/runs/53219773394) PR #24 head d5430702e75c2a796975aacb1b230d70a7624262, árbol a6a43c0fc30f5d53ecfc29503fa64219d5c36a59, 8/8 primera; 844 unit/47, 366 integración/18, Redis2, Nest4, PW157/157 (7,3m), 1.373 pruebas, 56 migraciones. SSR local 5 rutas HTTP 200, enlace antes de inputs, revisión/noindex; no Chromium local ejecutable, CI sí. T-001 preparación técnica, publicación definitiva y ensayo de derechos pendientes.
- Identidad aprobada: [issue #23](https://github.com/teka369/R.E.C-plus/issues/23), revisión documental d7b3b3f1d8d282a8881b7eab9fc699192a327a0b. Colibrí, firma Rec — Refuerzo Educativo Complementario y nueva paleta. Sustituye la anterior referencia; una sola tarea Media-alta, esperar su turno. No se modifican activos ahora.

## Ciclo 75 · T-012 (Máxima) · contención de mensajería libre
- Base PR #24 d5430702, main dd39e578. Baseline dos pruebas de bloqueo fallan: mensajes directos y mensajes de recuperación persistían cuando el colegio debía estar cerrado. Inventario: dos creadores en servicios; REST de communication/recovery, ambos namespaces /app y /recovery llaman a RecoveryService.createMessage. No se intercepta lectura ni solicitudes, estados, observaciones académicas, actividades o adjuntos. Los textos académicos siguen sujetos a revisión de finalidades y convivencia, no son una certificación de moderación.
- Migración aditiva 57: Institution.freeMessagingEnabled NOT NULL DEFAULT false (colegios existentes y nuevos); sin modificar histórico ni incorporar opción de activación mediante DTO API. El permiso se consulta con actor autenticado, no por ID de escuela ingresado por cliente. Escuela inexistente/archivada/inactiva cierra. GET /communication/messages/capability no-store. Política central en common/free-messaging-policy.ts.
- Direct messages preflight cerrado antes de consultar destinatario; colegio consistente, bloqueo de actor/destinatario ordenado y escuela compartido, revalidación de usuario destino y bandera dentro de transacción ReadCommitted; notificación tras commit. Recovery utiliza lock compartido previo de withRequestWrite y check previo a insert; ACK de rechazo existente en ambos gateways, sin emisión ni aviso. No promete cancelar mensajes que ya se confirmaron antes de cerrar. No se modifica API de alta de colegio para activar el flag.
- Web: composer no visible sin respuesta positiva, lectura histórica conservada y aviso de ruta escolar de convivencia; consulta periódica/reconexión/foco, server vuelve a validar incluso cliente viejo o permiso cacheado. Prueba UI con respuesta cerrada simulada, además de prueba real servidor.
- Datos sintéticos: pruebas PG/Socket.IO de capacidades distinta por escuela, cierre de bandera con conexiones vivas, rechazo REST y ambos eventos, cero persistencia/aviso tras cierre, mensajes previos legibles, marcar leído, acceso global denegado, actividad/estado/archivo escolar conservados. Las pruebas previas de envío que requieren habilitación ahora la establecen sólo en fixtures desechables, incluyendo guard de cruce tenant. No cambia semilla real.
- Referencias: [Ley 1620 de 2013](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=52287) y [Google Play UGC](https://support.google.com/googleplay/android-developer/answer/9876937/). La alternativa escolar debe acordarse y validarse con rector y manual de convivencia antes del piloto; no se inventa buzón, ni se declara que REC implemente hoy denuncias/bloqueo. T-051, revisión del colegio y decisión independiente previas a una eventual reapertura. Móvil requiere cliente alineado y verificación nativa antes de distribución; el servidor protege incluso a clientes anteriores.

### QA definitivo ciclo 75
- [CI #217](https://github.com/teka369/R.E.C-plus/actions/runs/53227092861) 7/8: el nuevo selector E2E buscaba «Mensajes» sin contador tras persistir un mensaje; agotó el test histórico y la limpieza de asignación no pudo completarse, con fallos posteriores en cascada. Se corrigió exclusivamente el selector para la pestaña «Mensajes (1)» y se acotó el tiempo de acción. [CI #218](https://github.com/teka369/R.E.C-plus/actions/runs/53228895451) head 88f01af48e2bf7f6f5d84f2662c20e19d392c7f6 árbol f62e728493b51c331d86e947b1c25b53c910defe: 8/8, 848 unit/47, 368 integración/18, Redis2, Nest4, PW157/157 (8,1m), 1.379 pruebas, 57 migraciones. Main dd39e578 intacta.
- Complemento móvil T-012 en PR separada borrador, 6/6 helper con datos ficticios; TypeScript mantiene los dos errores preexistentes, lint 0 errores/7 warnings. No CI nativa ni publicación. Falta ruta de convivencia validada por rector, y T-051 antes de eventual reapertura. Sin despliegue.

## Ciclo 76 · T-026 (Máxima) · conciliación administrativa
- [Acta T-026](../operations/T026-CONCILIACION-INFRAESTRUCTURA.md): se contrastó evidencia del repositorio exacto y metadatos administrativos. Render rama distinta, dos intentos fallidos del 11 nov, sin PostgreSQL visible; Neon candidato idle/última actividad nov, no vinculado a origen real; equipo Vercel visible sin coincidencias, consulta administrativa de asociación denegada. Declaración del VPS y dos contenedores no es prueba de ejecución. Sin sondeo, SSH, consultas DB, secretos ni cambios de infraestructura.
- Comparación fuente Render 47 migraciones vs main 56 vs candidato 57 no certifica migraciones aplicadas. Ficha saneada pendiente de mapa DNS/proxy/procesos, builds, volúmenes y bases del VPS validado por propietario. T-026 sigue abierta; T-027 podrá ensayarse sólo en desechable. Cambios de este ciclo únicamente documentación, sin deploy.
- Renovada la referencia de la **única** tarea media-alta de marca [#23](https://github.com/teka369/R.E.C-plus/issues/23) en [encargo vigente](BRAND-IMPLEMENTATION-BACKLOG.md): colibrí, firma, paleta, paquete de 46 archivos, integración futura web y móvil y criterios de pruebas. Sustituye instrucciones antiguas; no inicia aplicación de marca ni cambia archivo funcional.

### QA definitivo ciclo 76
- [CI #219](https://github.com/teka369/R.E.C-plus/actions/runs/53233186399) head a091e74b0a859baad942f1d33855ffb4e64771b6 tree 3c94342986a021714c02688cdc6d665491e52d16: 8/8, 848 unit/47, 368 integración/18, Redis2, Nest4, PW157/157 (7,5m), 1.379 pruebas, 57 migraciones. Sólo documentación.

## Ciclo 77 · actualización del contexto y corte
- Aclaración del propietario posterior a C76: **ya no tiene VPS; Render, Neon y Vercel fueron pruebas gratuitas anteriores. Proyecto local, preparándose para producción en futuro VPS propio**. Se corrige acta T-026 y guía servidor antes del corte; no se pide inventario de servidor inexistente. La clasificación actual queda resuelta, aceptación definitiva de T-026 diferida al futuro despliegue antes del piloto. Los metadatos de C76 son históricos; no contratar, reactivar, suspender, migrar ni desplegar. T-027 debe ensayarse con datos sintéticos en local/CI.
- Tracker #22 ya refleja T-016 integrada y T-048 Alta precisada sin adelantarla. Marca #23 colibrí permanece una tarea media-alta única, renovada sin ejecución.

### QA corte 77
- [CI #220](https://github.com/teka369/R.E.C-plus/actions/runs/53238720480) exacta PR #24 dd6bd2aab6b4cb57752a8c6815188246c4cdaa43 y [CI #221](https://github.com/teka369/R.E.C-plus/actions/runs/53239842492) main 711a070e46e976da95136d9d2c5a402b5cd40239: ambas 8/8 primera, 848 unit/47, 368 integración/18, Redis2, Nest4, PW157/157 (8,2m/7,5m), total 1.379, 57 migraciones. Merge normal, árbol exacto 4f30f4d0bd69a24f2964a85ccea7f2175eb701fe, parents dd39e578070ddba71359287edcf5a5622af86573 + dd6bd2aab6b4cb57752a8c6815188246c4cdaa43, 5 ahead/0 behind, protección seis, sin publicación ni despliegue. Nueva rama c78–81 desde main exacta. T-012 integrada servidor/web; ruta escolar/nativa pendiente, móvil #1/#2 permanecen separadas en borrador.
- T-041 máxima, preparación condicionada a T-001: [expediente y simulación](../security/T041-EXPEDIENTE-ALTA-INSTITUCIONAL.md) con matriz finalidades, contrato SaaS/anexo borradores, roles, custodia privada, revisión de proveedores, cierre y criterios de activación posterior. Modelo aislado `scripts/t041-treatment-readiness.mjs` no se integra a Nest ni autoriza real data; 7/7 pruebas ficticias, incluso expediente completo mantiene demoOnly/allowRealData false. Sólo se añade ejecución de prueba en CI unit job, sin cambiar configuración de despliegue. No firma ni oficialización, no afirmar T041 cerrada; T042 sigue pendiente del anexo y política aprobados.

### QA definitivo C77 preparación T-041
- [CI #222](https://github.com/teka369/R.E.C-plus/actions/runs/53241061570) PR #25 head 922d14e699b07a9d2517e52c00fbb43bee3fdbc9, árbol ca873875114f2ff538c02f274a2f5facb5d49ade, 8/8, 848 unit/47, 368 integración/18, Redis2, Nest4, PW157/157 (8,2m), 1.379 REC + 7 Node simulador = 1.386, 57 migraciones. Main 711a070e intacta. T-041 no gate real, dictamen y firma pendientes.

## Ciclo 78 · T-042 (Máxima) · respaldo por lote/finalidad antes de importar menores
- [Expediente T-042](../security/T042-RESPALDO-DATOS-MENORES.md) y planilla CSV ficticia de control (no importador). Fuentes primarias Ley1581/Decreto1074/SIC; matriz del proceso, referencias opacas a soporte custodiado por colegio, revisión de representante/excepción, interés, derechos y escucha, vigencia y revocación. T001/T041 pendientes de aprobación real. Inventario caminos POST users, bulk/preflight, create por fila con lock, update rol, matrícula/promoción, alta/restore administrativa y scripts locales; diseño de integración posterior sin falso gate ni afectar histórico.
- Simulador offline T042 recalcula T041 desde hechos/versión, valida contexto sintético de escuela/lote/finalidad, revisores habilitados y registro separado de prueba por referencia única. Rechaza lote distinto, versiones, replay/tenant/identidad, duplicados incluidos gemelo malformado, referencia ausente/ambigua, opcionales, representante/excepción no revisados, revocación pendiente/expiración, derechos/interés/escucha, campos extras y tamaño. Retiene sólo datos opacos aceptados, revisor/fecha, índice+códigos para rechazo, nunca documento ni PII; demoOnly=true y allowRealData=false siempre. No Nest/Prisma, archivo/DB/red, entrada real ni nuevo endpoint. 13/13 casos T042 locales (20/20 incluyendo T041), CI paso Node ampliado. Cierre operativo/legal pendiente de aprobación T001/T041, custodia y servidor. No producción.

### QA definitivo ciclo 78
- [CI #223](https://github.com/teka369/R.E.C-plus/actions/runs/53245095777) exacta PR #25 d0af0505fcd829ee921e4a1a47d343ed109e772e, árbol c2cb8e1c13741a143e7cd1e46697c18538bcf091: 8/8 primera, 848 unit/47, 368 integración/18, Redis2, Nest4, PW157/157 (8,0m), 1.379 REC +20 Node =1.399, 57 migraciones. Main 711a070e intacta, T042 preparación técnica, sin gate real.

## Ciclo 79 · T-025 (Máxima) · revocación de material histórico
- [Acta saneada](../security/T025-CONTROL-DE-MATERIAL-HISTORICO.md). Investigación por metadatos de refs/commits/árboles, sin abrir material histórico ni credenciales. Guardia REC actual OK y reglas 1/1. Matriz de evidencia privada para propietario, pendiente de comprobantes de sustitución o justificación de no secreto; higiene de árbol cliente privado requiere intervención separada. Desuso de infraestructura histórica no prueba revocación. No reescritura, rotación ni pruebas contra recursos antiguos. T-025 sigue condicionando la habilitación real; no bloquea desarrollo local ficticio.
- [CI #224](https://github.com/teka369/R.E.C-plus/actions/runs/53251254888) 7/8: Playwright 156/157, Nest 4/4. Fallo aislado en spec de horario C36: el nombre exacto «Sábado» no contempla el sufijo real « · hoy» cuando corre el sábado en Bogotá (hora de fallo 05:05 UTC del sábado). Código de horario intacto desde ciclos previos; prueba ahora exige encabezado correcto con sufijo opcional y busca el bloque dentro de su sección específica, manteniendo todos los asserts de edición/borrado/eventos. No se omite ni reintenta automáticamente la prueba.

### QA definitivo ciclo 79
- [CI #225](https://github.com/teka369/R.E.C-plus/actions/runs/53252392984) exacta PR #25 20e7e4ec3503a6431d7b874293f7c4eaed845eee árbol 68058a097fe783ee512e6e39cca445792dfca35d: 8/8 primera de nueva revisión, 848 unit/47, 368 integración/18, Redis2, Nest4, PW157/157 (8,8m), 1.379 REC +20 Node =1.399, 57 migraciones. Main 711a070e intacta. T025 acta saneada y matriz privada, no constancia de revocación ni cierre real.

## Ciclo 80 · T-015 (Máxima) · fase 1: regla de cierre e historial individual
- Reproducción independiente en PostgreSQL 15.20 local desechable con 57 migraciones: HTTP v2, cinco notas 5/1/3/3/3, política 30/30/30/5/5, cierre explícito, luego cambio institucional a COMPETENCY 60/10/20/5/5. Dos casos nuevos fallaron con 3 → 4 (SIMPLE y COMPETENCY al cierre), confirmando F015 sin cambiar datos históricos. Binarios PG temporales fuera del repo, conexión loopback y guarda E2E_DATABASE=1, sin infraestructura externa.
- Migración aditiva 58, `AcademicPeriod.closedGradingPolicy` JSONB nullable, **sin backfill**. Snapshot v1 guarda modo, pesos canónicos, escala y umbral, sólo al cierre explícito o automático con lock escuela compartido con cambio de política; auditoría mismo commit/tx, no permisos de edición congelados. Captura sólo regla válida (no inventar para fila malformada; SIMPLE admite mapa no usado vacío). El cierre idempotente preserva snapshot; si se reabre un histórico sin regla, marca UNVERIFIED, nunca lo completa al volver a cerrar.
- API individual v2 usa regla validada del propio período CLOSED y snapshot de lectura RepeatableRead. La política actual rige en períodos abiertos normales; cambio futuro permitido si sólo queda historia cerrada. Reapertura de período con snapshot incompatible se rechaza, y mientras esté reabierto no permite cambiar el modo/pesos efectivos respecto a su regla. Es contención reversible, no mecanismo de rectificación formal. Cierre/reapertura compatible conserva la regla original y definitivas. Histórico sin regla/corrupto: status UNVERIFIED, notas y definitivas explícitas conservadas, promedio de materia/resumen nulos, sin simulador ni escala inventada. Web estudiante muestra aviso, notas, definitivas, asistencia y observaciones sin recalcular ni simular; panel indica revisión pendiente.
- Pruebas PG: dos escenarios originales 3→3→3 con modo/pesos alternos, período abierto responde 3→4→3, definitiva 4 intacta, idempotencia/rehabilitación compatible, bloqueo de política incompatible, historia pre-migración sin backfill. Cierre automático tenant A/tenant B, marca UNVERIFIED tras reabrir histórico, concurrencia cierre/cambio política auditada, rollback ante pesos inválidos. Local suite académica+períodos 78/78 antes de dos pruebas adicionales; selección T015 5/5 después, 113/113 unitarias dirigidas (ajuste de mock para política faltante), TS build y frontend, backend lint.
- T015 permanece **abierta**: no inventar nueva visibilidad histórica docente. El overview grupal actual sólo selecciona matrículas ACTIVE (sin activo, no recupera filas históricas) y el export docente hoy exige ACTIVE, por diseño de autorización vigente. Siguiente fase debe designar acceso histórico explícito por período y oferta/tenant/rol, no tratar la asignación actual como permiso retroactivo, reutilizar snapshot en grupo y exportación con revalidación y casos de dos colegios. Conciliación formal para snapshots faltantes y corrección autorizada con responsable, fecha, valor previo y motivo todavía pendientes. Revisar cliente móvil v2 existente: utilidades recomputan promedios si servidor devuelve null, requiere alineación y prueba nativa antes de distribución; no tocar PR móvil existente. API v1 conserva contrato aritmético legado, sin prometer paridad histórica. No despliegue ni datos reales.
- QA local final: 851/851 unitarias, 48 suites; T015 5/5 en PostgreSQL tras último ajuste (incluye caso histórico sin definitiva); TypeScript backend build/frontend, lint backend y archivos web modificados sin errores. Nuevo escenario Playwright usa respuesta sintética UNVERIFIED a 320 px, exige notas y definitiva y ausencia de filtro, simulación y promedio; verificar en CI real. No se suman pruebas locales repetidas al total CI.

### QA definitivo ciclo 80 y corte 81
- [CI #226](https://github.com/teka369/R.E.C-plus/actions/runs/53257423042) exacta PR25 e30b4dc7f5df7a9d1ed7d5335df63e73194e8072 y [CI #227](https://github.com/teka369/R.E.C-plus/actions/runs/53262724396) main ca8ed5d7a96fbabfd00a1d41ad14c9f7351601fb: ambas 8/8 primera, 851 unit/48,373 integración/18,Redis2,Nest4,PW158/158 (8,9m/9,2m), 1.388 REC +20 Node=1.408,58 migraciones. Merge normal, árbol exacto 04bd664ffe25d5e06b5354d9155b2ab8422b72e8, padres 711a070e46e976da95136d9d2c5a402b5cd40239 + e30b4dc7f5df7a9d1ed7d5335df63e73194e8072,5 ahead/0 behind, protección 6, deployments0/workflow sólo CI. T015 fase1 integrada, no cierre del requisito de grupo/exportación. Rama nueva c82–85, no despliegue.

## Ciclo 81 · T-027 (Máxima) · ensayo restauración coordinada
- [Acta y evidencia](../operations/T027-ENSAYO-RESTAURACION.md), scripts de backup/restore endurecidos, corte sellado DB+uploads con manifiesto, SHA256 exigido, anti mezcla/enlaces/traversal, destino nuevo solamente y restauración en transacción sin clean; contraseña no CLI, CONNECT PUBLIC revocado. No crear destino ante copia incompleta. Pausa de escritores es constancia del operador, no una prueba automática.
- Laboratorio real PostgreSQL 15.20/cliente Debian15.18 verificado firma+SHA; 2 clústeres TCP loopback nuevos, 58 migraciones, 2 colegios ficticios. C1/C2 6/8 archivos, 42 tablas/40 secuencias y huellas integrales iguales, definitivas cerradas 4.10/3.20 y snapshot conservados, vínculos tenant comprobados. Descifrado AES-GCM y restore completos 2.480/3.123 ms, RPO simulado1.470 ms, 2 eventos y 2 adjuntos posteriores no recuperados, origen intacto. Negativos incompleto, mezcla, AES manipulado, destinos existentes intactos, origen intacto, PUBLIC CONNECT revocado. 8 Node nuevos +20 T041/T042, 28/28 local. Cifrado real de datos ficticios en directorio local simulando bóveda, **no** copia físicamente off-host ni SLA. Objetivos RPO24h/RTO4h sujetos a aceptación futura VPS, retención, tamaño/actividad representativos y verificación funcional. No datos reales/no costes/no deploy. T027 técnico local aprobado; operativo pendiente futuro VPS.

### QA definitivo ciclo 81
- [CI #228](https://github.com/teka369/R.E.C-plus/actions/runs/53264141671) exacta PR26 a9ff2094feb5917d23ec74b80d19c4ba61e47e18 tree b06e4b2f8fcc4fccb6893e12d6f1339ce4b4bc75: 8/8 primera, 851 unit/48, 373 integración/18, Redis2, Nest4, PW158/158 (8m), 1.388 REC +28 Node=1.416, 58 migraciones. Main ca8ed5d7 intacta; no despliegue.

## Ciclo 82 · T-015 (Máxima) · fase 2: consulta histórica grupal
- API separada de sólo lectura `GET /performance/groups/:groupId/closed-periods/:periodId/students-academic`, v2 explícita, `Cache-Control: no-store`. No sustituye el endpoint operativo ni permite escritura. Usa RepeatableRead para autorización, período, ofertas, matrícula y notas. Reutiliza los cálculos grupales y la regla institucional capturada al cierre; ninguna nueva migración ni backfill.
- Secretaría: actor vigente, escuela activa y grupo/grado/periodo CLOSED/oferta/materia del mismo tenant. Docente: **intersección** de asignación curricular actual por par grupo/materia (no basta dirección de grupo) y espejo de asignación histórica de esa oferta creado hasta el cierre. La retención del espejo no es permiso para un profesor revocado; una asignación actual sin espejo histórico tampoco lo es. Ausencia de fecha de cierre impide acceso docente. No se resuelve por otra oferta ni período. No se autoriza SUPER_ADMIN o estudiante. Respuestas limitadas y sin correo del estudiante.
- Matrícula retenida del período exacto, usuario estudiante vigente de la misma institución, no eliminada ni retirada, creada hasta el cierre cuando existe fecha. Incluye ACTIVE, CLOSED, PROMOTED y REPEATING, excluye WITHDRAWN, usuarios desactivados/eliminados o trasladados de institución; no usa matrículas actuales para asignar historia. Registros sin oferta no se reasignan. Los casos omitidos (incluida oferta eliminada o creada después de cierre) requieren conciliación separada de Secretaría, no borrado. Las notas se obtienen por lotes de ofertas autorizadas y matrículas exactas. No prometer cobertura de todo el archivo escolar: `scope=RETAINED_GROUP` o `ASSIGNED_SUBJECTS`, los promedios/estadísticas sólo describen ese alcance y los registros disponibles.
- `readOnly:true`, `gradingPolicyStatus:FROZEN` usa modo/pesos/escala/umbral de la captura; preserva las definitivas guardadas (también 0). `UNVERIFIED` por snapshot ausente/inválido o sin fecha: conserva datos brutos/definitivas (sin suponer aprobación), promedio materia/general/grupo nulo, umbral/aprobados/tasa nulos, sin modo/escala/pesos ni límite de entrada. Nunca utilizar la regla actual para esos históricos; no exportar como definitivo. Contrato histórico distinto del operativo: no tiene gradeInputMax ni correo. No hay selector web ni exportación aún.
- Pruebas PostgreSQL: ambos modos de cierre sobre 5/1/3/3/3 con cambio 30/30/30/5/5→60/10/20/5/5→original, históricos materia/grupo estables en 3, definitiva 4 y 0 preservadas; dos cerrados con snapshots distintos, distintas matrículas, otra escuela, asociaciones inconsistentes deliberadas, ausencia de permiso histórico, director sin docencia, creación de espejo después del cierre, revocación con espejo retenido, asignación actual a otra materia, matrículas retiradas/eliminadas/ajenas/tardías, legacy sin oferta, período activo independiente, intento de edición con contexto cerrado, snapshot inválido y ausente.
- Pendiente T015: C83 selector explícito de período cerrado en reportes con revalidación exacta al descargar, sin exportación UNVERIFIED ni reusar editor operativo. Para período completo preferir definitiva guardada o promedioMateria canónico del servidor (no recomputar de otra política), etiquetas de alcance y regla de cierre; comprobar cortes por snapshot o limitar al total hasta validar cortes, sin resolver categorías con oferta activa. Usar listado de períodos tenant ya disponible y tratar 403/404 explícitos; no inventar permiso de histórico para nuevo docente. Luego conciliación formal y rectificación autorizada (actor/fecha/valor anterior/motivo) y alineación móvil separada antes de distribución. T015 continúa abierta. No producción, no datos reales, sin cambios de marca ni de móvil.
- QA local final C82: PostgreSQL 15.20 desechable TCP loopback, 58 migraciones aplicadas, académica + integridad períodos 81/81 (incluye tres escenarios T015 grupales extendidos); 851/851 unitarias en 48 suites; TS build backend y ESLint backend completo sin errores. `git diff --check` y guardia secretos/archivos OK; verificar CI exacta antes del corte C85.

### QA definitivo ciclo 82
- [CI #229](https://github.com/teka369/R.E.C-plus/actions/runs/53269609956) exacta PR26 c2c6e2fe0f626b91fc01011d50c0bf1b71905084 tree cd5c963c9ab27794bd69ac550cecb7b46abca201, 8/8 primera: 851 unit/48, 374 integración/18, Redis2, Nest4, PW158/158 (9,5m), 1.389 REC +28 Node=1.417, 58 migraciones. Main ca8ed5d7 intacta, 2 ahead/0 behind. T015 todavía abierta.

## Ciclo 83 · T-015 (Máxima) · fase 3: reporte histórico docente y Excel
- Selector «Período» explícito en Reportes docentes (activo por defecto; cerrado con nombre/código). La lista paginada del catálogo tenant es sólo descubrimiento, no concede permisos; un fallo de listado no bloquea el informe activo. El corte se limita al período completo en cerrado, sin editor ni consulta de categorías de la oferta vigente. Mismo par grupo/materia, selector de período distinto y limpieza de vista/abort al cambiar contexto.
- API cliente histórica distinta del contrato de edición. Modelo exige estado CLOSED, ID exacto seleccionado, readOnly, scope ASSIGNED_SUBJECTS, fecha de cierre y snapshot FROZEN con escala/umbral válidos; comprueba grupo, materia, matrícula sin duplicados, números y política. Rechaza UNVERIFIED/ausente, no muestra tabla de informe ni permite descargar un informe de notas inferido; aviso de conciliación con Secretaría (consulta histórica individual disponible según fase 1). Deniega también respuesta activa, scope incorrecto, grupo/materia ajenos. No se amplían permisos backend.
- Usa exclusivamente notaFinal guardada (incluso 0 o 4) o promedioMateria canónico devuelto por servidor, incluso cuando raw evals podrían producir otra nota; null sigue sin dato. No aplica pesos actuales ni recalcula cortes. Estadísticas de esta materia sobre matrículas históricas retenidas, no aprobación institucional; texto de exclusiones, regla/escala al cierre, sólo lectura y sin validez de boletín. Excel dos hojas, período e ID, cierre/alcance y resultados congelados; no correo, observaciones, identificadores privados ni fórmulas generadas de nombres.
- Al descargar genera archivo en memoria y revalida justo antes de liberarlo: asignación curricular actual, endpoint histórico exacto con permisos históricos y datos actuales, revisión de sesión, comparación de todo el informe incluyendo fecha/regla/escala/pesos, elimina vista ante error/sin autorización/sin regla, actualiza vista si cambió, cancela al cambiar período/grupo/materia o desmontar. Búsqueda/filtro UI no recorta Excel. Reporte operativo conserva flujo previo. No uso de producción.
- Pruebas añadidas: modelo histórico SIMPLE/COMPETENCY con notas 5/1/3/3/3, canónico 3, definitivas 0/4, promedio null no reconstruido, snapshots con pesos/umbrales diferentes, respuesta de ID/scope/grupo incorrectos, UNVERIFIED y escala/pesos/fecha inválidos; abre bytes Excel localmente para ambos modos (3,0,4,null; promedio 2,33). Playwright flujo docente 320 px, Excel completo aun filtrando, revalidación de período/permiso y cambio de dato, rechazo UNVERIFIED/403/error de contexto, respuesta tardía al cambiar selección. Los tres tests de modelo (incluidos dos activos existentes) pasan localmente; Chromium local no instalado (wrapper sin binario), verificar navegador en CI. T015 pendiente conciliación formal y rectificación auditada, alineación cliente móvil aparte antes de distribución.
- QA local final C83: modelo y XLSX 3/3 (dos modos históricos), TypeScript frontend y ESLint de los archivos modificados sin errores, build Next completo generado (Node local 24.24, CI usa versión del repo), guardia secretos/archivos y diff limpios. No se altera archivo next-env generado. Verificar browser real y CI antes del corte C85.

### QA definitivo ciclo 83
- [CI #230](https://github.com/teka369/R.E.C-plus/actions/runs/53275099291) exacta PR26 5d9d9aa92d59f527c9c9686d4271e1985981925c tree a8506b03fa21c52cb834aa5f8a514d1df65a6107. 8/8 primera, 851 unit/48, 374 integración/18, Redis2,Nest4,PW161/161 (9,4m), 1.392 REC +28 Node=1.420, 58 migraciones. Main ca8ed5d7 intacta, 3 ahead/0 behind.

## Ciclo 84 · T-015 (Máxima) · fase 4: rectificación auditada de definitiva
- [Acta, contrato y conciliación](../operations/T015-RECTIFICACION-Y-CONCILIACION.md). Endpoint exclusivo Secretaría para corregir definitiva **existente** de período CLOSED FROZEN; no cambia snapshot ni recrea nota ausente. Dos permisos existentes de institución: allowClosedPeriodEdits (false/ausente por defecto) y allowFinalOverride, ambos exigidos en transacción; no hay cambio real de flags ni endpoint de habilitación. Motivo y referencia opaca de acto escolar obligatorios, no equivalen a comprobación documental. Valor nuevo acotado por escala congelada (no actual) y máximo input; 0 es válido. Identidad/tenant vigentes, grupo/grado/oferta/materia/matrícula/registro exactos, referencias retenidas hasta cierre, sin alumno eliminado/trasladado/retirado ni registros tardíos. Rechaza contexto errado, dato previo ausente, reenvío obsoleto UUID+versión+valor, no-op, motivo o referencia incorrectos y otros roles.
- ReadCommitted con locks identidad, escuela, permiso, período, oferta/materia, matrícula y registro. Sólo se cambia definitiva explícita, fuente OVERRIDE, actor y marcas temporales de servidor, versión monotónica; AuditLog mismo commit con actor/fecha/antes/después/origen/identidad de período/oferta/matrícula/motivo/referencia/permisos. Rollback completo en error de auditoría. No actualiza evaluaciones, asistencia/observaciones, otras materias, período o política; sin avisos ni recálculo masivo. Reabrir período previo no concede edición ordinaria de libreta ni plantillas; el caso UNVERIFIED reabierto tampoco muestra promedios actuales, requiere reclose/conciliación. Período activo sin historia conserva comportamiento.
- Prueba real PG: ambos modos 3 congelado con pesos modificados y rectificación autorizada 4→0→4, historial individual/grupal autorizado docente conserva promedio materia 3 y definitiva; flags y auditoría, 2 tenants, rol/versión/escala histórica, ausencia de permisos, alumno retirado/eliminado/ajeno, oferta eliminada, definitiva ausente/registro tardío, motivo y referencia; concurrencia una 201 una 409 y trigger de auditoría sintético rollback, recuperación posterior, filas/evaluaciones/ausencias/observaciones/snapshot intactos. No nueva migración.
- T015 continúa abierta: conciliación histórica con evidencia institucional y operación controlada posterior, UI formal de rectificación/habilitación auditada, móvil v2 sin recomputar UNVERIFIED. No ampliar alcance a piloto, no tocar producción ni proveedores viejos.
- QA local C84: PostgreSQL 15.20 aislado loopback, 58 migraciones, académica+períodos 82/82; tras endurecimiento final, selección T015 4/4 (incluye revocación concurrente de flag escolar observada con pg_stat_activity, request espera lock y devuelve 403 sin cambio). Primer instrumento de esa última prueba consultaba las estadísticas en la transacción que retenía el lock y no observó la espera; dejó una petición pendiente en cleanup. Se corrigió la observación por conexión independiente, drenado en finally y timeout explícito 15s (consistente con escrituras de evaluaciones), sin reducir seguridad ni omitir aserciones. 851/851 unitarias en 48 suites; rectificaciones de fichas ficticias exclusivamente. TS/lint y guardia/diff verificadas antes de CI.

### QA definitivo ciclo 84
- [CI #231](https://github.com/teka369/R.E.C-plus/actions/runs/53281959587) exacta PR26 bbdedbda37f74e24c8bbceae1221780c7a40191d tree 57a4ac44217f063011350df36b2efb70cf56202d. 8/8 primera, 851 unit/48, 375 integración/18, Redis2,Nest4,PW161/161 (9,6m), 1.393 REC +28 Node=1.421, 58 migraciones, 4 ahead/0 behind. T015 sigue abierta.

## Ciclo 85 · corte normal y T-015 (Máxima) · fase 5: interfaz histórica de Secretaría
- Corte PR26 normal autorizado: main 29715b4068bab01b17f7f276d5663a38482b65fc, árbol exacto 57a4ac44217f063011350df36b2efb70cf56202d, padres ca8ed5d7a96fbabfd00a1d41ad14c9f7351601fb + bbdedbda37f74e24c8bbceae1221780c7a40191d. Antes de corte: PR única, 4 ahead/0 behind, protección 6, checks exactos 8/8, GitHub deployments0, ci.yml única workflow. No producción ni proveedores anteriores; VPS propio futuro.
- Nueva vista separada `/secretaria/academico/historial` desde «Grupos y estructura» → Historial de calificaciones. No reutiliza el editor activo. Catálogos paginados de grupos y períodos del tenant, selección explícita cerrada; endpoint histórico exacto verifica autorización, UI exige readOnly + RETAINED_GROUP, IDs exactos y CLOSED, regla válida o UNVERIFIED, no duplica alumnos/materias/registros. FROZEN muestra modo/escala/mínimo, promedios canónicos y definitivas; UNVERIFIED muestra sólo valores registrados, sin cálculo, rectificación ni exportación. Alcance matrícula retenida y casos excluidos documentados.
- Capability de lectura **sólo Secretaría**, en el mismo RepeatableRead: FROZEN + allowClosedPeriodEdits/allowFinalOverride efectivos, estado AVAILABLE/SCHOOL_DISABLED/UNVERIFIED y maxGrade acotado, elegibilidad por registro con definitiva existente finita, oferta comprobada y creado hasta fechaCierre. Docente no recibe esos campos. Ausente/false/UNVERIFIED deshabilita, UI no confiere permiso ni incluye switch de habilitación. El POST C84 sigue revalidando locks, permisos, escala, actor y contexto. No habilitar escuela real ni sustituir su decisión.
- Flujo de formulario: solo registro elegible, muestra contexto y definitiva anterior, motivo y referencia de autorización opaca, valida número dentro de escala (0 válido), paso explícito «Revisar» y «Confirmar» sin autosave. Verifica misma revisión de sesión y consulta fresca exacta antes de enviar, compara contexto/identidad/versión/valor/capability y aborta si cambia; no reintenta automáticamente ni aun por 401, no permite doble envío, selección deshabilitada durante operación. 201 exacta + ID auditoría, recarga historial; no afirmar éxito si respuesta incierta, limpia la vista y solicita nueva consulta. No muestra observaciones privadas ni correos. Ningún cambio al editor activo, al mecanismo de autorización o a datos ajenos.
- Pruebas: en PostgreSQL local las 4 pruebas T015 ampliadas verifican permiso de lectura deshabilitado/activado/UNVERIFIED, escala congelada y elegibilidad por fila (sin nota, tardío, sin registro, ajeno) y docente sin metadata; conserva negativos, rollback y revocación C84. Modelo UI prueban contexto y versión, 0, validación y no elegibles. Playwright proyecto Secretaría (nuevo spec) prueba entrada desde estructura, 320px, ausencia de acción por defecto o UNVERIFIED, dos pasos, payload exacto, nueva lectura antes/después de POST y salida auditada, versión obsoleta no envía, 403 no reintenta ni deja datos obsoletos. No migraciones nuevas.
- Acta T015 actualizada: interfaz implementada, permisos institucionales no habilitados por defecto y habilitación/revocación escolar auditada con aprobación documentada aún pendiente de establecer. Conciliación de snapshots sin evidencia no se inventa ni backfill. Cliente móvil v2 queda pendiente, no tocar borradores #1/#2 existentes sin coordinación. T015 no se marca cerrada, no piloto real.

- QA corte C85: [CI main #232](https://github.com/teka369/R.E.C-plus/actions/runs/53287815600) exacta 29715b4068bab01b17f7f276d5663a38482b65fc, primera 8/8, 851 unit/48,375 int/18,Redis2,Nest4,PW161/161 (7,8m),1.393 REC +28 Node=1.421,58 migraciones. PR26 cerrada merged, nueva rama work/rec-final-2027-c86-89 desde main exacta verificada. QA local fase5: PG15.20 loopback 58 migraciones, 82/82 académica+períodos incl. T015 4/4, 851 unit/48, modelo Playwright 1/1, TS/lint backend y frontend archivos modificados, build Next completo (Node24 local, CI usa versión repo), guardia secretos/diff. Browser real pendiente CI candidato.
