// Authenticated encryption for the small synthetic drill only. This is not a
// production key-management or off-host backup service.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

const [mode, keyPath, input, output] = process.argv.slice(2);
const root = dirname(resolve(keyPath ?? ''));
if (process.env.E2E_DATABASE !== '1' || !basename(root).startsWith('rec-t027-') ||
    !input || !output || !resolve(input).startsWith(root + '/') || !resolve(output).startsWith(root + '/')) {
  throw new Error('Cifrado de ensayo fuera del laboratorio.');
}
const key = await readFile(keyPath);
if (key.length !== 32) throw new Error('Clave sintética inválida.');
const value = await readFile(input);
const aad = Buffer.from('REC-T027-synthetic-v1');
let result;
if (mode === 'encrypt') {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(aad);
  const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
  result = Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
} else if (mode === 'decrypt') {
  if (value.length < 29) throw new Error('Copia cifrada incompleta.');
  const decipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12));
  decipher.setAAD(aad);
  decipher.setAuthTag(value.subarray(12, 28));
  result = Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]);
} else throw new Error('Modo inválido.');
await writeFile(output, result, { flag: 'wx', mode: 0o600 });
