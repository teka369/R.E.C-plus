# Instalación en un servidor propio

Esta guía no despliega nada. La ejecuta quien administra el servidor.

## Obligatorio

- Node.js 26 y pnpm 12 (Corepack). Es la línea LTS activa. Node 24 sigue recibiendo correcciones, pero el proyecto se prueba en 26.
- PostgreSQL 15 o superior, con una base vacía para la aplicación.
- Un proceso para el backend y otro para el frontend, o el equivalente en el supervisor que ya use el servidor.
- Disco persistente para `r.e.c-backend/uploads`, con permisos de escritura para el usuario del proceso y copia de seguridad. Guardar un archivo en esa carpeta no lo hace persistente si el disco es efímero.
- Los secretos de [entorno.md](entorno.md), generados en el servidor. No los copies de un ejemplo ni de un historial de git.

## Opcional

- Redis, si habrá más de una instancia o se quiere que el límite de login sea compartido.
- Cuenta de Resend y dominio de envío, si los usuarios deben recibir el restablecimiento por correo.
- Cuenta de servicio de Firebase, si se quieren notificaciones push.
- Sentry, si se quieren errores fuera del servidor.

## Arranque

Backend, después de instalar dependencias y generar el cliente de Prisma:

```bash
pnpm install --frozen-lockfile
pnpm --filter r.e.c-backend run build
pnpm --filter r.e.c-backend exec prisma migrate deploy
pnpm --filter r.e.c-backend run start:prod
```

`pnpm --filter r.e.c-backend run start:with-migrations` aplica migraciones y luego arranca. Úsalo solo cuando el proceso tenga permiso de migrar y no haya varias instancias migrando a la vez.

Frontend:

```bash
pnpm --filter r.e.c-frontend run build
pnpm --filter r.e.c-frontend run start
```

El navegador habla con Nest para Socket.IO usando `NEXT_PUBLIC_API_BASE_URL`. El servidor Next habla con Nest usando `INTERNAL_API_URL`. CORS del backend debe incluir el origen público del frontend, sin barra final.

Si hay un proxy inverso, define `TRUST_PROXY=1` en el backend. En el frontend, `TRUST_PROXY_HEADERS=1` solo si ese proxy es de confianza y reescribe la IP. No actives esa opción si el cliente puede enviar `X-Forwarded-For`.

## Comprobación

- `GET /health` del backend responde.
- Un login de prueba contra la base nueva funciona.
- Un archivo subido sigue disponible después de reiniciar el proceso, no necesariamente después de recrear el contenedor si el volumen no está montado.

## Copias

Un volcado de la base no incluye archivos. El administrador debe custodiar **un corte coordinado de PostgreSQL y uploads**, cifrado y fuera del futuro VPS. Consultar [ensayo T-027](T027-ENSAYO-RESTAURACION.md). La pausa real de todos los escritores es responsabilidad del operador; el script no la realiza automáticamente.

- Con la conexión de origen cargada de forma segura en el entorno y todos los escritores detenidos: `bash scripts/backup-recovery-pair.sh --dest /ruta/copias --source /ruta/uploads --cut-id corte-unico --writes-paused`. Verificar el corte sellado antes de transferirlo y reanudar escritores; cifrar con claves custodiadas por separado, retener cortes completos.
- En otro clúster aislado y con el padre del directorio ya creado, configurar los datos de conexión del rol de recuperación (contraseña mediante entorno protegido, no argumento) y ejecutar `bash scripts/restore-recovery-pair.sh --pair /ruta/corte --target-db recedu_restore_nueva --confirm-db recedu_restore_nueva --target-dir /ruta/recuperacion/uploads-nuevos --confirm-dir /ruta/recuperacion/uploads-nuevos`.
- Ambos destinos deben ser **nuevos, no existentes**, nunca el origen; el checksum y el manifiesto son obligatorios en el flujo de corte. No se restauran sobre la aplicación actual ni se usa `--clean`. Validar recuentos, archivos/vínculos, notas, permisos, sesiones, salud y pruebas antes de dar acceso a la aplicación. Si falla un soporte, mantener en cuarentena e investigar; no reintentar sobre ese destino.

RPO 24 h y RTO 4 h son objetivos propuestos, no garantías. El laboratorio local pasó, pero la réplica off-host, programación/retención, tiempos representativos y prueba integral del futuro VPS están pendientes. No registrar claves ni dumps en Git.

## Qué no hace este repositorio

No crea bases, no compra dominios y no publica la aplicación. El supervisor de procesos lo elige el administrador.

## Validación previa al piloto

Esta guía prepara el futuro VPS propio; actualmente el desarrollo de Rec es local, según aclaración del propietario en C77. Render, Neon y Vercel fueron pruebas anteriores y no son proveedores activos de Rec. Consulta el [acta de conciliación T-026](T026-CONCILIACION-INFRAESTRUCTURA.md); la ficha de mapa privado se completará cuando exista el nuevo entorno, antes del piloto real. No se solicita evidencia del VPS anterior ni se contrata, reactiva o despliega nada durante la preparación local.
