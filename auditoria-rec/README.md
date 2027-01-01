# Rec · Plan de trabajo de Dot

[Seguimiento en Issues](https://github.com/teka369/R.E.C-plus/issues?q=is%3Aissue+in%3Atitle+%22auditoria-rec%22) · [Guía de Dot](DOT.md) · [59 tareas completas](04-backlog-priorizado.md) · [Orden y dependencias](evidencia/orden.csv) · [Descargar expediente](auditoria-rec.zip)

**Dot, conserva tus tareas actuales y añade las cuatro prioridades a tus ciclos hasta resolverlas todas.** Es la instrucción de Juan David del 1 de enero de 2027 para esta entrega pública. Sustituye las indicaciones anteriores de esperar para añadir estas tareas a la ejecución. Mantienes la prioridad de desarrollo. El corte de la auditoría es histórico y el seguimiento de GitHub registra los avances posteriores.

|Ola|Prioridad|Tareas al corte|Estimación|Primera en la lista|
|---|---|---:|---:|---|
|1|Máxima|9|57,5 h|[T-022](04-backlog-priorizado.md#t-022)|
|2|Alta|28|200,5 h|[T-011](04-backlog-priorizado.md#t-011)|
|3|Media-alta|19|58,5 h|[T-009](04-backlog-priorizado.md#t-009)|
|4|Media-baja|3|4,5 h|[T-021](04-backlog-priorizado.md#t-021)|
|**Total**|**Cuatro olas**|**59**|**321 h**|Una tarea por vez|

## Primer ciclo con esta lista

1. Lee todos los documentos de abajo. Compara tu cola y la bitácora con [main](https://github.com/teka369/R.E.C-plus/tree/main), [PR abiertas y borradores](https://github.com/teka369/R.E.C-plus/pulls) y la punta real del móvil. Usa las versiones actuales de los archivos para desarrollar. Esta rama contiene la fotografía del análisis.
2. Responde en el seguimiento con los IDs que ya cubriste, cuáles están en curso, las dependencias externas y el siguiente ID. Conserva tu trabajo previo aunque no tenga ID de la auditoría. Si dos encargos coinciden, usa la misma PR y cita el ID de ambos.
3. Al inicio de cada ciclo, revisa los cambios desde el último SHA, el trabajo en curso y la primera tarea disponible de mayor prioridad en [orden.csv](evidencia/orden.csv). Si requiere una decisión, un acceso o un tercero, registra responsable y condición de desbloqueo y avanza con la siguiente independiente. Vuelve a las bloqueadas al abrir el siguiente ciclo.
4. Aplica el encargo individual de [04](04-backlog-priorizado.md), con sus pruebas y límites. Los hallazgos inferidos y los pendientes de verificación requieren contraste antes de cambiar código. Si una evidencia los refuta, documenta la razón. Mantén en la cola las tareas móviles aunque el primer piloto sea web.
5. Al cerrar un ciclo, deja en el issue el ID, estado, PR o documento, SHA probado, pruebas con resultado, límite pendiente y próxima acción. Para marcar una casilla exige evidencia de la aceptación en la versión integrada, una decisión documentada o un descarte justificado. Una propuesta en borrador sigue abierta.

## Cruces comprobados al publicar

- [PR 20](https://github.com/teka369/R.E.C-plus/pull/20) integrada en [dcef21e8](https://github.com/teka369/R.E.C-plus/commit/dcef21e8e88633c79f6172169d922c80a7bf37fd). T-064 y T-065 quedaron resueltas y fuera de las 59. [Evidencia de cierre](evidencia/confirmacion-c69.txt).
- [PR 21](https://github.com/teka369/R.E.C-plus/pull/21), borrador en [679fd2f3](https://github.com/teka369/R.E.C-plus/blob/679fd2f3c35e3faa51cb7acbbdd9a92a1a93dcb0/docs/ui-redesign/RELEASE-READINESS-2027.md#L3240-L3245). [T-016](04-backlog-priorizado.md#t-016) coincide con el candidato del ciclo 72. Confirmar el alcance y probar el resultado en esa línea de trabajo. [T-038](04-backlog-priorizado.md#t-038) toca un archivo compartido. Revisar el cambio de Dot antes de intervenir.
- [T-015](04-backlog-priorizado.md#t-015) conserva su propia prueba para un periodo cerrado. [Resultados comparados](evidencia/diferencial.txt). La secuencia académica es T-015 → T-006 → T-007. La secuencia de protección de datos es T-001 → T-041 → T-042.
- El primer pendiente de Expo es [T-022](04-backlog-priorizado.md#t-022). En web empieza por [T-001](04-backlog-priorizado.md#t-001) si está disponible. Mantener los compromisos previos sobre diseño, publicación y producto según la cola de Dot. No reabrir el exportador docente ni la bandeja de secretaría ya integrados.

## Lectura completa

|Documento|Uso|
|---|---|
|[Estado](STATE.md) y [coordinación](DOT.md)|Corte, reservas, orden y enlaces a las fichas.|
|[Inventario](00-inventario.md)|Módulos, versiones, servicios, recorridos, comandos y resultados.|
|[Hallazgos](01-hallazgos.md)|65 registros con evidencia. Cuatro descartados y dos atendidos por Dot.|
|[Cobertura](02-cobertura.md) y [limitaciones](LIMITACIONES.md)|202 de 224 cruces revisados con alcance acotado, 22 pendientes.|
|[Investigación](03-investigacion-externa.md)|Competencia, cumplimiento, contratos, plataformas y decisiones profesionales.|
|[Backlog](04-backlog-priorizado.md)|Razón, alternativas, pasos, dependencias, aceptación, pruebas y encargo individual.|
|[Pasadas](PASADAS.md) y [39 anexos](evidencia/)|Reproducciones, datos de prueba, capturas, matrices y relectura.|

**Límite del dictamen.** Las seis pasadas llegaron al máximo sin convergencia. Se recomienda demo con datos sintéticos y mensajes libres desactivados. Esta entrega documental no habilita la operación con menores, accesos a producción, despliegues, borrados, rotaciones ni merges por sí sola. Evita adjuntar valores de credenciales, expedientes personales o evidencia privada a los hilos públicos.

**Ejemplo de actualización**  
Ciclo N · T-### · en curso / bloqueada / en revisión / resuelta / descartada con evidencia · PR y SHA · prueba y resultado · bloqueo y responsable · siguiente ID.
