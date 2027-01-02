# T-027 · ensayo de restauración coherente de base y adjuntos

**Prioridad máxima · resultado técnico local aprobado · aceptación operativa futura pendiente.** 2 ene 2027. Origen de esquema: main `ca8ed5d7a96fbabfd00a1d41ad14c9f7351601fb`, 58 migraciones. T-026: REC se desarrolla localmente; se prepara para VPS propio futuro. No se consultaron servicios anteriores ni se modificó infraestructura real.

## Hallazgos y cambios

- El dump anterior era consistente por sí solo, pero el backup de archivos se ejecutaba por separado; no garantizaba el mismo corte. La restauración anterior aceptaba checksum ausente y `pg_restore --clean` podía eliminar objetos de una base ya existente; los uploads podían extraerse parcialmente sobre un destino existente y el backup seguía enlaces.
- `backup-recovery-pair.sh`: exige constancia **del operador** de pausa de todos los escritores, carpeta de corte única, ejecuta ambos backups en staging incompleto, verifica dos artefactos y sidecars SHA-256, sella manifiesto v1 y publica la carpeta sólo al estar completa. El manifiesto identifica fecha UTC, corte, nombre/tamaño/hash; **no demuestra por sí solo la pausa ni autentica un manifiesto reemplazado**. Retener/eliminar cortes completos, no archivos por separado. Salidas privadas, no copiar dumps a Git.
- `recovery-pair.mjs`: valida nombres, exactamente un dump y archive, checksums y tamaño, rechaza mezcla, incompletitud, extras, enlaces y modificaciones. `restore-recovery-pair.sh` valida ambos soportes y estructura de tar antes de crear destino, exige dos confirmaciones exactas y llama las restauraciones. Nunca inicia aplicación ni cambia routing, credenciales o DB de origen.
- DB: checksum obligatorio y ligado al nombre, `pg_restore --list`, psql `ON_ERROR_STOP`, rechaza opciones implícitas PG que redirigen conexión, nombres reservados/sospechosos, destino existente incluso vacío; crea nuevo desde template0, revoca CONNECT a PUBLIC y restaura en una transacción con salida al primer error, **sin --clean / DROP ni borrado automático del destino fallido**. No acepta contraseña por argumento. Usar rol de recuperación dedicado y clúster aislado; propietario/superusuario conserva acceso, no prometer aislamiento frente a administradores del clúster.
- Uploads: se exige directorio nuevo, validación de tar sin rutas absolutas/traversal/enlaces/entradas especiales/duplicados, permisos privados, rechazo de respaldo dentro de raíz de uploads. No sigue enlaces. Los artefactos deben permanecer en custodia privada e inmutable durante todo el ensayo; hashes detectan corrupción, no sustituyen cifrado autenticado, firma y control de acceso.
- Dos soportes no se restauran en una única transacción distribuida: si falla uno, mantener el nuevo destino en cuarentena, diagnosticar, usar otro destino nuevo. No activar hasta comprobar referencias, notas, permisos, salud y pruebas aplicables.

## Evidencia reproducible

[Resumen JSON saneado del laboratorio](evidence/T027-2027-01-02.json), sin registros reales ni claves. Ejecución final de `scripts/run-t027-recovery-drill.sh`; dos clústeres PostgreSQL TCP loopback frescos (puertos 55481/55482), PostgreSQL servidor 15.20, clientes Debian 15.18 (firma de Release comprobada y SHA-256 de índice/paquete). Herramientas temporales fuera del repo. Prisma migrate deploy en origen recién inicializado, 58/58; se retiran únicamente las filas iniciales sembradas por migraciones de ese laboratorio marcado antes de sembrar los datos ficticios, sin leer credenciales heredadas. Sin acceso a ningún servicio, recurso o dato real.

- Dos escuelas sintéticas, cada una con estudiante, docente, matrícula, oferta, evaluación y definitiva cerrada con snapshot (4,10 / 3,20); solicitudes, actividades y adjuntos de recuperación, material PDF ficticio, horarios y eventos.
- Captura sin escritores concurrentes (cada comando de fixture termina antes del siguiente). En corte 1 cada colegio tiene 1 evento, 1 adjunto de actividad, 1 material, 1 horario; en corte 2 cada colegio tiene 2 eventos, 2 adjuntos, 1 material, 1 horario. Después del segundo corte se simula pérdida de otra escritura por colegio.
- Ambos pares se cifran con AES-256-GCM y clave aleatoria **sólo del laboratorio**, en un directorio local que simula bóveda; se descifran y restauran en dos bases nuevas del clúster destino y dos raíces nuevas. Las sumas del manifiesto y las huellas completas de 42 tablas (incluidas 58 filas de migraciones), 40 secuencias, archivos y vínculos se comparan con su propio corte: **igualdad exacta de los dos snapshots**. Se verifica asociación tenant, definitivas y regla cerrada de C80; no se restaura sobre origen.
- C1: 6 archivos, dump 230.113 B / tar.gz 503 B; recuperación incluyendo descifrado, verificación, dump, archivos y conciliación: **2.480 ms**. C2: 8 archivos, dump 230.193 B / tar.gz 579 B; **3.123 ms**. Ventana de pérdida simulada observada desde corte C2 hasta fallo: **1.470 ms**, 2 eventos y 2 adjuntos posteriores, no se inventa su recuperación. El origen después del ensayo coincide con su huella después de simular pérdida.
- Siete controles negativos/seguridad: copia incompleta no crea DB/directorio, mezcla de cortes rechazada, ciphertext alterado no descifra, DB existente no modificada, uploads existentes no modificados, origen intacto, acceso CONNECT de PUBLIC revocado. Se conserva huella exacta de C2 tras los intentos negativos. 8 pruebas Node adicionales (manifiesto y guardas shell; las de DB por stub son pruebas de órdenes, **no sustituyen el ensayo real**); 28/28 con T041/T042. Prueba local exit 0.

## Reproducción local

Sólo en un equipo con binarios PostgreSQL 15 compatibles, Node, dependencias del repo, herramientas GNU y Python 3. El guion crea su propio laboratorio temporal y usa puertos fijos sólo loopback; no usa variables de base heredadas. Si un puerto está ocupado debe fallar, no apuntar a otra base.

```bash
PG_SERVER_BIN=/ruta/binarios-servidor \
PG_CLIENT_BIN=/ruta/binarios-cliente \
bash scripts/run-t027-recovery-drill.sh
```

`PG_SERVER_LIB` es opcional si se utilizan binarios portátiles que necesitan una ruta local de bibliotecas. La prueba termina ambos servidores propios y deja evidencia temporal; no borra ni despliega nada externo. El fixture exige guarda E2E_DATABASE=1, URL exacta, identidad conectada, puertos/datos de prueba, rutas de laboratorio y marcador de creación para escrituras.

## Pendiente antes del piloto real

- Verificar mapa real del futuro VPS, almacenamiento persistente y pausa coordinada de API, workers, carga de archivos, cron y escrituras administrativas. Si se requiere disponibilidad durante copia, diseñar protocolo de snapshot coherente y probarlo; pg_dump por sí solo no cubre archivos. Probar bajo tamaño, actividad y ancho de banda representativos.
- Definir bóveda físicamente fuera del VPS, cifrado autenticado y claves separadas, acceso mínimo, retención por par, expiración, prueba periódica y procedimiento de incidentes. No se contrató ni se probó almacenamiento externo. Registrar acceso y recuperación con adultos responsables; no reutilizar credenciales de ensayo ni antiguas.
- RPO objetivo propuesto **24 horas**, RTO objetivo **4 horas**, negociables con institución y equipo. Mediciones locales de unos segundos **no son SLA, frecuencia real, garantía de recuperación ni prueba de continuidad de negocio**. Repetir con datos ficticios representativos y red/almacenamiento reales del futuro VPS, verificar cada vínculo, salud/login autorizado, migraciones/índices, permisos, sesiones, infraestructura, observabilidad y restauración funcional antes de activar.
- Conservar T-027 como aceptación operativa pendiente; se completó el ensayo técnico local y se reforzaron scripts. T-026 futuro y T001/T041/T042/T025 siguen condicionando el piloto. No acceder a datos reales ni reactivar infraestructura vieja.

Fuentes primarias: [PostgreSQL 15: pg_dump](https://www.postgresql.org/docs/15/app-pgdump.html), [pg_restore](https://www.postgresql.org/docs/15/app-pgrestore.html), [SQL dump](https://www.postgresql.org/docs/15/backup-dump.html). El volcado es un snapshot de la base, no de archivos externos; restaurar únicamente un origen confiable en destino nuevo.
