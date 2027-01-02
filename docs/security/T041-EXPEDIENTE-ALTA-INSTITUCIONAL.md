# T-041 · Expediente previo al alta real de una institución

**Borrador técnico para revisión jurídica y del propietario; no es un contrato firmado ni una autorización.** Rec está en desarrollo local, en preparación para un VPS propio futuro. No hay alta real, importación de alumnos, firma ni recepción de documentación identificable en este trabajo. T-001 (política/aviso definitivo aprobado y canal formal) sigue pendiente. T-041 puede preparar expediente y ensayo, pero no habilitar datos reales ni cerrar el requisito de aceptación sin esos antecedentes. T-042 tendrá su propio control de lotes de menores.

## 1. Criterio y separación de responsabilidades

- [Ley 1581 de 2012](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981), arts. 3, 4, 7, 8, 9–12, 17–18 y 26: determinar quién decide cada finalidad, quién ejecuta instrucciones, fundamento/autoridad, información, derechos, seguridad y deberes de cada parte. Los datos de menores tienen protección reforzada. No inferir que una cuenta o la aceptación de términos sustituye las exigencias aplicables.
- [Decreto 1074 de 2015, art. 2.2.2.25.5.2](https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/decreto_1074_2015_pr026.htm): delimitar el alcance, las actividades del encargado y las obligaciones frente al responsable y titulares. Establecer instrucciones, finalidad autorizada, seguridad y confidencialidad. Si se prevé una operación internacional, verificar su clasificación, condiciones y proveedores; no presumir que cualquier transmisión, transferencia o subencargo queda autorizado por esta plantilla.
- [T-001](T001-PRIVACIDAD-REVISION.md): ninguna revisión informativa provisional se cuenta como política vigente. [T-026](../operations/T026-CONCILIACION-INFRAESTRUCTURA.md): la infraestructura real todavía no existe. T-036 inventariará y verificará destinatarios/proveedores efectivos.

Para la gestión académica según SIEE y decisiones de cada colegio, el colegio es **posible responsable** y Rec **posible encargado**. El tratamiento de contacto comercial y la administración empresarial propia pueden tener a Rec como responsable independiente. La clasificación final es por finalidad y contrato, no por el nombre del módulo. El abogado y las partes deben aprobar la matriz e identificar su papel efectivo.

## 2. Matriz de fines (propuesta a confirmar, no autorización)

| Finalidad | Datos mínimos orientativos | Rol propuesto / condición | Exclusiones y pendientes |
|---|---|---|---|
| Demostración y ensayo | Identificadores, notas, archivos y cuentas inventados | Solo entorno desechable, sin datos reales | No copiar datos de un colegio existente ni simular anonimización sustituyendo sólo nombres. |
| Cuenta y matrícula | Identificador institucional, rol, grupo, información de contacto necesaria | Instrucciones y fundamento del colegio, incorporación por lote T-042 | No importar hasta verificar autoridad; no adjuntar documentos familiares a Rec. |
| Gestión académica | Notas, historial, recuperaciones, actividades y adjuntos necesarios | Encargo específico, SIEE/retención acordados | No usar para fines comerciales, entrenamiento, ligas nominativas ni decisiones fuera del SIEE. |
| Seguridad y soporte | Datos de sesión, eventos operativos y mínima información de incidencias | Determinar obligaciones propias y encargadas; acceso limitado, notificación, retención | No registrar contraseñas, tokens, notas ni contenido innecesario en logs o consultas de soporte. |
| Comunicaciones, push, analítica, ligas | Sólo datos estrictamente necesarios para la finalidad aprobada | Separar de gestión obligatoria, identificar proveedor y base específica | Mensajería libre permanece cerrada (T-012); T-051 y decisión del colegio antes de apertura. No habilitar opcionales por una firma general. |
| Contacto comercial / relación SaaS | Datos de personas adultas de contacto, facturación y soporte según necesidad | Definir Rec como responsable de sus propias finalidades cuando corresponda | No mezclar con historial de alumnos; revisar destinatarios, facturación y conservación. |

## 3. Borradores de documentos (completar fuera del repositorio público)

### Contrato de servicio SaaS

Partes: [identidad legal del colegio], [identidad legal de Rec], [capacidad de sus representantes]. Objeto: módulos y colegios autorizados, alcance de servicio, responsabilidades, instrucciones y exclusiones, vigencia, condiciones de soporte y cambios. Acordar disponibilidad medible, mantenimiento, backups/recuperación verificados, niveles de servicio y continuidad sin inventar métricas, precio, impuestos, facturación o SLA (T-050). Incluir suspensión/terminación, portabilidad y devolución en formato acordado, acceso a historial cuando legalmente proceda, retención y borrado verificado. Anexo de tratamiento como condición de alta real, no como clickwrap indiscriminado.

### Anexo de encargo / transmisión

1. Partes y roles por finalidad, instrucciones documentadas del responsable, colectivos (incluidos menores si autorizados), categorías mínimas de datos, operaciones permitidas, sistemas/destinatarios y duración. Prohibir finalidad nueva no autorizada; cambios sustanciales requieren revisión.
2. Autoridad del colegio para datos y ejercicio de derechos; prueba recuperable bajo custodia del colegio (T-042), escucha de menores según madurez y demás condiciones aplicables. Rec colabora con solicitudes sin asumir que puede certificar autorización familiar.
3. Confidencialidad y acceso por rol/tenant, gestión de credenciales, mínimo privilegio, logs mínimos, cifrado y controles verificados, no prometer cifrado extremo a extremo o medidas aún no probadas. Registro de cambios, privilegios y auditoría; medidas verificables anexas.
4. Proveedores y subencargados: listado de operaciones, región, finalidad, rol, instrucciones y contrato; aprobación y revisión de cambios. No ampliar un proveedor por una autorización genérica; no tratar los experimentos de nube históricos como activos. Confirmar T-036 y futuro VPS antes del piloto.
5. Incidentes: aviso al responsable por canal seguro, plazos y responsables acordados conforme a deberes aplicables, contención, evidencia, cooperación y comunicación a autoridad/titular cuando corresponda; ensayar T-040.
6. Soporte y derechos: responsable del canal, radicación, respuesta, acceso proporcional, corrección, supresión/revocación según proceda y trazabilidad. Validar T-001/T-032.
7. Terminación: devolución/exportación segura, bloqueo de nuevos tratamientos, supresión según fin, deberes legales de conservación/historia educativa y ciclo de copias; demostrar qué se eliminó y qué se retiene con base y fecha. No prometer borrado inmediato de copias si no es verificable.
8. Vigencia/versiones: identificación de anexo, política aprobada, matriz, versión mapa de proveedores, fechas efectivas y fin/revisión, estado de revocación, firmas y dictamen fuera de desarrollo. No almacenar firmas, documentos de identidad ni contratos de colegios en GitHub. Revisión por abogado y partes; no rellenar NIT, precio, contactos, obligaciones o plazos inexistentes.

## 4. Contrato de control previo a la habilitación

Fuente actual: `r.e.c-backend/src/institutions/institutions.controller.ts` POST create/provision; `institutions.service.ts` createInstitutionRecord, provision, updateByPublicId; schema Institution tiene `activa` como ciclo de vida técnico y no como prueba contractual. No hay evidencia de una constancia contractual versionada en esos caminos. La activación técnica **no equivale** a autorización de datos reales.

La transición futura debe modelar, de forma separada de `activa`, la situación del tratamiento: demo sintética, pendiente, habilitación real autorizada, suspendida/revocada. El servidor obtiene constancia verificada de una fuente privada controlada, nunca flags de payload/control de frontend. Validar institución exacta, política aprobada vigente T-001, anexo y contrato en vigor, dictamen, identificación funcional de responsables y custodia privada, mapa de proveedores aprobado, finalidades y revisión de menores. No basta un booleano editable. Recusar documentos falsos, expirados, revocados, de otro colegio o de versiones sustituidas. Control de acceso y cambio bajo transacción/lock institucional, trazabilidad del actor autorizado y referencias opacas, no documentos/firma ni datos sensibles en audit log.

En la implementación futura, cubrir **todos** los caminos de alta/provision y entrada de datos reales, incluidas reactivaciones, usuarios individuales y lotes/adjuntos; el dato de prueba no puede convertirse en real marcando un checkbox. Un control previo de institución no reemplaza T-042 por finalidad/lote. Definir acceso de lectura/exportación y manejo de revocación sin borrar historial ni bloquear derechos. Validar permisos de plataforma en servidor, no permitir que Secretaría o estudiantes se autoaprueben. La integración T-041/T-042 requiere revisión de compatibilidad y transición segura de instituciones existentes; no migrarlas a un estado legal inventado.

## 5. Ensayo aislado

`scripts/t041-treatment-readiness.mjs` es un **simulador**, no parte de Nest/Prisma ni endpoint de activación. Sólo acepta manifestaciones ficticias y siempre devuelve `allowRealData: false`, incluso ante un expediente sintético completo. El objetivo es probar el criterio de revisión y la separación de demo, no acreditar que el sistema hoy impide todos los datos reales.

```sh
node --test scripts/t041-treatment-readiness.test.mjs
```

Casos: colegio A sin anexo, colegio B con versiones/roles/vigencia y constancias ficticias, política todavía provisional, versión discrepante, otro colegio, expiración, revocación, faltante de proveedor o finalidad y evidencia no sintética. La salida contiene códigos de condición, sin documentos ni datos personales. Completar el control persistente e integración de servidor sólo tras T-001 y decisión contractual efectiva; hasta entonces **NO-GO real**.

## 6. Cierre pendiente

Para cerrar T-041, las partes y asesoría jurídica deben confirmar identidad/roles, aprobar T-001, acordar y firmar el contrato y anexo en custodia privada, verificar proveedores y finalidades y validar el control de alta real en servidor con evidencia recuperable. No firmar en nombre del propietario, no almacenar documentos reales en repositorio, no afirmar cumplimiento por passing tests. Mantener T-042 como tarea máxima dependiente, sólo preparación sintética hasta validar el anexo.
