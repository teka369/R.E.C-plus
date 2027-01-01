# 04 · Backlog de salida de Rec

**Decisión al 1 de enero de 2027 — NO habilitar colegios con datos reales.** Procede una demo sintética sin mensajes libres. Priorizar web de refuerzo y mantener el registro oficial en el sistema escolar.

**Sincronización final · 01-01-2027.** [Main dcef21e8](https://github.com/teka369/R.E.C-plus/commit/dcef21e8e88633c79f6172169d922c80a7bf37fd) ya incluye la [PR 20](https://github.com/teka369/R.E.C-plus/pull/20). **T-064 y T-065 verificadas y cerradas en código.** La [PR 21 de Dot](https://github.com/teka369/R.E.C-plus/pull/21), borrador 679fd2f3 al cotejo, ya cubre lecturas de temarios y observaciones. El ciclo 72 propuesto coincide con T-016, todavía pendiente en esa punta. Móvil continúa en 1903bdbf. Quedan 59 tareas, incluidas las reservadas a Dot. Por indicación posterior del dueño, Dot debe sumar las 59 tareas a los ciclos existentes. Consultar [la guía de ejecución](README.md). La entrega no autoriza por sí sola merges ni despliegues.

|Dimensión|Estado y razón|Dimensión|Estado y razón|
|---|---|---|---|
|A Negocio|🟡 Falta validar precio y renovación|H Privacidad|🔴 Falta acreditar el tratamiento por finalidad|
|B Interfaz|🟡 Censo oculta resultados válidos|I Operación|🔴 Origen y recuperación integral sin acreditar|
|C Accesibilidad|🟡 Contraste y control plegado|J Calidad|🟡 CI verde con discrepancias locales|
|D Web|🟡 Tipado estricto, CSP por ajustar|K Móvil|🔴 Sesión en URL y versión sin soporte|
|E API|🟡 La edición de seguimiento requiere atomicidad|L Académico|🔴 Un promedio cerrado cambió de 3 a 4|
|F Base|🔴 Falta historia de pesos y restitución integral|M Soporte|🟡 Contacto sin plazo público|
|G Seguridad|🔴 Sesión móvil y rotación por verificar|N Escala|🟡 Falta capacidad probada en cierre|

**Diez riesgos para la decisión**, ordenados por consecuencia. 1. Historia académica variable T-015. 2. Autoridad para tratar datos de menores T-041 y T-042. 3. Información previa insuficiente T-001. 4. Credencial móvil en URL T-022. 5. Mensajería sin protección suficiente T-012. 6. Revocación histórica sin constancia T-025. 7. Origen de producción por conciliar T-026. 8. Pérdida de adjuntos o recuperación incompleta T-027 y T-038. 9. Trazabilidad de permisos por objeto T-047. 10. Contraseñas en planilla T-005. Una evidencia ausente no equivale a una fuga.

|Ola|Prioridad|Tareas|Horas estimadas|Salida|
|---|---|---:|---:|---|
|1|Máxima|9|57,5|Histórico estable, permisos de tratamiento, contención y recuperación|
|2|Alta|28|200,5|Flujos de confianza, gestión del ciclo y controles por canal|
|3|Media-alta|19|58,5|Activación, valor medible, experiencia y soporte|
|4|Media-baja|3|4,5|Pulido y optimizaciones verificadas|

**59 tareas pendientes · 321 h de trabajo técnico orientativo · unas 40 jornadas de ocho horas.** No incluye esperas de terceros, honorarios ni el calendario de Play. Ruta crítica académica T-015 → T-006 → T-007. Datos T-001 → T-041 → T-042, con T-036 antes de usar terceros. Operación T-026 → T-027 y T-035 → T-043. Una persona ejecuta una tarea a la vez.

**Decisiones de Juan David.** Recomiendo web primero, preservar el SIS oficial del colegio, habilitar solo el modo de evaluación que apruebe su SIEE y validar una anualidad con mínimo. Posponer Play, comunidad, premios de nota y cobro automatizado. No retirar el segundo cálculo sin revisar históricos. Contratar revisión jurídica y contable antes del piloto real.

## Condiciones de autorización por alcance

- **Antes de procesar alumnos** cerrar las nueve Máxima con evidencia o documentar la exclusión efectiva de un canal. Si se aplaza Expo, T-022 sigue bloqueando cualquier distribución móvil. Si no se usa chat, T-012 debe demostrar que la restricción también existe en servidor. La ausencia de un contrato, origen o restauración comprobable mantiene el bloqueo aunque el build pase.
- **Piloto web** cerrar las Alta aplicables según el orden de abajo. Priorizar en el corte la matrícula sin claves en archivo, el calendario, los controles privilegiados, los derechos y el ensayo de recuperación. No habilitar una función sin evidencia de sus condiciones. T-051 y T-033 solo condicionan texto libre activo. T-018, T-020, T-023, T-024, T-029 y T-052 a T-054 condicionan Expo. La decisión tributaria T-050 precede al cobro. La entrega firmada de T-041 y T-042 debe complementarse con el inventario de T-036 antes de recibir datos.
- **Recepción por el colegio** ejecutar un caso con dos instituciones sintéticas, un usuario por rol, un periodo cerrado, cero, ausencia de dato, cambio de pesos y recuperación con fecha límite. Conciliar salida para el SIS, baja, reclamación y restauración. T-003, T-007 y T-049 son el ensayo comercial recomendado. No confundir la lista de salida con certificación legal.

## Método de priorización

**9 de 59 en Máxima, 15,25 %.** Revisé el exceso sobre el 15 %. Mantengo T-015 por reproducción de un resultado cerrado, T-001 y T-041 y T-042 porque informar, contratar y acreditar el tratamiento son tres evidencias independientes, T-012 y T-022 por exposición potencial de menores o credenciales en canales opcionales y T-025 y T-026 y T-027 porque revocación, identificación del sistema vivo y restitución requieren pruebas diferentes. Cinco son verificaciones pendientes (T-025, T-026, T-027, T-041, T-042), no cinco infracciones. La primera acción de cada una es pedir o comprobar evidencia ya existente y cerrarla si resulta suficiente. No rebajé su prioridad por falta de acceso ni añadí tareas para corregir el porcentaje.

**Orden de ejecución.** Impacto y probabilidad de 1 a 5 son estimaciones [INFERIDO], no tasas de incidentes. En una comprobación pendiente la probabilidad representa que la carencia de evidencia frene la salida. Puntaje = impacto × probabilidad / horas. En cada prioridad se elige la mayor puntuación disponible, respetando dependencias. Empates por impacto y luego ID. Un requisito que se desbloquea puede subir el puntaje de la fila siguiente. S 1,5 h (menos de 2 h), M 4 h, L 16 h (rango 1–3 días). No hay XL. Cada esfuerzo cuenta el trabajo de una persona incluyendo prueba. La alternativa incluye coste de esfuerzo y riesgos, sin asignar licencias ficticias a herramientas. Para calcular costo propio multiplicar por la tarifa interna y sumar proveedores contratados.

**Cómo usar cada encargo en los ciclos de Dot.** Los IDs de tarea conservan los números del registro F. Los saltos son descartes. Los enlaces de referencia se consultaron el 01-01-2027. R/B y B corresponden a r.e.c-backend, R/W y W a r.e.c-frontend, C es el candidato histórico y M es recedu-mobile. Las tareas contienen su propio encargo. Antes de editar, Dot debe contrastar main, todas las PR incluidas las de borrador y su rama de ciclo. Si ya está corregido aportar la evidencia sin duplicar. Después de cada tarea reportar SHA probado, pruebas, límites y pendientes. Este encargo no concede acceso a producción ni autoriza despliegues, rotaciones o borrados.

**Reserva activa de Dot** — T-016 en la propuesta del ciclo 72. T-038 comparte archivo con la PR 21. Cotejar los dos casos antes de abrir trabajo. Las verificaciones históricas T-064 y T-065 están registradas al final y no suman horas pendientes.

## Orden para seguimiento

|Paso|ID|Entregable|Prioridad|Horas|Puntaje|Depende de|
|---:|---|---|---|---:|---:|---|
|1|[T-022](#t-022)|Eliminar la credencial de la URL de conexión móvil|Máxima|1,5|13.33|Ninguna|
|2|[T-001](#t-001)|Publicar aviso y política de tratamiento versionados|Máxima|4|6.25|Ninguna|
|3|[T-012](#t-012)|Deshabilitar mensajes libres para el piloto hasta aprobar su gestión|Máxima|4|5.00|Ninguna|
|4|[T-026](#t-026)|Conciliar dominio, versión, región y almacenamiento antes del piloto|Máxima|4|5.00|Ninguna|
|5|[T-041](#t-041)|Condicionar el alta real al acuerdo de tratamiento|Máxima|4|5.00|T-001|
|6|[T-042](#t-042)|Validar el respaldo del tratamiento antes de importar menores|Máxima|4|5.00|T-041|
|7|[T-025](#t-025)|Verificar y documentar la revocación de material histórico|Máxima|4|3.75|Ninguna|
|8|[T-015](#t-015)|Congelar la política aplicable al cierre|Máxima|16|1.25|Ninguna|
|9|[T-027](#t-027)|Ensayar restauración de datos y adjuntos con reloj|Máxima|16|1.25|T-026|
|10|[T-011](#t-011)|Fijar la zona escolar de los plazos de recuperación|Alta|1,5|10.67|Ninguna|
|11|[T-024](#t-024)|Validar el origen HTTPS en la compilación de distribución|Alta|1,5|10.67|T-025|
|12|[T-048](#t-048)|Alinear la promesa de recuperaciones con la demostración|Alta|1,5|10.67|Ninguna|
|13|[T-031](#t-031)|Definir retención y producir inventario de vencimientos en seco|Alta|4|5.00|T-001|
|14|[T-032](#t-032)|Establecer el trámite de consultas, corrección y supresión|Alta|4|5.00|T-001|
|15|[T-036](#t-036)|Aprobar el mapa de terceros activos y su base de tratamiento|Alta|4|5.00|T-026|
|16|[T-040](#t-040)|Ensayar la notificación de un incidente escolar|Alta|4|5.00|Ninguna|
|17|[T-018](#t-018)|Paginar recuperaciones y resolver el detalle por identificador|Alta|4|5.00|Ninguna|
|18|[T-005](#t-005)|Retirar contraseña opcional del alta masiva|Alta|4|4.00|Ninguna|
|19|[T-016](#t-016)|Hacer atómica la edición del seguimiento|Alta|4|4.00|Ninguna|
|20|[T-020](#t-020)|Distinguir cero, parcial y sin conexión por tarjeta|Alta|4|4.00|T-018|
|21|[T-023](#t-023)|Descartar respuestas tardías de renovación en Expo|Alta|4|4.00|Ninguna|
|22|[T-034](#t-034)|Supervisar por separado autenticación y dependencias|Alta|4|4.00|Ninguna|
|23|[T-037](#t-037)|Reducir y vigilar la bitácora genérica|Alta|4|4.00|Ninguna|
|24|[T-038](#t-038)|Diferir la retirada física de los adjuntos|Alta|4|4.00|Ninguna|
|25|[T-008](#t-008)|Minimizar las ligas nominativas y excluir premios de nota del piloto|Alta|4|3.00|Ninguna|
|26|[T-033](#t-033)|Limitar y reconocer eventos de tiempo real por actor|Alta|4|3.00|T-012|
|27|[T-050](#t-050)|Validar emisor, IVA y primera factura con contador|Alta|4|3.00|Ninguna|
|28|[T-006](#t-006)|Validar la equivalencia SIEE antes de mostrar categorías|Alta|16|1.25|T-015|
|29|[T-013](#t-013)|Exigir segundo factor a secretaría y superadministración|Alta|16|1.25|Ninguna|
|30|[T-028](#t-028)|Actualizar las cadenas de producción con alerta alta alcanzable|Alta|16|1.25|Ninguna|
|31|[T-029](#t-029)|Resolver primero las cadenas críticas del lock móvil|Alta|16|1.25|Ninguna|
|32|[T-047](#t-047)|Trazar permisos efectivos y cobertura en la matriz de operaciones|Alta|16|1.25|Ninguna|
|33|[T-051](#t-051)|Habilitar reporte y bloqueo antes de reabrir mensajería|Alta|16|1.25|T-012, T-041|
|34|[T-035](#t-035)|Ensayar una entrega reversible en entorno aislado|Alta|16|1.00|T-026|
|35|[T-052](#t-052)|Alinear módulos y validar el primer salto de Expo|Alta|16|1.00|T-029|
|36|[T-053](#t-053)|Inspeccionar el AAB de ensayo y perfil de distribución|Alta|4|4.00|T-024, T-052|
|37|[T-054](#t-054)|Conciliar la ficha de Play con los datos y las edades reales|Alta|4|4.00|T-001, T-032, T-036, T-053|
|38|[T-009](#t-009)|Hacer operable el aviso de recuperación sin arrastrar|Media-alta|1,5|10.67|Ninguna|
|39|[T-002](#t-002)|Minimizar datos y fijar plazos de soporte|Media-alta|1,5|8.00|Ninguna|
|40|[T-004](#t-004)|Definir oferta piloto y renovación manual|Media-alta|1,5|8.00|T-050|
|41|[T-007](#t-007)|Delimitar informe de seguimiento y registro oficial|Media-alta|1,5|8.00|T-006|
|42|[T-057](#t-057)|Ajustar contraste del distintivo de acceso en oscuro|Media-alta|1,5|8.00|Ninguna|
|43|[T-010](#t-010)|Hacer opcional la narración y conservar el texto|Media-alta|1,5|6.00|Ninguna|
|44|[T-017](#t-017)|Estabilizar la paginación de recibidos y enviados|Media-alta|1,5|6.00|Ninguna|
|45|[T-003](#t-003)|Ensayar y medir la activación de un colegio|Media-alta|4|4.00|Ninguna|
|46|[T-046](#t-046)|Medir solo lecturas escolares válidas en la prueba de capacidad|Media-alta|4|4.00|T-026|
|47|[T-019](#t-019)|Conservar páginas y filtros en materiales de Expo|Media-alta|4|3.00|T-018|
|48|[T-030](#t-030)|Separar chequeo de tipos de pruebas y aplicación|Media-alta|4|3.00|Ninguna|
|49|[T-039](#t-039)|Medir fallos y reintentar avisos internos relevantes|Media-alta|4|3.00|Ninguna|
|50|[T-043](#t-043)|Preparar una ficha verificable de servicio y soporte|Media-alta|4|3.00|T-027, T-035|
|51|[T-044](#t-044)|Verificar el ciclo completo de avisos Android|Media-alta|4|3.00|T-036, T-052|
|52|[T-049](#t-049)|Medir el resultado del primer ciclo de recuperaciones|Media-alta|4|3.00|T-003|
|53|[T-063](#t-063)|Aislar el censo de los fallos de actividad reciente|Media-alta|4|3.00|Ninguna|
|54|[T-062](#t-062)|Separar vigencia de la sesión de pruebas y aserciones del boletín|Media-alta|4|3.00|Ninguna|
|55|[T-045](#t-045)|Cerrar el inventario de licencias de los artefactos entregados|Media-alta|4|2.25|Ninguna|
|56|[T-058](#t-058)|Evaluar una política de scripts estricta sin romper la hidratación|Media-alta|4|2.25|Ninguna|
|57|[T-021](#t-021)|Verificar índices redundantes de User e Institution|Media-baja|1,5|2.67|Ninguna|
|58|[T-055](#t-055)|Retirar las pantallas de ejemplo de Expo|Media-baja|1,5|2.67|T-052|
|59|[T-059](#t-059)|Corregir los textos de entrada y capacitación|Media-baja|1,5|2.67|Ninguna|

## Ola 1 · Máxima

<a id="t-022"></a>

### T-022 · Eliminar la credencial de la URL de conexión móvil

**Máxima · arreglar · App Expo y publicación · G/K · Canal móvil**  
F-022 [VERIFICADO] · S (1,5 h) · Impacto 5 × probabilidad 4 / esfuerzo = 13.33 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Si un intermediario registra la URL, el identificador de sesión podría quedar en registros accesibles a operadores. Prioridad máxima antes de conectar el móvil a datos reales.

**Alcance.** recedu-mobile/src/contexts/SocketContext.tsx y contrato de socket-access.service.ts en Nest. Referencia del hallazgo — M/src/contexts/SocketContext.tsx:49-54, B/src/auth/socket-access.service.ts:64-78, W/contexts/SocketContext.tsx:69. 

**Solución y pasos propuestos**

1. Conservar solo auth en Expo y asegurar el token vigente al reconectar.
2. Inventariar consumidores heredados antes de retirar el fallback del servidor.
3. Registrar únicamente métricas sin valores.
4. No incluir tokens reales ni volcados de URL en pruebas o informes.

**Alternativa descartada.** Redactar solo en nginx, S, no controla los demás intermediarios.

**Aceptación y prueba.** En cliente local con credencial ficticia inspeccionar la forma de conexión, renovación y reconexión en ambos transportes. Ninguna URL contiene credencial, los eventos autorizados siguen llegando.

**Riesgo del cambio.** Clientes antiguos que dependan de la consulta pueden perder reconexión. Fuentes del 01-01-2027 — [o17](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html) · [o19](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) · [o4](https://mas.owasp.org/MASVS/).

**Encargo para Dot**

> T-022 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es eliminar la credencial de la URL de conexión móvil. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a recedu-mobile/src/contexts/SocketContext.tsx y contrato de socket-access.service.ts en Nest. Conservar solo auth en Expo y asegurar el token vigente al reconectar. Inventariar consumidores heredados antes de retirar el fallback del servidor. Registrar únicamente métricas sin valores. No incluir tokens reales ni volcados de URL en pruebas o informes. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. En cliente local con credencial ficticia inspeccionar la forma de conexión, renovación y reconexión en ambos transportes. Ninguna URL contiene credencial, los eventos autorizados siguen llegando. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.


<a id="t-001"></a>

### T-001 · Publicar aviso y política de tratamiento versionados

**Máxima · implementar · Venta y web pública · A/H · Rec**  
F-001 [VERIFICADO] · M (4 h) · Impacto 5 × probabilidad 5 / esfuerzo = 6.25 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Una familia no encuentra antes del contacto finalidades, plazos, responsable ni canal de derechos.

**Alcance.** r.e.c-frontend/app/Contacto, app/(auth) y components/layouts/Footer.tsx. Referencia del hallazgo — W/app/Contacto/page.tsx:55-60, evidencia/rutas.csv. rg -i 'privacidad' W/app W/components B/src sin resultado pertinente. 

**Solución y pasos propuestos**

1. Enlazar en acceso, pie y contacto una página sin sesión con finalidades, derechos, canal, destinatarios y versión aprobada por responsable y abogado.
2. Identificar cookies y terceros.
3. El texto debe corresponder a las finalidades aprobadas, con enlace operativo antes de recoger datos.

**Alternativa descartada.** PDF solo bajo login, S, impide consulta previa y dificulta verificar versión.

**Aceptación y prueba.** Abrir en incógnito y teclado desde los tres orígenes, comprobar texto aprobado y enviar consulta ficticia al canal de ensayo.

**Riesgo del cambio.** Un texto sin aprobación puede ampliar obligaciones o contradecir el contrato. Fuentes del 01-01-2027 — [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3) · [d16](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=53646) · [d18](https://sedeelectronica.sic.gov.co/sites/default/files/estados/072022/RE54172-2021.pdf#page=13) · [g5](https://support.google.com/googleplay/android-developer/answer/10144311) · [a13](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?2.2.2.54.1=&i=76608).

**Encargo para Dot**

> T-001 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es publicar aviso y política de tratamiento versionados. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/app/Contacto, app/(auth) y components/layouts/Footer.tsx. Enlazar en acceso, pie y contacto una página sin sesión con finalidades, derechos, canal, destinatarios y versión aprobada por responsable y abogado. Identificar cookies y terceros. El texto debe corresponder a las finalidades aprobadas, con enlace operativo antes de recoger datos. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Abrir en incógnito y teclado desde los tres orígenes, comprobar texto aprobado y enviar consulta ficticia al canal de ensayo. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-012"></a>

### T-012 · Deshabilitar mensajes libres para el piloto hasta aprobar su gestión

**Máxima · implementar · Mensajes, chat y notificaciones · H/K/L · Rec**  
F-012 [INFERIDO] · M (4 h) · Impacto 5 × probabilidad 4 / esfuerzo = 5.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Un menor que recibe contenido intimidante no tiene una vía demostrada para detener el intercambio y remitir la evidencia al colegio.

**Alcance.** controladores communication y recovery, ambos gateways Nest y clientes web y Expo. Referencia del hallazgo — B/src/communication/communication.controller.ts:104-139, B/src/recovery/recovery.controller.ts:193-235, M/src/hooks/useRecoveryChat.ts:13-48. evidencia/http.csv no contiene denuncias ni bloqueos. 

**Solución y pasos propuestos**

1. Aplicar una bandera institucional por defecto cerrada, compartida por REST, eventos y clientes.
2. Conservar estados estructurados, actividades y acceso autorizado a evidencia histórica.
3. Comunicar el canal escolar de convivencia.
4. Permitir texto libre requiere una decisión posterior independiente del colegio y T-051.

**Alternativa descartada.** Desarrollar moderación completa al arrancar, L por subsistema y atención humana permanente. Reservarla a colegios que asignen responsable.

**Aceptación y prueba.** Colegio A cerrado y B de ensayo, texto nuevo no disponible en A por ningún cliente, sin perder entregas ni históricos. Validar ruta alternativa con el rector.

**Riesgo del cambio.** Una bandera inconsistente puede bloquear entregas o permitir mensajes por otro cliente. Fuentes del 01-01-2027 — [d09](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=52287) · [g2](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en-GB) · [g4](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en-GB).

**Encargo para Dot**

> T-012 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es deshabilitar mensajes libres para el piloto hasta aprobar su gestión. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a controladores communication y recovery, ambos gateways Nest y clientes web y Expo. Aplicar una bandera institucional por defecto cerrada, compartida por REST, eventos y clientes. Conservar estados estructurados, actividades y acceso autorizado a evidencia histórica. Comunicar el canal escolar de convivencia. Permitir texto libre requiere una decisión posterior independiente del colegio y T-051. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Colegio A cerrado y B de ensayo, texto nuevo no disponible en A por ningún cliente, sin perder entregas ni históricos. Validar ruta alternativa con el rector. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-026"></a>

### T-026 · Conciliar dominio, versión, región y almacenamiento antes del piloto

**Máxima · investigar · Servicios, CI y operación · I/M · Rec**  
F-026 [NO VERIFICADO] · M (4 h) · Impacto 5 × probabilidad 4 / esfuerzo = 5.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Probar main no sirve para aprobar un colegio si el tráfico llega a una rama anterior o almacenamiento efímero.

**Alcance.** inventario de alojamiento, DNS, proxy, procesos, volúmenes y docs/operations/servidor.md. Referencia del hallazgo — 00-inventario, Entornos. Render get_service y list_deploys, 01-ene, rama fix/audit-2026-11-11-critical y dos update_failed de ef89eb25. B/docker-compose.yml:9-44 y docs/operations/servidor.md:40-61. 

**Solución y pasos propuestos**

1. Recoger exportaciones saneadas del panel de DNS, proxy, supervisor, proveedor de base y rutas de volumen.
2. Conciliar dominio, entorno, commit, última migración y responsable.
3. Separar producción, ensayo y recursos sin uso.
4. No apagar nada.
5. Separar recursos de desarrollo y servicio efectivo. No sondear dominios ni cambiar servicios.

**Alternativa descartada.** Inferir infraestructura del README, S, confunde PostgreSQL local, proyecto Neon y VPS.

**Aceptación y prueba.** Mapa revisado por el propietario con un origen y versión justificados por dominio. Identificar cada volumen y las dos bases alegadas o descartar su existencia con evidencia administrativa.

**Riesgo del cambio.** Confundir una infraestructura abandonada con el servicio real conduce a decisiones de continuidad equivocadas. Fuentes del 01-01-2027 — [a28](https://render.com/docs/free) · [v21](https://nextjs.org/docs/app/api-reference/config/next-config-js/deploymentId).

**Encargo para Dot**

> T-026 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es conciliar dominio, versión, región y almacenamiento antes del piloto. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a inventario de alojamiento, DNS, proxy, procesos, volúmenes y docs/operations/servidor.md. Recoger exportaciones saneadas del panel de DNS, proxy, supervisor, proveedor de base y rutas de volumen. Conciliar dominio, entorno, commit, última migración y responsable. Separar producción, ensayo y recursos sin uso. No apagar nada. Separar recursos de desarrollo y servicio efectivo. No sondear dominios ni cambiar servicios. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Mapa revisado por el propietario con un origen y versión justificados por dominio. Identificar cada volumen y las dos bases alegadas o descartar su existencia con evidencia administrativa. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-041"></a>

### T-041 · Condicionar el alta real al acuerdo de tratamiento

**Máxima · investigar · Alta y administración institucional · H/A · Rec**  
F-041 [NO VERIFICADO] · M (4 h) · Impacto 5 × probabilidad 4 / esfuerzo = 5.00 · Dependencias — T-001.

**Riesgo de aplazarla.** Importar datos antes de definir fines e instrucciones impide demostrar con qué autoridad opera Rec.

**Alcance.** expediente contractual, matriz de fines y control de alta de institución. Referencia del hallazgo — R/B/prisma/schema.prisma:201-224 y git ls-files en R sin contrato o anexo de transmisión. [a13] art. 2.2.2.25.5.2. 

**Solución y pasos propuestos**

1. Preparar ficha por finalidad y anexar contrato SaaS y transmisión, seguridad, soporte, encargos posteriores, devolución, eliminación y notificación.
2. Exigir constancia aprobada antes de habilitar datos reales.
3. Validación del abogado y firma fuera de desarrollo.
4. Solo preparar control y expediente con documentos saneados. Obtener dictamen separado. No firmar en nombre del dueño.

**Alternativa descartada.** Aceptar solo términos web, S, no acredita instrucciones ni compromisos de cada colegio.

**Aceptación y prueba.** Simular un colegio sin anexo y otro con versión, responsables y vigencia. El primero solo opera en demo. Para producción exigir evidencia firmada en custodia privada y revisión de proveedores.

**Riesgo del cambio.** Atribuir todas las finalidades al colegio puede ocultar obligaciones propias de Rec. Fuentes del 01-01-2027 — [a13](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?2.2.2.54.1=&i=76608) · [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3) · [d16](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=53646) · [d10](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma_pdf.php?i=4276) · [d04](https://www.cancilleria.gov.co/normograma/compilacion/docs/decreto_1074_2015.htm) · [y6](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=53646).

**Encargo para Dot**

> T-041 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es condicionar el alta real al acuerdo de tratamiento. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-001. Acota la tarea a expediente contractual, matriz de fines y control de alta de institución. Preparar ficha por finalidad y anexar contrato SaaS y transmisión, seguridad, soporte, encargos posteriores, devolución, eliminación y notificación. Exigir constancia aprobada antes de habilitar datos reales. Validación del abogado y firma fuera de desarrollo. Solo preparar control y expediente con documentos saneados. Obtener dictamen separado. No firmar en nombre del dueño. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Simular un colegio sin anexo y otro con versión, responsables y vigencia. El primero solo opera en demo. Para producción exigir evidencia firmada en custodia privada y revisión de proveedores. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-042"></a>

### T-042 · Validar el respaldo del tratamiento antes de importar menores

**Máxima · implementar · Usuarios, perfiles e importación · H/G · Rec**  
F-042 [NO VERIFICADO] · M (4 h) · Impacto 5 × probabilidad 4 / esfuerzo = 5.00 · Dependencias — T-041.

**Riesgo de aplazarla.** Una lista de matriculados podría reutilizarse para ligas o mensajes sin autorización aplicable ni escucha del menor.

**Alcance.** planilla de control del colegio y autorización operativa de lotes en secretaría. Referencia del hallazgo — R/B/prisma/schema.prisma:132-181 y evidencia/modelos.csv, sin modelo específico de autorización. [d05] y [d06] arts. 8 y 9. 

**Solución y pasos propuestos**

1. Crear control operativo por lote y finalidad con referencia a la evidencia en el colegio, fecha, representante habilitado, evaluación de interés superior, escucha según madurez y excepciones validadas.
2. Separar funciones opcionales y revocación.
3. Autorizar únicamente la prueba sintética. La decisión jurídica y la custodia pertenecen a los responsables designados.

**Alternativa descartada.** Archivar escaneos en Rec, L más custodia y exposición de documentos, innecesario si el colegio mantiene prueba recuperable.

**Aceptación y prueba.** Una muestra válida, una incompleta y una revocación. Retener solo filas habilitadas para cada finalidad sin habilitar usos opcionales. Registrar quién validó, recuperar soporte por referencia y bloquear pendientes.

**Riesgo del cambio.** Pedir copias de documentos familiares aumentaría innecesariamente los datos custodiados. Fuentes del 01-01-2027 — [d05](https://sedeelectronica.sic.gov.co/sites/default/files/normatividad/Concepto_15-120296.pdf#page=7) · [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3) · [d06](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=22106) · [a13](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?2.2.2.54.1=&i=76608).

**Encargo para Dot**

> T-042 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es validar el respaldo del tratamiento antes de importar menores. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-041. Acota la tarea a planilla de control del colegio y autorización operativa de lotes en secretaría. Crear control operativo por lote y finalidad con referencia a la evidencia en el colegio, fecha, representante habilitado, evaluación de interés superior, escucha según madurez y excepciones validadas. Separar funciones opcionales y revocación. Autorizar únicamente la prueba sintética. La decisión jurídica y la custodia pertenecen a los responsables designados. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Una muestra válida, una incompleta y una revocación. Retener solo filas habilitadas para cada finalidad sin habilitar usos opcionales. Registrar quién validó, recuperar soporte por referencia y bloquear pendientes. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-025"></a>

### T-025 · Verificar y documentar la revocación de material histórico

**Máxima · investigar · Datos, restauración y retención · G/I · Rec**  
F-025 [NO VERIFICADO] · M (4 h) · Impacto 5 × probabilidad 3 / esfuerzo = 3.75 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Si hubo secretos válidos y persisten, eliminar el archivo del árbol no corta el acceso. Es una condición de habilitación por confirmar, no una filtración declarada.

**Alcance.** historial de ambos repositorios y registro privado de rotaciones de proveedores. Referencia del hallazgo — git log --all --diff-filter=A --name-only sobre B/.env y W/.env.local los ubica en 80c5c38, B/.env.test en 9f65568. M/.env.local en 9d8f5700 y 1903bdbf. evidencia/rastreo.txt P6, git log de nombres repetido. No se leyeron valores de .env. 

**Solución y pasos propuestos**

1. Catalogar ruta, commit, servicio y fecha sin leer valores de entorno ni copiar secretos.
2. Conciliar con bitácora del proveedor y solicitar rotación supervisada de cada credencial no descartada en una intervención separada autorizada.
3. Revisar metadatos de B/.env, W/.env.local, B/.env.test y la ruta de entorno móvil, sin leer valores ni revocar nada.

**Alternativa descartada.** Reescribir Git primero, L, interrumpe ramas y no invalida material ya copiado.

**Aceptación y prueba.** Matriz privada con dueño y evidencia de sustitución o justificación de no secreto por categoría. Repetir guard del árbol. Mantener bloqueo si falta confirmación. Sin reescritura ni cambios en producción en esta tarea.

**Riesgo del cambio.** Una revocación sin secuencia puede interrumpir servicios o invalidar sesiones. Esta tarea solo investiga. Fuentes del 01-01-2027 — [v10](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) · [o16](https://cheatsheetseries.owasp.org/cheatsheets/Dependency_Graph_SBOM_Cheat_Sheet.html).

**Encargo para Dot**

> T-025 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es verificar y documentar la revocación de material histórico. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a historial de ambos repositorios y registro privado de rotaciones de proveedores. Catalogar ruta, commit, servicio y fecha sin leer valores de entorno ni copiar secretos. Conciliar con bitácora del proveedor y solicitar rotación supervisada de cada credencial no descartada en una intervención separada autorizada. Revisar metadatos de B/.env, W/.env.local, B/.env.test y la ruta de entorno móvil, sin leer valores ni revocar nada. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Matriz privada con dueño y evidencia de sustitución o justificación de no secreto por categoría. Repetir guard del árbol. Mantener bloqueo si falta confirmación. Sin reescritura ni cambios en producción en esta tarea. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-015"></a>

### T-015 · Congelar la política aplicable al cierre

**Máxima · arreglar · Evaluación y cierre · F/L · Rec**  
F-015 [VERIFICADO] · L (16 h) · Impacto 5 × probabilidad 4 / esfuerzo = 1.25 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Con las mismas cinco notas, periodo CLOSED y sin otro activo, la materia y el resumen sin definitiva manual pasaron de 3 a 4 y volvieron a 3. Un colegio podría ver una lectura histórica distinta después de reajustar sus pesos.

**Alcance.** r.e.c-backend/src/academic/academic.service.ts, src/performance/performance.service.ts, prisma/schema.prisma y reporte docente. Referencia del hallazgo — R/B/src/performance/performance.service.ts:1152-1172,1440-1456,1553-1603 y R/B/src/academic/academic.service.ts:226-284. Dos ejecuciones PostgreSQL independientes (difalfa y difbeta, evidencia/diferencial.txt). Tercera ejecución difgamma con 11 consultas, evidencia/consultas.txt. Resultado idéntico. 

**Solución y pasos propuestos**

1. Fijar la regla vigente para cada periodo al cerrarlo.
2. Reutilizarla en cálculo individual, grupal y exportación.
3. Dejar los históricos sin regla identificados para conciliación con secretaría.
4. Preservar definitivas explícitas.
5. Con CLOSED, repetir 30/30/30/5/5 → 60/10/20/5/5 → 30/30/30/5/5 con definitiva nula y luego definitiva 4. No recalcular el pasado sin evidencia.

**Alternativa descartada.** Bloquear cambios de política después del primer cierre, S. Sirve como contención de piloto pero impediría aplicar un nuevo SIEE a periodos futuros.

**Aceptación y prueba.** En PostgreSQL local repetir evidencia/diferencial.txt con notas 5,1,3,3,3 y ambos juegos de pesos. En CLOSED y en ambos modos, materia, resumen y exportación permanecen iguales antes y después, con y sin definitiva manual. En abierto se aplica la política permitida. Una corrección autorizada deja actor, fecha, valor anterior y motivo.

**Riesgo del cambio.** Un relleno retroactivo sin soporte puede inventar una historia académica. Fuentes del 01-01-2027 — [d07](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=77913) · [d17](https://www.mineducacion.gov.co/1780/w3-article-187765.html?_noredirect=1).

**Encargo para Dot**

> T-015 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es congelar la política aplicable al cierre. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-backend/src/academic/academic.service.ts, src/performance/performance.service.ts, prisma/schema.prisma y reporte docente. Fijar la regla vigente para cada periodo al cerrarlo. Reutilizarla en cálculo individual, grupal y exportación. Dejar los históricos sin regla identificados para conciliación con secretaría. Preservar definitivas explícitas. Con CLOSED, repetir 30/30/30/5/5 → 60/10/20/5/5 → 30/30/30/5/5 con definitiva nula y luego definitiva 4. No recalcular el pasado sin evidencia. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. En PostgreSQL local repetir evidencia/diferencial.txt con notas 5,1,3,3,3 y ambos juegos de pesos. En CLOSED y en ambos modos, materia, resumen y exportación permanecen iguales antes y después, con y sin definitiva manual. En abierto se aplica la política permitida. Una corrección autorizada deja actor, fecha, valor anterior y motivo. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-027"></a>

### T-027 · Ensayar restauración de datos y adjuntos con reloj

**Máxima · investigar · Datos, restauración y retención · I/F · Rec**  
F-027 [NO VERIFICADO] · L (16 h) · Impacto 5 × probabilidad 4 / esfuerzo = 1.25 · Dependencias — T-026.

**Riesgo de aplazarla.** Una copia de la base sin uploads deja entregas sin documentos al restaurar. Máxima hasta demostrar recuperación de ambos soportes.

**Alcance.** scripts/backup-database.sh, backup-uploads.sh, restore-database.sh y restore-uploads.sh, solo en entorno desechable. Referencia del hallazgo — docs/operations/servidor.md:46-57 y scripts/backup-database.sh, backup-uploads.sh, restore-database.sh y restore-uploads.sh. git ls-files .github/workflows solo ci.yml P6, evidencia/restauracion.txt, comparación de tablas por huella sobre laboratorio local. 

**Solución y pasos propuestos**

1. Usar entorno nuevo, dos instituciones sintéticas, adjuntos y dos cortes.
2. Respaldar de forma coherente, cifrar fuera del host, recuperar en destino vacío y comprobar sumas y vínculos.
3. Medir tiempo y ventana perdida y obtener evidencia separada del calendario real.
4. No acceder a datos reales, no ejecutar restauraciones destructivas. Usar solo destino local nuevo y vacío.

**Alternativa descartada.** Confiar solo en instantánea de PostgreSQL, S, no cubre archivos. PITR gestionado tendría costo mensual y tampoco sustituye los adjuntos.

**Aceptación y prueba.** Conciliar recuentos, notas cerradas y archivos por colegio. Probar una copia incompleta. Proponer al piloto RPO 24 h y RTO 4 h como límites negociables, no garantizarlos hasta medir. Nunca restaurar sobre el origen.

**Riesgo del cambio.** Elegir un destino equivocado puede afectar datos. Exigir aislamiento y nombres de ensayo inequívocos. Fuentes del 01-01-2027 — [v9](https://www.postgresql.org/docs/current/app-pgdump.html) · [a29](https://www.postgresql.org/docs/17/continuous-archiving.html).

**Encargo para Dot**

> T-027 · Máxima. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es ensayar restauración de datos y adjuntos con reloj. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-026. Acota la tarea a scripts/backup-database.sh, backup-uploads.sh, restore-database.sh y restore-uploads.sh, solo en entorno desechable. Usar entorno nuevo, dos instituciones sintéticas, adjuntos y dos cortes. Respaldar de forma coherente, cifrar fuera del host, recuperar en destino vacío y comprobar sumas y vínculos. Medir tiempo y ventana perdida y obtener evidencia separada del calendario real. No acceder a datos reales, no ejecutar restauraciones destructivas. Usar solo destino local nuevo y vacío. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Conciliar recuentos, notas cerradas y archivos por colegio. Probar una copia incompleta. Proponer al piloto RPO 24 h y RTO 4 h como límites negociables, no garantizarlos hasta medir. Nunca restaurar sobre el origen. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

## Ola 2 · Alta

<a id="t-011"></a>

### T-011 · Fijar la zona escolar de los plazos de recuperación

**Alta · arreglar · Recuperación y plazos · B/L · Rec**  
F-011 [VERIFICADO] · S (1,5 h) · Impacto 4 × probabilidad 4 / esfuerzo = 10.67 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Una familia con equipo en UTC recibe una fecha de cierre distinta y puede interpretar que tiene un día adicional.

**Alcance.** RecoveryCountdownBanner.tsx, configuración de recuperaciones y formateo de plazos. Referencia del hallazgo — W/components/layouts/RecoveryCountdownBanner.tsx:87-95. evidencia/reloj.txt, función extraída en Node con TZ America/Bogota y UTC, 2027-01-02T04:30Z da 1 enero 23:30 y 2 enero 04:30. 

**Solución y pasos propuestos**

1. Centralizar Intl.DateTimeFormat con America/Bogota y etiqueta hora de Colombia.
2. Recorrer el alta en secretaría y la vista estudiantil.
3. Conservar UTC para transporte.

**Alternativa descartada.** Usar zona del equipo con etiqueta, S, exige conversión mental y dificulta conciliar el calendario escolar.

**Aceptación y prueba.** Renderizar un instante cercano a medianoche en UTC, Bogotá y Madrid. Igual día escolar y cuenta atrás, comprobar instante anterior, exacto y posterior al cierre.

**Riesgo del cambio.** Convertir dos veces los registros ya normalizados puede desplazar el vencimiento. Fuentes del 01-01-2027 — [d07](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=77913) · [a15](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat).

**Encargo para Dot**

> T-011 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es fijar la zona escolar de los plazos de recuperación. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a RecoveryCountdownBanner.tsx, configuración de recuperaciones y formateo de plazos. Centralizar Intl.DateTimeFormat con America/Bogota y etiqueta hora de Colombia. Recorrer el alta en secretaría y la vista estudiantil. Conservar UTC para transporte. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Renderizar un instante cercano a medianoche en UTC, Bogotá y Madrid. Igual día escolar y cuenta atrás, comprobar instante anterior, exacto y posterior al cierre. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-024"></a>

### T-024 · Validar el origen HTTPS en la compilación de distribución

**Alta · arreglar · App Expo y publicación · K/I · Canal móvil**  
F-024 [VERIFICADO] · S (1,5 h) · Impacto 4 × probabilidad 4 / esfuerzo = 10.67 · Dependencias — T-025.

**Riesgo de aplazarla.** Un binario sin variable pública válida intentaría conectar al propio teléfono. El empaquetado JS puede pasar sin detectar ese destino.

**Alcance.** recedu-mobile/src/api/client.ts, app.json y perfiles de distribución de ensayo. Referencia del hallazgo — M/src/api/client.ts:7-15 y M/app.json:1-33. Árbol de M con .env.local versionado pero excluido del laboratorio. 

**Solución y pasos propuestos**

1. Separar desarrollo y distribución.
2. Fallar antes de empaquetar si falta origen autorizado por perfil.
3. Mantener loopback solo para pruebas locales.
4. Dejar de versionar el archivo local tras la revisión de T-025.

**Alternativa descartada.** Origen fijo en código, S, obliga a recompilar para alternar entornos y facilita confundirlos.

**Aceptación y prueba.** Perfiles sintéticos vacío, local, HTTPS de pruebas y HTTPS autorizado. Solo perfiles válidos empaquetan. No hacer peticiones reales.

**Riesgo del cambio.** Un perfil mal configurado puede bloquear compilaciones internas legítimas. Fuentes del 01-01-2027 — [a21](https://docs.expo.dev/build/setup/) · [o4](https://mas.owasp.org/MASVS/).

**Encargo para Dot**

> T-024 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es validar el origen HTTPS en la compilación de distribución. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-025. Acota la tarea a recedu-mobile/src/api/client.ts, app.json y perfiles de distribución de ensayo. Separar desarrollo y distribución. Fallar antes de empaquetar si falta origen autorizado por perfil. Mantener loopback solo para pruebas locales. Dejar de versionar el archivo local tras la revisión de T-025. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Perfiles sintéticos vacío, local, HTTPS de pruebas y HTTPS autorizado. Solo perfiles válidos empaquetan. No hacer peticiones reales. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-048"></a>

### T-048 · Alinear la promesa de recuperaciones con la demostración

**Alta · arreglar · Venta y web pública · A/D/L · Rec**  
F-048 [VERIFICADO] · S (1,5 h) · Impacto 4 × probabilidad 4 / esfuerzo = 10.67 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Un rector lee una promesa de automatización y cumplimiento en los metadatos que el texto de la misma página evita respaldar.

**Alcance.** r.e.c-frontend/app/funcionalidades/recuperaciones-academicas/page.tsx. Referencia del hallazgo — R/W/app/funcionalidades/recuperaciones-academicas/page.tsx:10-17,97-105. Comparar metadata.description con el párrafo tras h1. 

**Solución y pasos propuestos**

1. Unificar título, descripción, Open Graph y texto visible alrededor de solicitud, estado y seguimiento disponibles.
2. Retirar atribuciones de cumplimiento automático.
3. Revisar vista previa y tarjetas enlazadas.

**Alternativa descartada.** Construir asignación universal antes de vender, L por SIEE y riesgo de clasificaciones erróneas.

**Aceptación y prueba.** Renderizar la ruta local y cotejar HTML, metadatos y texto visible. Ningún texto ofrece certificación o asignación automática. Demostrar cada verbo al rector con datos ficticios.

**Riesgo del cambio.** Un cambio de metadatos puede reducir tráfico poco cualificado. Vigilar búsquedas relevantes. Fuentes del 01-01-2027 — [s21](https://developers.google.com/search/docs/appearance/title-link) · [d07](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=77913).

**Encargo para Dot**

> T-048 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es alinear la promesa de recuperaciones con la demostración. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/app/funcionalidades/recuperaciones-academicas/page.tsx. Unificar título, descripción, Open Graph y texto visible alrededor de solicitud, estado y seguimiento disponibles. Retirar atribuciones de cumplimiento automático. Revisar vista previa y tarjetas enlazadas. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Renderizar la ruta local y cotejar HTML, metadatos y texto visible. Ningún texto ofrece certificación o asignación automática. Demostrar cada verbo al rector con datos ficticios. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-031"></a>

### T-031 · Definir retención y producir inventario de vencimientos en seco

**Alta · implementar · Datos, restauración y retención · H/F · Rec**  
F-031 [VERIFICADO] · M (4 h) · Impacto 5 × probabilidad 4 / esfuerzo = 5.00 · Dependencias — T-001.

**Riesgo de aplazarla.** Al vencer un contrato pueden quedar perfiles, IP, artefactos o evaluaciones sin política documentada de devolución, bloqueo y eliminación.

**Alcance.** PrismaService, catálogo de tablas y reglas de adjuntos, auditoría y copias. Referencia del hallazgo — B/src/prisma/prisma.service.ts:31-43,138-158, B/prisma/schema.prisma:985-1001 y scripts/backup-uploads.sh. 

**Solución y pasos propuestos**

1. Por clase separar registro oficial, refuerzo, mensajes, dispositivos, bitácoras y respaldo.
2. Asignar titular de decisión, evento inicial, plazo acordado, bloqueo y prueba de eliminación diferida.
3. Generar solo listado agregado sin borrar.

**Alternativa descartada.** Cron global de borrado, M, podría destruir expedientes sujetos a conservación.

**Aceptación y prueba.** Simular terminación y solicitud de supresión con y sin deber de conservación. Verificar que el inventario incluye backups y que el modo de prueba escribe cero registros de negocio.

**Riesgo del cambio.** Aplicar un plazo uniforme puede eliminar un registro obligatorio. Limitarse a simulación. Fuentes del 01-01-2027 — [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3) · [d16](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=53646) · [d07](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=77913).

**Encargo para Dot**

> T-031 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es definir retención y producir inventario de vencimientos en seco. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-001. Acota la tarea a PrismaService, catálogo de tablas y reglas de adjuntos, auditoría y copias. Por clase separar registro oficial, refuerzo, mensajes, dispositivos, bitácoras y respaldo. Asignar titular de decisión, evento inicial, plazo acordado, bloqueo y prueba de eliminación diferida. Generar solo listado agregado sin borrar. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Simular terminación y solicitud de supresión con y sin deber de conservación. Verificar que el inventario incluye backups y que el modo de prueba escribe cero registros de negocio. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-032"></a>

### T-032 · Establecer el trámite de consultas, corrección y supresión

**Alta · implementar · Datos, restauración y retención · H/M · Rec**  
F-032 [INFERIDO] · M (4 h) · Impacto 5 × probabilidad 4 / esfuerzo = 5.00 · Dependencias — T-001.

**Riesgo de aplazarla.** Una consulta de un acudiente podría confundirse con soporte, no acreditar representación o quedar sin respuesta en término.

**Alcance.** canal privado de solicitudes, usuarios, custodia de expedientes y responsable del colegio. Referencia del hallazgo — evidencia/http.csv y modelos.csv, B/src/users/users.controller.ts y W/app/Contacto/page.tsx:55-60,140-145. [d02]. 

**Solución y pasos propuestos**

1. Preparar registro protegido de casos con radicación, institución, verificación de representación, clasificación, vencimiento hábil, exportación segura y motivo de conservación.
2. Escalar al responsable y prohibir entrega por email sin validar.

**Alternativa descartada.** Portal nuevo, L y mayor superficie para divulgar datos antes de acordar la identidad del solicitante.

**Aceptación y prueba.** Ensayar consulta de representante válido, rechazo de tercero, corrección y retención legal. Cronómetro de 10 y 15 días hábiles ordinarios y prórrogas motivadas según 03.

**Riesgo del cambio.** Una verificación débil del solicitante podría entregar datos a la persona incorrecta. Fuentes del 01-01-2027 — [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3) · [v31](https://sedeelectronica.sic.gov.co/sites/default/files/normatividad/Ley_1581_2012.pdf#page=7).

**Encargo para Dot**

> T-032 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es establecer el trámite de consultas, corrección y supresión. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-001. Acota la tarea a canal privado de solicitudes, usuarios, custodia de expedientes y responsable del colegio. Preparar registro protegido de casos con radicación, institución, verificación de representación, clasificación, vencimiento hábil, exportación segura y motivo de conservación. Escalar al responsable y prohibir entrega por email sin validar. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Ensayar consulta de representante válido, rechazo de tercero, corrección y retención legal. Cronómetro de 10 y 15 días hábiles ordinarios y prórrogas motivadas según 03. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-036"></a>

### T-036 · Aprobar el mapa de terceros activos y su base de tratamiento

**Alta · investigar · Servicios, CI y operación · H/I · Rec**  
F-036 [NO VERIFICADO] · M (4 h) · Impacto 5 × probabilidad 4 / esfuerzo = 5.00 · Dependencias — T-026.

**Riesgo de aplazarla.** Al activarse correo, trazas o avisos, direcciones o identificadores pueden salir del país sin constancia de destinatario, instrucciones o salvaguarda.

**Alcance.** mail.service.ts, firebase-admin.service.ts, módulos Sentry, alojamiento y fichas de proveedores. Referencia del hallazgo — B/src/main.ts:36-52, B/src/common/sentry-data-collection.ts:5-17, B/src/mail/mail.service.ts:51-60, B/src/services/firebase-admin.service.ts:27-43,47-68 y 00-inventario. 

**Solución y pasos propuestos**

1. Recopilar subprocesadores, finalidades, país, contrato, retención y respuesta a incidente.
2. Clasificar quién decide finalidad y diferenciar encargo de transferencia.
3. Mantener apagado cada canal opcional sin validación.
4. Si no hay contrato recuperable, dejar el proveedor como pendiente y el canal bloqueado en la decisión de salida.

**Alternativa descartada.** Aceptar los términos genéricos de cada proveedor, S, deja sin resolver el rol y las instrucciones del colegio.

**Aceptación y prueba.** Matriz firmada con proveedor o evidencia de apagado y captura sintética en staging sin cuerpo, correo, datos de salud o credenciales en telemetría.

**Riesgo del cambio.** Clasificar un proveedor como mero encargado sin soporte deja usos propios fuera del análisis. Fuentes del 01-01-2027 — [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3) · [a13](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?2.2.2.54.1=&i=76608) · [a14](https://sedeelectronica.sic.gov.co/sites/default/files/normatividad/052020/Ti%CC%81tulo%20V%20Proteccion%20Datos%20Circular%2003%20del%2030%20de%20marzo%202020%29.pdf#page=20) · [v12](https://docs.sentry.io/security-legal-pii/scrubbing/server-side-scrubbing/).

**Encargo para Dot**

> T-036 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es aprobar el mapa de terceros activos y su base de tratamiento. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-026. Acota la tarea a mail.service.ts, firebase-admin.service.ts, módulos Sentry, alojamiento y fichas de proveedores. Recopilar subprocesadores, finalidades, país, contrato, retención y respuesta a incidente. Clasificar quién decide finalidad y diferenciar encargo de transferencia. Mantener apagado cada canal opcional sin validación. Si no hay contrato recuperable, dejar el proveedor como pendiente y el canal bloqueado en la decisión de salida. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Matriz firmada con proveedor o evidencia de apagado y captura sintética en staging sin cuerpo, correo, datos de salud o credenciales en telemetría. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-040"></a>

### T-040 · Ensayar la notificación de un incidente escolar

**Alta · implementar · Servicios, CI y operación · H/I/M · Rec**  
F-040 [NO VERIFICADO] · M (4 h) · Impacto 5 × probabilidad 4 / esfuerzo = 5.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Si se notifica una divulgación el viernes, nadie puede probar inicio del plazo, destinatario o radicación.

**Alcance.** procedimiento de incidentes de Rec y colegio, bitácora restringida y simulación de canal SIC. Referencia del hallazgo — git ls-files sobre R filtrado por incident, tratami, privac, contrat y consent, sin protocolo. [d01] título V y [d02] arts. 17-18. 

**Solución y pasos propuestos**

1. Identificar Responsable y Encargado por finalidad.
2. Definir contacto y suplencia, registro de detección y puesta en conocimiento, contención, aviso inmediato al colegio y radicación por el canal SIC aplicable.
3. Documentar evaluación y cierre.
4. No enviar correos a terceros ni reportes reales.

**Alternativa descartada.** Plataforma GRC con licencia y operación L, innecesaria para ensayar un solo colegio.

**Aceptación y prueba.** Simulacro ficticio con festivo y suplente calcula 15 días hábiles según circular, guarda acuses ficticios, evidencia mínima y canal por rol. No enviar reportes reales.

**Riesgo del cambio.** Una simulación con destinatarios reales puede generar un aviso indebido. Fuentes del 01-01-2027 — [d01](https://sedeelectronica.sic.gov.co/sites/default/files/normatividad/092022/T%C3%ADtulo%20V%20Versi%C3%B3n%2029-09-2022.pdf#page=19) · [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3).

**Encargo para Dot**

> T-040 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es ensayar la notificación de un incidente escolar. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a procedimiento de incidentes de Rec y colegio, bitácora restringida y simulación de canal SIC. Identificar Responsable y Encargado por finalidad. Definir contacto y suplencia, registro de detección y puesta en conocimiento, contención, aviso inmediato al colegio y radicación por el canal SIC aplicable. Documentar evaluación y cierre. No enviar correos a terceros ni reportes reales. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Simulacro ficticio con festivo y suplente calcula 15 días hábiles según circular, guarda acuses ficticios, evidencia mínima y canal por rol. No enviar reportes reales. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-018"></a>

### T-018 · Paginar recuperaciones y resolver el detalle por identificador

**Alta · arreglar · Recuperación y plazos · K/L · Canal móvil**  
F-018 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 5 / esfuerzo = 5.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Con 21 solicitudes, abrir una que quedó fuera de la primera página puede mostrarla como inexistente.

**Alcance.** recedu-mobile/src/api/recovery.ts, recuperaciones/index.tsx y [id].tsx. Referencia del hallazgo — M/src/api/recovery.ts:57-73, M/app/(app)/(tabs)/recuperaciones/[id].tsx:119-120 e index.tsx:145. B/src/recovery/recovery.service.ts:659-693, B/src/common/dto/pagination.dto.ts:29-37. 

**Solución y pasos propuestos**

1. Preservar meta y filtros de estudiante y grupo.
2. Consumir el detalle autorizado si existe, en otro caso recorrer páginas bajo demanda con límite y cancelación.
3. Distinguir ausencia, acceso y error.

**Alternativa descartada.** Descargar siempre todo el historial, M, eleva consumo y tiempo de apertura en gama baja.

**Aceptación y prueba.** Probar 0, 20, 21 y 41 registros, entrar al más antiguo desde enlace y cambiar de cuenta durante la petición. No dejar estado ajeno ni duplicados.

**Riesgo del cambio.** Solicitudes paralelas sin límite pueden consumir datos y mostrar respuestas obsoletas. Fuentes del 01-01-2027 — [v34](https://developer.android.com/topic/architecture?authuser=7) · [v19](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Testing_Automation.html).

**Encargo para Dot**

> T-018 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es paginar recuperaciones y resolver el detalle por identificador. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a recedu-mobile/src/api/recovery.ts, recuperaciones/index.tsx y [id].tsx. Preservar meta y filtros de estudiante y grupo. Consumir el detalle autorizado si existe, en otro caso recorrer páginas bajo demanda con límite y cancelación. Distinguir ausencia, acceso y error. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Probar 0, 20, 21 y 41 registros, entrar al más antiguo desde enlace y cambiar de cuenta durante la petición. No dejar estado ajeno ni duplicados. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-005"></a>

### T-005 · Retirar contraseña opcional del alta masiva

**Alta · quitar · Usuarios, perfiles e importación · G/H · Rec**  
F-005 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Secretaría puede conservar en correo, Excel o respaldo una copia de la contraseña elegida para varios alumnos.

**Alcance.** r.e.c-frontend/lib/bulk-import.ts, registro-masivo, DTO y servicio users de Nest. Referencia del hallazgo — W/lib/bulk-import.ts:15-23,76-84,145-146, W/app/(dashboard)/secretaria/registro-masivo/page.tsx:118-119, B/src/users/users.service.ts:325-326,737-769. 

**Solución y pasos propuestos**

1. Rechazar la columna con mensaje de migración antes de leer valores de CSV, JSON o XLSX.
2. Ajustar el contrato de lote y plantillas, mantener generación individual, canal privado y cambio inicial.

**Alternativa descartada.** Conservarla con advertencia, S, no retira las copias de origen.

**Aceptación y prueba.** Probar tres formatos, rechazo de columna, éxito parcial, segundo envío sin repetir altas y ausencia de credenciales en exportación y logs.

**Riesgo del cambio.** Cambiar la plantilla sin transición puede romper archivos de matrícula preparados. Fuentes del 01-01-2027 — [o19](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) · [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3).

**Encargo para Dot**

> T-005 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es retirar contraseña opcional del alta masiva. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/lib/bulk-import.ts, registro-masivo, DTO y servicio users de Nest. Rechazar la columna con mensaje de migración antes de leer valores de CSV, JSON o XLSX. Ajustar el contrato de lote y plantillas, mantener generación individual, canal privado y cambio inicial. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Probar tres formatos, rechazo de columna, éxito parcial, segundo envío sin repetir altas y ausencia de credenciales en exportación y logs. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-016"></a>

### T-016 · Hacer atómica la edición del seguimiento

**Reserva de Dot.** Revisar primero c72 y su PR. Si se integró con la prueba transaccional, cerrar por evidencia.

**Alta · arreglar · Seguimiento, ligas y feedback · E/F · Rec**  
F-016 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Si falla la inserción tras borrar fortalezas o mejoras, una observación puede quedar incompleta aun cuando el docente vea error.

**Alcance.** r.e.c-backend/src/communication/communication.service.ts, escritura del seguimiento y pruebas de integración. Referencia del hallazgo — B/src/communication/communication.service.ts:230-277. rg '\$transaction' sobre el servicio no devolvió coincidencia. 

**Solución y pasos propuestos**

1. Validar alcance con el actor y ejecutar reemplazo de ambas colecciones y cambios de cabecera en una sola transacción Prisma.
2. Conservar orden y distinguir omitir de vaciar.

**Alternativa descartada.** Compensar desde React, M, no recupera el estado previo si cambia la sesión o falla la red.

**Aceptación y prueba.** Prueba de integración en base desechable con error simulado entre listas y al final. Cabecera y ambas listas intactas, éxito ordenado y rechazo fuera del grupo.

**Riesgo del cambio.** Una transacción amplia puede aumentar contención durante el cierre. Fuentes del 01-01-2027 — [v19](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Testing_Automation.html) · [v9](https://www.postgresql.org/docs/current/app-pgdump.html).

**Encargo para Dot**

> T-016 · Alta. Reservada a Dot para el posible ciclo 72. Revisar su PR antes de intervenir. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es hacer atómica la edición del seguimiento. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-backend/src/communication/communication.service.ts, escritura del seguimiento y pruebas de integración. Validar alcance con el actor y ejecutar reemplazo de ambas colecciones y cambios de cabecera en una sola transacción Prisma. Conservar orden y distinguir omitir de vaciar. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Prueba de integración en base desechable con error simulado entre listas y al final. Cabecera y ambas listas intactas, éxito ordenado y rechazo fuera del grupo. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-020"></a>

### T-020 · Distinguir cero, parcial y sin conexión por tarjeta

**Alta · arreglar · Paneles, navegación y ayuda · B/K · Canal móvil**  
F-020 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — T-018.

**Riesgo de aplazarla.** Si falla la red de recuperaciones o feedback, la pantalla calcula cero pendientes. Además un total basado en length puede ser solo la primera página.

**Alcance.** recedu-mobile/src/hooks/useDashboardData.ts y src/api/communication.ts. Referencia del hallazgo — M/src/hooks/useDashboardData.ts:30,101-121,143. M/src/api/communication.ts:23-40. 

**Solución y pasos propuestos**

1. Conservar estado independiente y fecha de última lectura.
2. Obtener totales del filtro correcto mediante meta o consulta agregada con alcance del actor.
3. No inferir pendientes del total sin filtrar.
4. Reintento por tarjeta.

**Alternativa descartada.** Fallar la pantalla entera, S, oculta módulos sanos.

**Aceptación y prueba.** Simular error de una API, red intermitente, 21 pendientes y cero reales. Mostrar indisponible cuando corresponda, sin totales ficticios al cambiar de sesión.

**Riesgo del cambio.** Un total sin aplicar el filtro correcto puede ocultar trabajo pendiente. Fuentes del 01-01-2027 — [v34](https://developer.android.com/topic/architecture?authuser=7).

**Encargo para Dot**

> T-020 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es distinguir cero, parcial y sin conexión por tarjeta. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-018. Acota la tarea a recedu-mobile/src/hooks/useDashboardData.ts y src/api/communication.ts. Conservar estado independiente y fecha de última lectura. Obtener totales del filtro correcto mediante meta o consulta agregada con alcance del actor. No inferir pendientes del total sin filtrar. Reintento por tarjeta. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Simular error de una API, red intermitente, 21 pendientes y cero reales. Mostrar indisponible cuando corresponda, sin totales ficticios al cambiar de sesión. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-023"></a>

### T-023 · Descartar respuestas tardías de renovación en Expo

**Alta · arreglar · Sesión y credenciales · G/K · Canal móvil**  
F-023 [INFERIDO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Si A renueva y se cierra sesión o entra B antes de responder, el resultado tardío podría restablecer A o expulsar B.

**Alcance.** recedu-mobile/src/api/client.ts y src/store/authStore.ts. Referencia del hallazgo — M/src/api/client.ts:17,48-93 y M/src/store/authStore.ts:33-54. 

**Solución y pasos propuestos**

1. Capturar generación de sesión antes de renovar.
2. Compararla antes de actualizar, reintentar o limpiar y cancelar la cola de la generación anterior al salir.

**Alternativa descartada.** Desactivar el cambio de cuenta durante la espera, S, no cubre revocación remota ni cierre del proceso.

**Aceptación y prueba.** Simular éxito y error tardíos A→salir y A→B. La sesión final nunca cambia por A. Dos solicitudes contemporáneas de A solo renuevan una vez.

**Riesgo del cambio.** Descartar una respuesta todavía válida podría forzar ingresos innecesarios. Fuentes del 01-01-2027 — [a32](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet) · [a22](https://docs.expo.dev/versions/latest/sdk/securestore/).

**Encargo para Dot**

> T-023 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es descartar respuestas tardías de renovación en Expo. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a recedu-mobile/src/api/client.ts y src/store/authStore.ts. Capturar generación de sesión antes de renovar. Compararla antes de actualizar, reintentar o limpiar y cancelar la cola de la generación anterior al salir. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Simular éxito y error tardíos A→salir y A→B. La sesión final nunca cambia por A. Dos solicitudes contemporáneas de A solo renuevan una vez. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-034"></a>

### T-034 · Supervisar por separado autenticación y dependencias

**Alta · mejorar · Servicios, CI y operación · I/M · Rec**  
F-034 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Una alerta que solo lea ready podría dejar sin detectar la indisponibilidad del control de intentos.

**Alcance.** health.controller.ts, LoginAttemptsService, Redis y tablero privado de alertas. Referencia del hallazgo — B/src/health/health.controller.ts:73-111, B/src/auth/auth.service.ts:333-354 y test unitario de LoginAttemptsService en evidencia de ejecución. 

**Solución y pasos propuestos**

1. Conservar liveness simple.
2. Añadir señal privada de Redis y métrica de errores de login por causa agregada, latencia, almacenamiento, cola y copia vencida.
3. Definir receptor y escalada de alerta sin datos personales.

**Alternativa descartada.** Incluir todo en liveness, S, aumenta riesgo de ciclos de reinicio ante caída de Redis.

**Aceptación y prueba.** Simular en entorno local Redis indisponible con DB sana y viceversa. La alerta correcta se recibe y se resuelve tras recuperación, sin exponer detalles internos.

**Riesgo del cambio.** Acoplar liveness a Redis puede inducir bucles de reinicio. Fuentes del 01-01-2027 — [v17](https://docs.nestjs.com/security/rate-limiting) · [o19](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

**Encargo para Dot**

> T-034 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es supervisar por separado autenticación y dependencias. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a health.controller.ts, LoginAttemptsService, Redis y tablero privado de alertas. Conservar liveness simple. Añadir señal privada de Redis y métrica de errores de login por causa agregada, latencia, almacenamiento, cola y copia vencida. Definir receptor y escalada de alerta sin datos personales. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Simular en entorno local Redis indisponible con DB sana y viceversa. La alerta correcta se recibe y se resuelve tras recuperación, sin exponer detalles internos. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-037"></a>

### T-037 · Reducir y vigilar la bitácora genérica

**Alta · mejorar · Datos, restauración y retención · F/H · Rec**  
F-037 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Una operación exitosa puede no dejar huella y los objetos capturados pueden contener más datos de los necesarios.

**Alcance.** r.e.c-backend/src/prisma/prisma.service.ts, contexto de auditoría y modelo de bitácora. Referencia del hallazgo — B/src/prisma/prisma.service.ts:17-26,188-229 y B/prisma/schema.prisma:985-1001. 

**Solución y pasos propuestos**

1. Enumerar campos autorizados por evento, incluir actor, institución, motivo y correlación.
2. Reportar en métrica los fallos sin volcar objetos.
3. Excluir operaciones que ya emitan bitácora transaccional.

**Alternativa descartada.** Guardar cada objeto íntegro en un sistema externo, M más almacenamiento y riesgo de duplicar datos.

**Aceptación y prueba.** Forzar fallo de auditoría con dobles, observar alarma y ausencia de datos libres. Verificar un solo evento por cambio crítico y dos instituciones aisladas.

**Riesgo del cambio.** Reducir demasiado la evidencia puede impedir reconstruir una corrección de nota. Fuentes del 01-01-2027 — [o19](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) · [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3).

**Encargo para Dot**

> T-037 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es reducir y vigilar la bitácora genérica. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-backend/src/prisma/prisma.service.ts, contexto de auditoría y modelo de bitácora. Enumerar campos autorizados por evento, incluir actor, institución, motivo y correlación. Reportar en métrica los fallos sin volcar objetos. Excluir operaciones que ya emitan bitácora transaccional. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Forzar fallo de auditoría con dobles, observar alarma y ausencia de datos libres. Verificar un solo evento por cambio crítico y dos instituciones aisladas. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-038"></a>

### T-038 · Diferir la retirada física de los adjuntos

**Alta · arreglar · Materiales, archivos y temarios · F/I · Rec**  
F-038 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Si falla la operación de base tras unlink, la ficha puede seguir publicada sin archivo. También puede quedar una subida sin material.

**Alcance.** r.e.c-backend/src/materials/materials.service.ts, Prisma y almacenamiento de archivos. Referencia del hallazgo — B/src/materials/materials.service.ts:652-694 y B/src/prisma/prisma.service.ts:31-43. La subida también escribe antes de asociar en 480-492. 

**Solución y pasos propuestos**

1. Registrar baja y trabajo pendiente en la misma transacción.
2. Ocultar de consultas normales y retirar solo tras confirmar retención y referencias.
3. Hacer reintentos idempotentes y avisar después del commit.

**Alternativa descartada.** Mantener unlink síncrono y capturar excepción, S, no recupera un fichero ya retirado.

**Aceptación y prueba.** En directorio temporal simular fallo de base, archivo ya ausente, referencia compartida y restauración. Una ficha activa siempre conserva archivo y no se emite aviso de baja fallida.

**Riesgo del cambio.** Un trabajo duplicado o sin referencia podría retirar el archivo equivocado. Fuentes del 01-01-2027 — [a24](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) · [a16](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions).

**Encargo para Dot**

> T-038 · Alta. Comparar con el archivo de materiales de la PR 21 antes de abrir trabajo. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es diferir la retirada física de los adjuntos. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-backend/src/materials/materials.service.ts, Prisma y almacenamiento de archivos. Registrar baja y trabajo pendiente en la misma transacción. Ocultar de consultas normales y retirar solo tras confirmar retención y referencias. Hacer reintentos idempotentes y avisar después del commit. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. En directorio temporal simular fallo de base, archivo ya ausente, referencia compartida y restauración. Una ficha activa siempre conserva archivo y no se emite aviso de baja fallida. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-008"></a>

### T-008 · Minimizar las ligas nominativas y excluir premios de nota del piloto

**Alta · quitar · Seguimiento, ligas y feedback · H/L · Rec**  
F-008 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Un cambio de identidad, baja o corrección puede dejar un segundo registro nominativo sin finalidad o plazo documentado.

**Alcance.** schema.prisma, performance.service.ts y vistas de ligas web y móvil. Referencia del hallazgo — B/prisma/schema.prisma:866-875, B/src/performance/performance.service.ts:725-740,828-867 y C/B/src/performance/performance.service.ts:575-576,806-833. 

**Solución y pasos propuestos**

1. Inventariar consumidores del ranking.
2. Para el piloto servir métricas agregadas y dejar de producir nombres si no existe fundamento y plazo.
3. Planificar por separado el destino de filas previas.
4. No ligar monedas ni rachas a evaluación.

**Alternativa descartada.** Pseudónimo público permanente, M, facilita reidentificar grupos pequeños y mantiene otra identidad.

**Aceptación y prueba.** Con dos grupos pequeños comprobar ausencia de nombres en nuevas instantáneas no autorizadas y mantenimiento del agregado. Verificar que puntos no modifican notas. No borrar históricos.

**Riesgo del cambio.** Retirar columnas antes de inventariar sus lectores puede romper comparaciones históricas. Fuentes del 01-01-2027 — [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3) · [d05](https://sedeelectronica.sic.gov.co/sites/default/files/normatividad/Concepto_15-120296.pdf#page=7) · [d06](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=22106) · [d07](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=77913).

**Encargo para Dot**

> T-008 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es minimizar las ligas nominativas y excluir premios de nota del piloto. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a schema.prisma, performance.service.ts y vistas de ligas web y móvil. Inventariar consumidores del ranking. Para el piloto servir métricas agregadas y dejar de producir nombres si no existe fundamento y plazo. Planificar por separado el destino de filas previas. No ligar monedas ni rachas a evaluación. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Con dos grupos pequeños comprobar ausencia de nombres en nuevas instantáneas no autorizadas y mantenimiento del agregado. Verificar que puntos no modifican notas. No borrar históricos. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-033"></a>

### T-033 · Limitar y reconocer eventos de tiempo real por actor

**Alta · implementar · Mensajes, chat y notificaciones · G/E · Mensajería condicional**  
F-033 [INFERIDO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — T-012.

**Riesgo de aplazarla.** Un cliente con mala conexión puede repetir envíos o suscripciones y elevar costo de autorización o duplicar mensajes.

**Alcance.** r.e.c-backend/src/gateway/app.gateway.ts, recovery.gateway.ts, Redis y acuses de clientes. Referencia del hallazgo — B/src/auth/socket-access.service.ts:128-146, B/src/gateway/app.gateway.ts:89-139, B/src/recovery/recovery.gateway.ts:99-128 y B/src/common/guards/custom-throttler.guard.ts:43-75. 

**Solución y pasos propuestos**

1. Definir cuotas de unión y envío por institución y persona.
2. Validar tamaño, reconocer rechazo recuperable y decidir comportamiento con Redis caído.
3. Instrumentar contadores sin payload.

**Alternativa descartada.** Limitar solo conexiones en el proxy, S, no separa eventos en una conexión abierta.

**Aceptación y prueba.** Reloj falso y dos nodos locales, cuota independiente por actor, respuesta igual en ambos gateways, mensajes estructurados dentro del límite intactos, sin pruebas de carga externas.

**Riesgo del cambio.** Un presupuesto demasiado pequeño penaliza una clase compartiendo red. Fuentes del 01-01-2027 — [o17](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html) · [o14](https://socket.io/docs/v3/using-multiple-nodes).

**Encargo para Dot**

> T-033 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es limitar y reconocer eventos de tiempo real por actor. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-012. Acota la tarea a r.e.c-backend/src/gateway/app.gateway.ts, recovery.gateway.ts, Redis y acuses de clientes. Definir cuotas de unión y envío por institución y persona. Validar tamaño, reconocer rechazo recuperable y decidir comportamiento con Redis caído. Instrumentar contadores sin payload. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Reloj falso y dos nodos locales, cuota independiente por actor, respuesta igual en ambos gateways, mensajes estructurados dentro del límite intactos, sin pruebas de carga externas. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-050"></a>

### T-050 · Validar emisor, IVA y primera factura con contador

**Alta · investigar · Venta y web pública · A/H · Rec**  
F-050 [NO VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Al primer cobro un valor ofertado sin confirmar IVA o emisor puede no cubrir los impuestos ni permitir factura aceptada.

**Alcance.** flujo comercial del emisor, RUT y facturador de habilitación. Referencia del hallazgo — evidencia/modelos.csv y scripts.csv sin emisión DIAN identificada. [a25], [d13], [x10]. 

**Solución y pasos propuestos**

1. Documentar persona que vende, RUT, actividad, responsabilidades, tratamiento del servicio real y soportes de exclusión si procede.
2. Elegir facturador habilitado y fijar proceso de aceptación, nota crédito y conciliación.
3. No emitir documentos fiscales reales ni sustituir al contador.

**Alternativa descartada.** Desarrollar integración DIAN propia, varias semanas y mantenimiento normativo antes de tener volumen.

**Aceptación y prueba.** Contador valida una cotización ejemplo, factura en habilitación o simulada, impuestos, vencimiento, recaudo y reversión contable. Guardar dictamen y umbral de revisión sin publicar datos fiscales.

**Riesgo del cambio.** Emitir una factura fiscal de prueba en producción crea un hecho contable indebido. Fuentes del 01-01-2027 — [a25](https://www.dian.gov.co/tramitesservicios/tramites-y-servicios/tributarios/Paginas/RUT.aspx) · [d13](https://www.dian.gov.co/impuestos/factura-electronica/Documents/Abece-FE-Facturador.pdf#page=2) · [d14](https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_21930_2019.htm) · [x10](https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_13566_2026.htm).

**Encargo para Dot**

> T-050 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es validar emisor, IVA y primera factura con contador. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a flujo comercial del emisor, RUT y facturador de habilitación. Documentar persona que vende, RUT, actividad, responsabilidades, tratamiento del servicio real y soportes de exclusión si procede. Elegir facturador habilitado y fijar proceso de aceptación, nota crédito y conciliación. No emitir documentos fiscales reales ni sustituir al contador. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Contador valida una cotización ejemplo, factura en habilitación o simulada, impuestos, vencimiento, recaudo y reversión contable. Guardar dictamen y umbral de revisión sin publicar datos fiscales. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.


<a id="t-006"></a>

### T-006 · Validar la equivalencia SIEE antes de mostrar categorías

**Alta · implementar · Evaluación y cierre · F/L · Rec**  
F-006 [INFERIDO] · L (16 h) · Impacto 5 × probabilidad 4 / esfuerzo = 1.25 · Dependencias — T-015.

**Riesgo de aplazarla.** Dos colegios con el mismo mínimo pueden exigir límites distintos para Alto y Superior. El promedio numérico no decide la categoría.

**Alcance.** InstitutionGradingPolicy de Prisma, GradingPolicyConfig.tsx y PerformanceService. Referencia del hallazgo — B/prisma/schema.prisma:225-239, C/W/components/secretaria/GradingPolicyConfig.tsx:45-48, C/B/src/performance/performance.service.ts:1036-1095. [d07]. 

**Solución y pasos propuestos**

1. Conservar los dos cálculos solo si los requiere el piloto.
2. Registrar rangos, redondeo y vigencia por institución con versión y aprobación.
3. Aplicar al resultado final, no a cada insumo.
4. Si no hay mapa, indicar resultado informativo.

**Alternativa descartada.** Cortes nacionales fijos, S, ignoran el SIEE. Para refuerzo sin categoría usar solo nota y derivar al registro oficial.

**Aceptación y prueba.** Dos instituciones, ambos modos, límites exactos y adyacentes, cero, nulo, anulación y reapertura. Ningún hueco o solapamiento. Comparar con ejemplos firmados del colegio.

**Riesgo del cambio.** Confundir categoría y nota cuantitativa puede alterar reportes previos. Fuentes del 01-01-2027 — [d07](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=77913) · [d17](https://www.mineducacion.gov.co/1780/w3-article-187765.html?_noredirect=1).

**Encargo para Dot**

> T-006 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es validar la equivalencia SIEE antes de mostrar categorías. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-015. Acota la tarea a InstitutionGradingPolicy de Prisma, GradingPolicyConfig.tsx y PerformanceService. Conservar los dos cálculos solo si los requiere el piloto. Registrar rangos, redondeo y vigencia por institución con versión y aprobación. Aplicar al resultado final, no a cada insumo. Si no hay mapa, indicar resultado informativo. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Dos instituciones, ambos modos, límites exactos y adyacentes, cero, nulo, anulación y reapertura. Ningún hueco o solapamiento. Comparar con ejemplos firmados del colegio. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-013"></a>

### T-013 · Exigir segundo factor a secretaría y superadministración

**Alta · implementar · Sesión y credenciales · G · Rec**  
F-013 [VERIFICADO] · L (16 h) · Impacto 5 × probabilidad 4 / esfuerzo = 1.25 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Una contraseña reutilizada en secretaría o plataforma concentra operaciones institucionales sin otra prueba de identidad en Rec.

**Alcance.** r.e.c-backend/src/auth, AuthSession y accesos web de administración. Referencia del hallazgo — B/src/auth/auth.controller.ts:27-36 y B/src/auth/auth.service.ts:333-347,395-416. B/prisma/schema.prisma:132-200. 

**Solución y pasos propuestos**

1. Confirmar si ya existe IdP obligatorio.
2. Si no, implementar desafío TOTP con biblioteca mantenida, inscripción validada, recuperación de un uso y revocación de sesiones anteriores.
3. No emitir sesión completa hasta validar.

**Alternativa descartada.** SMS por uso, M más costo por mensaje, dependencia del operador y recuperación más débil.

**Aceptación y prueba.** Verificar alta, factor válido, expiración, recuperación individual y revocación en usuarios sintéticos. Login ordinario de alumno y profesor sin regresión.

**Riesgo del cambio.** Un segundo factor sin recuperación verificable puede bloquear al único administrador. Fuentes del 01-01-2027 — [v16](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).

**Encargo para Dot**

> T-013 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es exigir segundo factor a secretaría y superadministración. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-backend/src/auth, AuthSession y accesos web de administración. Confirmar si ya existe IdP obligatorio. Si no, implementar desafío TOTP con biblioteca mantenida, inscripción validada, recuperación de un uso y revocación de sesiones anteriores. No emitir sesión completa hasta validar. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Verificar alta, factor válido, expiración, recuperación individual y revocación en usuarios sintéticos. Login ordinario de alumno y profesor sin regresión. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-028"></a>

### T-028 · Actualizar las cadenas de producción con alerta alta alcanzable

**Alta · actualizar · Servicios, CI y operación · G/J · Rec**  
F-028 [VERIFICADO] · L (16 h) · Impacto 5 × probabilidad 4 / esfuerzo = 1.25 · Dependencias — Ninguna.

**Riesgo de aplazarla.** El monorepo arrastra componentes afectados en Prisma, Firebase, sockets y Excel. Un aviso declarado no equivale a una función expuesta.

**Alcance.** pnpm-lock.yaml, manifiestos y cadena de alertas de producción del monorepo. Referencia del hallazgo — pnpm audit --prod --json, 23 avisos, 10 altos. pnpm audit --json, 29 totales, 12 altos, 0 críticos. W/lib/bulk-import.ts:113-116 y evidencia/avisos.csv. 

**Solución y pasos propuestos**

1. Trazar cada ruta de avisos.csv, empezar por la primera librería alcanzable.
2. Actualizar un padre compatible a la vez y regenerar pnpm-lock.yaml.
3. Repetir como tarea separada por cadena si supera tres días.
4. Resolver en un solo cambio la primera cadena alcanzable. El resto queda en el registro de excepciones hasta resolver cada una por separado.

**Alternativa descartada.** Forzar todas las transitivas, S, arriesga romper Prisma, Socket.IO y ExcelJS. Un override solo con compatibilidad comprobada.

**Aceptación y prueba.** pnpm audit --prod con cero altas alcanzables sin resolución. Justificar cada excepción con ruta, comprobación, fecha y responsable. Probar importación, sockets y generación Prisma según el padre cambiado.

**Riesgo del cambio.** Cambios transitivos pueden romper Prisma, la importación o la exportación. Fuentes del 01-01-2027 — [o16](https://cheatsheetseries.owasp.org/cheatsheets/Dependency_Graph_SBOM_Cheat_Sheet.html) · [v32](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-security-updates).

**Encargo para Dot**

> T-028 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es actualizar las cadenas de producción con alerta alta alcanzable. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a pnpm-lock.yaml, manifiestos y cadena de alertas de producción del monorepo. Trazar cada ruta de avisos.csv, empezar por la primera librería alcanzable. Actualizar un padre compatible a la vez y regenerar pnpm-lock.yaml. Repetir como tarea separada por cadena si supera tres días. Resolver en un solo cambio la primera cadena alcanzable. El resto queda en el registro de excepciones hasta resolver cada una por separado. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. pnpm audit --prod con cero altas alcanzables sin resolución. Justificar cada excepción con ruta, comprobación, fecha y responsable. Probar importación, sockets y generación Prisma según el padre cambiado. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-029"></a>

### T-029 · Resolver primero las cadenas críticas del lock móvil

**Alta · actualizar · App Expo y publicación · K/G · Canal móvil**  
F-029 [VERIFICADO] · L (16 h) · Impacto 5 × probabilidad 4 / esfuerzo = 1.25 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Publicar sin determinar qué dependencias llegan al binario o a la cadena de compilación impide responder al colegio sobre riesgo móvil.

**Alcance.** recedu-mobile/package.json y package-lock.json, rutas de cross-spawn, shell-quote y tar. Referencia del hallazgo — M/package-lock.json y npm audit --json, 54 paquetes señalados, 3 críticos y 22 altos. evidencia/avisos.csv. 

**Solución y pasos propuestos**

1. Trazar las tres críticas con npm explain y distinguir compilador, runtime y dependencia indirecta.
2. Actualizar primero padres compatibles con Expo, congelar lock y registrar excepciones.
3. Mantener la tienda cerrada mientras se verifica.
4. Una actualización compatible de la cadena de herramientas por vez. Volver a medir el resto.

**Alternativa descartada.** npm audit fix --force, S, puede desalinear paquetes nativos y Metro.

**Aceptación y prueba.** npm ci, audit separado de desarrollo, TypeScript, lint y expo export Android. Cero críticas alcanzables pendientes y decisión documentada para las altas antes de distribuir.

**Riesgo del cambio.** Un padre incompatible puede dejar inutilizable Metro o el binario. Fuentes del 01-01-2027 — [v36](https://docs.npmjs.com/cli/commands/npm-audit/) · [o18](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/).

**Encargo para Dot**

> T-029 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es resolver primero las cadenas críticas del lock móvil. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a recedu-mobile/package.json y package-lock.json, rutas de cross-spawn, shell-quote y tar. Trazar las tres críticas con npm explain y distinguir compilador, runtime y dependencia indirecta. Actualizar primero padres compatibles con Expo, congelar lock y registrar excepciones. Mantener la tienda cerrada mientras se verifica. Una actualización compatible de la cadena de herramientas por vez. Volver a medir el resto. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. npm ci, audit separado de desarrollo, TypeScript, lint y expo export Android. Cero críticas alcanzables pendientes y decisión documentada para las altas antes de distribuir. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-047"></a>

### T-047 · Trazar permisos efectivos y cobertura en la matriz de operaciones

**Alta · investigar · Servicios, CI y operación · G/J/E · Rec**  
F-047 [INFERIDO] · L (16 h) · Impacto 5 × probabilidad 4 / esfuerzo = 1.25 · Dependencias — Ninguna.

**Riesgo de aplazarla.** El comprador no puede reconstruir qué combinación de rol, pertenencia y periodo respalda cada operación del contrato.

**Alcance.** controladores y gateways de Nest, reglas de servicio, inventario HTTP y Socket.IO y test/integration. Referencia del hallazgo — evidencia/http.csv:2-167, socket.csv:2-5 y R/B/test/integration/cross-tenant-isolation.integration-spec.ts, tenant-boundary.integration-spec.ts y socket-authorization.integration-spec.ts. 

**Solución y pasos propuestos**

1. Completar los CSV por controlador con rol, pertenencia, objeto, alcance institucional, cierre y prueba que aplica.
2. Priorizar evidencia existente de dos colegios sintéticos y operaciones de escritura.
3. Registrar excepciones de plataforma y casos sin evidencia.

**Alternativa descartada.** Adoptar RLS global primero, L por familia y riesgo sobre tareas administrativas y conexiones reutilizadas, sin resolver reglas de rol.

**Aceptación y prueba.** Cada operación se vincula a guard, filtro de servicio y prueba con resultado o brecha explícita y dueño. Validar las rutas críticas con las suites locales existentes. Revisión defensiva sin sondeos remotos.

**Riesgo del cambio.** Dar una fila por cubierta solo por el decorador crearía falsa seguridad. Fuentes del 01-01-2027 — [o1](https://owasp.org/projects/top-ten?tab=about-the-owasp-top-10) · [o2](https://api-security.owasp.org/editions/2023/en/0x11-t10/) · [o3](https://asvs.owasp.org/) · [v19](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Testing_Automation.html) · [o13](https://www.postgresql.org/docs/18/ddl-rowsecurity.html) · [s16](https://docs.nestjs.com/openapi).

**Encargo para Dot**

> T-047 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es trazar permisos efectivos y cobertura en la matriz de operaciones. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a controladores y gateways de Nest, reglas de servicio, inventario HTTP y Socket.IO y test/integration. Completar los CSV por controlador con rol, pertenencia, objeto, alcance institucional, cierre y prueba que aplica. Priorizar evidencia existente de dos colegios sintéticos y operaciones de escritura. Registrar excepciones de plataforma y casos sin evidencia. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Cada operación se vincula a guard, filtro de servicio y prueba con resultado o brecha explícita y dueño. Validar las rutas críticas con las suites locales existentes. Revisión defensiva sin sondeos remotos. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-051"></a>

### T-051 · Habilitar reporte y bloqueo antes de reabrir mensajería

**Alta · implementar · Mensajes, chat y notificaciones · H/K/G · Mensajería condicional**  
F-051 [INFERIDO] · L (16 h) · Impacto 5 × probabilidad 4 / esfuerzo = 1.25 · Dependencias — T-012, T-041.

**Riesgo de aplazarla.** Si se publica interacción escolar sin denuncia in-app ni bloqueo pertinente, el afectado sigue expuesto y Play puede objetar la app.

**Alcance.** recovery y communication de Nest, capa de salas y vista web de conversación. Referencia del hallazgo — R/B/src/gateway/app.gateway.ts:89-110 y R/B/src/recovery/recovery.gateway.ts:99. evidencia/http.csv y socket.csv. [g2]. 

**Solución y pasos propuestos**

1. Solo si el colegio decide reabrir.
2. Implementar primero un flujo web acotado de denuncia de contenido y usuario, bloqueo de contacto directo en servidor, acuse y derivación al responsable institucional.
3. Mantener desactivados clientes sin paridad y conservar el canal académico obligatorio.
4. Mantener el canal cerrado por defecto. No ampliar este cambio al lanzamiento en Play.

**Alternativa descartada.** Filtros automáticos de vocabulario, M y falsos positivos. No sustituyen reporte, atención humana ni bloqueo.

**Aceptación y prueba.** Dos usuarios ficticios y un moderador designado. Un reporte queda acotado al colegio y con acuse. Bloqueo efectivo también tras reconexión, evidencia limitada y acceso educativo preservado. Reapertura requiere términos aceptados, revisión humana y paridad del cliente habilitado.

**Riesgo del cambio.** Bloquear una conversación podría impedir ayuda obligatoria si no se preserva un canal alternativo. Fuentes del 01-01-2027 — [g2](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en-GB) · [d09](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=52287) · [g4](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en-GB).

**Encargo para Dot**

> T-051 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es habilitar reporte y bloqueo antes de reabrir mensajería. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-012, T-041. Acota la tarea a recovery y communication de Nest, capa de salas y vista web de conversación. Solo si el colegio decide reabrir. Implementar primero un flujo web acotado de denuncia de contenido y usuario, bloqueo de contacto directo en servidor, acuse y derivación al responsable institucional. Mantener desactivados clientes sin paridad y conservar el canal académico obligatorio. Mantener el canal cerrado por defecto. No ampliar este cambio al lanzamiento en Play. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Dos usuarios ficticios y un moderador designado. Un reporte queda acotado al colegio y con acuse. Bloqueo efectivo también tras reconexión, evidencia limitada y acceso educativo preservado. Reapertura requiere términos aceptados, revisión humana y paridad del cliente habilitado. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-035"></a>

### T-035 · Ensayar una entrega reversible en entorno aislado

**Alta · implementar · Servicios, CI y operación · I/J · Rec**  
F-035 [INFERIDO] · L (16 h) · Impacto 4 × probabilidad 4 / esfuerzo = 1.00 · Dependencias — T-026.

**Riesgo de aplazarla.** Una entrega aprobada en CI podría fallar al aplicar las migraciones en el motor real o al volver al binario anterior.

**Alcance.** .github/workflows/ci.yml, scripts de entrega, migraciones y entorno desechable. Referencia del hallazgo — .github/workflows/ci.yml:68-102,249-259,262-343 y docs/operations/servidor.md:59-61. 

**Solución y pasos propuestos**

1. Alinear la versión de PostgreSQL con el destino, usar credenciales distintas y artefacto por SHA.
2. Aplicar migraciones compatibles, comprobar versión anterior y rollback del binario, separar migraciones irreversibles.

**Alternativa descartada.** Actualizar directamente el host al fusionar, S, no aporta punto de retorno.

**Aceptación y prueba.** Repetir despliegue desde cero y desde versión anterior con datos sintéticos, conservar archivos y volver al binario anterior. Adjuntar SHA, tiempos y pasos de recuperación.

**Riesgo del cambio.** Volver al binario anterior con un esquema incompatible puede prolongar la caída. Fuentes del 01-01-2027 — [v22](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · [v21](https://nextjs.org/docs/app/api-reference/config/next-config-js/deploymentId) · [o8](https://www.postgresql.org/support/versioning/) · [s9](https://pm2.keymetrics.io/docs/usage/restart-strategies/) · [s10](https://docs.nginx.com/nginx/admin-guide/load-balancer/http-load-balancer/index.html) · [s11](https://documentation.ubuntu.com/security/security-features/network/firewall/) · [s12](https://docs.docker.com/engine/security/rootless/tips/) · [d40](https://ubuntu.com/22-04).

**Encargo para Dot**

> T-035 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es ensayar una entrega reversible en entorno aislado. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-026. Acota la tarea a .github/workflows/ci.yml, scripts de entrega, migraciones y entorno desechable. Alinear la versión de PostgreSQL con el destino, usar credenciales distintas y artefacto por SHA. Aplicar migraciones compatibles, comprobar versión anterior y rollback del binario, separar migraciones irreversibles. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Repetir despliegue desde cero y desde versión anterior con datos sintéticos, conservar archivos y volver al binario anterior. Adjuntar SHA, tiempos y pasos de recuperación. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-052"></a>

### T-052 · Alinear módulos y validar el primer salto de Expo

**Alta · actualizar · App Expo y publicación · K/J · Canal móvil**  
F-052 [VERIFICADO] · L (16 h) · Impacto 4 × probabilidad 4 / esfuerzo = 1.00 · Dependencias — T-029.

**Riesgo de aplazarla.** Una exportación JavaScript correcta puede ocultar desviaciones de módulos nativos de sesión en Android.

**Alcance.** recedu-mobile/package.json, módulos nativos de Expo y pruebas de actualización. Referencia del hallazgo — M/package.json:21-30,35-41. node -p en expo/bundledNativeModules.json da ~15.0.8 para expo-secure-store, instalación da 55.0.13. [x6] tabla 0.81.x. 

**Solución y pasos propuestos**

1. Ajustar las versiones recomendadas para SDK 54 y validar SecureStore.
2. Ensayar un único salto de SDK con la pareja React Native compatible y registrar cambios nativos.
3. Repetir por separado si no llega a soporte vigente.
4. Dejar distribución suspendida hasta acreditarlo.
5. La aprobación cubre un salto y verificación en laboratorio. Preservar posibilidad de volver a la compilación de ensayo anterior.

**Alternativa descartada.** Saltar varias generaciones con actualización masiva del lock, L por generación y difícil atribución de errores de sesión.

**Aceptación y prueba.** expo install --check sin desalineación, build de prueba arranca, conserva sesión de prueba durante actualización y la borra al salir. Guardar versión efectiva y estado del soporte. Sin publicar OTA ni AAB.

**Riesgo del cambio.** El cambio de SDK puede invalidar módulos nativos y datos seguros ya guardados. Fuentes del 01-01-2027 — [x6](https://reactnative.dev/releases/overview) · [o9](https://docs.expo.dev/versions/v56.0.0/) · [a27](https://docs.expo.dev/more/expo-cli/) · [o18](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/) · [a22](https://docs.expo.dev/versions/latest/sdk/securestore/).

**Encargo para Dot**

> T-052 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es alinear módulos y validar el primer salto de Expo. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-029. Acota la tarea a recedu-mobile/package.json, módulos nativos de Expo y pruebas de actualización. Ajustar las versiones recomendadas para SDK 54 y validar SecureStore. Ensayar un único salto de SDK con la pareja React Native compatible y registrar cambios nativos. Repetir por separado si no llega a soporte vigente. Dejar distribución suspendida hasta acreditarlo. La aprobación cubre un salto y verificación en laboratorio. Preservar posibilidad de volver a la compilación de ensayo anterior. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. expo install --check sin desalineación, build de prueba arranca, conserva sesión de prueba durante actualización y la borra al salir. Guardar versión efectiva y estado del soporte. Sin publicar OTA ni AAB. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-053"></a>

### T-053 · Inspeccionar el AAB de ensayo y perfil de distribución

**Alta · investigar · App Expo y publicación · K/I · Canal móvil**  
F-053 [NO VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — T-024, T-052.

**Riesgo de aplazarla.** Si se ofrece la app a un colegio sin verificar identificador, firma y API se puede bloquear la instalación o actualización.

**Alcance.** app.json, perfil EAS de pruebas, manifiesto fusionado y Play Console de ensayo. Referencia del hallazgo — M/app.json:5-43 carece de package Android explícito. Sin eas.json versionado según evidencia/arbol.csv. [x9] y [g9]. 

**Solución y pasos propuestos**

1. Conciliar package, firma por huella pública, versionCode creciente, target efectivo, bibliotecas de 16 KB, permisos y perfil de ensayo.
2. Identificar runtimeVersion y recuperación OTA si se usa, control de errores sin datos escolares y elegibilidad de la cuenta.
3. No subir el binario para revisión ni acceder a claves privadas.

**Alternativa descartada.** Confiar en export de Metro, S, no genera manifiesto final ni acredita reglas de Play.

**Aceptación y prueba.** Adjuntar reporte saneado de bundletool y consola de pruebas, target de teléfono vigente, ensayo de actualización y reversión en equipo de gama baja. Si aplica documentar 12 testers por 14 días continuos. No publicar ni usar credenciales reales en CI de ensayo.

**Riesgo del cambio.** Una versión o firma errónea podría impedir actualizar instalaciones previas. Fuentes del 01-01-2027 — [x9](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en-US-u-mu-fahrenhe) · [g6](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en-CA-3) · [g7](https://support.google.com/googleplay/android-developer/answer/16558241?rd=2) · [g9](https://developer.android.com/guide/practices/page-sizes?authuser=63) · [v28](https://docs.expo.dev/eas-update/deployment/) · [s20](https://docs.expo.dev/deploy/submit-to-app-stores/).

**Encargo para Dot**

> T-053 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es inspeccionar el AAB de ensayo y perfil de distribución. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-024, T-052. Acota la tarea a app.json, perfil EAS de pruebas, manifiesto fusionado y Play Console de ensayo. Conciliar package, firma por huella pública, versionCode creciente, target efectivo, bibliotecas de 16 KB, permisos y perfil de ensayo. Identificar runtimeVersion y recuperación OTA si se usa, control de errores sin datos escolares y elegibilidad de la cuenta. No subir el binario para revisión ni acceder a claves privadas. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Adjuntar reporte saneado de bundletool y consola de pruebas, target de teléfono vigente, ensayo de actualización y reversión en equipo de gama baja. Si aplica documentar 12 testers por 14 días continuos. No publicar ni usar credenciales reales en CI de ensayo. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-054"></a>

### T-054 · Conciliar la ficha de Play con los datos y las edades reales

**Alta · investigar · App Expo y publicación · K/H · Canal móvil**  
F-054 [NO VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — T-001, T-032, T-036, T-053.

**Riesgo de aplazarla.** Un formulario que ignore SDK, mensajes, telemetría o niños puede diferir del flujo real. Una baja mal diseñada podría eliminar registros obligatorios.

**Alcance.** seguridad de datos y audiencia de Play, privacidad en app y web y trámite de baja. Referencia del hallazgo — M/app/(auth)/login.tsx, R/B/src/auth/auth.controller.ts:27-31, evidencia/rutas.csv sin alta móvil explícita. [g3], [g4], [g8]. 

**Solución y pasos propuestos**

1. Inventariar datos propios y de SDK por finalidad y retención sobre el binario.
2. Contrastar edades, Families, permisos, política pública y baja.
3. Si permite alta, exigir solicitud desde la app y URL web externa operativa.
4. En otro caso documentar provisión escolar y vía de derechos.
5. No enviar formularios ni publicar una nueva versión.

**Alternativa descartada.** Marcar público adulto para reducir requisitos, S e incompatible con uso escolar si participan niños.

**Aceptación y prueba.** Tabla SDK a campo revisada por responsable. Ensayar revocación y solicitud de baja sin perder archivo académico. Probar URL pública de ensayo. No enviar la declaración ni habilitar el chat sin T-051.

**Riesgo del cambio.** Ofrecer borrado indiscriminado puede entrar en conflicto con archivo académico legítimo. Fuentes del 01-01-2027 — [g3](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) · [g4](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en-GB) · [g5](https://support.google.com/googleplay/android-developer/answer/10144311) · [g7](https://support.google.com/googleplay/android-developer/answer/16558241?rd=2) · [g8](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en-EN) · [g2](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en-GB).

**Encargo para Dot**

> T-054 · Alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es conciliar la ficha de Play con los datos y las edades reales. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-001, T-032, T-036, T-053. Acota la tarea a seguridad de datos y audiencia de Play, privacidad en app y web y trámite de baja. Inventariar datos propios y de SDK por finalidad y retención sobre el binario. Contrastar edades, Families, permisos, política pública y baja. Si permite alta, exigir solicitud desde la app y URL web externa operativa. En otro caso documentar provisión escolar y vía de derechos. No enviar formularios ni publicar una nueva versión. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Tabla SDK a campo revisada por responsable. Ensayar revocación y solicitud de baja sin perder archivo académico. Probar URL pública de ensayo. No enviar la declaración ni habilitar el chat sin T-051. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

## Ola 3 · Media-alta

<a id="t-009"></a>

### T-009 · Hacer operable el aviso de recuperación sin arrastrar

**Media-alta · arreglar · Paneles, navegación y ayuda · B/C · Rec**  
F-009 [VERIFICADO] · S (1,5 h) · Impacto 4 × probabilidad 4 / esfuerzo = 10.67 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Quien navega con Tab no tiene un control nativo para desplegar la cuenta regresiva y seguir el acceso del panel.

**Alcance.** r.e.c-frontend/components/layouts/RecoveryCountdownBanner.tsx. Referencia del hallazgo — W/components/layouts/RecoveryCountdownBanner.tsx:296-324,449-464,471-483. 

**Solución y pasos propuestos**

1. Separar el asa de un botón nativo con nombre, aria-expanded y foco visible.
2. Permitir restablecer posición y ocultar hasta el siguiente periodo.
3. Evitar leer cada segundo.

**Alternativa descartada.** Añadir solo tabIndex, S, no resuelve activación ni movimiento alternativo.

**Aceptación y prueba.** Tab, Enter, espacio, Escape y retorno de foco en 360 y 1280 px, con zoom 200 %, sin tapar el envío. Reabrir tras recargar.

**Riesgo del cambio.** El control nuevo puede robar foco u ocultar parte del encabezado móvil. Fuentes del 01-01-2027 — [o6](https://www.w3.org/TR/2023/REC-WCAG22-20231005/).

**Encargo para Dot**

> T-009 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es hacer operable el aviso de recuperación sin arrastrar. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/components/layouts/RecoveryCountdownBanner.tsx. Separar el asa de un botón nativo con nombre, aria-expanded y foco visible. Permitir restablecer posición y ocultar hasta el siguiente periodo. Evitar leer cada segundo. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Tab, Enter, espacio, Escape y retorno de foco en 360 y 1280 px, con zoom 200 %, sin tapar el envío. Reabrir tras recargar. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-002"></a>

### T-002 · Minimizar datos y fijar plazos de soporte

**Media-alta · mejorar · Venta y web pública · A/M · Rec**  
F-002 [VERIFICADO] · S (1,5 h) · Impacto 4 × probabilidad 3 / esfuerzo = 8.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Una incidencia simple puede llevar a enviar datos innecesarios sin saber cuándo escalar.

**Alcance.** r.e.c-frontend/app/Contacto/page.tsx y canal de atención de ensayo. Referencia del hallazgo — W/app/Contacto/page.tsx:55-60 y R/W/app/Contacto/page.tsx:140-147. 

**Solución y pasos propuestos**

1. Pedir rol e institución, usar referencia opaca si existe, excluir notas, claves y pantallazos identificables.
2. Separar incidente, consulta y privacidad con horario y acuse.

**Alternativa descartada.** Mesa multicanal de pago, L y nuevo proveedor, excesiva en piloto.

**Aceptación y prueba.** Probar dos mensajes sintéticos y verificar destino y plazo desde móvil y escritorio.

**Riesgo del cambio.** Retirar demasiados campos puede demorar diagnóstico y escalamiento. Fuentes del 01-01-2027 — [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3) · [o19](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

**Encargo para Dot**

> T-002 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es minimizar datos y fijar plazos de soporte. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/app/Contacto/page.tsx y canal de atención de ensayo. Pedir rol e institución, usar referencia opaca si existe, excluir notas, claves y pantallazos identificables. Separar incidente, consulta y privacidad con horario y acuse. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Probar dos mensajes sintéticos y verificar destino y plazo desde móvil y escritorio. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-004"></a>

### T-004 · Definir oferta piloto y renovación manual

**Media-alta · investigar · Venta y web pública · A · Rec**  
F-004 [INFERIDO] · S (1,5 h) · Impacto 4 × probabilidad 3 / esfuerzo = 8.00 · Dependencias — T-050.

**Riesgo de aplazarla.** El segundo contrato podría vencer sin aviso, límite o precio registrado.

**Alcance.** oferta comercial, control de contratos y modelo Institution de Prisma. Referencia del hallazgo — B/prisma/schema.prisma:201-240, evidencia/modelos.csv y http.csv sin módulo de facturación, W/app/vs/q10/page.tsx:406. 

**Solución y pasos propuestos**

1. Registrar por colegio matrícula agregada, vigencia, precio, límite, responsable, factura, horas de soporte y aviso.
2. Contrastar tres cotizaciones.

**Alternativa descartada.** Pasarela y bloqueo automático, L más comisiones y riesgo de interrumpir el ciclo lectivo.

**Aceptación y prueba.** Simular tres contratos, cambio de matrícula, vencimiento y renovación. Mostrar margen y evitar bloqueo automático.

**Riesgo del cambio.** Fijar mal la definición de alumno activo puede disminuir margen o provocar disputas. Fuentes del 01-01-2027 — [c10](https://miaula.co/precios/) · [c10.1](https://www.edusyn.co/precios) · [d13](https://www.dian.gov.co/impuestos/factura-electronica/Documents/Abece-FE-Facturador.pdf#page=2) · [d14](https://normograma.dian.gov.co/dian/compilacion/docs/oficio_dian_21930_2019.htm).

**Encargo para Dot**

> T-004 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es definir oferta piloto y renovación manual. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-050. Acota la tarea a oferta comercial, control de contratos y modelo Institution de Prisma. Registrar por colegio matrícula agregada, vigencia, precio, límite, responsable, factura, horas de soporte y aviso. Contrastar tres cotizaciones. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Simular tres contratos, cambio de matrícula, vencimiento y renovación. Mostrar margen y evitar bloqueo automático. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-007"></a>

### T-007 · Delimitar informe de seguimiento y registro oficial

**Media-alta · mejorar · Reportes e histórico · A/L · Rec**  
F-007 [VERIFICADO] · S (1,5 h) · Impacto 4 × probabilidad 3 / esfuerzo = 8.00 · Dependencias — T-006.

**Riesgo de aplazarla.** Una familia o rector puede tomar el informe provisional del periodo activo por el registro escolar oficial.

**Alcance.** CompetencyBulletin.tsx, app/(dashboard)/docente/reportes y teacherReportExcel.ts. Referencia del hallazgo — C/W/components/estudiante/CompetencyBulletin.tsx:62-66, C/W/app/(dashboard)/docente/reportes/page.tsx:66-94,161-183, C/W/lib/teacherReportExcel.ts:45-57. 

**Solución y pasos propuestos**

1. Mostrar al estudiante alcance, periodo, fecha y estado.
2. Identificar el sistema oficial del colegio.
3. Mantener la advertencia del XLSX y precisar que cubre toda la matrícula aun filtrada.

**Alternativa descartada.** Generar PDF oficial de inmediato, L y validación jurídica y de archivo sin decisión del colegio.

**Aceptación y prueba.** Revisar una vista sin cierre, una cerrada y un libro filtrado. Ninguna vista provisional afirma certificar promoción. Verificar lector de pantalla.

**Riesgo del cambio.** Un rótulo demasiado restrictivo puede confundir a secretaría sobre el uso interno permitido. Fuentes del 01-01-2027 — [d07](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=77913) · [d10](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma_pdf.php?i=4276).

**Encargo para Dot**

> T-007 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es delimitar informe de seguimiento y registro oficial. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-006. Acota la tarea a CompetencyBulletin.tsx, app/(dashboard)/docente/reportes y teacherReportExcel.ts. Mostrar al estudiante alcance, periodo, fecha y estado. Identificar el sistema oficial del colegio. Mantener la advertencia del XLSX y precisar que cubre toda la matrícula aun filtrada. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Revisar una vista sin cierre, una cerrada y un libro filtrado. Ninguna vista provisional afirma certificar promoción. Verificar lector de pantalla. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-057"></a>

### T-057 · Ajustar contraste del distintivo de acceso en oscuro

**Media-alta · arreglar · Sesión y credenciales · B/C/D · Rec**  
F-057 [VERIFICADO] · S (1,5 h) · Impacto 3 × probabilidad 4 / esfuerzo = 8.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** El saludo pequeño con texto #82b29e y fondo #244940 arroja 4,19 a 1. Puede costar distinguirlo al iniciar sesión.

**Alcance.** r.e.c-frontend/app/(auth)/login/page.tsx y styles/tokens.css. Referencia del hallazgo — R/W/app/(auth)/login/page.tsx:148-149 y R/W/styles/tokens.css:14,220,234. evidencia/interfaz-c65.csv:5-7 y evidencia/interfaz-local.csv:5-7. [o6] 1.4.3. 

**Solución y pasos propuestos**

1. Usar un token semántico de texto sobre fondo suave con contraste suficiente.
2. Revisar enlaces activos de Inicio y Contacto con la misma pareja antes de compartir el ajuste.
3. Mantener marca aprobada.

**Alternativa descartada.** Cambiar el verde primario global, S pero puede deteriorar gráficos, foco y estados activos en paneles.

**Aceptación y prueba.** Obtener relación sin redondeo de al menos 4,5 a 1 en el saludo. Capturas de ambos temas a tres anchos y validación de foco, activo y hover. Distinguir texto y decoración.

**Riesgo del cambio.** Un cambio de token compartido puede reducir contraste en otra superficie. Fuentes del 01-01-2027 — [o6](https://www.w3.org/TR/2023/REC-WCAG22-20231005/) · [a23](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html?Tag=Grader).

**Encargo para Dot**

> T-057 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es ajustar contraste del distintivo de acceso en oscuro. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/app/(auth)/login/page.tsx y styles/tokens.css. Usar un token semántico de texto sobre fondo suave con contraste suficiente. Revisar enlaces activos de Inicio y Contacto con la misma pareja antes de compartir el ajuste. Mantener marca aprobada. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Obtener relación sin redondeo de al menos 4,5 a 1 en el saludo. Capturas de ambos temas a tres anchos y validación de foco, activo y hover. Distinguir texto y decoración. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-010"></a>

### T-010 · Hacer opcional la narración y conservar el texto

**Media-alta · mejorar · Paneles, navegación y ayuda · B/C/H · Rec**  
F-010 [VERIFICADO] · S (1,5 h) · Impacto 3 × probabilidad 3 / esfuerzo = 6.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** En aula compartida, al iniciar la guía puede sonar audio no esperado o usarse una voz remota.

**Alcance.** r.e.c-frontend/components/estudiante/EstudianteTourProvider.tsx y preferencias de guía. Referencia del hallazgo — W/components/estudiante/EstudianteTourProvider.tsx:42-53,88-98,171-184. 

**Solución y pasos propuestos**

1. Iniciar en silencio, añadir control accesible persistido por usuario, preferir voz local y cancelar al cerrar o navegar.
2. Excluir nombres y notas de los textos.

**Alternativa descartada.** Eliminar toda narración, S, perjudica a quien la usa como apoyo.

**Aceptación y prueba.** Verificar con y sin motor, voz local ausente, doble apertura y cambio de cuenta. Todo paso se entiende por escrito y puede cerrarse con teclado.

**Riesgo del cambio.** Silenciar por defecto puede perjudicar a quien necesita orientación hablada si el control se esconde. Fuentes del 01-01-2027 — [o6](https://www.w3.org/TR/2023/REC-WCAG22-20231005/) · [v18](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService).

**Encargo para Dot**

> T-010 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es hacer opcional la narración y conservar el texto. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/components/estudiante/EstudianteTourProvider.tsx y preferencias de guía. Iniciar en silencio, añadir control accesible persistido por usuario, preferir voz local y cancelar al cerrar o navegar. Excluir nombres y notas de los textos. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Verificar con y sin motor, voz local ausente, doble apertura y cambio de cuenta. Todo paso se entiende por escrito y puede cerrarse con teclado. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-017"></a>

### T-017 · Estabilizar la paginación de recibidos y enviados

**Media-alta · arreglar · Mensajes, chat y notificaciones · E/N · Rec**  
F-017 [VERIFICADO] · S (1,5 h) · Impacto 3 × probabilidad 3 / esfuerzo = 6.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Con mensajes del mismo milisegundo en el límite de dos páginas no se garantiza una secuencia total. Se pueden repetir u omitir filas al cambiar de plan.

**Alcance.** communication.service.ts, consultas de Message y listas de recibidos y enviados. Referencia del hallazgo — B/src/communication/communication.service.ts:542-576, B/prisma/schema.prisma:616-618. 

**Solución y pasos propuestos**

1. Ordenar por createdAt e id descendentes en ambas consultas conservando filtro y metadatos.
2. Evaluar índice de enviados con plan real a volumen representativo.

**Alternativa descartada.** Cursor nuevo, M y cambio de clientes, reservarlo si hay mucha escritura concurrente.

**Aceptación y prueba.** Sembrar 41 mensajes de igual instante, leer tres páginas dos veces sin escrituras. Mismos 41 identificadores sin repetidos ni filas de otro actor. Guardar plan y tiempo.

**Riesgo del cambio.** Cambiar el orden puede duplicar resultados para clientes con paginación anterior. Fuentes del 01-01-2027 — [v20](https://www.postgresql.org/docs/15/indexes-ordering.html).

**Encargo para Dot**

> T-017 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es estabilizar la paginación de recibidos y enviados. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a communication.service.ts, consultas de Message y listas de recibidos y enviados. Ordenar por createdAt e id descendentes en ambas consultas conservando filtro y metadatos. Evaluar índice de enviados con plan real a volumen representativo. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Sembrar 41 mensajes de igual instante, leer tres páginas dos veces sin escrituras. Mismos 41 identificadores sin repetidos ni filas de otro actor. Guardar plan y tiempo. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-003"></a>

### T-003 · Ensayar y medir la activación de un colegio

**Media-alta · implementar · Alta y administración institucional · A/L · Rec**  
F-003 [INFERIDO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Crear colegio y secretaria puede dejar a un docente sin matrícula u oferta para la primera nota.

**Alcance.** alta de institución en Nest, panel de secretaría, matrícula y guía de piloto. Referencia del hallazgo — B/src/institutions/institutions.service.ts:290-364, B/src/institutions/institutions.controller.ts:36-45,89 y evidencia/modelos.csv. 

**Solución y pasos propuestos**

1. Crear lista reutilizable con responsables para provisión, SIEE, periodo, grupo, importación, docente, primera evidencia, recuperación, capacitación, cierre y renovación.
2. Medir duración por institución.

**Alternativa descartada.** Asistente automatizado y CRM, L más mantenimiento antes de conocer los bloqueos.

**Aceptación y prueba.** Dos altas ficticias, una interrumpida por falta de matrícula, reanudable sin duplicados. Cronómetro y acta de aceptación.

**Riesgo del cambio.** Registrar datos personales en la bitácora de incorporación crea otra base de datos. Fuentes del 01-01-2027 — [c2](https://www-aws.q10.com/soluciones/colegios) · [d07](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php/norma.php?i=77913).

**Encargo para Dot**

> T-003 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es ensayar y medir la activación de un colegio. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a alta de institución en Nest, panel de secretaría, matrícula y guía de piloto. Crear lista reutilizable con responsables para provisión, SIEE, periodo, grupo, importación, docente, primera evidencia, recuperación, capacitación, cierre y renovación. Medir duración por institución. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Dos altas ficticias, una interrumpida por falta de matrícula, reanudable sin duplicados. Cronómetro y acta de aceptación. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-046"></a>

### T-046 · Medir solo lecturas escolares válidas en la prueba de capacidad

**Media-alta · arreglar · Servicios, CI y operación · N/I/J · Rec**  
F-046 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 4 / esfuerzo = 4.00 · Dependencias — T-026.

**Riesgo de aplazarla.** Los checks aceptan 401 y 403 o cualquier estado menor a 500. El informe de checks podría sugerir que se consultaron notas aunque nunca se leyeran.

**Alcance.** r.e.c-backend/test/load/critical-endpoints.k6.js y src/prisma/pg-adapter.ts. Referencia del hallazgo — R/B/test/load/critical-endpoints.k6.js:5-23,31-40 y R/B/src/prisma/pg-adapter.ts:13-19. 

**Solución y pasos propuestos**

1. Separar accesos esperados de lecturas 200 con esquema y colegio correctos.
2. En entorno aislado modelar concurrencia acordada de cierre y medir p95, errores, conexiones por proceso, memoria y sockets.
3. Acotar destinos a local o staging aislado.

**Alternativa descartada.** Ampliar VPS o separar Redis antes de medir, L y gasto recurrente sin identificar cuello de botella.

**Aceptación y prueba.** Una respuesta 403 simulada falla como lectura. Reportar carga válida, presupuesto de pool por réplica, primer límite y costo al duplicar. Prohibido usar producción. Conservar umbrales originales para comparar.

**Riesgo del cambio.** Una carga alta fuera del laboratorio puede degradar el servicio. Restringir destino y límites. Fuentes del 01-01-2027 — [o14](https://socket.io/docs/v3/using-multiple-nodes) · [a26](https://web.dev/articles/vitals?authuser=115) · [v20](https://www.postgresql.org/docs/15/indexes-ordering.html) · [s7](https://www.postgresql.org/docs/current/using-explain.html).

**Encargo para Dot**

> T-046 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es medir solo lecturas escolares válidas en la prueba de capacidad. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-026. Acota la tarea a r.e.c-backend/test/load/critical-endpoints.k6.js y src/prisma/pg-adapter.ts. Separar accesos esperados de lecturas 200 con esquema y colegio correctos. En entorno aislado modelar concurrencia acordada de cierre y medir p95, errores, conexiones por proceso, memoria y sockets. Acotar destinos a local o staging aislado. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Una respuesta 403 simulada falla como lectura. Reportar carga válida, presupuesto de pool por réplica, primer límite y costo al duplicar. Prohibido usar producción. Conservar umbrales originales para comparar. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-019"></a>

### T-019 · Conservar páginas y filtros en materiales de Expo

**Media-alta · arreglar · Materiales, archivos y temarios · K/N · Canal móvil**  
F-019 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — T-018.

**Riesgo de aplazarla.** Con más recursos que el límite del servidor el alumno puede buscar un documento que nunca se cargó.

**Alcance.** recedu-mobile/src/api/materials.ts y materiales/index.tsx. Referencia del hallazgo — M/src/api/materials.ts:8-10 y M/app/(app)/(tabs)/materiales/index.tsx:122. B/src/materials/materials.service.ts:698-760. 

**Solución y pasos propuestos**

1. Devolver lista más meta.
2. Usar carga incremental por materia, deduplicar id, cancelar al cambiar usuario y mostrar fin o reintento.
3. Compartir el contrato de página con recuperaciones.

**Alternativa descartada.** Elevar límite global, S, desplaza el corte y aumenta carga para los otros clientes.

**Aceptación y prueba.** 41 materiales repartidos en dos materias. Encontrar el último con filtro, repetir después de desconexión y confirmar que nunca mezcla colegios.

**Riesgo del cambio.** Concatenar páginas después de cambiar de usuario puede mezclar material de otra sesión. Fuentes del 01-01-2027 — [v34](https://developer.android.com/topic/architecture?authuser=7).

**Encargo para Dot**

> T-019 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es conservar páginas y filtros en materiales de Expo. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-018. Acota la tarea a recedu-mobile/src/api/materials.ts y materiales/index.tsx. Devolver lista más meta. Usar carga incremental por materia, deduplicar id, cancelar al cambiar usuario y mostrar fin o reintento. Compartir el contrato de página con recuperaciones. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. 41 materiales repartidos en dos materias. Encontrar el último con filtro, repetir después de desconexión y confirmar que nunca mezcla colegios. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-030"></a>

### T-030 · Separar chequeo de tipos de pruebas y aplicación

**Media-alta · arreglar · Servicios, CI y operación · J/E · Rec**  
F-030 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Una persona que mantiene las pruebas no distingue tipos de Jest faltantes de un contrato de prueba obsoleto.

**Alcance.** r.e.c-backend/tsconfig.json, tsconfig.build.json, test/integration y job de CI. Referencia del hallazgo — B/tsconfig.json:16-25 y B/tsconfig.build.json:1-13. pnpm exec tsc --noEmit arroja 6224 diagnósticos, incluidos 1528 TS2593. tsc -p tsconfig.build.json --noEmit pasa. En R, pnpm exec tsc --noEmit --types node,jest también sale 2. Comparar línea base en 00. En R, pnpm exec tsc --noEmit --types node,jest también sale 2. Comparar línea base en 00. 

**Solución y pasos propuestos**

1. Añadir tsconfig de test con tipos node y jest, scripts explícitos por ámbito y comprobar una suite crítica en CI.
2. Registrar el inventario residual y limitar el primer cambio a la configuración y una suite.

**Alternativa descartada.** Desactivar strictNullChecks o ignorar todas las pruebas, S, oculta desacuerdos reales de DTO.

**Aceptación y prueba.** Producción continúa verde, una suite de integración tipada sin globals ausentes, diagnósticos residuales agrupados por suite y CI detecta regresión de la seleccionada.

**Riesgo del cambio.** Una exclusión demasiado amplia puede ocultar errores genuinos de fixtures. Fuentes del 01-01-2027 — [a20](https://www.typescriptlang.org/tsconfig/types) · [y5](https://docs.nestjs.com/first-steps).

**Encargo para Dot**

> T-030 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es separar chequeo de tipos de pruebas y aplicación. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-backend/tsconfig.json, tsconfig.build.json, test/integration y job de CI. Añadir tsconfig de test con tipos node y jest, scripts explícitos por ámbito y comprobar una suite crítica en CI. Registrar el inventario residual y limitar el primer cambio a la configuración y una suite. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Producción continúa verde, una suite de integración tipada sin globals ausentes, diagnósticos residuales agrupados por suite y CI detecta regresión de la seleccionada. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-039"></a>

### T-039 · Medir fallos y reintentar avisos internos relevantes

**Media-alta · mejorar · Mensajes, chat y notificaciones · E/M · Rec**  
F-039 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Un docente puede completar una acción sin que el alumno tenga el aviso esperado y sin señal de fallo para soporte.

**Alcance.** communication.service.ts, firebase-admin.service.ts y entrega interna de avisos. Referencia del hallazgo — B/src/communication/communication.service.ts:59-80 y B/src/services/firebase-admin.service.ts:47-68. 

**Solución y pasos propuestos**

1. Separar estado guardado de push opcional, medir fallos por tipo, añadir clave de deduplicación y reintento limitado de avisos de vencimiento.
2. Ningún texto académico en la pantalla de bloqueo.

**Alternativa descartada.** Hacer fallar la acción si Firebase no responde, S, puede duplicar solicitudes al reintentar.

**Aceptación y prueba.** Proveedor desactivado, error transitorio y repetición del mismo evento. Un aviso interno, cero duplicados y métrica sin identidad ni contenido.

**Riesgo del cambio.** Un reintento sin clave de deduplicación puede enviar dos veces un mensaje. Fuentes del 01-01-2027 — [a19](https://docs.nestjs.com/application/queues) · [v35](https://firebase.google.com/docs/cloud-messaging/encryption).

**Encargo para Dot**

> T-039 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es medir fallos y reintentar avisos internos relevantes. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a communication.service.ts, firebase-admin.service.ts y entrega interna de avisos. Separar estado guardado de push opcional, medir fallos por tipo, añadir clave de deduplicación y reintento limitado de avisos de vencimiento. Ningún texto académico en la pantalla de bloqueo. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Proveedor desactivado, error transitorio y repetición del mismo evento. Un aviso interno, cero duplicados y métrica sin identidad ni contenido. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-043"></a>

### T-043 · Preparar una ficha verificable de servicio y soporte

**Media-alta · mejorar · Servicios, CI y operación · A/M/I · Rec**  
F-043 [NO VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — T-027, T-035.

**Riesgo de aplazarla.** Ofertar disponibilidad o restauración sin medición expone a incumplir un cierre escolar.

**Alcance.** oferta de servicio, guía de soporte y cuestionario del proveedor. Referencia del hallazgo — R/scripts/backup-database.sh y evidencia/arbol.csv sin SLA identificado. [v25] y [v26]. 

**Solución y pasos propuestos**

1. Completar el cuestionario de 03 con propietario, evidencia, canales, horarios, severidades, tiempos de respuesta y mantenimiento.
2. Firmar solo compromisos que soporten las mediciones de recuperación y suplencia.
3. No ofrecer garantías legales, de continuidad o certificación sin evidencia.

**Alternativa descartada.** Contratar auditoría SOC 2 o certificación ISO de entrada, varios meses y costo externo. Revaluar ante condición de compra.

**Aceptación y prueba.** Un rector simulado localiza el contacto, abre un caso sin datos de alumnos, lo escala y verifica RTO probado. Marcar desconocido todo dato sin respaldo.

**Riesgo del cambio.** Comprometer tiempos sin suplente puede exceder la capacidad de una persona. Fuentes del 01-01-2027 — [v25](https://www.iso.org/es/norma/27001) · [v26](https://www.aicpa-cima.com/resources/landing/system-and-organization-controls-soc-suite-of-services) · [v9](https://www.postgresql.org/docs/current/app-pgdump.html).

**Encargo para Dot**

> T-043 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es preparar una ficha verificable de servicio y soporte. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-027, T-035. Acota la tarea a oferta de servicio, guía de soporte y cuestionario del proveedor. Completar el cuestionario de 03 con propietario, evidencia, canales, horarios, severidades, tiempos de respuesta y mantenimiento. Firmar solo compromisos que soporten las mediciones de recuperación y suplencia. No ofrecer garantías legales, de continuidad o certificación sin evidencia. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Un rector simulado localiza el contacto, abre un caso sin datos de alumnos, lo escala y verifica RTO probado. Marcar desconocido todo dato sin respaldo. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-044"></a>

### T-044 · Verificar el ciclo completo de avisos Android

**Media-alta · investigar · App Expo y publicación · K/H · Canal móvil**  
F-044 [INFERIDO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — T-036, T-052.

**Riesgo de aplazarla.** Una comunicación podría quedar visible solo al volver a abrir la aplicación pese a prometer aviso inmediato.

**Alcance.** FirebaseAdminService, registro del dispositivo Expo y buzón de ensayo. Referencia del hallazgo — R/B/src/communication/communication.service.ts:66-78 y R/B/src/services/firebase-admin.service.ts:9-16. grep de pushToken, firebase, registerForPush y expo-notifications en M/src y M/app sin resultados. M/package.json:18-45. 

**Solución y pasos propuestos**

1. Revisar artefacto de prueba, SDK y registro por dispositivo, consentimiento, retiro al cerrar sesión, renovación y entrega en segundo plano.
2. Mientras falte evidencia mantener buzón como canal garantizado y texto neutro fuera de la app.

**Alternativa descartada.** Añadir otro proveedor de push, L y nuevo encargado de datos, sin demostrar necesidad.

**Aceptación y prueba.** Con teléfono de ensayo comprobar permiso denegado, rotación, usuario cambiado y teléfono bloqueado. Documentar entregas, o retirar promesa de push. Ninguna nota ni conversación visible en bloqueo.

**Riesgo del cambio.** Una prueba con dispositivos compartidos podría revelar avisos a una cuenta anterior. Fuentes del 01-01-2027 — [v27](https://docs.expo.dev/push-notifications/push-notifications-setup/) · [v35](https://firebase.google.com/docs/cloud-messaging/encryption) · [g5](https://support.google.com/googleplay/android-developer/answer/10144311).

**Encargo para Dot**

> T-044 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es verificar el ciclo completo de avisos Android. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-036, T-052. Acota la tarea a FirebaseAdminService, registro del dispositivo Expo y buzón de ensayo. Revisar artefacto de prueba, SDK y registro por dispositivo, consentimiento, retiro al cerrar sesión, renovación y entrega en segundo plano. Mientras falte evidencia mantener buzón como canal garantizado y texto neutro fuera de la app. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Con teléfono de ensayo comprobar permiso denegado, rotación, usuario cambiado y teléfono bloqueado. Documentar entregas, o retirar promesa de push. Ninguna nota ni conversación visible en bloqueo. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-049"></a>

### T-049 · Medir el resultado del primer ciclo de recuperaciones

**Media-alta · mejorar · Recuperación y plazos · A/L/M · Rec**  
F-049 [INFERIDO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — T-003.

**Riesgo de aplazarla.** Un comprador con otra plataforma ya puede gestionar notas y pedir evidencia de tiempo ahorrado antes de renovar.

**Alcance.** bandeja de secretaría y registros RecoveryRequest y RecoveryActivity del piloto. Referencia del hallazgo — R/W/app/(dashboard)/secretaria/recuperaciones/pendientes/page.tsx:105-182 y R/B/prisma/schema.prisma:703-760. [c10b] y [c11]. 

**Solución y pasos propuestos**

1. Usar exportación agregada autorizada o conteo manual por colegio y periodo.
2. Definir cohorte, solicitudes elegibles, atendidas a tiempo y cierres con evidencia, mediana de tiempo y minutos docentes.
3. Acordar línea base y revisión con rectoría.

**Alternativa descartada.** Instalar analítica de terceros por alumno, L y nueva transmisión de datos sin probar utilidad.

**Aceptación y prueba.** Con ocho casos sintéticos, incluir reabierto, rechazado y sin fecha. Conciliar numerador, denominador y tiempos con registro manual. Mostrar dato ausente y no inferir mejora causal de la nota.

**Riesgo del cambio.** Comparar cohortes con denominadores distintos distorsiona el retorno. Fuentes del 01-01-2027 — [c10b](https://www.edusyn.co/precios) · [c11](https://mento.com.co/para-colegios) · [d02](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=49981#page=3).

**Encargo para Dot**

> T-049 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es medir el resultado del primer ciclo de recuperaciones. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-003. Acota la tarea a bandeja de secretaría y registros RecoveryRequest y RecoveryActivity del piloto. Usar exportación agregada autorizada o conteo manual por colegio y periodo. Definir cohorte, solicitudes elegibles, atendidas a tiempo y cierres con evidencia, mediana de tiempo y minutos docentes. Acordar línea base y revisión con rectoría. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Con ocho casos sintéticos, incluir reabierto, rechazado y sin fecha. Conciliar numerador, denominador y tiempos con registro manual. Mostrar dato ausente y no inferir mejora causal de la nota. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-063"></a>

### T-063 · Aislar el censo de los fallos de actividad reciente

**Media-alta · arreglar · Paneles, navegación y ayuda · D/B/M · Rec**  
F-063 [VERIFICADO] · M (4 h) · Impacto 4 × probabilidad 3 / esfuerzo = 3.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Las consultas de usuarios terminaron 200. Al fallar solo el listado de actividad, el panel dejó de mostrar las cifras e informó que no pudo consultar el censo.

**Alcance.** r.e.c-frontend/app/(dashboard)/secretaria/page.tsx y lib/communicationApi.ts. Referencia del hallazgo — R/W/app/(dashboard)/secretaria/page.tsx:35-61,93-95,114-116 y R/W/lib/communicationApi.ts:85-89. evidencia/panel.txt, dos controles y dos repeticiones con actividad simulada 502. 

**Solución y pasos propuestos**

1. Mantener la coherencia entre grados y grupos y separar actividad y carga docente del estado del censo.
2. Gestionar error, reintento y fecha por sección.
3. Mantener la tarjeta de recuperaciones autónoma.
4. No cambiar el contrato de la API ni sustituir fallos por ceros.

**Alternativa descartada.** Crear un nuevo endpoint monolítico, L y extensión de contrato compartido. No hace falta para tolerar un fallo parcial en la vista.

**Aceptación y prueba.** En Playwright local responder 502 solo al feed y mantener usuarios 200. Censo sigue visible, actividad explica el error y se puede reintentar. Invertir fallo y comprobar que el censo nunca informa cero por error.

**Riesgo del cambio.** Estados independientes sin identificador de consulta pueden mezclar respuestas de periodos diferentes. Fuentes del 01-01-2027 — [s17](https://nextjs.org/docs/app/api-reference/file-conventions/error) · [v21](https://nextjs.org/docs/app/api-reference/config/next-config-js/deploymentId).

**Encargo para Dot**

> T-063 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es aislar el censo de los fallos de actividad reciente. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/app/(dashboard)/secretaria/page.tsx y lib/communicationApi.ts. Mantener la coherencia entre grados y grupos y separar actividad y carga docente del estado del censo. Gestionar error, reintento y fecha por sección. Mantener la tarjeta de recuperaciones autónoma. No cambiar el contrato de la API ni sustituir fallos por ceros. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. En Playwright local responder 502 solo al feed y mantener usuarios 200. Censo sigue visible, actividad explica el error y se puede reintentar. Invertir fallo y comprobar que el censo nunca informa cero por error. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-062"></a>

### T-062 · Separar vigencia de la sesión de pruebas y aserciones del boletín

**Media-alta · arreglar · Servicios, CI y operación · J/D · Rec**  
F-062 [INFERIDO] · M (4 h) · Impacto 3 × probabilidad 4 / esfuerzo = 3.00 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Tras 16,9 min de Playwright faltaron los controles esperados en cuatro casos. Sus instantáneas contienen el formulario de acceso. Una comprobación del boletín podría fallar por la sesión de ensayo.

**Alcance.** r.e.c-frontend/e2e/reports.spec.ts, auth.setup.ts y playwright.config.ts. Referencia del hallazgo — R/W/e2e/reports.spec.ts:71-87,224-239,253-267,284-306. R/W/playwright.config.ts:65-72, R/B/src/auth/auth.service.ts:137-142. pw65, replay65 y evidencia/pruebas.csv. 

**Solución y pasos propuestos**

1. Instrumentar el destino de navegación y el tiempo desde la preparación sin guardar cookies.
2. Repetir con el mismo modo de Next y datos nuevos, variando solo la antigüedad de sesión.
3. Si se confirma, crear una sesión nueva por bloque y mantener una prueba de renovación independiente.
4. No aumentar vida del JWT ni omitir aserciones.

**Alternativa descartada.** Aumentar la vigencia real del JWT o subir todos los timeouts, S pero debilita seguridad o alarga CI sin aislar la causa.

**Aceptación y prueba.** Con dos corridas locales, una con sesión recién creada y otra con reloj de prueba posterior a la vigencia, distinguir explícitamente redirección y ausencia de tarjeta. Mantener los casos de pesos, definitiva cero y ayuda táctil. No cambiar la política de sesión real.

**Riesgo del cambio.** Crear sesiones por prueba sin separar la cobertura de renovación puede encubrir una regresión. Fuentes del 01-01-2027 — [a32](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet) · [v22](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments).

**Encargo para Dot**

> T-062 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es separar vigencia de la sesión de pruebas y aserciones del boletín. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/e2e/reports.spec.ts, auth.setup.ts y playwright.config.ts. Instrumentar el destino de navegación y el tiempo desde la preparación sin guardar cookies. Repetir con el mismo modo de Next y datos nuevos, variando solo la antigüedad de sesión. Si se confirma, crear una sesión nueva por bloque y mantener una prueba de renovación independiente. No aumentar vida del JWT ni omitir aserciones. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Con dos corridas locales, una con sesión recién creada y otra con reloj de prueba posterior a la vigencia, distinguir explícitamente redirección y ausencia de tarjeta. Mantener los casos de pesos, definitiva cero y ayuda táctil. No cambiar la política de sesión real. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-045"></a>

### T-045 · Cerrar el inventario de licencias de los artefactos entregados

**Media-alta · investigar · Servicios, CI y operación · G/A · Rec**  
F-045 [VERIFICADO] · M (4 h) · Impacto 3 × probabilidad 3 / esfuerzo = 2.25 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Entregar un paquete a un comprador sin atribuciones ni procedencia limita su reutilización.

**Alcance.** artefactos de ambos repositorios, lockfiles y r.e.c-frontend/public/brand. Referencia del hallazgo — evidencia/licencias.csv:663,1015,1801. evidencia/arbol.csv:731-737. Búsqueda de GPL en ambas instalaciones. 

**Solución y pasos propuestos**

1. Cruzar versiones instaladas, SBOM de producción y contenidos distribuidos en navegador, servidor y AAB.
2. Conservar avisos y base permisiva elegida.
3. Resolver registros sin SPDX y procedencia de marca, iconos e imágenes con el titular.

**Alternativa descartada.** Sustituir todo paquete con texto GPL, L por biblioteca y regresión alta, incluso si ofrece alternativa MIT.

**Aceptación y prueba.** Cada dependencia distribuida documenta versión, licencia y aviso. Adjuntar prueba de derechos de activos y escalar copyleft o licencias ambiguas al abogado. Repetir sobre instalación limpia.

**Riesgo del cambio.** Confundir licencias del entorno de desarrollo y del binario puede provocar sustituciones innecesarias. Fuentes del 01-01-2027 — [o16](https://cheatsheetseries.owasp.org/cheatsheets/Dependency_Graph_SBOM_Cheat_Sheet.html) · [d41](https://spdx.org/licenses/LGPL-3.0-or-later.html) · [d42](https://github.com/react-icons/react-icons/blob/master/LICENSE).

**Encargo para Dot**

> T-045 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es cerrar el inventario de licencias de los artefactos entregados. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a artefactos de ambos repositorios, lockfiles y r.e.c-frontend/public/brand. Cruzar versiones instaladas, SBOM de producción y contenidos distribuidos en navegador, servidor y AAB. Conservar avisos y base permisiva elegida. Resolver registros sin SPDX y procedencia de marca, iconos e imágenes con el titular. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Cada dependencia distribuida documenta versión, licencia y aviso. Adjuntar prueba de derechos de activos y escalar copyleft o licencias ambiguas al abogado. Repetir sobre instalación limpia. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-058"></a>

### T-058 · Evaluar una política de scripts estricta sin romper la hidratación

**Media-alta · mejorar · Venta y web pública · D/G · Rec**  
F-058 [VERIFICADO] · M (4 h) · Impacto 3 × probabilidad 3 / esfuerzo = 2.25 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Un comprador que solicite una política estricta no puede dar por protegido el script en línea solo por observar x-nonce.

**Alcance.** r.e.c-frontend/proxy.ts y política de scripts de Next. Referencia del hallazgo — R/W/proxy.ts:25-52,116-119 y [z1]. Lectura repetida de la rama de producción. 

**Solución y pasos propuestos**

1. Prototipar en modo de reporte local una política compatible con Next y sus scripts de arranque.
2. Distinguir páginas estáticas de dinámicas y medir caché.
3. Registrar solo directiva y origen permitido sin URL privada.

**Alternativa descartada.** Retirar permisos inline en toda la aplicación en una sola entrega, S y posibilidad de dejar el login inutilizable.

**Aceptación y prueba.** Comparar dos solicitudes locales, arranque sin inconsistencia, login y navegación por rol con política candidata y caché revisada. Documentar excepciones y criterio de reversión antes de exigirla en otro cambio.

**Riesgo del cambio.** Exigir la directiva demasiado pronto puede impedir que Next arranque o que funcione la caché. Fuentes del 01-01-2027 — [z1](https://nextjs.org/docs/app/guides/content-security-policy) · [z2](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy-Report-Only) · [v21](https://nextjs.org/docs/app/api-reference/config/next-config-js/deploymentId).

**Encargo para Dot**

> T-058 · Media-alta. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es evaluar una política de scripts estricta sin romper la hidratación. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/proxy.ts y política de scripts de Next. Prototipar en modo de reporte local una política compatible con Next y sus scripts de arranque. Distinguir páginas estáticas de dinámicas y medir caché. Registrar solo directiva y origen permitido sin URL privada. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Comparar dos solicitudes locales, arranque sin inconsistencia, login y navegación por rol con política candidata y caché revisada. Documentar excepciones y criterio de reversión antes de exigirla en otro cambio. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

## Ola 4 · Media-baja

<a id="t-021"></a>

### T-021 · Verificar índices redundantes de User e Institution

**Media-baja · investigar · Datos, restauración y retención · F/N · Rec**  
F-021 [INFERIDO] · S (1,5 h) · Impacto 2 × probabilidad 2 / esfuerzo = 2.67 · Dependencias — Ninguna.

**Riesgo de aplazarla.** Mantener dos índices equivalentes eleva escrituras y tamaño si las migraciones crearon ambos.

**Alcance.** schema.prisma, catálogo pg_indexes y planes de User e Institution en PostgreSQL local. Referencia del hallazgo — B/prisma/schema.prisma:132-135,178,201-205,221. @unique y @@index sobre publicId. 

**Solución y pasos propuestos**

1. Contrastar definiciones en un clon y medir consulta por publicId.
2. Documentar el índice único a conservar y proponer retirada del segundo solo si es idéntico.

**Alternativa descartada.** Eliminar ambos por nombre, S, pone en riesgo la garantía única y la búsqueda.

**Aceptación y prueba.** Adjuntar catálogo y EXPLAIN antes y después en copia autorizada, unicidad intacta. Cerrar sin migración si no son redundantes.

**Riesgo del cambio.** Confundir un índice de apoyo con el de unicidad puede empeorar el cierre o romper integridad. Fuentes del 01-01-2027 — [v20](https://www.postgresql.org/docs/15/indexes-ordering.html).

**Encargo para Dot**

> T-021 · Media-baja. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es verificar índices redundantes de User e Institution. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a schema.prisma, catálogo pg_indexes y planes de User e Institution en PostgreSQL local. Contrastar definiciones en un clon y medir consulta por publicId. Documentar el índice único a conservar y proponer retirada del segundo solo si es idéntico. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Adjuntar catálogo y EXPLAIN antes y después en copia autorizada, unicidad intacta. Cerrar sin migración si no son redundantes. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-055"></a>

### T-055 · Retirar las pantallas de ejemplo de Expo

**Media-baja · quitar · App Expo y publicación · K/B · Canal móvil**  
F-055 [VERIFICADO] · S (1,5 h) · Impacto 2 × probabilidad 2 / esfuerzo = 2.67 · Dependencias — T-052.

**Riesgo de aplazarla.** Las instrucciones para editar el proyecto entran al árbol de navegación y complican pruebas de enlaces y soporte.

**Alcance.** recedu-mobile/app/(tabs), app/modal.tsx y layout de arranque. Referencia del hallazgo — M/app/(tabs)/index.tsx:21-27, M/app/(tabs)/explore.tsx:30-44 y M/app/modal.tsx:7-19. evidencia/rutas.csv. 

**Solución y pasos propuestos**

1. Comprobar referencias y rutas iniciales, mover la entrada al flujo de sesión si corresponde y retirar únicamente las pantallas de plantilla sin consumidores.
2. Regenerar tipos de enrutamiento.

**Alternativa descartada.** Ocultar sus pestañas, S, conserva código y rutas innecesarias.

**Aceptación y prueba.** Arranque frío, enlaces con ambos esquemas, sesión iniciada y cerrada vuelven al destino previsto. Ninguna vista muestra instrucciones de Expo y los tipos pasan.

**Riesgo del cambio.** La entrada de plantilla podría ser todavía el punto de arranque de alguna navegación. Fuentes del 01-01-2027 — [o9](https://docs.expo.dev/versions/v56.0.0/) · [a27](https://docs.expo.dev/more/expo-cli/).

**Encargo para Dot**

> T-055 · Media-baja. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es retirar las pantallas de ejemplo de Expo. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Exige previamente T-052. Acota la tarea a recedu-mobile/app/(tabs), app/modal.tsx y layout de arranque. Comprobar referencias y rutas iniciales, mover la entrada al flujo de sesión si corresponde y retirar únicamente las pantallas de plantilla sin consumidores. Regenerar tipos de enrutamiento. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Arranque frío, enlaces con ambos esquemas, sesión iniciada y cerrada vuelven al destino previsto. Ninguna vista muestra instrucciones de Expo y los tipos pasan. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

<a id="t-059"></a>

### T-059 · Corregir los textos de entrada y capacitación

**Media-baja · arreglar · Venta y web pública · B/D · Rec**  
F-059 [VERIFICADO] · S (1,5 h) · Impacto 2 × probabilidad 2 / esfuerzo = 2.67 · Dependencias — Ninguna.

**Riesgo de aplazarla.** El primer recorrido de una institución educativa muestra sesion, aqui y academico sin tilde.

**Alcance.** r.e.c-frontend/app/page.tsx y app/(auth)/login/page.tsx. Referencia del hallazgo — R/W/app/(auth)/login/page.tsx:155-156, R/W/app/page.tsx:105. evidencia/login-oscuro.png. 

**Solución y pasos propuestos**

1. Corregir sesión, aquí, académico, retroalimentación, capacitación, guías y secretaría en los bloques identificados.
2. Mantener identificadores, URLs y selectores técnicos.

**Alternativa descartada.** Sustitución automática en todo el proyecto, M y riesgo de alterar slugs y contratos.

**Aceptación y prueba.** Probar título y párrafo completos en español a 390 y 1366 px, revisar saltos de línea y ejecutar las pruebas de acceso y portada.

**Riesgo del cambio.** Un literal usado como selector puede romper pruebas o capturas de ayuda. Fuentes del 01-01-2027 — [o6](https://www.w3.org/TR/2023/REC-WCAG22-20231005/).

**Encargo para Dot**

> T-059 · Media-baja. En Rec, SaaS educativo con varias instituciones y menores, el objetivo es corregir los textos de entrada y capacitación. Incorpora la tarea a tus ciclos y respeta sus dependencias. Comprueba main, borradores y ciclo activo para evitar duplicar trabajo. Acota la tarea a r.e.c-frontend/app/page.tsx y app/(auth)/login/page.tsx. Corregir sesión, aquí, académico, retroalimentación, capacitación, guías y secretaría en los bloques identificados. Mantener identificadores, URLs y selectores técnicos. Usa datos ficticios y entorno aislado, sin tocar producción ni revelar credenciales. Da por terminado el trabajo con esta evidencia. Probar título y párrafo completos en español a 390 y 1366 px, revisar saltos de línea y ejecutar las pruebas de acceso y portada. Entrega revisión, cambios o acta, resultados y pendientes, sin integrar ni desplegar.

## Verificaciones cerradas por trabajo de Dot

|ID histórico y prioridad original|Evidencia de cierre en main dcef21e8|Trabajo restante|
|---|---|---|
|T-064 · Máxima · F-064|El selector único de recuperación de c66 ya está integrado. Se contrastó ascendencia, CI y prueba local de periodos ambiguos.|Ninguno para este cambio. No reimplementar ni volver a integrar.|
|T-065 · Alta · F-065|El alta atómica de c67 ya está integrada. Se repitió el filtro de pruebas de publicación, ambigüedad, concurrencia y fallo de vínculo.|Ninguno para esta tarea. La baja de material T-038 conserva alcance propio.|

Ver evidencia/confirmacion-c69.txt, la conciliación de 00 y el historial de PASADAS. Se conservan los IDs originales y se excluyen 5,5 h de seguimiento que ya no son trabajo futuro.

## Descartado y futuro

|Propuesta|Decisión y razón|Cuándo volver a evaluarla|
|---|---|---|
|Duplicar Excel docente o bandeja de secretaría|Descartado, F-014 y F-056. Ya están integrados.|Si otro formato tiene receptor, propósito y campos aprobados.|
|Tratar la diferencia de hidratación como regresión demostrada|Descartado, F-060. No se aisló el efecto del capturador.|Traza reproducible sin instrumentación de captura.|
|Corregir un canje de EduCoins supuesto como activo|Descartado, F-061. La portada lo presenta como futuro. F-008 se mantiene para ligas reales.|Solo si hubiera evidencia de código o un piloto educativo con autorización, sin alterar notas.|
|Eliminar de raíz el modo dual|Aplazado. El costo de históricos incompatibles puede ser mayor que mantener una opción desactivada.|Tras revisar SIEE, adopción y migración sin cambiar resultados cerrados.|
|Crear ERP escolar, pasarela de familias, comunidad abierta o tutor de IA|Aplazado. Primero demostrar retorno del circuito de recuperación.|Cuando exista condición de compra documentada, costo de soporte y margen.|
|Microservicios, réplicas y RLS global inmediato|Aplazado. Los planes sintéticos y la matriz parcial no dimensionan la oportunidad.|Después de T-046 y T-047, con prueba aislada de un dominio.|
|Certificación ISO 27001 o examen SOC 2 inmediato|Aplazado, no se encontró requisito del comprador.|Solicitud contractual con presupuesto, alcance y calendario.|
