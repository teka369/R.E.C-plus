#!/usr/bin/env node
/**
 * Lanza un script de PowerShell desde pnpm.
 *
 * pnpm pasa un `--` literal al comando del script, y PowerShell lo interpreta
 * como un nombre de parametro vacio. Este wrapper lo elimina para que funcionen
 * tanto `pnpm dev -DbOnly` como `pnpm dev -- -DbOnly`.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const [script, ...rest] = process.argv.slice(2);

if (!script) {
  console.error('Uso: node scripts/run-powershell.mjs <script.ps1> [args...]');
  process.exit(1);
}

const scriptPath = path.resolve(process.cwd(), script);
const args = rest[0] === '--' ? rest.slice(1) : rest;
const powershell = process.platform === 'win32' ? 'powershell' : 'pwsh';

const result = spawnSync(
  powershell,
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, ...args],
  { stdio: 'inherit' },
);

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
