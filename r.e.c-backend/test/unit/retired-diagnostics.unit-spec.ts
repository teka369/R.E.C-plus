import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

describe('Retired diagnostic entry points', () => {
  it.each([
    ['create-feedback', ['security-fixes']],
    ['uniqueness-checks', ['prisma-relations']],
    ['deletion-cascades-check', ['academic', 'prisma-relations']],
    ['message-and-notification-checks', ['security-fixes']],
    ['seed-active-period', ['period-integrity', 'academic']],
    ['seed-active-period-miranda', ['period-integrity', 'academic']],
    ['fix-ta-missing-offering', ['academic']],
  ])('fails closed without opening database: %s', (name, suites) => {
    const secret = 'sentinel-sensitive-connection-string';
    // Synthetic non-routable host; the entry point must not touch it.
    const result = spawnSync(
      process.execPath,
      [resolve(__dirname, '../../scripts/' + name + '.js')],
      {
        encoding: 'utf8',
        timeout: 5000,
        env: {
          ...process.env,
          NODE_ENV: 'production',
          DATABASE_URL:
            'postgresql://fixture:' + secret + '@invalid.example/real',
          DATABASE_DIRECT_URL:
            'postgresql://fixture:' + secret + '@invalid.example/real',
        },
      },
    );
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('no se abrió ninguna conexión');
    expect(result.stderr).not.toContain(secret);
    expect(result.stderr).toContain(
      'pnpm run test:integration --runTestsByPath',
    );
    if (
      name === 'seed-active-period' ||
      name === 'seed-active-period-miranda' ||
      name === 'fix-ta-missing-offering'
    ) {
      expect(result.stderr).toContain('Secretaría');
      expect(result.stderr).toContain('aplicación autenticada');
    }
    for (const suite of suites) {
      const file = 'test/integration/' + suite + '.integration-spec.ts';
      expect(result.stderr).toContain(file);
      expect(existsSync(resolve(__dirname, '../../', file))).toBe(true);
    }
  });
});
