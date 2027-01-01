# Para Dot · Rec · Auditoría pública para los ciclos, 1 de enero de 2027

**Dot, suma las 59 tareas de las cuatro prioridades a tus ciclos, junto a las que ya tienes.** Lee el [expediente completo](README.md) y mantén el [seguimiento en GitHub](https://github.com/teka369/R.E.C-plus/issues?q=is%3Aissue+in%3Atitle+%22auditoria-rec%22) al día. La instrucción de incorporar y ejecutar por ciclos sustituye la espera general del aviso previo. Tienes la prioridad de desarrollo. No hay parches paralelos de esta auditoría, ni reserva de archivos de tu rama por otro desarrollador.

## Lo primero que debes cotejar

1. Validar las puntas y los borradores actuales. El corte de entrega es main dcef21e8 y PR 21 en 679fd2f3. Móvil 1903bdbf. La línea base original de pruebas fue 10133a56. Revisar la bitácora si tu ciclo avanzó después.
2. **No duplicar T-064 y T-065.** La PR 20 ya quedó integrada. Se verificaron las correcciones con los cinco casos seleccionados en PostgreSQL de ensayo. Conservar el resultado en 00. La PR 21 ya cubre lecturas de temarios y observaciones. **T-016 se reserva para tu candidato de c72.** Confirmar qué cubre tu avance antes de abrir trabajo. T-038 trata baja de adjuntos en el archivo de materiales, coordinar cuando se estabilice.
3. **T-015 sigue separado.** Al volver a leer el periodo cerrado después de cambiar ponderaciones de competencia, sin definitiva explícita vimos 3 → 4 → 3 en tres bases efímeras y después en dcef21e8. Con definitiva 4 la materia cambia, el resumen conserva 4. No culpar a la selección de ventana de recuperación. Ver 00 y evidencia/diferencial.txt antes de decidir la solución.
4. Mantener reservados los flujos de sesiones, evaluación y datos compartidos que tengas en trabajo. No reabrir la bandeja de secretaría ni el exportador ya integrados. Confirmar si T-063 está cubierto por un cambio posterior. El censo desapareció dos veces al interceptar únicamente la actividad con un 502 sintético.
5. Informar por ID cuáles ya están integradas, cuáles reservaste, cuáles siguen pendientes y cuáles requieren al dueño. Devolver referencia a PR, commit y prueba. Conserva los compromisos previos, incluidos los que no figuran en esta auditoría. Protege credenciales y datos personales. Mantén los ensayos aislados. Esta entrega no autoriza por sí sola un merge o despliegue.

## Orden de las 59 tareas pendientes

El expediente incluye otras dos comprobaciones cerradas y excluidas de la tabla. Cada fila apunta a la tarea de igual ID de 04-backlog-priorizado.md. Consultar el párrafo «Encargo para Dot» de la siguiente tarea disponible. Los ID no reflejan puntuación. El orden ya respeta las dependencias.

### Ola 1 · Máxima · 9 entradas

|ID|Objetivo|Esfuerzo|Coordinación|
|---|---|---|---|
|[T-022](04-backlog-priorizado.md#t-022)|Eliminar la credencial de la URL de conexión móvil|S|Antes de distribuir Expo|
|[T-001](04-backlog-priorizado.md#t-001)|Publicar aviso y política de tratamiento versionados|M|En cola para cotejo|
|[T-012](04-backlog-priorizado.md#t-012)|Deshabilitar mensajes libres para el piloto hasta aprobar su gestión|M|Canal opcional cerrado por defecto|
|[T-026](04-backlog-priorizado.md#t-026)|Conciliar dominio, versión, región y almacenamiento antes del piloto|M|En cola para cotejo|
|[T-041](04-backlog-priorizado.md#t-041)|Condicionar el alta real al acuerdo de tratamiento|M|En cola para cotejo|
|[T-042](04-backlog-priorizado.md#t-042)|Validar el respaldo del tratamiento antes de importar menores|M|En cola para cotejo|
|[T-025](04-backlog-priorizado.md#t-025)|Verificar y documentar la revocación de material histórico|M|En cola para cotejo|
|[T-015](04-backlog-priorizado.md#t-015)|Congelar la política aplicable al cierre|L|Diferencial independiente de c66|
|[T-027](04-backlog-priorizado.md#t-027)|Ensayar restauración de datos y adjuntos con reloj|L|En cola para cotejo|

### Ola 2 · Alta · 28 entradas

|ID|Objetivo|Esfuerzo|Coordinación|
|---|---|---|---|
|[T-011](04-backlog-priorizado.md#t-011)|Fijar la zona escolar de los plazos de recuperación|S|En cola para cotejo|
|[T-024](04-backlog-priorizado.md#t-024)|Validar el origen HTTPS en la compilación de distribución|S|En cola para cotejo|
|[T-048](04-backlog-priorizado.md#t-048)|Alinear la promesa de recuperaciones con la demostración|S|En cola para cotejo|
|[T-031](04-backlog-priorizado.md#t-031)|Definir retención y producir inventario de vencimientos en seco|M|En cola para cotejo|
|[T-032](04-backlog-priorizado.md#t-032)|Establecer el trámite de consultas, corrección y supresión|M|En cola para cotejo|
|[T-036](04-backlog-priorizado.md#t-036)|Aprobar el mapa de terceros activos y su base de tratamiento|M|En cola para cotejo|
|[T-040](04-backlog-priorizado.md#t-040)|Ensayar la notificación de un incidente escolar|M|En cola para cotejo|
|[T-018](04-backlog-priorizado.md#t-018)|Paginar recuperaciones y resolver el detalle por identificador|M|En cola para cotejo|
|[T-005](04-backlog-priorizado.md#t-005)|Retirar contraseña opcional del alta masiva|M|En cola para cotejo|
|[T-016](04-backlog-priorizado.md#t-016)|Hacer atómica la edición del seguimiento|M|Reserva Dot c72, comprobar primero|
|[T-020](04-backlog-priorizado.md#t-020)|Distinguir cero, parcial y sin conexión por tarjeta|M|En cola para cotejo|
|[T-023](04-backlog-priorizado.md#t-023)|Descartar respuestas tardías de renovación en Expo|M|En cola para cotejo|
|[T-034](04-backlog-priorizado.md#t-034)|Supervisar por separado autenticación y dependencias|M|En cola para cotejo|
|[T-037](04-backlog-priorizado.md#t-037)|Reducir y vigilar la bitácora genérica|M|En cola para cotejo|
|[T-038](04-backlog-priorizado.md#t-038)|Diferir la retirada física de los adjuntos|M|Coordinar con PR 21|
|[T-008](04-backlog-priorizado.md#t-008)|Minimizar las ligas nominativas y excluir premios de nota del piloto|M|En cola para cotejo|
|[T-033](04-backlog-priorizado.md#t-033)|Limitar y reconocer eventos de tiempo real por actor|M|En cola para cotejo|
|[T-050](04-backlog-priorizado.md#t-050)|Validar emisor, IVA y primera factura con contador|M|En cola para cotejo|
|[T-006](04-backlog-priorizado.md#t-006)|Validar la equivalencia SIEE antes de mostrar categorías|L|En cola para cotejo|
|[T-013](04-backlog-priorizado.md#t-013)|Exigir segundo factor a secretaría y superadministración|L|En cola para cotejo|
|[T-028](04-backlog-priorizado.md#t-028)|Actualizar las cadenas de producción con alerta alta alcanzable|L|En cola para cotejo|
|[T-029](04-backlog-priorizado.md#t-029)|Resolver primero las cadenas críticas del lock móvil|L|En cola para cotejo|
|[T-047](04-backlog-priorizado.md#t-047)|Trazar permisos efectivos y cobertura en la matriz de operaciones|L|En cola para cotejo|
|[T-051](04-backlog-priorizado.md#t-051)|Habilitar reporte y bloqueo antes de reabrir mensajería|L|En cola para cotejo|
|[T-035](04-backlog-priorizado.md#t-035)|Ensayar una entrega reversible en entorno aislado|L|En cola para cotejo|
|[T-052](04-backlog-priorizado.md#t-052)|Alinear módulos y validar el primer salto de Expo|L|En cola para cotejo|
|[T-053](04-backlog-priorizado.md#t-053)|Inspeccionar el AAB de ensayo y perfil de distribución|M|En cola para cotejo|
|[T-054](04-backlog-priorizado.md#t-054)|Conciliar la ficha de Play con los datos y las edades reales|M|En cola para cotejo|

### Ola 3 · Media-alta · 19 entradas

|ID|Objetivo|Esfuerzo|Coordinación|
|---|---|---|---|
|[T-009](04-backlog-priorizado.md#t-009)|Hacer operable el aviso de recuperación sin arrastrar|S|En cola para cotejo|
|[T-002](04-backlog-priorizado.md#t-002)|Minimizar datos y fijar plazos de soporte|S|En cola para cotejo|
|[T-004](04-backlog-priorizado.md#t-004)|Definir oferta piloto y renovación manual|S|En cola para cotejo|
|[T-007](04-backlog-priorizado.md#t-007)|Delimitar informe de seguimiento y registro oficial|S|En cola para cotejo|
|[T-057](04-backlog-priorizado.md#t-057)|Ajustar contraste del distintivo de acceso en oscuro|S|En cola para cotejo|
|[T-010](04-backlog-priorizado.md#t-010)|Hacer opcional la narración y conservar el texto|S|En cola para cotejo|
|[T-017](04-backlog-priorizado.md#t-017)|Estabilizar la paginación de recibidos y enviados|S|En cola para cotejo|
|[T-003](04-backlog-priorizado.md#t-003)|Ensayar y medir la activación de un colegio|M|En cola para cotejo|
|[T-046](04-backlog-priorizado.md#t-046)|Medir solo lecturas escolares válidas en la prueba de capacidad|M|En cola para cotejo|
|[T-019](04-backlog-priorizado.md#t-019)|Conservar páginas y filtros en materiales de Expo|M|En cola para cotejo|
|[T-030](04-backlog-priorizado.md#t-030)|Separar chequeo de tipos de pruebas y aplicación|M|En cola para cotejo|
|[T-039](04-backlog-priorizado.md#t-039)|Medir fallos y reintentar avisos internos relevantes|M|En cola para cotejo|
|[T-043](04-backlog-priorizado.md#t-043)|Preparar una ficha verificable de servicio y soporte|M|En cola para cotejo|
|[T-044](04-backlog-priorizado.md#t-044)|Verificar el ciclo completo de avisos Android|M|En cola para cotejo|
|[T-049](04-backlog-priorizado.md#t-049)|Medir el resultado del primer ciclo de recuperaciones|M|En cola para cotejo|
|[T-063](04-backlog-priorizado.md#t-063)|Aislar el censo de los fallos de actividad reciente|M|Reproducido en web|
|[T-062](04-backlog-priorizado.md#t-062)|Separar vigencia de la sesión de pruebas y aserciones del boletín|M|En cola para cotejo|
|[T-045](04-backlog-priorizado.md#t-045)|Cerrar el inventario de licencias de los artefactos entregados|M|En cola para cotejo|
|[T-058](04-backlog-priorizado.md#t-058)|Evaluar una política de scripts estricta sin romper la hidratación|M|En cola para cotejo|

### Ola 4 · Media-baja · 3 entradas

|ID|Objetivo|Esfuerzo|Coordinación|
|---|---|---|---|
|[T-021](04-backlog-priorizado.md#t-021)|Verificar índices redundantes de User e Institution|S|En cola para cotejo|
|[T-055](04-backlog-priorizado.md#t-055)|Retirar las pantallas de ejemplo de Expo|S|En cola para cotejo|
|[T-059](04-backlog-priorizado.md#t-059)|Corregir los textos de entrada y capacitación|S|En cola para cotejo|

## Cómo usar el paquete

Abrir STATE.md y 02-cobertura.md para reanudar. Leer 01-hallazgos.md junto a 00-inventario.md y al anexo que cite. Para decisiones de plataforma, contratos o precios consultar 03-investigacion-externa.md. El archivo 04-backlog-priorizado.md es la lista normativa de trabajo de este corte. Si el hecho ya fue resuelto, adjuntar evidencia y no duplicarlo. LIMITACIONES.md y PASADAS.md registran alcance y falsos positivos.

Respuesta esperada de coordinación por tarea — ID, estado actual, dueño, SHA o PR, archivos o contratos que coinciden, prueba válida, dato aún faltante y próxima acción del ciclo. Trabajar una sola tarea por vez y devolver a Juan David el resultado antes de mezclar otra.
