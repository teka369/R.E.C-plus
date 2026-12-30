# Recuperación y reversión de migraciones Prisma (v7)

**No ejecutar reset, TRUNCATE, db push --force-reset ni borrar historial de
migraciones en producción.** El comando `prisma migrate reset` elimina
datos; no es un mecanismo de rollback de un despliegue. Prisma 7 no
incluye `migrate down` ni `migrate reset --to`.

Este documento es una guía de preparación, no una autorización para
modificar una base real. Todas las pruebas de recuperación deben hacerse
primero en una base aislada con datos sintéticos o copia debidamente
autorizada. Para integración y E2E, seguir el
[flujo de pruebas protegido](../../docs/quality/pruebas.md).

## Antes de desplegar

1. Identificar el commit, las migraciones pendientes y la versión actual
   de aplicación/base; revisar SQL, locks y compatibilidad hacia atrás.
2. Preparar una copia de seguridad coherente de PostgreSQL, cifrada y
   con acceso restringido. Probar restauración en una instancia separada
   antes de considerar el backup válido; registrar RPO/RTO.
3. Preferir expandir y después contraer: agregar columnas/tablas
   compatibles, migrar datos y verificar invariantes en staging; retirar
   estructuras antiguas en un despliegue posterior con autorización.
4. Aplicar migraciones por el flujo de despliegue controlado, con
   `prisma migrate deploy` y la conexión directa correcta. No ejecutar
   migraciones de producción desde el entorno de pruebas.

## Si falla una migración

- Detener el rollout y preservar logs, estado y datos; inspeccionar
  `prisma migrate status` y el registro de la migración fallida en
  `_prisma_migrations`. Determinar si hubo cambios parciales.
- En copia aislada, reproducir el fallo y ensayar el SQL necesario
  para completar o compensar los pasos efectivamente aplicados.
- `prisma migrate resolve --rolled-back` solo registra como revertida
  una **migración fallida**; **no deshace SQL ni recupera datos**. Usar
  solo después de comprobar y corregir el estado físico. Alternativamente,
  si el SQL fue completado y verificado, documentar y marcar aplicada.
- La recuperación real y cualquier escritura requieren autorización
  específica, backup verificado y un plan de validación. No marcar una
  migración exitosa como fallida ni editar su historial para ocultar errores.

## Si la migración terminó correctamente pero la versión falla

Si la versión anterior de la aplicación sigue siendo compatible con
el esquema, evaluar volver a esa versión sin revertir la base. Para
cambiar el esquema, crear una **nueva migración compensatoria** revisada
y probada en staging. No editar migraciones ya aplicadas. Un cambio
destructivo previo no se recupera solo con una migración inversa:
requiere recuperar datos de un respaldo o PITR, conciliando escrituras
posteriores y sin sobrescribir información a ciegas.

Si una restauración es necesaria, ensayarla en otra base, comprobar
integridad, permisos, conteos y flujos de los cuatro roles; planear
cambio de servicio con autorización, ventana de mantenimiento y
posibilidad de revertirlo.

Referencias de Prisma ORM 7:
- [Entornos de desarrollo y producción](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/development-and-production)
- [Migraciones fallidas y hotfixes](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/patching-and-hotfixing)
- [CLI migrate resolve](https://www.prisma.io/docs/cli/v7/migrate/resolve)
- [Migraciones expand/contract](https://www.prisma.io/docs/guides/v7/database/data-migration)
