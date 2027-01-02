#!/usr/bin/env bash
# Disposable recovery rehearsal. Requires local PostgreSQL 15 server/client
# binaries, Node/pnpm dependencies already installed, GNU tar and Python 3.
# Never supply a real connection string, directory or credential.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${PG_SERVER_BIN:?directorio de binarios PostgreSQL locales}"
: "${PG_CLIENT_BIN:?directorio pg_dump/pg_restore/psql local}"
SERVER="$PG_SERVER_BIN"
export PATH="$PG_CLIENT_BIN:$PATH"
for program in initdb pg_ctl postgres; do [[ -x "$SERVER/$program" ]]; done
for program in psql pg_dump pg_restore; do [[ -x "$PG_CLIENT_BIN/$program" ]]; done
for program in node python3 tar sha256sum; do command -v "$program" >/dev/null; done
# Override all inputs with synthetic values; the two fresh clusters use
# different TCP ports and cluster directories. Never read external DB config.
unset DATABASE_URL DATABASE_DIRECT_URL DATABASE_URL_TEST PGHOST PGHOSTADDR PGPORT PGDATABASE PGSERVICE PGSERVICEFILE PGSYSCONFDIR PGOPTIONS PGUSER PGPASSWORD PGSSLMODE PGPASSFILE
export E2E_DATABASE=1
export PGCONNECT_TIMEOUT=5
export PGPASSWORD=postgres
LAB="$(mktemp -d /tmp/rec-t027-XXXXXXXX)"
echo "Laboratorio sintético temporal: $LAB"
server() { LD_LIBRARY_PATH="${PG_SERVER_LIB:-}" "$SERVER/$1" "${@:2}"; }
stop() {
  server pg_ctl -D "$LAB/src-cluster" -m fast stop >/dev/null 2>&1 || true
  server pg_ctl -D "$LAB/dst-cluster" -m fast stop >/dev/null 2>&1 || true
}
trap stop EXIT
mkdir "$LAB/uploads-source" "$LAB/copies" "$LAB/vault" "$LAB/readback"
server initdb -D "$LAB/src-cluster" -U postgres --auth=trust --no-locale -E UTF8 > "$LAB/init-src.log"
server initdb -D "$LAB/dst-cluster" -U postgres --auth=trust --no-locale -E UTF8 > "$LAB/init-dst.log"
server pg_ctl -D "$LAB/src-cluster" -l "$LAB/src.log" -o "-h 127.0.0.1 -p 55481 -c unix_socket_directories=" start
server pg_ctl -D "$LAB/dst-cluster" -l "$LAB/dst.log" -o "-h 127.0.0.1 -p 55482 -c unix_socket_directories=" start
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55481 -U postgres -d postgres -c 'CREATE DATABASE recedu_test_t027src TEMPLATE template0' >/dev/null
# A fresh-cluster marker binds the write fixture to THIS lab directory.
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55481 -U postgres -d postgres -c "COMMENT ON DATABASE recedu_test_t027src IS 'REC-T027-$(basename "$LAB")'" >/dev/null
src='postgresql://postgres:postgres@127.0.0.1:55481/recedu_test_t027src'
dst1='postgresql://postgres:postgres@127.0.0.1:55482/recedu_test_t027r1'
dst2='postgresql://postgres:postgres@127.0.0.1:55482/recedu_test_t027r2'
(
  cd "$ROOT/r.e.c-backend"
  export DATABASE_URL="$src" DATABASE_DIRECT_URL="$src" DATABASE_URL_TEST="$src"
  ./node_modules/.bin/prisma migrate deploy
)
fixture="$ROOT/scripts/fixtures/t027-recovery-drill.mjs"
envelope="$ROOT/scripts/fixtures/t027-drill-envelope.mjs"
DATABASE_URL="$src" node "$fixture" seed "$LAB/uploads-source"
# Snapshot while the synthetic writer is stopped (each fixture command exits).
DATABASE_URL="$src" node "$fixture" snapshot "$LAB/uploads-source" > "$LAB/expected-c1.json"
DATABASE_URL="$src" bash "$ROOT/scripts/backup-recovery-pair.sh" --dest "$LAB/copies" --source "$LAB/uploads-source" --cut-id c1 --writes-paused
DATABASE_URL="$src" node "$fixture" append "$LAB/uploads-source"
DATABASE_URL="$src" node "$fixture" snapshot "$LAB/uploads-source" > "$LAB/expected-c2.json"
DATABASE_URL="$src" bash "$ROOT/scripts/backup-recovery-pair.sh" --dest "$LAB/copies" --source "$LAB/uploads-source" --cut-id c2 --writes-paused
# Simulate off-host vault by a different local directory. Authenticated
# encryption and decryption are real; physical off-host replication is not.
node -e 'require("node:fs").writeFileSync(process.argv[1],require("node:crypto").randomBytes(32),{mode:0o600,flag:"wx"})' "$LAB/drill.key"
for cut in c1 c2; do
  tar --create --file="$LAB/$cut.tar" --directory="$LAB/copies" "$cut"
  node "$envelope" encrypt "$LAB/drill.key" "$LAB/$cut.tar" "$LAB/vault/$cut.enc"
done
DATABASE_URL="$src" node "$fixture" loss "$LAB/uploads-source"
FAIL_AT="$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"
DATABASE_URL="$src" node "$fixture" snapshot "$LAB/uploads-source" > "$LAB/after-loss.json"
# Validate both fresh destinations against their own complete cuts.
for cut in c1 c2; do
  n="${cut#c}"
  start="$(date +%s%N)"
  node "$envelope" decrypt "$LAB/drill.key" "$LAB/vault/$cut.enc" "$LAB/readback/$cut.tar"
  tar --extract --file="$LAB/readback/$cut.tar" --directory="$LAB/readback"
  PGHOST=127.0.0.1 PGPORT=55482 PGUSER=postgres bash "$ROOT/scripts/restore-recovery-pair.sh" --pair "$LAB/readback/$cut" --target-db "recedu_test_t027r$n" --confirm-db "recedu_test_t027r$n" --target-dir "$LAB/uploads-r$n" --confirm-dir "$LAB/uploads-r$n"
  if [[ "$n" == 1 ]]; then connection="$dst1"; else connection="$dst2"; fi
  DATABASE_URL="$connection" node "$fixture" snapshot "$LAB/uploads-r$n" > "$LAB/restored-$cut.json"
  cmp "$LAB/expected-$cut.json" "$LAB/restored-$cut.json"
  elapsed_ms=$(( ($(date +%s%N) - start) / 1000000 ))
  printf '%s\n' "$elapsed_ms" > "$LAB/$cut-rto-ms"
done
# A missing support, a mixed cut and a mutated ciphertext must fail before
# use. Verify neither failed pair creates a database in the restore cluster.
cp -a "$LAB/readback/c2" "$LAB/incomplete"
archive="$(find "$LAB/incomplete" -maxdepth 1 -name 'recedu-uploads-*.tar.gz' -print -quit)"
rm -- "$archive"
if PGHOST=127.0.0.1 PGPORT=55482 PGUSER=postgres bash "$ROOT/scripts/restore-recovery-pair.sh" --pair "$LAB/incomplete" --target-db recedu_test_t027incomplete --confirm-db recedu_test_t027incomplete --target-dir "$LAB/uploads-incomplete" --confirm-dir "$LAB/uploads-incomplete"; then
  echo 'ERROR: copia incompleta aceptada.' >&2; exit 1
fi
[[ ! -e "$LAB/uploads-incomplete" ]]
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55482 -U postgres -d postgres -tAc "SELECT count(*) FROM pg_database WHERE datname='recedu_test_t027incomplete'" | grep -qx 0
cp -a "$LAB/readback/c2" "$LAB/mixed"
old="$(find "$LAB/mixed" -maxdepth 1 -name 'recedu-uploads-*.tar.gz' -print -quit)"
rm -- "$old" "$old.sha256"
find "$LAB/readback/c1" -maxdepth 1 -name 'recedu-uploads-*' -exec cp -- {} "$LAB/mixed/" \;
if node "$ROOT/scripts/recovery-pair.mjs" verify "$LAB/mixed"; then
  echo 'ERROR: corte mezclado aceptado.' >&2; exit 1
fi
cp "$LAB/vault/c2.enc" "$LAB/bad.enc"
python3 - "$LAB/bad.enc" <<'PYTHON'
import sys
with open(sys.argv[1], "r+b") as f:
    f.seek(-1, 2)
    byte = f.read(1)
    f.seek(-1, 2)
    f.write(bytes([byte[0] ^ 1]))
PYTHON
if node "$envelope" decrypt "$LAB/drill.key" "$LAB/bad.enc" "$LAB/bad.tar" 2> "$LAB/bad-envelope.log"; then
  echo 'ERROR: cifrado alterado aceptado.' >&2; exit 1
fi
[[ ! -e "$LAB/bad.tar" ]]
# Existing database and upload directory are rejected. No writes to them.
db="$(find "$LAB/readback/c2" -maxdepth 1 -name 'recedu-db-*.dump' -print -quit)"
up="$(find "$LAB/readback/c2" -maxdepth 1 -name 'recedu-uploads-*.tar.gz' -print -quit)"
if PGHOST=127.0.0.1 PGPORT=55482 PGUSER=postgres bash "$ROOT/scripts/restore-database.sh" --file "$db" --target-db recedu_test_t027r2 --confirm recedu_test_t027r2; then
  echo 'ERROR: base existente aceptada.' >&2; exit 1
fi
if bash "$ROOT/scripts/restore-uploads.sh" --file "$up" --target-dir "$LAB/uploads-r2" --confirm "$LAB/uploads-r2"; then
  echo 'ERROR: directorio existente aceptado.' >&2; exit 1
fi
DATABASE_URL="$dst2" node "$fixture" snapshot "$LAB/uploads-r2" > "$LAB/after-negative.json"
cmp "$LAB/expected-c2.json" "$LAB/after-negative.json"
DATABASE_URL="$src" node "$fixture" snapshot "$LAB/uploads-source" > "$LAB/source-after-restore.json"
cmp "$LAB/after-loss.json" "$LAB/source-after-restore.json"
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55482 -U postgres -d postgres -tAc "SELECT count(*) FROM pg_database d, LATERAL aclexplode(d.datacl) a WHERE d.datname IN ('recedu_test_t027r1','recedu_test_t027r2') AND a.grantee=0 AND a.privilege_type='CONNECT'" | grep -qx 0
# Report evidence without raw records or credentials, only synthetic totals.
python3 - "$LAB" "$FAIL_AT" <<'PYTHON'
import hashlib,json,sys
from datetime import datetime
from pathlib import Path
lab=Path(sys.argv[1])
load=lambda p: json.loads((lab/p).read_text())
c1,c2,loss=map(load,["restored-c1.json","restored-c2.json","after-loss.json"])
cut1,cut2=map(load,["readback/c1/manifest.json","readback/c2/manifest.json"])
rpo=round((datetime.fromisoformat(sys.argv[2].replace("Z","+00:00"))-datetime.fromisoformat(cut2["cutAt"].replace("Z","+00:00"))).total_seconds()*1000)
summary={"sourceUnchanged":True,"sourceAfterRestoreSha256":hashlib.sha256((lab/"source-after-restore.json").read_bytes()).hexdigest(),"postgresTables":len(c2["tables"]), "migrations":c2["tables"]["_prisma_migrations"]["count"],"sequences":len(c2["sequences"]),"cuts":[],"observedRpoMs":rpo,"lostEvents":sum(s["events"] for s in loss["schools"])-sum(s["events"] for s in c2["schools"]),"lostAttachments":sum(s["attachments"] for s in loss["schools"])-sum(s["attachments"] for s in c2["schools"]),"negativeChecks":["incomplete-no-destination","mixed","modified-ciphertext","existing-db-preserved","existing-uploads-preserved","origin-preserved","public-connect-revoked"]}
for cut,data in [(cut1,c1),(cut2,c2)]:
    cid=cut["cutId"]
    summary["cuts"].append({"id":cid,"at":cut["cutAt"],"rtoMs":int((lab/(cid+"-rto-ms")).read_text()),"artifacts":cut["artifacts"],"files":len(data["files"]),"validatedSnapshotSha256":hashlib.sha256((lab/("restored-"+cid+".json")).read_bytes()).hexdigest(),"matchesExpected":True,"schools":[{k:v for k,v in s.items() if k!="refs"} for s in data["schools"]]})
(lab/"summary.json").write_text(json.dumps(summary,indent=2)+"\n")
print(json.dumps(summary,indent=2))
PYTHON
