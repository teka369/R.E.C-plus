#!/usr/bin/env bash
# A sidecar is mandatory, and must identify exactly the chosen artifact.
# Checksums detect corruption, not a malicious replacement of both files.
verify_backup_checksum() {
  local file="$1" sidecar digest name actual
  sidecar="$file.sha256"
  if [[ ! -f "$file" || -L "$file" || ! -f "$sidecar" || -L "$sidecar" ]]; then
    echo "Se requiere el archivo y su checksum regular, sin enlaces." >&2
    return 2
  fi
  local -a lines
  mapfile -t lines < "$sidecar"
  if [[ ${#lines[@]} -ne 1 || ! "${lines[0]}" =~ ^([a-fA-F0-9]{64})[[:space:]][[:space:]]([^/]+)$ ]]; then
    echo "Formato de checksum inválido." >&2
    return 2
  fi
  digest="${BASH_REMATCH[1],,}"
  name="${BASH_REMATCH[2]}"
  if [[ "$name" != "$(basename -- "$file")" ]]; then
    echo "El checksum no corresponde al archivo elegido." >&2
    return 2
  fi
  actual="$(sha256sum < "$file")"
  actual="${actual%% *}"
  if [[ "$actual" != "$digest" ]]; then
    echo "Checksum del backup no coincide." >&2
    return 2
  fi
}

verify_upload_archive() {
# Reject traversal, links, devices, duplicates and non-files before creating
# the destination. Only a backup produced by the trusted operator is valid.
python3 - "$1" <<'PYTHON'
import sys
import tarfile
from pathlib import PurePosixPath

with tarfile.open(sys.argv[1], "r:gz") as archive:
    seen = set()
    for member in archive:
        name = PurePosixPath(member.name)
        if name.is_absolute() or ".." in name.parts or not (member.isfile() or member.isdir()):
            raise SystemExit("El archivo contiene una entrada no permitida.")
        if name in seen:
            raise SystemExit("El archivo contiene una ruta duplicada.")
        seen.add(name)
        if name == PurePosixPath(".") and not member.isdir():
            raise SystemExit("La raíz del archivo no es un directorio.")
PYTHON

}
