#!/usr/bin/env bash
# The operator must stop all DB/upload writers before calling this command.
# This script cannot establish a distributed consistent snapshot by itself.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="" SOURCE="" CUT="" PAUSED=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dest) DEST="$2"; shift 2 ;;
    --source) SOURCE="$2"; shift 2 ;;
    --cut-id) CUT="$2"; shift 2 ;;
    --writes-paused) PAUSED=true; shift ;;
    *) echo "Opción no permitida." >&2; exit 2 ;;
  esac
done
if [[ "$PAUSED" != true || -z "$DEST" || -z "$SOURCE" || ! "$CUT" =~ ^[A-Za-z0-9_-]{1,80}$ ]]; then
  echo "Requiere --dest, --source, --cut-id y --writes-paused tras pausar los escritores." >&2
  exit 2
fi
if [[ ! -d "$SOURCE" || -L "$SOURCE" ]]; then
  echo "Origen de uploads inválido." >&2
  exit 2
fi
SOURCE="$(realpath -e -- "$SOURCE")"
DEST="$(realpath -m -- "$DEST")"
if [[ "$DEST" == "$SOURCE" || "$DEST" == "$SOURCE/"* ]]; then
  echo "El destino no puede estar dentro de uploads." >&2
  exit 2
fi
mkdir -p -- "$DEST"
FINAL="$DEST/$CUT"
if [[ -e "$FINAL" || -L "$FINAL" ]]; then
  echo "Ya existe ese identificador de corte." >&2
  exit 2
fi
STAGE="$(mktemp -d "$DEST/.incomplete-${CUT}-XXXXXXXX")"
CUT_AT="$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"
# Failures leave an unpublished staging directory for diagnosis. Never rotate
# the two supports independently inside the set of sealed cut directories.
bash "$ROOT/backup-database.sh" --dest "$STAGE"
bash "$ROOT/backup-uploads.sh" --source "$SOURCE" --dest "$STAGE"
node "$ROOT/recovery-pair.mjs" seal "$STAGE" "$CUT" "$CUT_AT" --writes-paused
node "$ROOT/recovery-pair.mjs" verify "$STAGE" >/dev/null
mv -T --no-clobber -- "$STAGE" "$FINAL"
if [[ -e "$STAGE" ]]; then
  echo "No se publicó el corte porque el identificador ya existe." >&2
  exit 2
fi
echo "Corte completo sellado: $FINAL"
