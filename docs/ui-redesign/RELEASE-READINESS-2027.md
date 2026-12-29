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
