import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, type APIRequestContext } from '@playwright/test';

/** Exercise the actual DELETE first. Only after the expected conflict, remove
 * the named synthetic fixture directly through the guarded backend test tool.
 * Never turn unexpected 500s or successful cascades into a passing test. */
export async function disposeUsedAcademicGroup(
  request: APIRequestContext,
  id: number,
  label: string,
) {
  const path = `/api/rec/academic/groups/${id}`;
  const result = await request.delete(path);
  expect(result.status()).toBe(409);
  expect((await request.get(path)).status()).toBe(200);
  execFileSync('pnpm', [
    'exec', 'ts-node', '--project', 'test/e2e/tsconfig.seed.json',
    'test/e2e/disposable-catalog-cleanup.ts', String(id), label,
  ], {
    cwd: resolve(process.cwd(), '../r.e.c-backend'),
    env: process.env,
    stdio: 'pipe',
    timeout: 30_000,
  });
  expect((await request.get(path)).status()).toBe(404);
}
