import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { LOGIN_ATTEMPTS_REDIS } from './login-attempts.constants';
import { LoginAttemptsMemoryStore } from './login-attempts-memory.store';

const KEY_PREFIX = 'login_attempts:';
const WINDOW_SEC = 900;

// One atomic command: a disconnect or concurrent request cannot leave a
// counter without expiry. Repair old persistent counters without extending
// the normal fixed window.
const INCREMENT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {count, ttl}
`;

const READ_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return {0, 0} end
local count = tonumber(raw)
if not count or count < 0 or math.floor(count) ~= count then
  return redis.error_reply('invalid login counter')
end
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {count, ttl}
`;

type AttemptState = { count: number; ttl: number };

@Injectable()
export class LoginAttemptsService implements OnModuleDestroy {
  private readonly logger = new Logger(LoginAttemptsService.name);

  constructor(
    @Inject(LOGIN_ATTEMPTS_REDIS)
    private readonly redis: Redis | null,
    private readonly memory: LoginAttemptsMemoryStore,
  ) {}

  private key(tracker: string): string {
    return `${KEY_PREFIX}${tracker}`;
  }

  // Once a shared counter is configured, silently using zero or a local
  // counter during an outage would bypass the distributed login limit.
  // Only new login attempts return 503; existing sessions do not use this.
  private async safeRedis<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch {
      this.logger.error(
        'Redis no disponible para proteger el inicio de sesión',
      );
      throw new ServiceUnavailableException(
        'El inicio de sesión está temporalmente ocupado. Inténtalo de nuevo en unos momentos.',
      );
    }
  }

  private async evaluate(
    redis: Redis,
    script: string,
    tracker: string,
  ): Promise<AttemptState> {
    return this.safeRedis(async () => {
      const result: unknown = await redis.eval(
        script,
        1,
        this.key(tracker),
        WINDOW_SEC,
      );
      if (
        !Array.isArray(result) ||
        result.length !== 2 ||
        typeof result[0] !== 'number' ||
        typeof result[1] !== 'number' ||
        !Number.isSafeInteger(result[0]) ||
        !Number.isSafeInteger(result[1]) ||
        result[0] < 0 ||
        result[1] < 0
      ) {
        throw new Error('Invalid Redis login counter response');
      }
      return { count: result[0], ttl: result[1] };
    });
  }

  async increment(tracker: string): Promise<AttemptState> {
    if (!this.redis) return this.memory.increment(tracker);
    return this.evaluate(this.redis, INCREMENT_SCRIPT, tracker);
  }

  async reset(tracker: string): Promise<void> {
    const redis = this.redis;
    if (!redis) return this.memory.reset(tracker);
    await this.safeRedis(async () => {
      await redis.del(this.key(tracker));
    });
  }

  async getCount(tracker: string): Promise<AttemptState> {
    if (!this.redis) return this.memory.getCount(tracker);
    return this.evaluate(this.redis, READ_SCRIPT, tracker);
  }

  onModuleDestroy(): void {
    // Do not wait indefinitely for QUIT when Redis is unreachable.
    this.redis?.disconnect();
  }
}
