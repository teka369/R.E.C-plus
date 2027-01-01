# 01 · Hallazgos y refutación

**Sincronización final · 01-01-2027.** [Main dcef21e8](https://github.com/teka369/R.E.C-plus/commit/dcef21e8e88633c79f6172169d922c80a7bf37fd) ya incluye la [PR 20](https://github.com/teka369/R.E.C-plus/pull/20). **T-064 y T-065 verificadas y cerradas en código.** La [PR 21 de Dot](https://github.com/teka369/R.E.C-plus/pull/21), borrador 679fd2f3 al cotejo, ya cubre lecturas de temarios y observaciones. El ciclo 72 propuesto coincide con T-016, todavía pendiente en esa punta. Móvil continúa en 1903bdbf. Quedan 59 tareas, incluidas las reservadas a Dot. Por indicación posterior del dueño, Dot debe sumar las 59 tareas a los ciclos existentes. Consultar [la guía de ejecución](README.md). La entrega no autoriza por sí sola merges ni despliegues.

Fecha común de comandos, URLs y lecturas 2027-01-01 COT. Rutas y revisiones según 00-inventario. «Verificado» en inspecciones indica repetición de la comprobación estática. No significa haber reproducido el daño. «Inferido» identifica la consecuencia por probar. Las carencias de evidencia no demuestran incumplimiento. Las referencias externas en corchetes se resuelven por código en 03.

## F-001 · Falta una ruta pública de privacidad y derechos en el árbol

**[VERIFICADO]** · A/H · Venta y web pública · P1 · Máxima

- **Evidencia**  W/app/Contacto/page.tsx:55-60, evidencia/rutas.csv. rg -i 'privacidad' W/app W/components B/src sin resultado pertinente
- **Escenario**  Una familia no encuentra antes del contacto finalidades, plazos, responsable ni canal de derechos.
- **Refutación**  Hay contacto general. No se descarta una política externa. Validar la URL realmente servida.
- **Estado**  convertido en tarea T-001

## F-002 · Soporte pide nombre completo y no publica plazo

**[VERIFICADO]** · A/M · Venta y web pública · P1 · Media-alta

- **Evidencia**  W/app/Contacto/page.tsx:55-60 y R/W/app/Contacto/page.tsx:140-147
- **Escenario**  Una incidencia simple puede llevar a enviar datos innecesarios sin saber cuándo escalar.
- **Refutación**  La página recomienda secretaría. No distingue datos mínimos según caso.
- **Estado**  convertido en tarea T-002

## F-003 · Alta técnica sin constancia de activación del primer periodo

**[INFERIDO]** · A/L · Alta y administración institucional · P1 · Media-alta

- **Evidencia**  B/src/institutions/institutions.service.ts:290-364, B/src/institutions/institutions.controller.ts:36-45,89 y evidencia/modelos.csv
- **Escenario**  Crear colegio y secretaria puede dejar a un docente sin matrícula u oferta para la primera nota.
- **Refutación**  Hay provisión transaccional. Falta verificar si una lista externa cubre el recorrido completo.
- **Estado**  convertido en tarea T-003

## F-004 · Suscripción y renovación no demostradas

**[INFERIDO]** · A · Venta y web pública · P1 · Media-alta

- **Evidencia**  B/prisma/schema.prisma:201-240, evidencia/modelos.csv y http.csv sin módulo de facturación, W/app/vs/q10/page.tsx:406
- **Escenario**  El segundo contrato podría vencer sin aviso, límite o precio registrado.
- **Refutación**  Cobro externo es viable. Verificar registro comercial sin pedir datos de estudiantes.
- **Estado**  convertido en tarea T-004

## F-005 · La planilla admite claves en texto

**[VERIFICADO]** · G/H · Usuarios, perfiles e importación · P1 · Alta

- **Evidencia**  W/lib/bulk-import.ts:15-23,76-84,145-146, W/app/(dashboard)/secretaria/registro-masivo/page.tsx:118-119, B/src/users/users.service.ts:325-326,737-769
- **Escenario**  Secretaría puede conservar en correo, Excel o respaldo una copia de la contraseña elegida para varios alumnos.
- **Refutación**  La columna es opcional y el exportador de errores la excluye. Ya hay generación temporal para usuarios sin clave, lo que permite retirarla del lote.
- **Estado**  convertido en tarea T-005

## F-006 · Escala y umbral sin equivalencia institucional completa

**[INFERIDO]** · F/L · Evaluación y cierre · P1 · Alta

- **Evidencia**  B/prisma/schema.prisma:225-239, C/W/components/secretaria/GradingPolicyConfig.tsx:45-48, C/B/src/performance/performance.service.ts:1036-1095. [d07]
- **Escenario**  Dos colegios con el mismo mínimo pueden exigir límites distintos para Alto y Superior. El promedio numérico no decide la categoría.
- **Refutación**  SIMPLE y COMPETENCY existen. No se encontró tabla persistida de cuatro rangos históricos. No es necesario reemplazar al SIS del colegio.
- **Estado**  convertido en tarea T-006

## F-007 · El boletín visual y el Excel docente tienen alcances distintos

**[VERIFICADO]** · A/L · Reportes e histórico · P1 · Media-alta

- **Evidencia**  C/W/components/estudiante/CompetencyBulletin.tsx:62-66, C/W/app/(dashboard)/docente/reportes/page.tsx:66-94,161-183, C/W/lib/teacherReportExcel.ts:45-57
- **Escenario**  Una familia o rector puede tomar el informe provisional del periodo activo por el registro escolar oficial.
- **Refutación**  El libro dice uso interno y verifica cambios. La descarga ya existe en #17. No hay exigencia universal de PDF firmado deducible del decreto.
- **Estado**  convertido en tarea T-007

## F-008 · Ligas conservan nombres y promedios en otra tabla

**[VERIFICADO]** · H/L · Seguimiento, ligas y feedback · P1 · Alta

- **Evidencia**  B/prisma/schema.prisma:866-875, B/src/performance/performance.service.ts:725-740,828-867 y C/B/src/performance/performance.service.ts:575-576,806-833
- **Escenario**  Un cambio de identidad, baja o corrección puede dejar un segundo registro nominativo sin finalidad o plazo documentado.
- **Refutación**  El ranking visible es por grupo. La persistencia es comprobable, la exposición a otros alumnos no. Revisar lectores anteriores a cambiar la tabla. La portada R/W/app/page.tsx:208-234 declara los juegos como futuros. El alcance real aquí son las ligas.
- **Estado**  convertido en tarea T-008

## F-009 · El aviso plegado no ofrece apertura con teclado

**[VERIFICADO]** · B/C · Paneles, navegación y ayuda · P1 · Media-alta

- **Evidencia**  W/components/layouts/RecoveryCountdownBanner.tsx:296-324,449-464,471-483
- **Escenario**  Quien navega con Tab no tiene un control nativo para desplegar la cuenta regresiva y seguir el acceso del panel.
- **Refutación**  La versión abierta tiene botón de cierre y persiste posición y expansión en 281-290. El tramo plegado usa div de presentación y eventos de puntero.
- **Estado**  convertido en tarea T-009

## F-010 · La guía inicia con audio habilitado y elige voz por idioma

**[VERIFICADO]** · B/C/H · Paneles, navegación y ayuda · P1 · Media-alta

- **Evidencia**  W/components/estudiante/EstudianteTourProvider.tsx:42-53,88-98,171-184
- **Escenario**  En aula compartida, al iniciar la guía puede sonar audio no esperado o usarse una voz remota.
- **Refutación**  Hay silencio y cancelación. Los textos se toman de pasos. No se demostró transmisión de datos de estudiantes ni inicio sin interacción.
- **Estado**  convertido en tarea T-010

## F-011 · Una misma fecha de recuperación cambia de día según el dispositivo

**[VERIFICADO]** · B/L · Recuperación y plazos · P1 · Alta

- **Evidencia**  W/components/layouts/RecoveryCountdownBanner.tsx:87-95. evidencia/reloj.txt, función extraída en Node con TZ America/Bogota y UTC, 2027-01-02T04:30Z da 1 enero 23:30 y 2 enero 04:30
- **Escenario**  Una familia con equipo en UTC recibe una fecha de cierre distinta y puede interpretar que tiene un día adicional.
- **Refutación**  La cuenta atrás usa un instante absoluto. Solo se reprodujo la diferencia de presentación, no un error del servidor.
- **Estado**  convertido en tarea T-011

## F-012 · Mensajería sin circuito de reporte visible en la plataforma

**[INFERIDO]** · H/K/L · Mensajes, chat y notificaciones · P1 · Máxima

- **Evidencia**  B/src/communication/communication.controller.ts:104-139, B/src/recovery/recovery.controller.ts:193-235, M/src/hooks/useRecoveryChat.ts:13-48. evidencia/http.csv no contiene denuncias ni bloqueos
- **Escenario**  Un menor que recibe contenido intimidante no tiene una vía demostrada para detener el intercambio y remitir la evidencia al colegio.
- **Refutación**  Hay control de sala y puede existir manual de convivencia externo. Eso no sustituye controles dentro de la aplicación si se habilita mensajería. Máxima solo si se abre el canal a menores.
- **Estado**  convertido en tarea T-012

## F-013 · El acceso privilegiado emite sesión tras contraseña sin segundo factor nativo

**[VERIFICADO]** · G · Sesión y credenciales · P1 · Alta

- **Evidencia**  B/src/auth/auth.controller.ts:27-36 y B/src/auth/auth.service.ts:333-347,395-416. B/prisma/schema.prisma:132-200
- **Escenario**  Una contraseña reutilizada en secretaría o plataforma concentra operaciones institucionales sin otra prueba de identidad en Rec.
- **Refutación**  Hay límite de intentos, sesiones revocables y hash de refresh. No acreditan segundo factor. Un proveedor de identidad externo podría cubrirlo, verificar antes de construir.
- **Estado**  convertido en tarea T-013

## F-014 · Crear otra descarga docente

**[VERIFICADO]** · A/L · Reportes e histórico · P1 · Media-baja

- **Evidencia**  C/W/lib/teacherReportExcel.ts:45-104 y C/W/e2e/teacher-report.spec.ts:1-207. git merge-base --is-ancestor 28bcfd8 d1d6684
- **Escenario**  Un segundo desarrollo duplicaría la exportación y podría calcular distinto el promedio.
- **Refutación**  Descartado. La rama de Dot ya integra #18. Solo falta reconciliar con el main vigente.
- **Estado**  descartado

## F-015 · Cambiar los pesos altera el promedio leído de un periodo cerrado

**[VERIFICADO]** · F/L · Evaluación y cierre · P2 · Máxima

- **Evidencia**  R/B/src/performance/performance.service.ts:1152-1172,1440-1456,1553-1603 y R/B/src/academic/academic.service.ts:226-284. Dos ejecuciones PostgreSQL independientes (difalfa y difbeta, evidencia/diferencial.txt). Tercera ejecución difgamma con 11 consultas, evidencia/consultas.txt. Resultado idéntico.
- **Escenario**  Con las mismas cinco notas, periodo CLOSED y sin otro activo, la materia y el resumen sin definitiva manual pasaron de 3 a 4 y volvieron a 3. Un colegio podría ver una lectura histórica distinta después de reajustar sus pesos.
- **Refutación**  Repetido con definitiva 4. El resumen mantuvo 4, aunque el cálculo de materia volvió a cambiar. No observé sobrescritura de notas. La transacción de lectura de c65 da coherencia interna y no fija los pesos entre consultas. Reproducción a nivel de servicios, no en la interfaz.
- **Estado**  convertido en tarea T-015. Se reprodujo nuevamente en main dcef21e8, evidencia/confirmacion-c69.txt.

## F-016 · Reemplazo de observaciones en escrituras separadas

**[VERIFICADO]** · E/F · Seguimiento, ligas y feedback · P2 · Alta

- **Evidencia**  B/src/communication/communication.service.ts:230-277. rg '\$transaction' sobre el servicio no devolvió coincidencia
- **Escenario**  Si falla la inserción tras borrar fortalezas o mejoras, una observación puede quedar incompleta aun cuando el docente vea error.
- **Refutación**  La validación previa y la creación inicial anidada no revierten los deleteMany de este camino de edición. No se provocó pérdida real.
- **Estado**  convertido en tarea T-016. Dot la propone en c72, bitácora de 679fd2f3:3245. La prueba de c71 cubre lectura. No duplicar.

## F-017 · El orden de la bandeja no desempata fechas

**[VERIFICADO]** · E/N · Mensajes, chat y notificaciones · P2 · Media-alta

- **Evidencia**  B/src/communication/communication.service.ts:542-576, B/prisma/schema.prisma:616-618
- **Escenario**  Con mensajes del mismo milisegundo en el límite de dos páginas no se garantiza una secuencia total. Se pueden repetir u omitir filas al cambiar de plan.
- **Refutación**  Hay filtros de usuario y colegio e índice del receptor. Ninguno especifica el segundo criterio del ORDER BY.
- **Estado**  convertido en tarea T-017

## F-018 · El detalle móvil busca la recuperación en una sola página

**[VERIFICADO]** · K/L · Recuperación y plazos · P2 · Alta

- **Evidencia**  M/src/api/recovery.ts:57-73, M/app/(app)/(tabs)/recuperaciones/[id].tsx:119-120 e index.tsx:145. B/src/recovery/recovery.service.ts:659-693, B/src/common/dto/pagination.dto.ts:29-37
- **Escenario**  Con 21 solicitudes, abrir una que quedó fuera de la primera página puede mostrarla como inexistente.
- **Refutación**  El endpoint sí devuelve metadatos. unwrapList los descarta y el detalle vuelve a listar en lugar de resolver el identificador.
- **Estado**  convertido en tarea T-018

## F-019 · Materiales móviles pierden la paginación

**[VERIFICADO]** · K/N · Materiales, archivos y temarios · P2 · Media-alta

- **Evidencia**  M/src/api/materials.ts:8-10 y M/app/(app)/(tabs)/materiales/index.tsx:122. B/src/materials/materials.service.ts:698-760
- **Escenario**  Con más recursos que el límite del servidor el alumno puede buscar un documento que nunca se cargó.
- **Refutación**  La API devuelve meta y la web tiene pruebas de paginación. La función de Expo solo devuelve data.data.
- **Estado**  convertido en tarea T-019

## F-020 · Fallos del panel móvil pasan por listas vacías

**[VERIFICADO]** · B/K · Paneles, navegación y ayuda · P2 · Alta

- **Evidencia**  M/src/hooks/useDashboardData.ts:30,101-121,143. M/src/api/communication.ts:23-40
- **Escenario**  Si falla la red de recuperaciones o feedback, la pantalla calcula cero pendientes. Además un total basado en length puede ser solo la primera página.
- **Refutación**  Capturar por servicio evita perder todo el panel pero se publica error nulo y se cuentan arreglos de respaldo.
- **Estado**  convertido en tarea T-020

## F-021 · Posibles índices duplicados en identificadores públicos

**[INFERIDO]** · F/N · Datos, restauración y retención · P2 · Media-baja

- **Evidencia**  B/prisma/schema.prisma:132-135,178,201-205,221. @unique y @@index sobre publicId
- **Escenario**  Mantener dos índices equivalentes eleva escrituras y tamaño si las migraciones crearon ambos.
- **Refutación**  La declaración de Prisma no garantiza igualdad física. Comprobar pg_indexes e indisunique, predicado y orden antes de retirar nada.
- **Estado**  convertido en tarea T-021

## F-022 · Expo duplica la credencial de sesión en la URL del socket

**[VERIFICADO]** · G/K · App Expo y publicación · P3 · Máxima

- **Evidencia**  M/src/contexts/SocketContext.tsx:49-54, B/src/auth/socket-access.service.ts:64-78, W/contexts/SocketContext.tsx:69
- **Escenario**  Si un intermediario registra la URL, el identificador de sesión podría quedar en registros accesibles a operadores. Prioridad máxima antes de conectar el móvil a datos reales.
- **Refutación**  La autenticación de handshake ya existe, al igual que SecureStore. La segunda copia es explícita. No se inspeccionaron logs de producción ni se afirma que haya una filtración.
- **Estado**  convertido en tarea T-022

## F-023 · La renovación móvil no vuelve a comprobar la sesión antes de escribir

**[INFERIDO]** · G/K · Sesión y credenciales · P3 · Alta

- **Evidencia**  M/src/api/client.ts:17,48-93 y M/src/store/authStore.ts:33-54
- **Escenario**  Si A renueva y se cierra sesión o entra B antes de responder, el resultado tardío podría restablecer A o expulsar B.
- **Refutación**  Existe una cola de renovación. No se observó comparación con la identidad actual tras await. Pendiente prueba determinista con promesas controladas.
- **Estado**  convertido en tarea T-023

## F-024 · El cliente móvil tiene un destino local silencioso

**[VERIFICADO]** · K/I · App Expo y publicación · P3 · Alta

- **Evidencia**  M/src/api/client.ts:7-15 y M/app.json:1-33. Árbol de M con .env.local versionado pero excluido del laboratorio
- **Escenario**  Un binario sin variable pública válida intentaría conectar al propio teléfono. El empaquetado JS puede pasar sin detectar ese destino.
- **Refutación**  La variable de EAS podría existir, sin evidencia. No se leyó el valor local. La prueba es de la rama de reserva.
- **Estado**  convertido en tarea T-024

## F-025 · No hay constancia de rotación asociada a archivos de entorno históricos

**[NO VERIFICADO]** · G/I · Datos, restauración y retención · P3 · Máxima

- **Evidencia**  git log --all --diff-filter=A --name-only sobre B/.env y W/.env.local los ubica en 80c5c38, B/.env.test en 9f65568. M/.env.local en 9d8f5700 y 1903bdbf. evidencia/rastreo.txt P6, git log de nombres repetido. No se leyeron valores de .env.
- **Escenario**  Si hubo secretos válidos y persisten, eliminar el archivo del árbol no corta el acceso. Es una condición de habilitación por confirmar, no una filtración declarada.
- **Refutación**  El guard actual pasa y el historial principal pudo sanearse. No se leyeron valores. Confirmar identificadores y fechas de revocación en cada proveedor con el propietario.
- **Estado**  convertido en tarea T-025

## F-026 · No se acredita el origen que atiende los dominios de Rec

**[NO VERIFICADO]** · I/M · Servicios, CI y operación · P3 · Máxima

- **Evidencia**  00-inventario, Entornos. Render get_service y list_deploys, 01-ene, rama fix/audit-2026-11-11-critical y dos update_failed de ef89eb25. B/docker-compose.yml:9-44 y docs/operations/servidor.md:40-61
- **Escenario**  Probar main no sirve para aprobar un colegio si el tráfico llega a una rama anterior o almacenamiento efímero.
- **Refutación**  Render puede ser un experimento inactivo. No se consultó el sitio público. Solicitar inventario de DNS y proceso a su operador sin tráfico ni secretos. P6, se repitieron list_services, list_deploys y list_projects de Neon. Mismos indicios. El vínculo con producción sigue pendiente.
- **Estado**  convertido en tarea T-026

## F-027 · Recuperación integral sin ensayo acreditado

**[NO VERIFICADO]** · I/F · Datos, restauración y retención · P3 · Máxima

- **Evidencia**  docs/operations/servidor.md:46-57 y scripts/backup-database.sh, backup-uploads.sh, restore-database.sh y restore-uploads.sh. git ls-files .github/workflows solo ci.yml P6, evidencia/restauracion.txt, comparación de tablas por huella sobre laboratorio local.
- **Escenario**  Una copia de la base sin uploads deja entregas sin documentos al restaurar. Máxima hasta demostrar recuperación de ambos soportes.
- **Refutación**  Sí hay utilidades de copia de ambas partes. Se restauraron 42 tablas sintéticas y coincidieron las 85 filas. Falta certificar respaldo externo, cifrado, calendario y recuperación conjunta con archivos en otro host. Solicitar acta y simular con destino aislado.
- **Estado**  convertido en tarea T-027

## F-028 · La cadena productiva contiene alertas altas

**[VERIFICADO]** · G/J · Servicios, CI y operación · P3 · Alta

- **Evidencia**  pnpm audit --prod --json, 23 avisos, 10 altos. pnpm audit --json, 29 totales, 12 altos, 0 críticos. W/lib/bulk-import.ts:113-116 y evidencia/avisos.csv
- **Escenario**  El monorepo arrastra componentes afectados en Prisma, Firebase, sockets y Excel. Un aviso declarado no equivale a una función expuesta.
- **Refutación**  Hay paquetes binarios de Node no incluidos en el navegador y Prisma puede ser solo herramienta. Clasificar alcance real antes de forzar versiones.
- **Estado**  convertido en tarea T-028

## F-029 · La resolución npm de Expo tiene avisos críticos

**[VERIFICADO]** · K/G · App Expo y publicación · P3 · Alta

- **Evidencia**  M/package-lock.json y npm audit --json, 54 paquetes señalados, 3 críticos y 22 altos. evidencia/avisos.csv
- **Escenario**  Publicar sin determinar qué dependencias llegan al binario o a la cadena de compilación impide responder al colegio sobre riesgo móvil.
- **Refutación**  La exportación Android local terminó. Eso no acredita seguridad. Las severidades de npm incluyen agregación y herramientas.
- **Estado**  convertido en tarea T-029

## F-030 · El chequeo TypeScript global no es reproducible sin errores

**[VERIFICADO]** · J/E · Servicios, CI y operación · P3 · Media-alta

- **Evidencia**  B/tsconfig.json:16-25 y B/tsconfig.build.json:1-13. pnpm exec tsc --noEmit arroja 6224 diagnósticos, incluidos 1528 TS2593. tsc -p tsconfig.build.json --noEmit pasa. En R, pnpm exec tsc --noEmit --types node,jest también sale 2. Comparar línea base en 00. En R, pnpm exec tsc --noEmit --types node,jest también sale 2. Comparar línea base en 00.
- **Escenario**  Una persona que mantiene las pruebas no distingue tipos de Jest faltantes de un contrato de prueba obsoleto.
- **Refutación**  El build de producto excluye tests y termina correctamente. El número no representa defectos ejecutables ni errores únicos.
- **Estado**  convertido en tarea T-030

## F-031 · El borrado lógico no expresa una regla de retención

**[VERIFICADO]** · H/F · Datos, restauración y retención · P3 · Alta

- **Evidencia**  B/src/prisma/prisma.service.ts:31-43,138-158, B/prisma/schema.prisma:985-1001 y scripts/backup-uploads.sh
- **Escenario**  Al vencer un contrato pueden quedar perfiles, IP, artefactos o evaluaciones sin política documentada de devolución, bloqueo y eliminación.
- **Refutación**  La trazabilidad puede justificar conservar parte del expediente escolar. No se comprobó la política contractual externa.
- **Estado**  convertido en tarea T-031

## F-032 · Derechos del titular no trazables de extremo a extremo

**[INFERIDO]** · H/M · Datos, restauración y retención · P3 · Alta

- **Evidencia**  evidencia/http.csv y modelos.csv, B/src/users/users.controller.ts y W/app/Contacto/page.tsx:55-60,140-145. [d02]
- **Escenario**  Una consulta de un acudiente podría confundirse con soporte, no acreditar representación o quedar sin respuesta en término.
- **Refutación**  Actualizar perfil no cubre consulta integral ni supresión. Un trámite manual es suficiente si el responsable lo valida y conserva rastro.
- **Estado**  convertido en tarea T-032

## F-033 · Presupuesto de eventos de socket no acreditado

**[INFERIDO]** · G/E · Mensajes, chat y notificaciones · P3 · Alta

- **Evidencia**  B/src/auth/socket-access.service.ts:128-146, B/src/gateway/app.gateway.ts:89-139, B/src/recovery/recovery.gateway.ts:99-128 y B/src/common/guards/custom-throttler.guard.ts:43-75
- **Escenario**  Un cliente con mala conexión puede repetir envíos o suscripciones y elevar costo de autorización o duplicar mensajes.
- **Refutación**  Hay revalidación de cada paquete y de membresía de sala. El limitador HTTP y los límites de tamaño no prueban cuota distribuida por evento. Verificar proxy antes de habilitar texto.
- **Estado**  convertido en tarea T-033

## F-034 · La disponibilidad de base no acredita capacidad de iniciar sesión

**[VERIFICADO]** · I/M · Servicios, CI y operación · P3 · Alta

- **Evidencia**  B/src/health/health.controller.ts:73-111, B/src/auth/auth.service.ts:333-354 y test unitario de LoginAttemptsService en evidencia de ejecución
- **Escenario**  Una alerta que solo lea ready podría dejar sin detectar la indisponibilidad del control de intentos.
- **Refutación**  No conviene reiniciar toda la API si cae una dependencia. Puede existir monitor separado fuera de Git. Validar su existencia antes de agregar otro.
- **Estado**  convertido en tarea T-034

## F-035 · CI no demuestra despliegue ni reversión de datos compatibles

**[INFERIDO]** · I/J · Servicios, CI y operación · P3 · Alta

- **Evidencia**  .github/workflows/ci.yml:68-102,249-259,262-343 y docs/operations/servidor.md:59-61
- **Escenario**  Una entrega aprobada en CI podría fallar al aplicar las migraciones en el motor real o al volver al binario anterior.
- **Refutación**  Hay controles de PR y pruebas PostgreSQL. No se observó historial de reversión del operador. Verificar despliegues externos.
- **Estado**  convertido en tarea T-035

## F-036 · Subencargados y regiones efectivos pendientes de conciliación

**[NO VERIFICADO]** · H/I · Servicios, CI y operación · P3 · Alta

- **Evidencia**  B/src/main.ts:36-52, B/src/common/sentry-data-collection.ts:5-17, B/src/mail/mail.service.ts:51-60, B/src/services/firebase-admin.service.ts:27-43,47-68 y 00-inventario
- **Escenario**  Al activarse correo, trazas o avisos, direcciones o identificadores pueden salir del país sin constancia de destinatario, instrucciones o salvaguarda.
- **Refutación**  Sentry restringe captura y Firebase puede estar apagado. Región de un recurso no prueba flujo, ni toda transmisión es transferencia.
- **Estado**  convertido en tarea T-036

## F-037 · La auditoría genérica conserva snapshots y permite fallos silenciosos

**[VERIFICADO]** · F/H · Datos, restauración y retención · P3 · Alta

- **Evidencia**  B/src/prisma/prisma.service.ts:17-26,188-229 y B/prisma/schema.prisma:985-1001
- **Escenario**  Una operación exitosa puede no dejar huella y los objetos capturados pueden contener más datos de los necesarios.
- **Refutación**  Hay auditorías transaccionales específicas como C/B/src/academic/academic.service.ts:279-282. La observación se limita al envoltorio genérico, no a todas las operaciones.
- **Estado**  convertido en tarea T-037

## F-038 · El archivo físico se retira antes de finalizar la baja del material

**[VERIFICADO]** · F/I · Materiales, archivos y temarios · P3 · Alta

- **Evidencia**  B/src/materials/materials.service.ts:652-694 y B/src/prisma/prisma.service.ts:31-43. La subida también escribe antes de asociar en 480-492
- **Escenario**  Si falla la operación de base tras unlink, la ficha puede seguir publicada sin archivo. También puede quedar una subida sin material.
- **Refutación**  Hay comprobación de tipo real y token de carga. Eso no coordina la transacción de base con el sistema de archivos.
- **Estado**  convertido en tarea T-038

## F-039 · Se silencian errores de notificación y envío

**[VERIFICADO]** · E/M · Mensajes, chat y notificaciones · P3 · Media-alta

- **Evidencia**  B/src/communication/communication.service.ts:59-80 y B/src/services/firebase-admin.service.ts:47-68
- **Escenario**  Un docente puede completar una acción sin que el alumno tenga el aviso esperado y sin señal de fallo para soporte.
- **Refutación**  El mensaje queda persistido en 522-535 y la ausencia de Firebase es admisible. No confundir entrega externa con registro interno.
- **Estado**  convertido en tarea T-039

## F-040 · No consta un procedimiento para incidentes de datos

**[NO VERIFICADO]** · H/I/M · Servicios, CI y operación · P3 · Alta

- **Evidencia**  git ls-files sobre R filtrado por incident, tratami, privac, contrat y consent, sin protocolo. [d01] título V y [d02] arts. 17-18
- **Escenario**  Si se notifica una divulgación el viernes, nadie puede probar inicio del plazo, destinatario o radicación.
- **Refutación**  Puede estar en poder del colegio. Pedir versión aprobada, suplente y último simulacro. La existencia de logs técnicos no demuestra gestión legal.
- **Estado**  convertido en tarea T-040

## F-041 · La habilitación contractual del primer colegio no está acreditada

**[NO VERIFICADO]** · H/A · Alta y administración institucional · P3 · Máxima

- **Evidencia**  R/B/prisma/schema.prisma:201-224 y git ls-files en R sin contrato o anexo de transmisión. [a13] art. 2.2.2.25.5.2
- **Escenario**  Importar datos antes de definir fines e instrucciones impide demostrar con qué autoridad opera Rec.
- **Refutación**  Un contrato puede mantenerse fuera de Git. Obtener copia firmada y matriz de finalidades. No concluir que el colegio incumple.
- **Estado**  convertido en tarea T-041

## F-042 · No se acredita base por finalidad para estudiantes menores

**[NO VERIFICADO]** · H/G · Usuarios, perfiles e importación · P3 · Máxima

- **Evidencia**  R/B/prisma/schema.prisma:132-181 y evidencia/modelos.csv, sin modelo específico de autorización. [d05] y [d06] arts. 8 y 9
- **Escenario**  Una lista de matriculados podría reutilizarse para ligas o mensajes sin autorización aplicable ni escucha del menor.
- **Refutación**  El colegio podría custodiarla. Reconciliar muestra seudonimizada con su registro, base legal, finalidades y excepciones. No exigir subir documentos de identidad.
- **Estado**  convertido en tarea T-042

## F-043 · No se acredita un acuerdo de servicio medido

**[NO VERIFICADO]** · A/M/I · Servicios, CI y operación · P3 · Media-alta

- **Evidencia**  R/scripts/backup-database.sh y evidencia/arbol.csv sin SLA identificado. [v25] y [v26]
- **Escenario**  Ofertar disponibilidad o restauración sin medición expone a incumplir un cierre escolar.
- **Refutación**  Revisar oferta comercial privada y último trimestre de mediciones. Un check de CI no representa disponibilidad.
- **Estado**  convertido en tarea T-043

## F-044 · El servidor contempla Firebase pero falta acreditar el registro en Expo

**[INFERIDO]** · K/H · App Expo y publicación · P3 · Media-alta

- **Evidencia**  R/B/src/communication/communication.service.ts:66-78 y R/B/src/services/firebase-admin.service.ts:9-16. grep de pushToken, firebase, registerForPush y expo-notifications en M/src y M/app sin resultados. M/package.json:18-45
- **Escenario**  Una comunicación podría quedar visible solo al volver a abrir la aplicación pese a prometer aviso inmediato.
- **Refutación**  Los eventos de Socket.IO sí cubren parte del uso en primer plano. Comprobar variante nativa y un teléfono de prueba antes de ofrecer push.
- **Estado**  convertido en tarea T-044

## F-045 · Licencias alternativas y activos requieren conciliación de distribución

**[VERIFICADO]** · G/A · Servicios, CI y operación · P3 · Media-alta

- **Evidencia**  evidencia/licencias.csv:663,1015,1801. evidencia/arbol.csv:731-737. Búsqueda de GPL en ambas instalaciones
- **Escenario**  Entregar un paquete a un comprador sin atribuciones ni procedencia limita su reutilización.
- **Refutación**  node-forge y jszip permiten alternativas. libvips declara LGPL. Existen dos avisos OFL. No se probó una infracción ni dependencia AGPL.
- **Estado**  convertido en tarea T-045

## F-046 · La prueba de pico puede declarar válido un acceso denegado

**[VERIFICADO]** · N/I/J · Servicios, CI y operación · P3 · Media-alta

- **Evidencia**  R/B/test/load/critical-endpoints.k6.js:5-23,31-40 y R/B/src/prisma/pg-adapter.ts:13-19
- **Escenario**  Los checks aceptan 401 y 403 o cualquier estado menor a 500. El informe de checks podría sugerir que se consultaron notas aunque nunca se leyeran.
- **Refutación**  El umbral de http_req_failed puede fallar el ensayo. El defecto es que los checks funcionales no demuestran trabajo útil. El adaptador fija espera de conexión, no capacidad total.
- **Estado**  convertido en tarea T-046

## F-047 · Las pruebas disponibles no acreditan una decisión por objeto para cada operación

**[INFERIDO]** · G/J/E · Servicios, CI y operación · P3 · Alta

- **Evidencia**  evidencia/http.csv:2-167, socket.csv:2-5 y R/B/test/integration/cross-tenant-isolation.integration-spec.ts, tenant-boundary.integration-spec.ts y socket-authorization.integration-spec.ts
- **Escenario**  El comprador no puede reconstruir qué combinación de rol, pertenencia y periodo respalda cada operación del contrato.
- **Refutación**  Hay pruebas específicas y guardas. No se declara fuga. Vincular cada fila con la regla de servicio y prueba existente antes de añadir casos.
- **Estado**  convertido en tarea T-047

## F-048 · La página de recuperaciones promete y desmiente la asignación automática

**[VERIFICADO]** · A/D/L · Venta y web pública · P4 · Alta

- **Evidencia**  R/W/app/funcionalidades/recuperaciones-academicas/page.tsx:10-17,97-105. Comparar metadata.description con el párrafo tras h1
- **Escenario**  Un rector lee una promesa de automatización y cumplimiento en los metadatos que el texto de la misma página evita respaldar.
- **Refutación**  El cuerpo sí acota la oferta. La diferencia está en el código de metadata. No comprobé lo que publica un buscador.
- **Estado**  convertido en tarea T-048

## F-049 · La bandeja cuenta pendientes pero no demuestra el valor del refuerzo

**[INFERIDO]** · A/L/M · Recuperación y plazos · P4 · Media-alta

- **Evidencia**  R/W/app/(dashboard)/secretaria/recuperaciones/pendientes/page.tsx:105-182 y R/B/prisma/schema.prisma:703-760. [c10b] y [c11]
- **Escenario**  Un comprador con otra plataforma ya puede gestionar notas y pedir evidencia de tiempo ahorrado antes de renovar.
- **Refutación**  La bandeja tiene filtros, total, historial, errores y paginación. Puede existir análisis en hojas privadas. Solicitar el último informe agregado de seguimiento y renovación.
- **Estado**  convertido en tarea T-049

## F-050 · No se ha acreditado el circuito de facturación del emisor

**[NO VERIFICADO]** · A/H · Venta y web pública · P4 · Alta

- **Evidencia**  evidencia/modelos.csv y scripts.csv sin emisión DIAN identificada. [a25], [d13], [x10]
- **Escenario**  Al primer cobro un valor ofertado sin confirmar IVA o emisor puede no cubrir los impuestos ni permitir factura aceptada.
- **Refutación**  Un facturador independiente basta si cumple. Obtener RUT y evidencia privada del mecanismo habilitado con contador antes de cotizar en firme.
- **Estado**  convertido en tarea T-050

## F-051 · La reapertura del chat exige herramientas para reportar y bloquear

**[INFERIDO]** · H/K/G · Mensajes, chat y notificaciones · P4 · Alta

- **Evidencia**  R/B/src/gateway/app.gateway.ts:89-110 y R/B/src/recovery/recovery.gateway.ts:99. evidencia/http.csv y socket.csv. [g2]
- **Escenario**  Si se publica interacción escolar sin denuncia in-app ni bloqueo pertinente, el afectado sigue expuesto y Play puede objetar la app.
- **Refutación**  Es distinto al cierre preventivo T-012. En grupo cerrado se exige reporte de usuarios y contenido. Para uno a uno también bloqueo. No afirmar rechazo ocurrido.
- **Estado**  convertido en tarea T-051

## F-052 · React Native 0.81 está fuera de soporte y SecureStore no coincide con el SDK

**[VERIFICADO]** · K/J · App Expo y publicación · P4 · Alta

- **Evidencia**  M/package.json:21-30,35-41. node -p en expo/bundledNativeModules.json da ~15.0.8 para expo-secure-store, instalación da 55.0.13. [x6] tabla 0.81.x
- **Escenario**  Una exportación JavaScript correcta puede ocultar desviaciones de módulos nativos de sesión en Android.
- **Refutación**  Typecheck y exportación Android pasaron. La divergencia no prueba una caída. Se requiere binario y teléfono de prueba.
- **Estado**  convertido en tarea T-052

## F-053 · El árbol no prueba una entrega Android publicable

**[NO VERIFICADO]** · K/I · App Expo y publicación · P4 · Alta

- **Evidencia**  M/app.json:5-43 carece de package Android explícito. Sin eas.json versionado según evidencia/arbol.csv. [x9] y [g9]
- **Escenario**  Si se ofrece la app a un colegio sin verificar identificador, firma y API se puede bloquear la instalación o actualización.
- **Refutación**  Se pueden gestionar perfiles fuera del repo. Pedir metadatos de EAS, manifest fusionado, versión previa y tipo y fecha de cuenta de Play. No se leyó Play Console.
- **Estado**  convertido en tarea T-053

## F-054 · Falta evidencia de la declaración de datos y edades en Play

**[NO VERIFICADO]** · K/H · App Expo y publicación · P4 · Alta

- **Evidencia**  M/app/(auth)/login.tsx, R/B/src/auth/auth.controller.ts:27-31, evidencia/rutas.csv sin alta móvil explícita. [g3], [g4], [g8]
- **Escenario**  Un formulario que ignore SDK, mensajes, telemetría o niños puede diferir del flujo real. Una baja mal diseñada podría eliminar registros obligatorios.
- **Refutación**  Puede existir un borrador privado. Comprobar Play Console y flujo de alta incluida derivación web. La regla de borrado por creación de cuenta es condicional.
- **Estado**  convertido en tarea T-054

## F-055 · Quedan tres rutas de demostración del proyecto Expo

**[VERIFICADO]** · K/B · App Expo y publicación · P4 · Media-baja

- **Evidencia**  M/app/(tabs)/index.tsx:21-27, M/app/(tabs)/explore.tsx:30-44 y M/app/modal.tsx:7-19. evidencia/rutas.csv
- **Escenario**  Las instrucciones para editar el proyecto entran al árbol de navegación y complican pruebas de enlaces y soporte.
- **Refutación**  El layout puede redirigir antes de mostrar la pantalla. Solo se afirma existencia en el árbol, no acceso público ni filtración.
- **Estado**  convertido en tarea T-055

## F-056 · Crear de nuevo la bandeja de pendientes de secretaría

**[VERIFICADO]** · L/B · Recuperación y plazos · P4 · Media-baja

- **Evidencia**  R/W/app/(dashboard)/secretaria/recuperaciones/page.tsx:132 y R/W/app/(dashboard)/secretaria/recuperaciones/pendientes/page.tsx:105-182
- **Escenario**  Duplicaría navegación y contratos que Dot ya puede revisar.
- **Refutación**  Hay enlace, filtros, error, vacío y paginación. Mantener revisión de orden T-017. No rehacer la bandeja.
- **Estado**  descartado

## F-057 · El saludo de acceso no alcanza el contraste del texto pequeño en oscuro

**[VERIFICADO]** · B/C/D · Sesión y credenciales · P5 · Media-alta

- **Evidencia**  R/W/app/(auth)/login/page.tsx:148-149 y R/W/styles/tokens.css:14,220,234. evidencia/interfaz-c65.csv:5-7 y evidencia/interfaz-local.csv:5-7. [o6] 1.4.3
- **Escenario**  El saludo pequeño con texto #82b29e y fondo #244940 arroja 4,19 a 1. Puede costar distinguirlo al iniciar sesión.
- **Refutación**  Repetido en build de R y desarrollo de C a 390, 768 y 1366 px. Otros avisos del barrido pueden ser símbolos decorativos. No se atribuye el mismo defecto a todos los botones.
- **Estado**  convertido en tarea T-057

## F-058 · El nonce se emite sin exigirlo para scripts en la directiva de producción

**[VERIFICADO]** · D/G · Venta y web pública · P5 · Media-alta

- **Evidencia**  R/W/proxy.ts:25-52,116-119 y [z1]. Lectura repetida de la rama de producción
- **Escenario**  Un comprador que solicite una política estricta no puede dar por protegido el script en línea solo por observar x-nonce.
- **Refutación**  Existe CSP y otras cabeceras. El comentario documenta fallos de hidratación anteriores. No hay demostración de ejecución de código ni del header final del proxy externo.
- **Estado**  convertido en tarea T-058

## F-059 · Faltan tildes en la portada y el acceso

**[VERIFICADO]** · B/D · Venta y web pública · P5 · Media-baja

- **Evidencia**  R/W/app/(auth)/login/page.tsx:155-156, R/W/app/page.tsx:105. evidencia/login-oscuro.png
- **Escenario**  El primer recorrido de una institución educativa muestra sesion, aqui y academico sin tilde.
- **Refutación**  La falta es visible en la captura de login, no un problema de codificación general.
- **Estado**  convertido en tarea T-059

## F-060 · Atribuir a Rec un fallo de hidratación por la captura

**[INFERIDO]** · B/D · Sesión y credenciales · P5 · Media-baja

- **Evidencia**  Registro de next dev en la prueba screen2, diferencia de estilo caret-color transparente. Prueba visual65 sobre next start sin caída de la ruta.
- **Escenario**  Una falsa alarma de hidratación puede desviar trabajo hacia una regresión no reproducida.
- **Refutación**  El navegador tomaba una captura durante el renderizado. El estilo es compatible con ocultar el cursor durante la captura. No hay reproducción independiente que lo atribuya a la app. Reabrir solo con una traza sin capturas.
- **Estado**  descartado

## F-061 · Afirmar que ya se conceden puntos canjeables por nota

**[VERIFICADO]** · A/L · Seguimiento, ligas y feedback · P5 · Media-baja

- **Evidencia**  R/W/app/page.tsx:208-234 y git grep de educoin, bonus de nota e insignias en R/B/src y R/W/app/(dashboard), sin coincidencias concluyentes
- **Escenario**  Atribuir incentivos en producción confundiría al colegio y desviaría el trabajo de las ligas existentes.
- **Refutación**  La propia página describe el concepto como no disponible. Se conserva T-008 por los registros de ligas que sí existen. No hay evidencia de canje operativo.
- **Estado**  descartado

## F-062 · Cuatro comprobaciones del boletín llegaron a la pantalla de ingreso en la corrida larga

**[INFERIDO]** · J/D · Servicios, CI y operación · P6 · Media-alta

- **Evidencia**  R/W/e2e/reports.spec.ts:71-87,224-239,253-267,284-306. R/W/playwright.config.ts:65-72, R/B/src/auth/auth.service.ts:137-142. pw65, replay65 y evidencia/pruebas.csv
- **Escenario**  Tras 16,9 min de Playwright faltaron los controles esperados en cuatro casos. Sus instantáneas contienen el formulario de acceso. Una comprobación del boletín podría fallar por la sesión de ensayo.
- **Refutación**  El archivo completo pasó aislado con tres preparaciones y once casos. CI también pasó. Una sesión reutilizada y el valor por defecto de 15 min son una hipótesis. Cambiaron también modo de Next, duración y datos. No atribuir fallo al cálculo ni al vencimiento sin aislar factores.
- **Estado**  convertido en tarea T-062

## F-063 · Un fallo de actividad oculta el censo correcto de secretaría

**[VERIFICADO]** · D/B/M · Paneles, navegación y ayuda · P6 · Media-alta

- **Evidencia**  R/W/app/(dashboard)/secretaria/page.tsx:35-61,93-95,114-116 y R/W/lib/communicationApi.ts:85-89. evidencia/panel.txt, dos controles y dos repeticiones con actividad simulada 502
- **Escenario**  Las consultas de usuarios terminaron 200. Al fallar solo el listado de actividad, el panel dejó de mostrar las cifras e informó que no pudo consultar el censo.
- **Refutación**  No se altera la matrícula. El indicador de recuperaciones viaja aparte. Al volver el feed a 200 reapareció el censo. El problema web es independiente del cliente móvil de F-020.
- **Estado**  convertido en tarea T-063

## F-064 · Selección entre dos periodos activos en el corte anterior · corregido por Dot

**[VERIFICADO]** · E/F/L · Recuperación y plazos · P6 · Máxima

- **Evidencia**  R/B/src/common/recovery-window.ts:9-22, R/B/src/recovery/pending-inbox.ts:92-96, R/B/src/recovery-settings/recovery-settings.service.ts:61-67. PR 20 cf8b3843, mismo helper:9-23 y B/test/integration/recovery-workflow.integration-spec.ts:216-343 en ese commit. evidencia/periodos-dot.txt
- **Escenario**  Si hay dos periodos ACTIVE en un colegio, main toma el más reciente y su ventana para decidir una recuperación. El expediente podría asociarse al periodo equivocado.
- **Refutación**  Probé con cero, uno y dos activos en dos colegios ficticios. El helper de R eligió P2 y el de Dot devolvió excepción 409 en ambos casos. El CI del borrador está verde. No se demostró que producción tenga dos activos ni que ya se haya integrado la corrección.
- **Estado**  convertido en tarea T-064 · cerrada en main. [VERIFICADO] El código integrado de c66 y la regresión de periodo ambiguo ya se verificaron en dcef21e8. Ver evidencia/confirmacion-c69.txt y 00.

## F-065 · Criterios distintos de periodo al crear material y temario en el corte anterior · corregido por Dot

**[INFERIDO]** · E/F/L · Materiales, archivos y temarios · P6 · Alta

- **Evidencia**  R/B/src/materials/materials.service.ts:525-576,871-895. docs/ui-redesign/RELEASE-READINESS-2027.md:3195 en cf8b3843, candidato de Dot para c67
- **Escenario**  Con periodos solapados se ordena por fecha para material y por identificador para temario. Un fallo del enlace posterior al alta de material puede dejarlo sin oferta o con un contexto distinto.
- **Refutación**  Ambos filtran por institución y createSyllabus tiene bloqueo. El contenido heredado sin periodo puede ser válido. No se reprodujo la carrera. Aún no hay cambios en ese archivo en el diff de c66.
- **Estado**  convertido en tarea T-065 · cerrada en main. [VERIFICADO] Dot integró transacción, control de asignación y periodo único en c67. La prueba dirigida en dcef21e8 cubrió concurrencia y fallo de vínculo. Ver evidencia/confirmacion-c69.txt y 00.
