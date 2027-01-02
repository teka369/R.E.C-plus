#!/usr/bin/env bash
# Restore a sealed pair only to two NEW targets. A successful restore remains
# quarantined until the operator checks its links, counts and application.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$ROOT/verify-backup-checksum.sh"
PAIR="" TARGET_DB="" TARGET_DIR="" CONFIRM_DB="" CONFIRM_DIR=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --pair) PAIR="$2"; shift 2 ;;
    --target-db) TARGET_DB="$2"; shift 2 ;;
    --target-dir) TARGET_DIR="$2"; shift 2 ;;
    --confirm-db) CONFIRM_DB="$2"; shift 2 ;;
    --confirm-dir) CONFIRM_DIR="$2"; shift 2 ;;
    *) echo "Opción no permitida." >&2; exit 2 ;;
  esac
done
if [[ -z "$PAIR" || -z "$TARGET_DB" || -z "$TARGET_DIR" ||
  "$CONFIRM_DB" != "$TARGET_DB" || "$CONFIRM_DIR" != "$TARGET_DIR" ]]; then
  echo "Requiere corte y confirmaciones exactas de ambos destinos nuevos." >&2
  exit 2
fi
if [[ -e "$TARGET_DIR" || -L "$TARGET_DIR" || ! -d "$(dirname -- "$TARGET_DIR")" ]]; then
  echo "El directorio destino no es nuevo o falta su directorio padre." >&2
  exit 2
fi
# Validate BOTH artifacts before any database creation.
MANIFEST="$(node "$ROOT/recovery-pair.mjs" verify "$PAIR")"
DB="$(printf '%s' "$MANIFEST" | node -e 'process.stdout.write(JSON.parse(require("node:fs").readFileSync(0,"utf8")).artifacts.database.name)')"
UPLOADS="$(printf '%s' "$MANIFEST" | node -e 'process.stdout.write(JSON.parse(require("node:fs").readFileSync(0,"utf8")).artifacts.uploads.name)')"
PAIR="$(realpath -e -- "$PAIR")"
# Validate the archive member types and paths before creating the DB.
verify_upload_archive "$PAIR/$UPLOADS"
bash "$ROOT/restore-database.sh" --file "$PAIR/$DB" --target-db "$TARGET_DB" --confirm "$CONFIRM_DB"
bash "$ROOT/restore-uploads.sh" --file "$PAIR/$UPLOADS" --target-dir "$TARGET_DIR" --confirm "$CONFIRM_DIR"
node "$ROOT/recovery-pair.mjs" verify "$PAIR" >/dev/null
echo "Ambos soportes restaurados; NO activar hasta validar recuentos, notas y vínculos."
