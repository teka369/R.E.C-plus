# T-025 · control de material histórico de configuración

**Máxima — investigación documental. Estado: pendiente de acreditación privada antes del piloto real.** Fecha 2027-01-01 COT. No se declara fuga, vigencia de una credencial, ni cierre operativo.

## Resultado de la investigación

- Se contrastaron metadatos alcanzables de ambos repositorios con F-025. La presencia histórica de archivos de configuración se confirma por nombres, sin consultar contenido, parches ni valores. La revisión de la rama activa web/backend y de main confirma que las rutas no permitidas no están en sus árboles actuales. Se verificó también la configuración del cliente por metadatos; queda una actuación privada pendiente de higiene del árbol.
- En web/backend se reprodujo la guarda vigente `node scripts/check-tracked-secrets.mjs` (OK) y su prueba `node --test scripts/tracked-secret-rules.test.mjs` (1/1). El alcance de esta guarda son nombres/patrones específicos; no acredita por sí sola ausencia absoluta de secretos ni invalidez de material pasado.
- Se mantiene una matriz separada y privada para el propietario con rutas, fechas, categorías candidatas (no valores), custodia y estado de evidencia. No se publican aquí rutas/commits históricos, referencias de cuentas ni detalles del cliente privado.
- No hay evidencia suficiente de sustitución o justificación de no secreto por cada categoría. La infraestructura de pruebas anterior ya no está en uso, según el propietario; REC permanece local, preparándose para un VPS propio futuro. **Desuso y eliminación del archivo no prueban revocación.** No se consultaron ni reactivaron proveedores históricos.

## Plan y condición de aceptación

1. El propietario/custodio clasifica las categorías reales y registra únicamente fecha, responsable, estado y referencia opaca de comprobante saneado. Para configuración pública o datos ficticios, justificar que no autorizan acceso real ni se reutilizaron; para credencial real, acreditar revocación o sustitución.
2. Si falta evidencia de invalidez, preparar intervención supervisada y autorizada por separado, con secuencia de sustitución, invalidación de sesiones si corresponde y comprobación de dependientes mediante credenciales nuevas. No probar valores históricos. Resolver la higiene del árbol del cliente privado por separado, sin eliminar configuraciones locales ni dar por segura una credencial sólo por desversionarla.
3. El futuro VPS debe arrancar con credenciales nuevas e independientes, configuración privada, mínimo privilegio, guarda en revisión/CI y verificación de aceptación antes de admitir datos reales. No reutilizar material antiguo. Sólo evaluar reescritura coordinada tras revocar y si el contexto lo requiere; no forzar actualizaciones ni desplegar.
4. Cerrar T-025 cuando cada categoría tenga comprobante de revocación o justificación documentada de no secreto, y queden verificadas las medidas preventivas en los repositorios. Si falta prueba, conservar el bloqueo de habilitación real y continuar desarrollo sintético.

Fuente primaria: [GitHub Docs: eliminación de datos sensibles de un repositorio](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). La revocación precede a cualquier limpieza histórica; una reescritura no borra copias externas.

**Límites:** sólo metadatos de refs alcanzables y controles actuales, no análisis de forks/caches/clones ni comprobación de credenciales o registros de proveedor. Sin lectura de material histórico, rotación, reescritura, conexiones a recursos reales ni despliegue.
