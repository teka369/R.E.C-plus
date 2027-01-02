# T-015 — Rectificación de definitivas cerradas y conciliación

Estado: preparación técnica local. No habilita el tratamiento de datos reales ni certifica una autorización escolar.

## Separación de casos

| Estado | Consulta | Rectificación |
|---|---|---|
| Período activo sin cierre previo | Regla vigente; flujo normal | Editor operativo existente |
| CLOSED, FROZEN | Regla capturada al cierre; reportes y Excel de alcance autorizado | Sólo definitiva existente, operación específica con autorización y auditoría |
| CLOSED, UNVERIFIED (ausente o inválida) | Notas y definitivas conservadas; promedio/umbral/resultado no inferido | Denegada; conciliación con Secretaría |
| Reabierto después de cierre | Reapertura administrativa compatible; no reactiva editor de notas ni plantillas. Si UNVERIFIED, no se calcula como período nuevo | Cerrar primero; usar rectificación específica si hay evidencia FROZEN |

No hay migración retroactiva, cambio de pesos del pasado, alta de definitivas ausentes, corrección masiva, cambio de evaluación o acción automática sobre el archivo histórico. La definitiva explícita previa se conserva en auditoría incluso si el nuevo valor es cero.

## Condiciones de autorización técnica

- Secretaría autenticada y vigente en la misma institución. No docente, estudiante, superadministrador global ni otro colegio.
- **Dos permisos escolares existentes**: `InstitutionGradingPolicy.allowClosedPeriodEdits === true` y `allowFinalOverride === true`. El primero está desactivado por defecto y si no existe política se deniega. Son permisos, no parte de la regla congelada. La aprobación y custodia de la referencia deben resolverse institucionalmente; indicar una referencia en la petición no prueba por sí solo que el acto exista.
- El presente ciclo no habilita esos campos por API/UI o en instalaciones reales. El flujo de habilitación/revocación escolar deberá ser separado, con autorización documentada y registro de responsable y valor anterior; no modificar manualmente una base real para saltarse esa revisión.
- Grupo/grado, período, materia, oferta, estudiante, matrícula y registro forman un contexto coincidente del tenant. Se excluyen alumnos trasladados/eliminados o retirados, matrícula suprimida, oferta/materia eliminada y registros creados después del cierre. No se reasigna legado sin oferta. Esos casos corresponden a conciliación especial.
- La calificación nueva debe estar dentro de la escala congelada y del máximo de captura admitido por el sistema (no la escala actual). Sólo modifica `notaFinal`, `finalOverride`, `finalSource`, responsable y marcas temporales; evaluaciones, notas parciales, otras materias, matrícula y snapshot permanecen intactos.

## Contrato de API para futura interfaz de Secretaría

`POST /performance/groups/:groupId/closed-periods/:periodId/students/:studentId/subjects/:subjectId/rectify-final`

Ejemplo **ficticio**, no ejecutar contra producción:

```json
{
  "expectedRecordId": "00000000-0000-4000-8000-000000000001",
  "expectedUpdatedAt": "2027-01-01T15:30:00.000Z",
  "expectedNotaFinal": 3,
  "nuevaDefinitiva": 4,
  "motivo": "Corrección de transcripción verificada",
  "referenciaAutorizacion": "ACTA-DEMO-001"
}
```

Obtener UUID, fecha de versión y nota anterior del registro de la consulta histórica; no adivinar ni reenviar automáticamente tras conflicto. Mostrar a Secretaría período, grupo, materia, estudiante, definitiva anterior y propuesta; solicitar confirmación deliberada, motivo y referencia opaca a la decisión custodiada por el colegio. No guardar documentos identificativos ni datos sensibles dentro del motivo. Ante 403 / 404 / 409 bloquear la escritura, descartar la vista obsoleta y volver a validar el contexto. 400 indica entrada incorrecta; no convertir strings a números silenciosamente. 201 devuelve identidad del registro, período, definitiva resultante, versión y referencia de auditoría. Sin caché. No repetir una petición con otra versión si el usuario no revisó el cambio.

En transacción ReadCommitted: identidad y sesión bajo los locks académicos existentes; escuela compartida contra cierre/configuración; período, permisos, oferta/materia y matrícula bloqueados; registro bajo lock de escritura y control optimista por UUID+fecha+valor. Fecha de servidor estrictamente posterior a versión previa; si no puede avanzar, se rechaza. Auditoría de la misma transacción, actor, institución, fecha, ID del registro, valores antes/después, contexto, origen de la definitiva, referencia/motivo y permisos vigentes; si falla auditoría, rollback íntegro. No se publica aviso ni recalcula el conjunto del colegio.

## Conciliación de históricos sin regla verificable

1. Secretaría identifica el período mediante su ID y fechas; mantiene marcación UNVERIFIED. No se usan pesos, modo ni umbral actuales como sustitución.
2. Localiza en custodia institucional el SIEE y actas/versiones aplicables a la **fecha de cierre**, evidencia de adopción/vigencia y registros de evaluación/boletines originales. Custodio y responsable revisan correspondencia del período y cualquier rectificación previa. Mantener documentos sensibles fuera de chats, repositorios públicos, archivos de prueba y logs.
3. Contrasta modo, escala, mínimo, categorías y pesos contra muestras verificables y definitivas ya registradas; documenta discrepancias y faltantes. No usa el valor de una definitiva para adivinar todo el algoritmo.
4. Si faltan pruebas suficientes o hay conflicto: mantiene UNVERIFIED, conserva notas brutas/definitivas explícitas y escala a responsable de la institución. No generar Excel de resultado oficial ni habilitar simulación del pasado.
5. Sólo tras aprobación específica y fuente íntegra se puede diseñar una operación de reconciliación versionada con expediente, responsable, fecha, motivo, anterior y nueva regla; prueba previa en copia aislada, control de cambios y auditoría. **No está implementado un backfill ni endpoint para cambiar el snapshot.** La rectificación de definitiva tampoco lo habilita.
6. Pendientes en C84: interfaz formal de Secretaría para revisión/doble confirmación (implementada en C85 abajo), habilitación/revocación auditada de capacidad escolar, flujo de conciliación con evidencia real y cliente móvil v2 alineado con UNVERIFIED. No habilitar piloto con casos no resueltos. No es dictamen jurídico ni certificación del SIEE de un colegio concreto.

## Interfaz Secretaría (C85)

Disponible en la vista separada «Historial de calificaciones» desde Grupos y estructura. Selección explícita de grupo y período CLOSED; la consulta no autoriza por sí sola. La respuesta de historial de Secretaría incluye una capacidad informativa `rectification.status` (AVAILABLE, SCHOOL_DISABLED o UNVERIFIED), `maxGrade` acotado y `rectificationEligible` por registro. No se devuelve a docente. No tiene valor de autorización de escritura; el endpoint revalida los locks y contexto. La interfaz sólo ofrece acciones si ambos indicadores permiten un registro existente, nunca activa la política de un colegio. Antes de enviar exige revisión y confirmación, comprueba de nuevo el mismo registro/versión/valor/contexto y autorización de sesión, no reintenta automáticamente, y consulta después de respuesta exitosa con el ID de auditoría. Ante error o respuesta incierta se limpia la vista y se pide nueva consulta, no reenviar una versión anterior.

Pendiente de habilitación institucional: no existe un switch ni un flujo que autoapruebe la capacidad. Se requiere determinar el responsable autorizado por el colegio y diseñar una habilitación/revocación auditada con referencia a esa decisión antes de utilizarlo con expedientes reales. La evidencia y conciliación de reglas históricas siguen separadas. No habilitar producción ni tratar notas reales en ensayos.
