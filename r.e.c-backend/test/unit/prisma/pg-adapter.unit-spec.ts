import { resolvePrismaConnectionString } from '../../../src/prisma/pg-adapter';

describe('resolvePrismaConnectionString', () => {
  const originalUrl = process.env.DATABASE_URL;
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
    if (originalEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv;
  });

  it('uses the explicitly configured URL', () => {
    process.env.DATABASE_URL = 'postgresql://localhost/recedu_test';
    expect(resolvePrismaConnectionString()).toBe(process.env.DATABASE_URL);
  });

  it('uses a password-free loopback placeholder only in test mode', () => {
    delete process.env.DATABASE_URL;
    process.env.NODE_ENV = 'test';
    const url = new URL(resolvePrismaConnectionString());
    expect(url.hostname).toBe('127.0.0.1');
    expect(url.pathname).toBe('/recedu_test');
    expect(url.password).toBe('');
  });

  it.each(['development', 'production'])(
    'fails closed in %s without a URL',
    (env) => {
      delete process.env.DATABASE_URL;
      process.env.NODE_ENV = env;
      expect(() => resolvePrismaConnectionString()).toThrow(
        'DATABASE_URL is required',
      );
    },
  );
});
