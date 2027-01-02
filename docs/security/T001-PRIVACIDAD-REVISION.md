# T-001 · Preparación de aviso y política de tratamiento

**BORRADOR PARA REVISIÓN · No vigente, no autorizado para recopilar datos de menores.** Revisión informativa `informativa-2027-01-01.1`. No es una política aprobada, una certificación, un contrato ni una autorización. La página pública en la rama de trabajo informa esta limitación expresamente; no presenta datos de responsable ni canales inventados. No se ha comprobado un canal oficial de derechos ni una política externa vigente. No desplegar este expediente como sustituto del documento firmado.

## Fuentes primarias y criterio (consultadas 2027-01-01)

- [Ley 1581 de 2012, arts. 3–12, 14–18, 26](https://www1.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981): diferenciar responsable y encargado, información previa, derechos, autorización o excepción aplicable, datos de menores, trámite de consultas/reclamos y transferencias.
- [Decreto 1074 de 2015, capítulo 25, secciones 2–3, copia oficial Supersociedades](https://www.supersociedades.gov.co/documents/107391/897146/Decreto-Unico-Reglamentario-Sectorial-1074-de-2015.pdf#page=189): política accesible, aviso cuando no puede entregarse aquella, comunicación previa de cambios sustanciales y requisitos especiales de menores.
- [Concepto SIC 25-167843, mayo 2025](https://sedeelectronica.sic.gov.co/sites/default/files/publicaciones/Concepto%2025-167843.pdf#page=12): contenido mínimo de política y comunicación de cambios.
- [Resolución SIC 53593 de 2020, p. 32](https://sedeelectronica.sic.gov.co/sites/default/files/boletin-juridico/boletin/docs/ORDEN%20GOOGLE%281%29.pdf#page=32): interés superior, derechos fundamentales, derecho del menor a ser escuchado y representación legal. Revisar la aplicación concreta con asesoría jurídica; no inferir autorización por una cuenta, ingreso, silencio o casilla de lectura.

Las consultas normalmente tienen 10 días hábiles y una ampliación justificada de hasta 5; reclamos, 15 y ampliación justificada de hasta 8 (Ley 1581 arts. 14–15). Confirmar recepción, identidad proporcional, escalamiento y términos aplicables con el responsable antes de prometerlos públicamente.

## Evidencia estática de la rama base dd39e578

No se encontró política o ruta pública en el árbol de frontend. Contacto abre un borrador en el cliente de correo, no es un buzón interno ni prueba de entrega (`components/public/ContactMessage.tsx`). El contacto publicado en `lib/siteContact.ts` es general, no evidencia de área formal de derechos. El login habitual y administrativo no tenían enlace; Footer tampoco.

| Elemento encontrado | Evidencia fuente | Finalidad técnica/categoría; pendiente de validar |
|---|---|---|
| Sesión `rec_token`, `rec_role`, `rec_uid`, `rec_refresh`, `rec_session_rev` | `lib/server/session-cookies.ts`, `session-cookie-opts.ts` | autenticación/rol/sincronización; maxAge del access según exp, refresh 7 días; probar configuración efectiva, alcance y expiración |
| `rec_rl_vid` | `lib/server/rate-limit-forward.ts` | identificador aleatorio de control abuso, 400 días en fuente; justificar y minimizar conservación |
| Preferencias y coordinación del navegador | `components/providers/ThemeProviders.tsx`, `lib/client-session.ts`, `lib/onboarding/`, `lib/docenteTour/storage.ts`, `lib/estudianteTour/storage.ts` | tema, señal entre pestañas, tours; inventariar almacenamiento, caducidad, limpieza y usuarios compartidos |
| Google Analytics | `components/providers/GoogleAnalytics.tsx`, `app/layout.tsx` | condicional a variable pública; medición incluye ruta, cookies y datos potenciales del navegador; confirmar si activo, base, configuración y destinatario; no habilitar para uso escolar real sin revisión |
| Sentry web/servidor | `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `lib/sentry-data-collection.ts`, backend `src/main.ts` | condicional a DSN, diagnóstico/trazas; reglas restrictivas de PII no prueban ausencia de datos sensibles; revisar captura/replay, destinatarios y retención reales |
| Contacto externo | `lib/siteContact.ts`, `components/public/ContactMessage.tsx` | correo, teléfono, WhatsApp (elección del usuario); no enviar datos académicos ni menores a estos canales sin autorización |
| Resend / Firebase | backend `src/mail/mail.service.ts`, `src/services/firebase-admin.service.ts` | código de correo y notificaciones; verificar uso, finalidades, destinatarios, configuración y contratos reales |
| PostgreSQL, Redis, archivos | backend Prisma, `src/auth/login-attempts-redis.ts`, `src/common/utils/recovery-files.ts` | datos de cuenta y académicos, seguridad, adjuntos; ubicación, acceso, eliminación y copias pendientes T-026/T-027/T-031/T-036 |

No se consulta configuración productiva ni secretos. La existencia de código no equivale a activación real, consentimiento, transferencia autorizada ni disponibilidad de un proveedor. La URL de privacidad no debe llevar identificadores del alumno ni incorporar un nuevo recolector. Inventario inicial, no exhaustivo: T-036 debe confirmar todos los terceros activos, incluidos alojamiento y almacenamiento.

## Borrador de política (estructura a completar y aprobar)

1. **Responsable(s)**: [razón social/nombre legal, identificación aplicable, domicilio/dirección, teléfono y correo]. Por identificar para web comercial y por cada colegio. El colegio podría ser responsable para gestión académica y REC encargado bajo instrucciones; REC podría ser responsable independiente del contacto comercial. No asumir un único papel para todos los tratamientos.
2. **Alcance/finalidades**: [aprobar finalidades específicas por conjunto de datos y rol]. Propuesta: atender consultas comerciales mínimas; autenticación, seguridad y continuidad del servicio; administración de notas, recuperaciones, horarios y materiales bajo instrucciones del colegio. Comunicaciones, adjuntos, analítica, notificaciones y gamificación no se presumen autorizados. Separar finalidades opcionales y datos sensibles; definir quién recibe cada categoría.
3. **Datos mínimos**: [inventario y fundamento por finalidad]. Cuentas institucionales, identificadores, roles y registros académicos necesarios; no pedir contraseñas, notas ni identificaciones de menores a través del contacto general. Los datos de demostración deben ser artificiales.
4. **Menores**: [fundamento y acto verificable del colegio antes de importación real]. Evaluar interés superior, derechos y escucha acorde a madurez; conservar prueba cuando se requiera autorización del representante, no asumirla por clic del estudiante. T-041/T-042 deben controlar el alta real y la importación de menores en servidor.
5. **Destinatarios/transferencia o transmisión**: [tercero, finalidad, categoría, región, papel, base, contrato y controles]; contrastar T-026/T-036. No afirmar que todos los datos se alojan en Colombia, que ningún tercero los recibe o que se cifran de extremo a extremo sin prueba.
6. **Conservación**: [vigencia de las bases, retención por categoría, reglas de historia educativa, copias y supresión]; T-031. No prometer borrado automático/inmediato ni plazo uniforme sin acuerdo y prueba.
7. **Derechos y trámite**: [persona/área responsable y canal formal verificado]. Acceso, rectificación/actualización, prueba de autorización cuando aplique, información de uso, revocación/supresión según la ley, reclamación ante la SIC tras agotar el trámite correspondiente. Definir radicación, autenticación proporcional, respuesta y prórroga, sin pedir información de un menor para una simple consulta.
8. **Seguridad y cambios**: [medidas reales, incidentes, comunicación de modificaciones sustanciales y reautorización cuando aplique], no prometer invulnerabilidad. [Versión, fecha efectiva, aprobación responsable y revisión jurídica]. Publicar copia accesible y conservar versiones anteriores; no editar el contenido de una revisión aprobada en sitio.

### Borrador de aviso breve (no publicar como vigente)

«[Responsable, canal y dirección] utiliza [datos] para [finalidades aprobadas]. Consulta la política [URL pública de revisión aprobada], donde se explica cómo ejercer tus derechos y cómo se tratan y conservan los datos. [Indicar carácter facultativo de respuestas sobre datos sensibles o de menores cuando corresponda]. Versión [id], desde [fecha efectiva].»

## Activación versionada y prueba

- Conservar la revisión provisional por separado, sin fecha efectiva. La constante `lib/privacyNotice.ts` identifica ruta/revisión/status informativo, **no almacena aceptación**. No contabilizar visita, autenticación, lectura ni cierre como consentimiento. No incorporar PII a la URL o telemetría.
- Para aprobar: responsable competente y revisión jurídica verifican texto final y mapa de terceros; registrar en expediente restringido identidad y aprobación, fecha efectiva, SHA del documento inmutable y un identificador diferente del borrador. Mantener URL estable que resuelva a la vigente y URL por versión para archivo; cambio sustancial requiere aviso previo y evaluación de nueva autorización. No guardar firmas/identificaciones en repositorio público.
- Probar en nuevo contexto sin sesión: enlaces en inicio/pie, acceso docente/estudiante, acceso secretaría y Contacto, antes de inputs; Enter, móvil 320px y sin JavaScript. Probar versión, estado, ausencia de formulario en página provisional y noindex hasta aprobación. La prueba comprueba accesibilidad técnica, no conformidad legal.
- Canal de ensayo: tras designación formal, usar exclusivamente un buzón de prueba autorizado, consulta artificial «Necesito conocer el procedimiento para ejercer mis derechos; caso SINT-001, sin datos personales». Verificar recepción, registro/radicado, asignación y respuesta; no enviar a correo general o servicio externo real sin permiso. En este ciclo no existe evidencia de buzón formal aprobado: ensayo de entrega pendiente, no sustituirlo por inspección de mailto ni por un envío real.
- Requisitos pendientes antes de cerrar T-001: identidad y datos del responsable/encargado, canal de derechos probado, aprobación jurídica y del responsable, finalidades/retención/destinatarios/cookies efectiva, texto final con vigencia e historial. T-041/T-042 siguen bloqueados para alta/importación real; otros trabajos técnicos con datos artificiales pueden avanzar.
