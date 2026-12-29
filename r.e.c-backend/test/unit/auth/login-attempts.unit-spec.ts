import { LoginAttemptsService } from '../../../src/auth/login-attempts.service';
import {
  LoginAttemptsMemoryStore,
  clearLoginAttemptStateForTests,
} from '../../../src/auth/login-attempts-memory.store';
import { shouldUseLoginAttemptsRedis } from '../../../src/auth/login-attempts-redis';

describe('shouldUseLoginAttemptsRedis', () => {
  it('no usa Redis en test aunque REDIS_URL exista', () => {
    expect(
      shouldUseLoginAttemptsRedis({
        NODE_ENV: 'test',
        REDIS_URL: 'redis://localhost:6379',
      }),
    ).toBe(false);
  });

  it('usa Redis en producción cuando hay URL', () => {
    expect(
      shouldUseLoginAttemptsRedis({
        NODE_ENV: 'production',
        REDIS_URL: 'redis://localhost:6379',
      }),
    ).toBe(true);
  });

  it('no usa Redis sin URL', () => {
    expect(shouldUseLoginAttemptsRedis({ NODE_ENV: 'production' })).toBe(false);
  });
});

describe('LoginAttemptsService', () => {
  it('aplica el contador en memoria cuando no hay Redis', async () => {
    const memory = new LoginAttemptsMemoryStore();
    const service = new LoginAttemptsService(null, memory);

    for (let i = 1; i <= 5; i++) {
      const row = await service.increment('login:127.0.0.1');
      expect(row.count).toBe(i);
    }
    await expect(service.getCount('login:127.0.0.1')).resolves.toMatchObject({
      count: 5,
    });
  });

  it('ejecuta una sola operación atómica por lectura o incremento y borra en Redis', async () => {
    const redis = {
      eval: jest
        .fn()
        .mockResolvedValueOnce([1, 900])
        .mockResolvedValueOnce([2, 899])
        .mockResolvedValueOnce([2, 899])
        .mockResolvedValueOnce([0, 0]),
      del: jest.fn().mockResolvedValue(1),
      disconnect: jest.fn(),
    };
    const memory = new LoginAttemptsMemoryStore();
    const service = new LoginAttemptsService(redis as never, memory);
    const tracker = 'login:10.0.0.8';
    const key = 'login_attempts:login:10.0.0.8';
    await expect(service.increment(tracker)).resolves.toEqual({
      count: 1,
      ttl: 900,
    });
    await expect(service.increment(tracker)).resolves.toEqual({
      count: 2,
      ttl: 899,
    });
    await expect(service.getCount(tracker)).resolves.toEqual({
      count: 2,
      ttl: 899,
    });
    expect(redis.eval).toHaveBeenCalledTimes(3);
    expect(redis.eval).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("redis.call('INCR'"),
      1,
      key,
      900,
    );
    expect(redis.eval).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("redis.call('GET'"),
      1,
      key,
      900,
    );
    await expect(memory.getCount(tracker)).resolves.toMatchObject({ count: 0 });
    await service.reset(tracker);
    expect(redis.del).toHaveBeenCalledWith(key);
    await expect(service.getCount(tracker)).resolves.toEqual({
      count: 0,
      ttl: 0,
    });
    service.onModuleDestroy();
    expect(redis.disconnect).toHaveBeenCalledTimes(1);
  });

  it('falla cerrado con 503 si Redis configurado falla, sin cambiar a memoria', async () => {
    const redis = {
      eval: jest.fn().mockRejectedValue(new Error('server down')),
      del: jest.fn().mockRejectedValue(new Error('server down')),
    };
    const memory = new LoginAttemptsMemoryStore();
    const service = new LoginAttemptsService(redis as never, memory);
    for (const operation of [
      () => service.getCount('tracker'),
      () => service.increment('tracker'),
      () => service.reset('tracker'),
    ]) {
      await expect(operation()).rejects.toMatchObject({ status: 503 });
    }
    await expect(memory.getCount('tracker')).resolves.toEqual({
      count: 0,
      ttl: 0,
    });
  });

  it.each([[null], [[-1, 10]], [[2, -1]], [['2', 10]], [[2]], [[2, null]]])(
    'rechaza una respuesta Redis inválida: %j',
    async (result) => {
      const redis = { eval: jest.fn().mockResolvedValue(result) };
      const service = new LoginAttemptsService(
        redis as never,
        new LoginAttemptsMemoryStore(),
      );
      await expect(service.getCount('tracker')).rejects.toMatchObject({
        status: 503,
      });
    },
  );
});

describe('clearLoginAttemptStateForTests', () => {
  const previous = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = previous;
  });

  it('aísla suites: un bloqueo no sobrevive al siguiente test', async () => {
    process.env.NODE_ENV = 'test';
    const first = new LoginAttemptsMemoryStore();
    const second = new LoginAttemptsMemoryStore();
    await first.increment('login:127.0.0.1');
    await second.increment('login:127.0.0.1');

    clearLoginAttemptStateForTests();

    await expect(first.getCount('login:127.0.0.1')).resolves.toMatchObject({
      count: 0,
    });
    await expect(second.getCount('login:127.0.0.1')).resolves.toMatchObject({
      count: 0,
    });
  });

  it('rechaza limpiar fuera de test', () => {
    process.env.NODE_ENV = 'production';
    expect(() => clearLoginAttemptStateForTests()).toThrow(/NODE_ENV=test/);
  });
});
