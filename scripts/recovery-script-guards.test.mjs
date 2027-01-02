import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, readdir, symlink, rm, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = dirname(fileURLToPath(import.meta.url));
async function lab(t) {
  const dir = await mkdtemp(join(tmpdir(), 'rec-guard-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const run = (script, args, env = process.env) => spawnSync('bash', [join(scripts, script), ...args], { env, encoding: 'utf8' });
const failed = result => assert.notEqual(result.status, 0, result.stdout);
const passed = result => assert.equal(result.status, 0, result.stderr);
async function missing(path) { await assert.rejects(lstat(path), { code: 'ENOENT' }); }
async function sidecar(path) {
  await writeFile(path + '.sha256', createHash('sha256').update(await readFile(path)).digest('hex') + '  ' + path.split('/').at(-1) + '\n');
}

test('uploads backup never follows a symlink or archives its own destination', async t => {
  const dir = await lab(t);
  const source = join(dir, 'source');
  await mkdir(source);
  await writeFile(join(dir, 'outside'), 'synthetic outside');
  await symlink(join(dir, 'outside'), join(source, 'link'));
  failed(run('backup-uploads.sh', ['--source', source, '--dest', join(dir, 'copy')]));
  await missing(join(dir, 'copy'));
  await rm(join(source, 'link'));
  failed(run('backup-uploads.sh', ['--source', source, '--dest', join(source, 'nested')]));
  await missing(join(source, 'nested'));
});
test('uploads restore requires matching checksum and refuses an existing destination', async t => {
  const dir = await lab(t);
  const source = join(dir, 'source'), copies = join(dir, 'copies');
  await mkdir(source);
  await writeFile(join(source, 'attachment.pdf'), 'synthetic attachment');
  passed(run('backup-uploads.sh', ['--source', source, '--dest', copies]));
  const archive = join(copies, (await readdir(copies)).find(name => name.endsWith('.tar.gz')));
  const target = join(dir, 'target');
  const restore = path => run('restore-uploads.sh', ['--file', archive, '--target-dir', path, '--confirm', path]);
  passed(restore(target));
  assert.equal(await readFile(join(target, 'attachment.pdf'), 'utf8'), 'synthetic attachment');
  failed(restore(target));
  assert.equal(await readFile(join(target, 'attachment.pdf'), 'utf8'), 'synthetic attachment');
  await rm(archive + '.sha256');
  failed(restore(join(dir, 'missing-sum')));
  await missing(join(dir, 'missing-sum'));
  await sidecar(archive);
  await writeFile(archive + '.sha256', '0'.repeat(64) + '  ../other\n');
  failed(restore(join(dir, 'wrong-sum')));
  await missing(join(dir, 'wrong-sum'));
});
test('correct checksum does not authorize unsafe tar paths', async t => {
  const dir = await lab(t);
  for (const [index, name] of ['../escape', '/absolute', 'link'].entries()) {
    const archive = join(dir, 'bad-' + index + '.tar.gz');
    const result = spawnSync('python3', ['-c', [
      'import tarfile,sys,io',
      'with tarfile.open(sys.argv[1],"w:gz") as out:',
      ' n=tarfile.TarInfo(sys.argv[2])',
      ' if sys.argv[2]=="link":',
      '  n.type=tarfile.SYMTYPE; n.linkname="../escape"; out.addfile(n)',
      ' else:',
      '  n.size=1; out.addfile(n,io.BytesIO(b"x"))',
    ].join('\n'), archive, name], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    await sidecar(archive);
    const target = join(dir, 'target-' + index);
    failed(run('restore-uploads.sh', ['--file', archive, '--target-dir', target, '--confirm', target]));
    await missing(target);
  }
  await missing(join(dir, 'escape'));
});
test('database restore does not attempt writes after preflight failure or on existing target', async t => {
  const dir = await lab(t);
  const fake = join(dir, 'bin'), log = join(dir, 'calls');
  await mkdir(fake);
  const dump = join(dir, 'synthetic.dump');
  await writeFile(dump, 'synthetic-not-real-dump');
  await sidecar(dump);
  await writeFile(join(fake, 'pg_restore'), '#!/bin/sh\nprintf "restore %s\\n" "$*" >> "$CALL_LOG"\nexit 0\n', { mode: 0o700 });
  await writeFile(join(fake, 'psql'), '#!/bin/sh\nprintf "psql %s\\n" "$*" >> "$CALL_LOG"\ncase "$*" in *"SELECT 1"*) case "$TEST_MODE" in existing) echo 1;; unavailable) exit 1;; esac;; esac\n', { mode: 0o700 });
  const env = { ...process.env, PATH: fake + ':' + process.env.PATH, CALL_LOG: log, PGHOST: '127.0.0.1', PGPORT: '55482', PGUSER: 'postgres', PGPASSWORD: 'synthetic' };
  for (const key of ['PGHOSTADDR','PGSERVICE','PGSERVICEFILE','PGSYSCONFDIR','PGOPTIONS']) delete env[key];
  const args = ['--file', dump, '--target-db', 'recedu_test_fresh', '--confirm', 'recedu_test_fresh'];
  const restore = mode => run('restore-database.sh', args, { ...env, TEST_MODE: mode });
  for (const mode of ['existing', 'unavailable']) {
    await writeFile(log, '');
    failed(restore(mode));
    const calls = await readFile(log, 'utf8');
    assert.match(calls, /SELECT 1/);
    assert.doesNotMatch(calls, /CREATE DATABASE|--single-transaction|--clean/);
  }
  await writeFile(log, '');
  failed(run('restore-database.sh', args, { ...env, PGHOSTADDR: '127.0.0.1' }));
  assert.equal(await readFile(log, 'utf8'), '');
  await writeFile(log, '');
  passed(restore('fresh'));
  const calls = await readFile(log, 'utf8');
  assert.match(calls, /CREATE DATABASE "recedu_test_fresh" TEMPLATE template0/);
  assert.match(calls, /REVOKE CONNECT .* FROM PUBLIC/);
  assert.match(calls, /--single-transaction --exit-on-error/);
  assert.doesNotMatch(calls, /--clean|DROP DATABASE/);
});
