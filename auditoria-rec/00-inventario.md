# 00 · Alcance e inventario reproducible
**Sincronización final · 01-01-2027.** [Main dcef21e8](https://github.com/teka369/R.E.C-plus/commit/dcef21e8e88633c79f6172169d922c80a7bf37fd) ya incluye la [PR 20](https://github.com/teka369/R.E.C-plus/pull/20). **T-064 y T-065 verificadas y cerradas en código.** La [PR 21 de Dot](https://github.com/teka369/R.E.C-plus/pull/21), borrador 679fd2f3 al cotejo, ya cubre lecturas de temarios y observaciones. El ciclo 72 propuesto coincide con T-016, todavía pendiente en esa punta. Móvil continúa en 1903bdbf. Quedan 59 tareas, incluidas las reservadas a Dot. Por indicación posterior del dueño, Dot debe sumar las 59 tareas a los ciclos existentes. Consultar [la guía de ejecución](README.md). La entrega no autoriza por sí sola merges ni despliegues.

Corte inicial 1 de enero de 2027, hora de Colombia. Referencias comunes a los ocho documentos y anexos.
 
|Clave|Fuente inmutable|Alcance|
|---|---|---|
|B y W|[main d4e175330e5fce8c95f2dcc50f3491acd749e9cf](https://github.com/teka369/R.E.C-plus/tree/d4e175330e5fce8c95f2dcc50f3491acd749e9cf)|r.e.c-backend y r.e.c-frontend. La raíz se cita sin prefijo. 788 archivos versionados.|
|C|[candidato d1d66847](https://github.com/teka369/R.E.C-plus/tree/d1d66847569b49b953cd5227202431cfb67ad85d) · [#17](https://github.com/teka369/R.E.C-plus/pull/17)|36 rutas distintas respecto de la base. Integra [#18](https://github.com/teka369/R.E.C-plus/pull/18) 28bcfd80. C/W y C/B usan los mismos prefijos.|
|M|[móvil 1903bdbf](https://github.com/teka369/recedu-mobile/tree/1903bdbfa902d20ee9a052c72a713114212e2686)|110 archivos en repositorio privado. Solo rama main al inicio, cero PR abiertas.|
 
## Cartografía [VERIFICADO]
Conteos sobre Git y decoradores, sin recorrer node_modules. Los CSV de evidencia abren con UTF-8 y coma. Cada fila de rutas y modelos se refiere al corte inicial. El anexo del candidato permite identificar diferencias. Un permiso declarado no demuestra autorización efectiva por objeto.
 
|Capa|Recuento|Anexo en evidencia/|
|---|---|---|
|Árbol y cambios|898 rutas en ambos main|arbol.csv · candidato.csv|
|NestJS|166 operaciones HTTP en 13 controladores y 4 suscripciones|http.csv · socket.csv|
|Next y Expo|45 entradas cliente, 24 servidor, 3 handlers y 22 pantallas móviles más layouts|rutas.csv · interfaz.csv (solo ocurrencias en el archivo, nunca una prueba de ausencia)|
|PostgreSQL|41 modelos, 56 migraciones, 7 modelos con institutionId explícito|modelos.csv · migraciones.csv|
|Manifiestos|134 declaraciones y 54 scripts npm/pnpm|dependencias.csv · scripts.csv|
 
## Módulos funcionales y técnicos
1. Venta y web pública
2. Alta y administración institucional
3. Sesión y credenciales
4. Usuarios, perfiles e importación
5. Catálogo, matrícula y promoción
6. Evaluación y cierre
7. Reportes e histórico
8. Recuperación y plazos
9. Mensajes, chat y notificaciones
10. Asistencia y horarios
11. Materiales, archivos y temarios
12. Seguimiento, ligas y feedback
13. Paneles, navegación y ayuda
14. App Expo y publicación
15. Datos, restauración y retención
16. Servicios, CI y operación

## Entornos y contradicciones

- [VERIFICADO] El contexto de 31-dic se detenía en c42. En GitHub, 01-ene, lista de ramas, PR y fin de docs/ui-redesign/RELEASE-READINESS-2027.md de main, #17 y #18 muestran c57, c61 y trabajo de reportes ya incorporado al candidato. [CI base](https://github.com/teka369/R.E.C-plus/actions/runs/53106240841) y [CI combinada](https://github.com/teka369/R.E.C-plus/actions/runs/53129234724) con ocho trabajos exitosos cada una. Consultas a las PR incluyen borradores. Dot tiene prelación sobre implementación e integración. La cuenta que firma no acredita actividad local.
- [VERIFICADO] package.json:5-9 y pnpm-workspace.yaml:1-3 fijan Node ≥26 y pnpm 12.25.1. B/docker-compose.yml:9-44 es local, un PostgreSQL 16 y Redis 7 con volúmenes. CI usa PostgreSQL 15 (.github/workflows/ci.yml:183-197,271-285). No prueba la topología de producción.
- [VERIFICADO] Solo metadatos de control, 01-ene. Render list_services/get_service devolvieron rec-backend ligado a fix/audit-2026-11-11-critical, Virginia, plan Free, sin ruta de salud configurada. list_deploys devolvió dos update_failed de ef89eb25 el 11-nov-2026. list_postgres_instances no devolvió instancias. Neon list_projects con búsqueda rec devolvió rec-plus, PostgreSQL 18, us-east-2. En los 11 nombres de list_projects del equipo Vercel visible ninguno identifica Rec. No se consultó ninguna tabla ni valor de entorno. [NO VERIFICADO] Vínculo de estos recursos con los dominios, VPS, procesos, clientes y cobro efectivo. Exigir mapa de dominios, versión y almacenamiento al operador.
- [VERIFICADO] M/package.json:1-46 y M/app.json:1-40 describen Expo Router, SDK 54, React Native 0.81.5, Zustand y SecureStore. Guardar token push en servidor y recibir eventos Socket.IO no acreditan entrega FCM en Android. M no incluye eas.json en el árbol. Ver el contraste funcional en 01.
- [VERIFICADO] Flujo esperado por archivos: W/app → W/lib y W/app/api → B/src/*controller.ts → servicios → B/prisma/schema.prisma. Tiempo real a través de B/src/gateway y B/src/recovery. Adjuntos y copias por scripts de raíz. Next y Nest son aplicaciones distintas. Servicios de correo, alerta y push dependen del entorno. Las cinco plantillas de entorno figuran en arbol.csv. Los archivos *.env reales no se abrieron.

## Revisión integrada y coordinación

[VERIFICADO] **R** significa [main 10133a568f1ffcc0a83394d6c10d42eef08de677](https://github.com/teka369/R.E.C-plus/tree/10133a568f1ffcc0a83394d6c10d42eef08de677), [PR 19](https://github.com/teka369/R.E.C-plus/pull/19) y docs/ui-redesign/RELEASE-READINESS-2027.md:3169-3180 y siguientes. Se integraron los cortes anteriores. R/B y R/W son los mismos subdirectorios en R. La ruta sin prefijo es de raíz. Consulta de GitHub del 01-01-2027. Rama work/rec-final-2027-c66-69 al mismo SHA durante P5, sin PR abiertas en ninguno de los dos repos, incluidos borradores. No se conoce el trabajo aún no enviado por Dot. Revisar la punta al aceptar cada tarea. No reabrir la PR 18 ni rehacer la bandeja.

- Git diff d4e17533 HEAD da 38 rutas en evidencia/delta-integrado.tsv. De C a R se conserva ciclo65.tsv. R contiene 795 rutas y M aporta 110. Reindexar dio **70 páginas Next** (46 cliente y 24 de entrada servidor), tres handlers y 22 pantallas Expo más diez layouts. Árbol integrado en arbol-integrado.csv, interfaz-integrado.csv y rutas-integrado.csv. El reporte docente de R está en /docente/reportes.
- Comparación de los CSV regenerados con la fase 0 mediante cmp. Iguales HTTP, Socket.IO, modelos, migraciones, scripts y dependencias. El diff de manifiestos y lock raíz dio código 0. Las cifras de avisos se atribuyen a la fecha de consulta del registro, no a un nuevo análisis del artefacto distribuido.
- La aplicación visible en laboratorio utiliza identidad verde y crema, con tokens propios en R/W/styles/tokens.css:14-32,220-234. No constaté «slate profundo» como sistema actual. La hoja de ruta de juegos figura como futura en R/W/app/page.tsx:208-234. F-061. No se deduce que un usuario productivo haya visto estas versiones.

## Línea base y reintentos [VERIFICADO]

Comandos, código de salida y segundos de pared por invocación en evidencia/pruebas.csv. LAB identifica el laboratorio privado en auditoria-rec/.lab. Entornos con datos ficticios y variables de prueba, sin reutilizar .env. Tiempos parcialmente concurrentes. No sumar para estimar duración de un despliegue. Resultados del 01-01-2027.

|Componente|Prueba y medida|Interpretación|
|---|---|---|
|Entorno|node -v 26.15.1, pnpm 12.25.1, npm 11.21.3, PostgreSQL 15.20 y Redis local 6.2.14|Versiones del laboratorio. Redis es distinto de CI 7. Next 16.4.6, React web 19.3.1, Nest ^12.6.3 y Prisma ^7.10.1 según dependencias.csv. Expo ~54.0.33, React 19.1.0, RN 0.81.5.|
|Base y C|Instalación base 362 s fallida por timeout, 17 s reintento. C 277 s. Unitarias base 776/780, C 801/802. Integración C detenida al límite de 1.200 s. Nest base agotó el tiempo de preparación.|No extrapolar a R. El paquete de instalación registró aviso de preinstall de Prisma, incluso con salida 0. El engines instalado admite Node ≥24, generación y ejecución funcionaron. Se mantuvo la política de scripts de pnpm.|
|R instalación|pnpm install --frozen-lockfile --offline 3 s, prisma generate 3 s y migraciones de ensayo 10 s|Con caché. Segundo árbol limpio para compilar, instalación 4 s.|
|R Nest|build 43 s, lint 37 s, tsc -p tsconfig.build.json --noEmit 19 s, los tres con salida 0|tsc --noEmit --types node,jest devolvió 2 con 366 diagnósticos en 39 s. Distinto del chequeo de aplicación. B/tsconfig.json:19-23 conserva strict false y strictNullChecks true. F-030.|
|R web|build 74 s, lint 31 s, tsc --noEmit 38 s, salida 0|R/W/tsconfig.json:7 tiene strict true. 87 ficheros JS en .next/static, 3.410.931 bytes sin comprimir en todo el árbol. No equivale a descarga inicial. W/app/error.tsx y not-found.tsx existen también bajo (dashboard).|
|R pruebas directas|813 unitarias en 47 suites, 31 s. 356 de integración en 18 suites, 448 s. Nest E2E 4/4 en 10 s y Redis 2/2 en 4 s|La cifra inicial de 109 no describe este corte. Pruebas e inventario de rutas aportan evidencia distinta. No sumar de nuevo las cuatro de Nest incluidas en el script global.|
|R navegador|bash scripts/run-disposable-e2e.sh, 1.056 s y salida 1. Playwright 148/152 en 16,9 min|Fallan cuatro estudiantes en reports.spec.ts. El artefacto de los cuatro muestra el ingreso. Nuevo ensayo con next start, datos nuevos y archivo completo 14/14, incluyendo 3 preparaciones, 48 s. F-062 permanece abierto.|
|M|npm ci --ignore-scripts --no-fund --no-audit 341 s. tsc 97 s y lint 51 s con 6 advertencias. expo export --platform android 749 s, salida 0|Primer tsc descartado por carpeta auxiliar de historial en el árbol temporal. Se aisló para repetir. Sin script test en M/package.json:6-12. Exportación JS no produce AAB ni valida Android real.|
|Dependencias|pnpm audit 29 alertas, 12 altas. --prod 23, 10 altas. npm audit de M 54 componentes con avisos, 3 críticos y 22 altos. Outdated Rec 39 y móvil 38 filas.|Avisos y versiones en evidencia/avisos.csv y versiones.csv. No sumar conjuntos anidados ni confundir avisos de compilación con fallas explotables. licencias.csv tiene 1.364 registros Rec y 920 móviles, once sin declaración identificada.|
|Control de secretos|node scripts/check-tracked-secrets.mjs, salida 0. Revisión histórica de Git ampliada de 404 a 410 en R y 411 al incluir el borrador. Recuento final de 3.568 objetos de texto en el barrido conjunto, 78 binarios y once de entorno excluidos. 32 candidatos crudos.|Rastreo por nombres de archivo, objeto y línea en rastreo.txt. Falsos positivos posibles en fixtures y plantillas. Para M se consultaron también cuatro revisiones con 295 archivos históricos auxiliares. No se certifica historia borrada, archivos huérfanos, LFS ni estado de revocaciones.|

**CI consultada, no disparada.** [Ejecución exacta 53157049499](https://github.com/teka369/R.E.C-plus/actions/runs/53157049499) ocho trabajos exitosos. [Unitarias](https://github.com/teka369/R.E.C-plus/actions/runs/53157049499/job/164609146531) 813, [integración y Redis](https://github.com/teka369/R.E.C-plus/actions/runs/53157049499/job/164609483202) 357 y 2, [E2E](https://github.com/teka369/R.E.C-plus/actions/runs/53157049499/job/164609146455) 4 Nest y 152 Playwright. Consulta 01-01-2027. Diferencia de un caso de integración con el laboratorio sin atribución causal. Verificar identificación de la prueba y configuración al repetir, sin restar una falla inventada.

## Casos independientes y lectura de los anexos

**F-015, reproducible en tres instancias.** En cada instancia vacía aplicar las 56 migraciones con el guard local de E2E. Crear una institución sintética, secretaría, un alumno, grupo, asignatura, periodo ACTIVE, matrícula y oferta. En un registro académico crear cinco evaluaciones de corte 1. COGNITIVE 5, PROCEDURAL 1, ATTITUDINAL 3, SELF_EVAL 3 y CO_EVAL 3. Marcar el periodo CLOSED con fecha de cierre y sin otro activo. El cambio a CLOSED fue parte de la preparación sintética, no el flujo de UI. Usar AcademicService.updateGradingPolicy en COMPETENCY y PerformanceService.getStudentAcademic con versión 2, alternando los pesos en el orden dado. Repetir con notaFinal y finalOverride en 4. Comparar difalfa, difbeta y difgamma. cmp dio igualdad byte por byte. En diferencial.txt las columnas son estado, pesos, definitiva persistida, promedio de materia y promedio general. La primera ponderación da 3 y la segunda 4. Las notas no se modifican entre consultas. La prueba demuestra variación de lectura, no pérdida de notas o que algún colegio la haya sufrido.

**F y N.** evidencia/planes.txt contiene ensayo inicial de una consulta equivalente y datos de catálogo. Sin políticas RLS detectadas en el ensayo y 90 columnas temporales sin huso, lo que por sí mismo no implica fecha incorrecta. evidencia/consultas.txt recoge once SELECT emitidos realmente por Prisma para la lectura de la tercera instancia. Se repitieron con sus parámetros sintéticos mediante EXPLAIN (ANALYZE, BUFFERS) en transacciones de lectura, sin errores. Una ficha con una materia no basta para inferir N+1 o decidir un índice. Probar la misma operación con 1, 10 y 40 materias y contrastar cardinalidad, filtros y planes antes de migrar. evidencia/restauracion.txt documenta una restauración del volcado lógico con pg_dump y pg_restore en una segunda base local vacía. 42 tablas, 85 filas, cinco notas, 56 registros de migración y comparación de huellas por tabla. Dos segundos en el mismo servidor de ensayo. Nunca usar este tiempo como RTO contratado.

**B y C.** interfaz-local.csv registra 30 escenarios en C. interfaz-c65.csv incluye 8 rutas × 2 temas × 3 anchos. roles-c65.csv cubre 19 rutas × 2 × 3 con tres sesiones sintéticas y peticiones de lectura en un laboratorio separado. Chromium, 390/768/1366 × 844, movimiento reducido, medición de scrollWidth, navegación Tab y presencia de controles. El campo primer_tab registra el elemento tras una pulsación por escenario en una secuencia, no el orden completo. 162 estados con respuesta 200 sin excedente horizontal del documento. No descarta recortes internos ni demuestra que cada carga de datos terminó. Contraste calculado sobre RGB opaco, omitiendo gradientes, capas translúcidas e imágenes. El saludo de login sí se reconfirmó con tokens. Se conservaron las capturas públicas inicio-claro.png, login-claro.png y login-oscuro.png. Superadministración aparece en R/W/e2e/super-admin-lifecycle.spec.ts:7-31 con viewport 390, no forma parte de las 19 rutas del sondeo propio.

**Recorridos acotados.** En inicio-claro.png el acceso de docente/estudiante y el de secretaría están a una acción cada uno. Desde la pantalla de recuperaciones de secretaría hay un enlace directo a pendientes en R/W/app/(dashboard)/secretaria/recuperaciones/page.tsx:132. El recorrido de prueba de un docente desde gestión académica incluye clics en alumno, detalle de legado, materia, nueva evaluación y guardar (cinco acciones de ese guion, además de campos, R/W/e2e/grade-entry.spec.ts:14-45). En el caso de error de estudiante el botón Reintentar periodo aparece en la misma vista, R/W/e2e/recovery-history.spec.ts:238-255. No se presentan como medianas de uso real. Falta evaluar tareas completas con familias y los cuatro roles.

## Qué sostienen los controles

- R/B/src/main.ts:69,87-122 configura logger, helmet, lista de orígenes, pipes y Swagger condicionado. R/B/src/common/pipes/request-pipes.ts:9-10 filtra y rechaza campos no previstos. En W/proxy.ts:29-52 hay CSP, HSTS y Referrer-Policy. Confirmar respuesta efectiva en entorno de ensayo equivalente. F-058.
- R/B/src/app.module.ts:136-141 registra limitador y límite institucional. El guard global se adelanta al de ruta, resuelve actor por sí mismo en R/B/src/common/guards/tenant-boundary.guard.ts:72-90,121-158 y deja que continúe una petición sin actor. La autenticación y los filtros del servicio siguen siendo relevantes. La denominación del guard no basta para dar por separado cada objeto. R/B/src/gateway/app.gateway.ts:75-110 y recovery.gateway.ts en recovery:99-119 para eventos. F-033 y F-047.
- R/B/src/auth/auth.service.ts:137-160,462-486,586-597 y R/B/src/mail/mail.service.ts:51-62 separan URL de restablecimiento y credencial, y tienen flujos de familia de sesión. R/B/src/auth/login-attempts.service.ts:19-35 usa contador con vigencia. La suite de Redis y R/W/e2e/session-renewal.spec.ts:19-32 aportan comprobación parcial. No equiparar la política local con la activa en producción.
- R/B/src/schedule/schedule.service.ts:199-257 consulta grupos, entradas y eventos con orden. M/src/api/schedule.ts:3-32 expone tipos y consumo. R/B/src/materials/materials.service.ts:716-760 filtra y pagina. M/src/store/authStore.ts:1-33 usa SecureStore. Una caché de sesión no acredita operación académica completa sin conexión.
- Para crecer, medir primero la lectura agregada de secretaría (R/W/app/(dashboard)/secretaria/page.tsx:35-61), exportaciones y lecturas de cierre. Escenario de sensibilidad [INFERIDO] con 1 y 5 colegios × 500 alumnos × 10 % simultáneos equivale a 50 y 250 alumnos, más personal. No equivale a tráfico observado. Si se supera el presupuesto medido de consultas, conexiones o memoria, aislar el componente limitante. Antes de replicar sockets, validar adaptador, afinidad cuando proceda y revocación en todas las réplicas. Referencias en 03, T-046. No se ejecutó carga remota.


## Cambio observado durante el cierre de P6

**[VERIFICADO]** El 01-01-2027, el último cotejo de GitHub identificó la [PR 20 en borrador](https://github.com/teka369/R.E.C-plus/pull/20) desde work/rec-final-2027-c66-69, [cf8b3843c991f44b45204b8d233546ce1ba6da8f](https://github.com/teka369/R.E.C-plus/commit/cf8b3843c991f44b45204b8d233546ce1ba6da8f). main continuaba en R. El resultado previo de cero PR en P5 queda fechado y sustituido para coordinación por esta consulta. [CI 53162337688](https://github.com/teka369/R.E.C-plus/actions/runs/53162337688) devolvió 8/8 trabajos exitosos. La descripción de Dot informa 821 unitarias, 358 de integración, 2 Redis, 4 Nest y 152 Playwright. Es un corte distinto de la línea base. No sumarlo a ella.

- El diff R → borrador comprende 8 archivos, en evidencia/delta-dot.tsv. Leí el final de la bitácora, el selector de recuperación, la configuración, la bandeja y la regresión de integración. El borrador cambia el criterio del periodo, no la paginación de la app, ni la política de pesos al cierre. No hay duplicación con T-015 o T-018.
- **F-064.** Se importó el helper de R compilado y se compiló en memoria la función activeRecoveryWindow del blob de la PR, usando la misma implementación de uniqueActivePeriod. El diff del archivo común de ese último helper era vacío. Se ejecutaron ambos contra Prisma con una nueva base de prueba y las migraciones del proyecto. Se dejó cada colegio primero con cero periodos, después con uno y luego dos ACTIVE con códigos distintos. Los seis resultados están en evidencia/periodos-dot.txt. Es una prueba de servicio. La comprobación HTTP adicional figura en la PR, archivo test/integration/recovery-workflow.integration-spec.ts:216-343.
- **F-065.** docs/ui-redesign/RELEASE-READINESS-2027.md:3195 en esa punta propone c67 para creación de material y temario. El código en R/B/src/materials/materials.service.ts:525-576 diferencia el alta del enlace e ignora el error de enlace. En :871-895 el temario usa bloqueo y otra ordenación. El diff de c66 aún no toca ese archivo. T-038 aborda eliminación y requiere coordinación porque comparte archivo.
- **F-063.** Se ejecutaron cuatro sesiones de prueba de secretaría con el mismo conjunto de datos. Secuencia de control del endpoint de actividad 200 real → 502 simulado → 502 simulado → 200 real. El navegador interceptó solo el feed local, nunca se alteró un servicio compartido. Las tres respuestas de usuarios siguieron en 200 cada vez. El censo numérico desapareció en las dos intermedias y volvió en el control final. Evidencia en panel.txt. No equivale a un fallo del censo de matrícula en base de datos.

Los 76 registros en evidencia/pruebas.csv incluyen intentos de arnés, respuestas de los gestores y duplicaciones intencionales. El ensayo pg_dump/pg_restore se cronometró aparte. Las referencias PR20/ de relectura.csv apuntan al borrador, las demás rutas de Rec a R. Para replicar un hallazgo anterior hay que usar primero la revisión de su cita y comparar el archivo en R antes de editar.


## Conciliación posterior al corte de P6 · 01-01-2027

**Sincronización final · 01-01-2027.** [Main dcef21e8](https://github.com/teka369/R.E.C-plus/commit/dcef21e8e88633c79f6172169d922c80a7bf37fd) ya incluye la [PR 20](https://github.com/teka369/R.E.C-plus/pull/20). **T-064 y T-065 verificadas y cerradas en código.** La [PR 21 de Dot](https://github.com/teka369/R.E.C-plus/pull/21), borrador 679fd2f3 al cotejo, ya cubre lecturas de temarios y observaciones. El ciclo 72 propuesto coincide con T-016, todavía pendiente en esa punta. Móvil continúa en 1903bdbf. Quedan 59 tareas, incluidas las reservadas a Dot. Por indicación posterior del dueño, Dot debe sumar las 59 tareas a los ciclos existentes. Consultar [la guía de ejecución](README.md). La entrega no autoriza por sí sola merges ni despliegues.

La línea base completa de este expediente es R (10133a56). Se conservan sus mediciones y sus referencias de línea. Esta actualización sustituye solo los estados de avance y ensayos expresamente indicados, sin simular una nueva auditoría completa. No se accedió a producción.

|Evidencia comprobada|Consecuencia|
|---|---|
|GitHub, [PR 20](https://github.com/teka369/R.E.C-plus/pull/20) fusionada, head 4e886ca9. git merge-base --is-ancestor cf8b3843 dcef21e8 devolvió 0. [CI de main](https://github.com/teka369/R.E.C-plus/actions/runs/53186521686) 8/8 trabajos exitosos. Diff desde R de 15 archivos en evidencia/cierre-main.tsv.|Los ciclos 66 a 69 están en main. Ningún dato de despliegue inferido.|
|Main, B/src/common/recovery-window.ts:9-23, selector sin diferencia respecto de cf8b3843. B/test/integration/recovery-workflow.integration-spec.ts:216-343, rechazo de dos activos. Prueba dirigida en base desechable.|T-064 cerrada. El resultado registrado en evidencia/periodos-dot.txt bajo la etiqueta main corresponde a la versión anterior R.|
|Main, B/src/materials/materials.service.ts:525-595,905-933. B/test/integration/materials.integration-spec.ts:196-378. Transacción, control de asignación, periodo único y enlace. Ensayo local incluye retirada concurrente y fallo de vínculo.|T-065 cerrada. La baja física T-038 sigue aparte, fs.unlink en :700 dentro de deleteStudyMaterial. Comprobar interferencias con PR 21 antes de intervenir.|
|Se compiló main en un árbol aislado, se repitió F-015 con las mismas cinco notas y se comparó la salida con evidencia/diferencial.txt mediante cmp, salida 0. La definitiva explícita permanece y el cálculo vuelve a variar 3 → 4 → 3. El diff de la PR 21 no incluye el servicio de rendimiento.|T-015 permanece Máxima. El cierre del selector de recuperación no corrige las ponderaciones históricas.|
|GitHub, [CI del borrador 679fd2f3](https://github.com/teka369/R.E.C-plus/actions/runs/53198206813) completada con éxito. Diff de 9 archivos en evidencia/cierre-dot.tsv. Bitácora de esa rama docs/ui-redesign/RELEASE-READINESS-2027.md:3230-3245 y B/src/communication/communication.service.ts:198-277,370-414.|Dot cubre lectura de temarios y observaciones en c70–71. T-016 es la escritura de observaciones. El último renglón de la bitácora la propone para c72. Mantenerla pendiente y reservada, sin implementar en paralelo. T-047 se beneficia de la cobertura nueva, sin cerrarla globalmente.|
|Pruebas de cierre en evidencia/confirmacion-c69.txt, PostgreSQL sintético y 56 migraciones. El filtrado ejecutó cinco casos de dos suites y dejó sin seleccionar 59. El error sintético de persistencia esperado forma parte del ensayo.|Los cinco casos seleccionados pasaron. No se sustituye el 148/152 local de R por este resultado. No se volvió a ejecutar toda la suite ni el móvil para los ciclos posteriores.|

La referencia candidata C y todas las menciones anteriores de PR 20 abierta se conservan únicamente como historia del proceso.
