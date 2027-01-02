// Pair the database dump and uploads archive from one operator-controlled cut.
// This is integrity/ completeness verification, not proof of quiescence or
// authentication of a maliciously replaced manifest. Run on a trusted host.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PATTERNS = {
  database: /^recedu-db-\d{8}T\d{6}(?:\d{9})?Z\.dump$/,
  uploads: /^recedu-uploads-\d{8}T\d{6}(?:\d{9})?Z\.tar\.gz$/,
};
const roles = Object.keys(PATTERNS);
const manifestName = 'manifest.json';

async function regular(path) {
  const result = await lstat(path);
  if (!result.isFile() || result.isSymbolicLink()) {
    throw new Error('Se requiere un archivo regular, sin enlaces.');
  }
  return result;
}
async function artifact(directory, role, name) {
  if (typeof name !== 'string' || !PATTERNS[role].test(name)) {
    throw new Error('Nombre del artefacto no permitido.');
  }
  const path = join(directory, name);
  const before = await regular(path);
  if (before.size <= 0) throw new Error('Artefacto vacío.');
  const sidecar = path + '.sha256';
  const sideStat = await regular(sidecar);
  if (sideStat.size > 512) throw new Error('Checksum demasiado grande.');
  const side = await readFile(sidecar, 'utf8');
  const expected = /^([a-f0-9]{64})  ([^/\r\n]+)\n?$/.exec(side);
  if (!expected || expected[2] !== name) throw new Error('Checksum incompatible con el artefacto.');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  const sha256 = hash.digest('hex');
  const after = await regular(path);
  if (before.size !== after.size || before.ino !== after.ino || before.mtimeMs !== after.mtimeMs) {
    throw new Error('Artefacto cambió durante la lectura.');
  }
  if (sha256 !== expected[1]) throw new Error('Checksum incorrecto.');
  return { name, bytes: after.size, sha256 };
}

async function listDirectory(directory) {
  const st = await lstat(directory);
  if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('Directorio de corte inválido.');
  return (await readdir(directory)).sort();
}
function equalKeys(object, keys) {
  return object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).sort().join('|') === [...keys].sort().join('|');
}
function validCut(cutId, cutAt) {
  return typeof cutId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(cutId) &&
    typeof cutAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(cutAt) &&
    Number.isFinite(Date.parse(cutAt)) && new Date(cutAt).toISOString() === cutAt;
}
function expectedNames(artifacts, sealed) {
  return [...roles.flatMap(role => [artifacts[role].name, artifacts[role].name + '.sha256']), ...(sealed ? [manifestName] : [])].sort();
}
function sameList(left, right) {
  return left.length === right.length && left.every((entry, index) => entry === right[index]);
}

export async function sealPair(directory, cutId, cutAt, writesPaused) {
  if (writesPaused !== true || !validCut(cutId, cutAt)) {
    throw new Error('Corte inválido o falta constancia del operador de escrituras pausadas.');
  }
  const names = await listDirectory(directory);
  const artifacts = {};
  for (const role of roles) {
    const found = names.filter(name => PATTERNS[role].test(name));
    if (found.length !== 1) throw new Error('Se requiere exactamente un artefacto de cada tipo.');
    artifacts[role] = await artifact(directory, role, found[0]);
  }
  if (!sameList(names, expectedNames(artifacts, false))) throw new Error('El directorio no corresponde a un solo corte.');
  const result = { version: 1, cutId, cutAt, writesPaused: true, artifacts };
  await writeFile(join(directory, manifestName), JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  return result;
}

export async function verifyPair(directory) {
  const names = await listDirectory(directory);
  const path = join(directory, manifestName);
  if ((await regular(path)).size > 8192) throw new Error('Manifiesto demasiado grande.');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  if (!equalKeys(manifest, ['version','cutId','cutAt','writesPaused','artifacts']) ||
      manifest.version !== 1 || manifest.writesPaused !== true || !validCut(manifest.cutId, manifest.cutAt) ||
      !equalKeys(manifest.artifacts, roles)) throw new Error('Manifiesto de corte inválido.');
  const computed = {};
  for (const role of roles) {
    const entry = manifest.artifacts[role];
    if (!equalKeys(entry, ['name','bytes','sha256']) || !Number.isSafeInteger(entry.bytes) || entry.bytes <= 0 ||
      typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256)) throw new Error('Artefacto de manifiesto inválido.');
    computed[role] = await artifact(directory, role, entry.name);
    if (computed[role].bytes !== entry.bytes || computed[role].sha256 !== entry.sha256) throw new Error('Artefacto no corresponde al corte sellado.');
  }
  if (!sameList(names, expectedNames(computed, true))) throw new Error('Corte incompleto o mezclado.');
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [command, directory, cutId, cutAt, paused, ...extra] = process.argv.slice(2);
    if (!directory || extra.length || (command === 'seal' && paused !== '--writes-paused') ||
        (command === 'verify' && cutId !== undefined) || !['seal','verify'].includes(command)) {
      throw new Error('Uso: seal DIR CORTE UTC --writes-paused | verify DIR');
    }
    const result = command === 'seal' ? await sealPair(directory, cutId, cutAt, true) : await verifyPair(directory);
    console.log(JSON.stringify(result));
  } catch (error) {
    // Do not echo internal paths or connection strings on error.
    console.error('Corte no validado:', error.code ? 'archivo inaccesible' : error.message);
    process.exitCode = 2;
  }
}
