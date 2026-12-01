#!/usr/bin/env node
/**
 * Ejecuta pnpm aunque no este activado en PATH.
 *
 * Orden de preferencia:
 *  1. pnpm instalado y disponible en PATH.
 *  2. Corepack incluido con Node (`corepack pnpm`).
 *
 * Lo usan los scripts del package.json raiz para que `corepack pnpm build`
 * funcione en Windows sin requerir `corepack enable` (que necesita permisos
 * de administrador sobre C:\Program Files\nodejs).
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const isWindows = process.platform === 'win32';

function run(command, commandArgs, options = {}) {
  return spawnSync(command, commandArgs, {
    stdio: 'inherit',
    ...options,
  });
}

function findOnPath(command) {
  const probe = isWindows
    ? run('where', [command], { stdio: 'ignore' })
    : run('which', [command], { stdio: 'ignore' });
  return probe.status === 0;
}

function quoteForCmd(value) {
  const text = String(value);
  return /[\s"&|<>^()%!]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function runViaCmd(command, commandArgs) {
  const line = [command, ...commandArgs].map(quoteForCmd).join(' ');
  return spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', line], {
    stdio: 'inherit',
  });
}

let result;

if (findOnPath('pnpm')) {
  // En Windows los shims de pnpm son .cmd; se ejecutan a traves de cmd.exe
  // para no depender de shell:true ni de sus advertencias de seguridad.
  result = isWindows ? runViaCmd('pnpm', args) : run('pnpm', args);
} else {
  const corepackJs = path.join(
    path.dirname(process.execPath),
    'node_modules',
    'corepack',
    'dist',
    'corepack.js',
  );

  if (existsSync(corepackJs)) {
    result = run(process.execPath, [corepackJs, 'pnpm', ...args]);
  } else if (findOnPath('corepack')) {
    result = isWindows
      ? runViaCmd('corepack', ['pnpm', ...args])
      : run('corepack', ['pnpm', ...args]);
  } else {
    console.error(
      'No se encontro pnpm ni Corepack. Instala pnpm con: npm install -g pnpm@12.25.1',
    );
    process.exit(1);
  }
}

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

if (result.signal) {
  process.kill(process.pid, result.signal);
}

process.exit(result.status ?? 1);
