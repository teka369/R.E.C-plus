import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { LoginAttemptsService } from '../../src/auth/login-attempts.service';
import { LoginAttemptsMemoryStore } from '../../src/auth/login-attempts-memory.store';

function disposableRedisUrl(): string {
  const value = process.env.REDIS_URL;
  if (process.env.REDIS_TEST !== '1' || !value) {
    throw new Error(
      'REDIS_TEST=1 and a disposable loopback REDIS_URL are required',
    );
  }
  const url = new URL(value);
  if (
    url.protocol !== 'redis:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  ) {
    throw new Error('Only disposable loopback Redis is allowed');
  }
  return value;
}

describe('Login attempts on real disposable Redis', () => {
  const tracker = `qa:${randomUUID()}`;
  const key = `login_attempts:${tracker}`;
  let first: Redis;
  let second: Redis;
  let a: LoginAttemptsService;
  let b: LoginAttemptsService;

  beforeAll(async () => {
    const url = disposableRedisUrl();
    const options = {
      lazyConnect: true,
      connectTimeout: 2500,
      commandTimeout: 2500,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      autoResendUnfulfilledCommands: false,
    };
    first = new Redis(url, options);
    second = new Redis(url, options);
    await Promise.all([first.connect(), second.connect()]);
    a = new LoginAttemptsService(first, new LoginAttemptsMemoryStore());
    b = new LoginAttemptsService(second, new LoginAttemptsMemoryStore());
  });

  afterAll(async () => {
    try {
      if (second?.status === 'ready') await second.del(key);
    } finally {
      first?.disconnect();
      second?.disconnect();
    }
  });

  it('counts parallel requests from two clients without losing increments or extending TTL', async () => {
    const increments = await Promise.all(
      Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).increment(tracker)),
    );
    expect(increments.map((row) => row.count).sort((x, y) => x - y)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    expect(await second.ttl(key)).toBeGreaterThan(0);
    expect(await b.getCount(tracker)).toMatchObject({ count: 20 });
    // Shrink the remaining window, then confirm new failures do not renew it.
    await second.expire(key, 30);
    const next = await a.increment(tracker);
    expect(next.count).toBe(21);
    expect(next.ttl).toBeGreaterThan(0);
    expect(next.ttl).toBeLessThanOrEqual(30);
    await b.reset(tracker);
    expect(await a.getCount(tracker)).toEqual({ count: 0, ttl: 0 });
  });

  it('repairs a historical counter without TTL, and a disconnected client fails closed', async () => {
    await second.set(key, '5');
    const state = await a.getCount(tracker);
    expect(state.count).toBe(5);
    expect(state.ttl).toBeGreaterThan(0);
    expect(await second.ttl(key)).toBeGreaterThan(0);
    first.disconnect();
    await expect(a.getCount(tracker)).rejects.toMatchObject({ status: 503 });
    expect(await b.getCount(tracker)).toMatchObject({ count: 5 });
    await b.reset(tracker);
  });
});
