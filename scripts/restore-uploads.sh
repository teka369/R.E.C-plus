#!/usr/bin/env bash
# Restauracion del directorio de uploads de R.E.C-plus.
# Requiere confirmacion explicita del directorio de destino.
# Uso:
#   ./scripts/restore-uploads.sh --file backup.tar.gz --target-dir /ruta/uploads --confirm /ruta/uploads
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$ROOT/verify-backup-checksum.sh"

FILE=""
TARGET_DIR=""
CONFIRM=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --file) FILE="$2"; shift 2 ;;
    --target-dir) TARGET_DIR="$2"; shift 2 ;;
    --confirm) CONFIRM="$2"; shift 2 ;;
    *) echo "Opcion desconocida: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$FILE" || -z "$TARGET_DIR" ]]; then
  echo "Se requiere --file y --target-dir." >&2
  exit 2
fi
if [[ ! -f "$FILE" ]]; then
  echo "El archivo de backup no existe: $FILE" >&2
  exit 2
fi
if [[ "$CONFIRM" != "$TARGET_DIR" ]]; then
  echo "Confirmacion incorrecta. Pase --confirm $TARGET_DIR para continuar." >&2
  exit 2
fi

for program in tar python3 sha256sum; do
  command -v "$program" >/dev/null 2>&1 || { echo "$program no está instalado." >&2; exit 2; }
done

verify_backup_checksum "$FILE"
verify_upload_archive "$FILE"

# Atomic creation refuses existing targets, including symlinks; no overwrites.
mkdir -- "$TARGET_DIR"
chmod 700 -- "$TARGET_DIR"
tar --extract --gzip --file="$FILE" --directory="$TARGET_DIR" --keep-old-files --no-same-owner --no-same-permissions

echo "Restauracion de uploads completada en el directorio nuevo: $TARGET_DIR"
echo "Revise los archivos restaurados y sus vínculos antes de reiniciar la aplicacion."
