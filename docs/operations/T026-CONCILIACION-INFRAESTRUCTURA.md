# T-026 · Conciliación de infraestructura antes del piloto

**Estado vigente C77: desarrollo local, sin infraestructura de producción contratada o en uso.** El propietario aclaró después de C76 que ya no tiene VPS; Render, Neon y Vercel fueron intentos de prueba gratuitos, no servicios actuales de Rec. La producción futura se preparará para un VPS propio. La clasificación del estado actual queda aclarada; la conciliación del futuro despliegue queda pendiente de su contratación y configuración, no de entregar evidencia de un antiguo VPS. NO-GO para datos reales hasta completar esa validación. Corte de evidencias administrativas históricas: 1 de enero de 2027, C76 (COT). Alcance: sólo metadatos administrativos autorizados y archivos versionados. No se han hecho peticiones a los dominios de la aplicación, DNS activo, SSH, consultas a bases, lectura de secretos, cambios de servicios, despliegues ni pruebas de producción. Esta acta saneada no sustituye el inventario privado del operador.

## 1. Evidencia histórica de C76 (no infraestructura vigente)

La tabla conserva el contraste administrativo previo a la aclaración, no una solicitud de acceso a esos proveedores. El propietario descarta su uso actual.

| Componente | Evidencia | Estado de la conciliación |
|---|---|---|
| Dominio web institucional `recedu.co` | Identificado por el propietario y textos del repositorio | **Declarado, no verificado:** falta exportación del registrador/DNS, terminación TLS, regla de proxy y proceso web efectivos. |
| Dominio API `api.recedu.co` | Identificado por el propietario; la guía separa navegador/Socket.IO y el backend interno del BFF | **Declarado, no verificado:** falta correspondencia DNS/proxy→Nest, incluido WebSocket, región, build y versión reales. |
| VPS autogestionado | Declaración del propietario de 1 ene: Ubuntu 22.04, Node vía nvm, nginx/Certbot, PM2/systemd, Docker y dos contenedores PostgreSQL | **Histórico:** el propietario aclaró en C77 que ya no dispone de ese VPS. No hay que pedirle exportaciones de esa máquina ni asumir dos contenedores en el VPS futuro. |
| Candidato Render | Panel administrativo de la cuenta conectada, `list_services`, `get_service`, `list_deploys` | **Verificado sólo como recurso configurado:** backend web Node del repositorio, rama `fix/audit-2026-11-11-critical`, Virginia, Free, una instancia configurada, auto-deploy sí, no suspendido según metadato, health check sin ruta configurada. Dos despliegues y ambos `update_failed` el 11 nov 2026, SHA `ef89eb25f2a8e58f70de244f6b687de288b37e9f`. No consta despliegue exitoso en el historial devuelto. Su vínculo con el dominio y su funcionamiento NO verificados. |
| Render PostgreSQL | `list_postgres_instances` del espacio conectado | **Verificado alcance limitado:** no hay instancias devueltas. No descarta PostgreSQL externo ni otro espacio. |
| Candidato Neon | API administrativa `list_projects`, `list_branches`, `list_postgres_endpoints` | **Verificado como recurso:** proyecto asociado nominalmente a Rec, PostgreSQL 18, AWS us-east-2, una rama predeterminada `main` (estado administrativo archived), un compute read-write idle/no deshabilitado. Última actividad registrada 11 nov 2026; ventana de historial reportada de 6 h. La coincidencia temporal con intentos Render sólo es un indicio: NO acredita conexión, uso actual, retención de la aplicación, copia ni restauración. No se conectó a la base. |
| Vercel | Panel administrativo del único equipo visible, búsqueda por nombre `rec`, repositorio y repo ID, cada una con 0 coincidencias | **Verificado en ese ámbito:** no se encontró proyecto. Consulta administrativa de asociaciones de dominio devolvió forbidden. No demuestra que el dominio no esté en Vercel en otra cuenta ni acredita DNS. No se reintentó con otra vía de acceso. |
| GitHub | Referencias y CI de repo público; única PR abierta #24 borrador; listado de deployments vacío | **Verificado:** el candidato de código no equivale a despliegue. En el árbol vigente sólo existe workflow CI, sin definición de release a proveedor. No hay registro de deployment en el listado del repo. |

No se identificaron otros orígenes mediante una búsqueda acotada de correspondencia administrativa relativa al dominio. No se consultó un panel VPS/DNS. La aclaración posterior del propietario explica que el entorno actual es local, sin VPS vigente. Las fechas y estados de los proveedores son metadatos, no comprobaciones funcionales. No apagar, reciclar, borrar ni actualizar ningún candidato a partir de estos indicios.

## 2. Conciliación de versiones

| Fuente de código | SHA exacto | Migraciones en árbol | Última migración en fuente |
|---|---|---:|---|
| Rama configurada Render (intentos fallidos; no versión servida) | `ef89eb25f2a8e58f70de244f6b687de288b37e9f` | 47 | 20261111180000_security_audit_fixes |
| main del repo | `dd39e578070ddba71359287edcf5a5622af86573` | 56 | 20261231071000_password_exact |
| Candidato C75 [PR #24](https://github.com/teka369/R.E.C-plus/pull/24) | `88f01af48e2bf7f6f5d84f2662c20e19d392c7f6` | 57 | 20270102010000_free_messaging_default_closed |

[CI #218](https://github.com/teka369/R.E.C-plus/actions/runs/53228895451) verificó candidato C75: 8/8, 1.379 pruebas y migraciones en PostgreSQL desechable. No se ha obtenido SHA de procesos reales, build ID correspondiente, última migración aplicada ni vínculo con bases reales. Las tres cantidades se refieren a **archivos** en sus árboles, no a tablas/migraciones aplicadas en producción. El candidato está diez migraciones más adelante que el árbol de la rama Render; eso no prueba que alguna de ellas falte en una base efectiva.

Fuentes versionadas: `.github/workflows/ci.yml`, `r.e.c-backend/prisma/migrations/`, `r.e.c-frontend/next.config.ts` (sin configuración explícita `deploymentId` en el corte), `lib/server/upstream.ts`. Next puede usar [identificador de despliegue](https://nextjs.org/docs/app/api-reference/config/next-config-js/deploymentId) para controlar desajustes entre versiones; no basta por sí solo para acreditar qué proceso recibió el tráfico. Cuando se contrate el VPS futuro, habrá que identificar por separado el build del frontend y del backend y su relación con el deploy.

## 3. Almacenamiento y entornos: no mezclar las evidencias

| Ruta o recurso | Evidencia en fuente | Qué falta del entorno efectivo |
|---|---|---|
| PostgreSQL local de desarrollo | `r.e.c-backend/docker-compose.yml`: PostgreSQL 16, volumen `postgres-rec-data` a `/var/lib/postgresql/data` | La referencia a dos contenedores pertenece a infraestructura anterior. Para el futuro VPS se registrarán las bases que efectivamente se configuren, separando desarrollo/ensayo y real, con montaje y copia. |
| Redis local | mismo compose, Redis 7, AOF, volumen `redis-rec-data` a `/data` | Activación, región, persistencia y consumidores reales; no afirmar que el VPS use Redis sólo porque existe en fuente. |
| PostgreSQL de CI | PostgreSQL 15 desechable por workflow y guard de conexión | Sólo ensayo, no una de las bases de producción. |
| PostgreSQL de candidato Neon | metadatos descritos arriba | Proveedor descartado para el entorno actual por el propietario; no investigar ni conectar el proyecto histórico. El futuro VPS tendrá su propio inventario PostgreSQL. |
| Materiales | `r.e.c-backend/src/materials/materials.service.ts`, `uploadsRoot` = cwd + `uploads` | CWD y volumen real que cubre la ruta, persistencia ante reinstalación o reemplazo; propietario y copia. |
| Adjuntos y horarios de recuperación | `r.e.c-backend/src/recovery/recovery.service.ts`, `src/common/utils/recovery-files.ts`, cwd + `uploads/recovery` | Mismo contrato de disco; verificar que el almacenamiento montado cubre la ruta absoluta efectiva. |
| Respaldo de base y archivos | scripts `backup-database.sh`, `backup-uploads.sh`, `restore-database.sh`, `restore-uploads.sh` | Una ruta por defecto en script no es un job configurado. Falta ejecución previa fechada, destino externo, retención, cifrado, custodia y prueba de restauración coherente. |

El código no usa un segundo adaptador S3 en el flujo de materiales/recuperación, según `docs/audit/STORAGE_ARCHITECTURE.md`. [Render Free](https://render.com/docs/free) no admite disco persistente y pierde los cambios locales al reiniciar/reemplazar la instancia; [Persistent Disks](https://render.com/docs/disks) explica la cobertura por punto de montaje. **Si** se confirmara que la API efectiva usa esa modalidad Free y archivos locales, no serviría para recopilar adjuntos de colegios reales. No se ha demostrado que ése sea el origen efectivo, ni se propone comprar o cambiar el plan en este ciclo.

## 4. Ficha privada para el momento de preparar el futuro VPS (no solicitar ahora)

Cuando exista el VPS propio, solicitar únicamente evidencia administrativa de ese entorno, resumida o capturas saneadas. No pedir documentación histórica ni contratar/desplegar infraestructura sin decisión del propietario. No compartir credenciales, DSN, tokens, IP privadas, IDs de cuenta, datos de usuarios, archivos escolares ni valores de entorno en el repositorio. No ejecutar pruebas de red, consultas SQL, migraciones, reinicios o cambios sólo para completar esta ficha. El operador decide si autoriza nuevas comprobaciones de sólo lectura en otro momento.

| Evidencia mínima | Campos requeridos (usar alias y no secretos) | Criterio de revisión |
|---|---|---|
| DNS y registro | Responsable, registrador, zona, nombre/Tipo A/AAAA/CNAME, destino representado por alias VPS-A/WEB-A/API-A; TLS y fecha de exportación | Cada dominio apunta a un origen justificado. Si hay CDN/proxy, documentar salto adicional. |
| Proxy inverso | Nombres servidor, alias de upstream web/API, rutas BFF, upgrade Socket.IO, terminación TLS; extracto saneado de configuración activa | Cada ruta tiene un único origen documentado, aunque el proveedor tenga recursos candidatos adicionales. |
| Supervisor | Nombre lógico de proceso, runtime, directorio de trabajo saneado, revisión del checkout **y** revisión/ID del build iniciado, fecha de arranque y registro de deploy; servicio systemd/PM2 si aplica | SHA del artefacto ejecutado, no sólo SHA de un checkout. Frontend y API deben mapearse por separado. |
| PostgreSQL del futuro VPS | Alias, rol (real/ensayo/otro), versión, montaje origen→destino, persistencia, alias de consumidores, respaldo; registro previo de última migración aplicada si existe | Clasificar las bases realmente configuradas con evidencia; no presuponer dos. No acceder a filas ni a migraciones de la base real. |
| Archivos/volúmenes | Alias de host/volumen, punto de montaje y cobertura de `cwd/uploads`, responsable, política y evidencia de copia | Demostrar que los archivos no están en capa efímera del proceso/contenedor. |
| Otros candidatos | Los tres proveedores ya se clasificaron por el propietario como pruebas anteriores; si vuelve a utilizarlos registrar la nueva decisión | No asumir abandono por falta de uso reciente. Registrar decisión sin apagar nada. |
| Aprobación | Propietario/operador confirma mapa, fecha y versión de su inventario privado | T-026 se cierra sólo con correspondencia efectiva, clasificación de bases y volúmenes. |

Si el operador desea preparar extractos de su VPS, vistas locales como estado de PM2, inventario de contenedores con nombres/imagen/estado, montajes específicos y metadatos del checkout son suficientes como **insumos**, sin leer variables de entorno; evitar volcados completos de `docker inspect`, `pm2 jlist`, `nginx -T`, logs sin filtrar o archivos de credenciales. Revisar y sanear antes de entregar. No ejecutar ninguna de estas operaciones desde Dot en el entorno real sin la autorización correspondiente.

## 5. Decisión

T-026: clasificación actual resuelta por aclaración del propietario (local, sin VPS ni proveedores cloud en uso actual). Se conserva la condición de aceptación relativa al despliegue futuro, diferida hasta que exista el VPS propio; no es un bloqueo para el desarrollo local ni corresponde volver a solicitar el mapa anterior. El cierre definitivo del origen efectivo, versión, región, bases y montajes se efectuará antes del piloto real. No hay evidencia de pérdida real de datos ni de incidencia en producción. T-027 debe ensayarse en entorno desechable, con base **y** archivos del mismo corte y reloj, como preparación del VPS propio, sin afirmar recuperabilidad de un entorno inexistente. Continuar el resto de tareas máximas. No contratar, reactivar, apagar ni desplegar recursos.

Referencias: [auditoría F-026/T-026](https://github.com/teka369/R.E.C-plus/tree/063d78ecfeb94fd044ef081461f60be0aa804fef/auditoria-rec), [guía de servidor](servidor.md), [arquitectura de almacenamiento](../audit/STORAGE_ARCHITECTURE.md), fuentes oficiales enlazadas arriba (consultadas 1 ene 2027 COT).
