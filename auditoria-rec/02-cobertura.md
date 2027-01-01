# 02 · Cobertura al cierre de P6

A Producto · B UI · C Accesibilidad · D Next · E API · F Datos · G Seguridad · H Privacidad · I Operación · J Calidad · K Móvil · L Dominio · M Soporte · N Escala

202/224 revisados · 22 pendientes. R indica revisión acotada con número de la última pasada que aportó evidencia, no conformidad ni prueba total. P es pendiente, incluso si hay un indicio. Se evita N/A para no ocultar cruces indirectos. Un flujo visual sin dispositivo o sin teclado comprobado no se considera AA certificado.

|Módulo|A|B|C|D|E|F|G|H|I|J|K|L|M|N|Hallazgos|
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|1 Venta y web pública|R1|R1|R5|R5|R6|R6|R3|R3|R3|R4|P|R4|R1|R5|F-001, F-002, F-004, F-048, F-050, F-058, F-059|
|2 Alta y administración institucional|R4|R6|R6|R5|R1|R2|R2|R3|R4|R5|P|R1|R3|P|F-003, F-041|
|3 Sesión y credenciales|R4|R5|R5|R5|R1|R2|R1|R2|R3|R3|R3|R4|R3|R6|F-013, F-023, F-057, F-060|
|4 Usuarios, perfiles e importación|R4|R5|R5|R1|R2|R2|R1|R3|P|R5|R4|R2|R3|P|F-005, F-042|
|5 Catálogo, matrícula y promoción|R4|R5|R5|R5|R2|R2|R2|R3|P|R3|R6|R1|R5|P||
|6 Evaluación y cierre|R4|R5|R5|R5|R2|R2|R2|R3|P|R3|R6|R1|R4|R5|F-006, F-015|
|7 Reportes e histórico|R4|R1|R6|R5|R2|R2|R5|R3|P|R3|R2|R1|R4|R5|F-007, F-014|
|8 Recuperación y plazos|R4|R5|R5|R1|R3|R2|R3|R3|P|R3|R2|R1|R4|R6|F-011, F-018, F-049, F-056, F-064|
|9 Mensajes, chat y notificaciones|R4|R5|R5|R5|R3|R2|R3|R3|R6|R3|R4|R1|R3|R2|F-012, F-017, F-033, F-039, F-051|
|10 Asistencia y horarios|R4|R5|R5|R1|R2|R2|R5|R4|P|R3|R5|R4|R6|R6||
|11 Materiales, archivos y temarios|R4|R5|R5|R1|R3|R2|R3|R3|P|R3|R2|R4|R3|R6|F-019, F-038, F-065|
|12 Seguimiento, ligas y feedback|R4|R5|R5|R5|R2|R2|R5|R3|P|R5|R2|R1|R4|P|F-008, F-016, F-061|
|13 Paneles, navegación y ayuda|R4|R5|R5|R1|R6|R2|R3|R1|P|R5|R2|R2|R5|R6|F-009, F-010, F-020, F-063|
|14 App Expo y publicación|R3|R4|P|R6|R2|R6|R3|R4|R3|R3|R5|R2|R3|P|F-022, F-024, F-029, F-044, F-052, F-053, F-054, F-055|
|15 Datos, restauración y retención|R4|P|P|P|R2|R2|R3|R3|R6|R3|R6|R5|R3|R2|F-021, F-025, F-027, F-031, F-032, F-037|
|16 Servicios, CI y operación|R1|P|P|R5|R3|R3|R3|R4|R3|R3|R6|R6|R4|R3|F-026, F-028, F-030, F-034, F-035, F-036, F-040, F-043, F-045, F-046, F-047, F-062|

Las observaciones por eje y límites de muestreo están en PASADAS y LIMITACIONES. Alcance de estructura y decoradores en evidencia/http.csv, modelos.csv y rutas.csv.

## Alcance de la revisión

Una celda R indica un recorrido o una comprobación identificable de esa intersección. No afirma que todos los puntos de la dimensión estén resueltos. Los pendientes son explícitos y los cruces mixtos conservan su número de pasada más reciente. No se empleó N/A. La revisión del nuevo borrador de Dot actualizó los módulos 8 y 11 dentro de P6.

|Módulos|Qué respalda la revisión|Cruces que permanecen pendientes y cómo cerrarlos|
|---|---|---|
|1 Venta|Identificación de rutas y ausencia de un contrato API/modelo para facturación en los inventarios. Páginas de contacto, condiciones y metadatos, medidas visuales y tamaños de artefactos.|K. Verificar entrada desde enlaces de tienda y móvil al canal comercial y privacidad.|
|2 Alta|Prueba de ciclo de vida en super-admin-lifecycle.spec.ts:7-61, viewport 390, diálogo y Escape. Contrato de alta e Institution, F-003 y F-041.|K, N. Confirmar soporte o exclusión formal en móvil y tiempo para alta de un colegio del tamaño objetivo.|
|3 Sesión|Guarda y renovación, contador Redis, pruebas de acceso, proxies, teléfono y contraste. La revisión N cubre el límite y la dependencia Redis, sin carga en vivo.|Sin cruce P. No certifica el funcionamiento de Redis, MFA ni renovación en producción.|
|4 Usuarios|Contrato de lote, roles, validación y recorrido de registro masivo. F-005, F-042.|I, N. Ensayar lote interrumpido en réplica de staging y medir tamaño, memoria y tiempos.|
|5 Catálogo|Roles, modelos, promoción y lectura móvil de grupos y horarios en M/src/api/schedule.ts. Dashboard y catálogo en roles-c65.csv.|I, N. Medir importación y promoción masivas y recuperación ante interrupción.|
|6 Evaluación|Servicio real en tres PG, políticas y comparación con clientes web y móvil. Cálculo y consulta contra ficha sintética. F-006 y F-015.|I. Verificar runbook de cierre, reversión y responsable de turno en entorno equivalente.|
|7 Reportes|Boletín de estudiante y reportes docentes, archivos descargables, muestra de accesibilidad y CI, F-007, F-014 y F-062.|I. Verificar tratamiento del archivo descargado, disponibilidad al cierre y custodia en el colegio.|
|8 Recuperaciones|Tiempo, estados, paginación y consulta de conteo por grupo e institución. Comparación con #20 y su helper. F-011, F-018, F-056 y F-064.|I. Confirmar commit efectivo, scheduler si aplica y comportamiento de entorno tras reinicio.|
|9 Comunicaciones|Bandejas, persistencia, contratos de salas y autenticación, cierre preventivo y reintentos. F-012, F-016, F-017, F-033, F-039, F-044 y F-051.|Sin cruce P. Pendientes concretos en las tareas, incluida entrega real y bloqueo, sin certificación de moderación.|
|10 Horarios|Vistas por rol, pruebas de asistencia, WeeklyScheduleEntry y consultas por grupo y fecha. Mide estructura, sin validar un pase de lista universal.|I. Recuperar programación, avisos y zonas horarias ante cambio de instancia.|
|11 Materiales|Paginación, almacenamiento, flujos de alta y baja. F-019, F-038 y F-065. El cierre de c67 se acreditó después en main dcef21e8. No cambia el alcance de la matriz.|I. Ensayar una restauración coherente de archivos y base en hosts separados.|
|12 Ligas|Fuente, titulares, límites del producto y vistas por rol. F-008, F-016 y F-061.|I, N. Revisar tarea de mantenimiento o reconstrucción en despliegue e impacto de recalcular un periodo con matrícula completa.|
|13 Paneles|Estados de la guía y navegación. En P6 se contrastaron siete llamadas del tablero de secretaría y el efecto de aislar una falla en el navegador, F-063.|I. Repetir observación de degradación con señales de monitoreo y soporte en staging.|
|14 Expo|Integraciones con contratos de Next y API, SecureStore, compatibilidad de SDK, listas, push, pantallas y tienda. Se examinaron las diferencias de almacenamiento y sesión del cliente web y nativo.|C, N. TalkBack, tamaño interactivo, arranque frío, memoria, red lenta y reconexión en teléfono de gama baja.|
|15 Datos|Modelo, RLS y planes locales, políticas de conservación, token local e inventario de datos. Una restauración lógica de laboratorio no sustituye el ensayo integral.|B, C, D. Revisar la experiencia de solicitud de derechos, su accesibilidad y el estado web posterior a rectificación y baja.|
|16 Servicios|CI, procesos, compilaciones, riesgos de dependencias y soporte. El alcance K incluye las pruebas de distribución. L incluye la prueba de cierre y exportación como comprobación de servicio.|B, C. Validar pantallas de estado, mantenimiento e indisponibilidad con teclado y lector. No se presupone página de estado pública.|


**Sincronización final · 01-01-2027.** [Main dcef21e8](https://github.com/teka369/R.E.C-plus/commit/dcef21e8e88633c79f6172169d922c80a7bf37fd) ya incluye la [PR 20](https://github.com/teka369/R.E.C-plus/pull/20). **T-064 y T-065 verificadas y cerradas en código.** La [PR 21 de Dot](https://github.com/teka369/R.E.C-plus/pull/21), borrador 679fd2f3 al cotejo, ya cubre lecturas de temarios y observaciones. El ciclo 72 propuesto coincide con T-016, todavía pendiente en esa punta. Móvil continúa en 1903bdbf. Quedan 59 tareas, incluidas las reservadas a Dot. Por indicación posterior del dueño, Dot debe sumar las 59 tareas a los ciclos existentes. Consultar [la guía de ejecución](README.md). La entrega no autoriza por sí sola merges ni despliegues.
