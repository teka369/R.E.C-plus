#!/usr/bin/env bash
# Restauracion de PostgreSQL para R.E.C-plus.
# Solo crea un destino nuevo; nunca sobreescribe una base existente.
# Uso:
#   ./scripts/restore-database.sh --file /ruta/backup.dump --target-db recedu_restore_test --confirm recedu_restore_test
# Opcional: --host, --port, --user. Contraseña mediante PGPASSWORD, nunca argumento.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$ROOT/verify-backup-checksum.sh"

FILE=""
TARGET_DB=""
CONFIRM=""
PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-postgres}"
PGPASSWORD="${PGPASSWORD:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --file) FILE="$2"; shift 2 ;;
    --target-db) TARGET_DB="$2"; shift 2 ;;
    --confirm) CONFIRM="$2"; shift 2 ;;
    --host) PGHOST="$2"; shift 2 ;;
    --port) PGPORT="$2"; shift 2 ;;
    --user) PGUSER="$2"; shift 2 ;;
    --password) echo "Use PGPASSWORD en el entorno, no la línea de comandos." >&2; exit 2 ;;
    *) echo "Opcion desconocida: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$FILE" || -z "$TARGET_DB" ]]; then
  echo "Se requiere --file y --target-db." >&2
  exit 2
fi
if [[ ! -f "$FILE" ]]; then
  echo "El archivo de backup no existe: $FILE" >&2
  exit 2
fi
if ! [[ "$TARGET_DB" =~ ^[A-Za-z0-9_]{1,63}$ ]]; then
  echo "Nombre de base de destino invalido: $TARGET_DB" >&2
  exit 2
fi
if [[ "$CONFIRM" != "$TARGET_DB" ]]; then
  echo "Confirmacion incorrecta. Pase --confirm $TARGET_DB para continuar." >&2
  exit 2
fi

# Evitar restaurar en una base con nombre que sugiera produccion sin confirmacion adicional.
case "${TARGET_DB,,}" in
  *prod*|*production*|*main*|postgres|template0|template1)
    echo "Nombre de base de destino sospechoso ($TARGET_DB). Elija un destino nuevo de recuperación." >&2
    exit 2
    ;;
esac

for key in PGHOSTADDR PGSERVICE PGSERVICEFILE PGSYSCONFDIR PGOPTIONS; do
  if [[ -n "${!key:-}" ]]; then
    echo "Elimina $key antes de restaurar: destino o opciones implícitas." >&2
    exit 2
  fi
done
for program in psql pg_restore sha256sum; do
  command -v "$program" >/dev/null 2>&1 || { echo "$program no está instalado." >&2; exit 2; }
done

verify_backup_checksum "$FILE"
pg_restore --list -- "$FILE" >/dev/null
export PGPASSWORD
# Do not interpret connection failure as absence of the database.
exists="$(psql -X --no-password --set=ON_ERROR_STOP=1 --host="$PGHOST" --port="$PGPORT" --username="$PGUSER" --dbname=postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$TARGET_DB'")"
if [[ -n "$exists" ]]; then
  echo "El destino ya existe. No se modificará; elige una base nueva." >&2
  exit 2
fi
# CREATE DATABASE fails if another operator creates the same destination first.
psql -X --no-password --set=ON_ERROR_STOP=1 --host="$PGHOST" --port="$PGPORT" --username="$PGUSER" --dbname=postgres \
  -c "CREATE DATABASE \"$TARGET_DB\" TEMPLATE template0" >/dev/null
# The dedicated restore role owns the new database. Do not enable application
# access until the entire paired cut is validated by the operator.
psql -X --no-password --set=ON_ERROR_STOP=1 --host="$PGHOST" --port="$PGPORT" --username="$PGUSER" --dbname=postgres \
  -c "REVOKE CONNECT ON DATABASE \"$TARGET_DB\" FROM PUBLIC" >/dev/null

# All SQL changes succeed together or roll back. No --clean and no removal
# of a failed target; inspect it and choose a different fresh destination.
pg_restore --no-password --host="$PGHOST" --port="$PGPORT" --username="$PGUSER" \
  --dbname="$TARGET_DB" --single-transaction --exit-on-error --no-owner --no-privileges \
  -- "$FILE"

echo "Restauracion completada en la base nueva: $TARGET_DB@$PGHOST:$PGPORT"
echo "Verifique los datos y adjuntos antes de usar la base."
