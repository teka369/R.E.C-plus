import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, readFile, unlink, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { sealPair, verifyPair } from './recovery-pair.mjs';

const db = 'recedu-db-20270102T040000Z.dump';
const uploads = 'recedu-uploads-20270102T040001Z.tar.gz';
const at = '2027-01-02T04:00:00.000Z';
async function put(dir, name, body) {
  const hash = createHash('sha256').update(body).digest('hex');
  await writeFile(join(dir, name), body);
  await writeFile(join(dir, name + '.sha256'), hash + '  ' + name + '\n');
}
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'rec-pair-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await put(dir, db, 'synthetic database');
  await put(dir, uploads, 'synthetic archive');
  return dir;
}

test('a complete cut can be sealed and verified exactly once', async t => {
  const dir = await fixture(t);
  await assert.rejects(sealPair(dir, 'c1', at, false));
  const manifest = await sealPair(dir, 'c1', at, true);
  assert.deepEqual(await verifyPair(dir), manifest);
  await assert.rejects(sealPair(dir, 'c1', at, true));
});
test('incomplete cut is rejected before sealing and after sealing', async t => {
  const dir = await fixture(t);
  await unlink(join(dir, uploads + '.sha256'));
  await assert.rejects(sealPair(dir, 'c1', at, true));
  await put(dir, uploads, 'synthetic archive');
  await sealPair(dir, 'c1', at, true);
  await unlink(join(dir, uploads));
  await assert.rejects(verifyPair(dir));
});
test('a valid independent checksum cannot replace the archive of another cut', async t => {
  const dir = await fixture(t);
  await sealPair(dir, 'c1', at, true);
  await put(dir, uploads, 'second cut archive');
  await assert.rejects(verifyPair(dir), /corte sellado/);
});
test('traversal, duplicates and symlinked artifact cannot be verified', async t => {
  const dir = await fixture(t);
  await sealPair(dir, 'c1', at, true);
  const path = join(dir, 'manifest.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  manifest.artifacts.database.name = '../' + db;
  await writeFile(path, JSON.stringify(manifest));
  await assert.rejects(verifyPair(dir), /Nombre/);
  manifest.artifacts.database.name = db;
  await writeFile(path, JSON.stringify(manifest));
  const extra = join(dir, 'extra');
  await writeFile(extra, 'synthetic');
  await assert.rejects(verifyPair(dir), /mezclado/);
  await unlink(extra);
  await unlink(join(dir, db));
  await symlink(join(dir, uploads), join(dir, db));
  await assert.rejects(verifyPair(dir), /regular/);
});
