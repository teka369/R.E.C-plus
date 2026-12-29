/**
 * En test y en desarrollo local todos los logins salen de la misma IP
 * (127.0.0.1). El límite de producción es por IP, no por cuenta: 5 intentos
 * de prueba bloquean también el primer intento real del navegador.
 */
const TEST_LIMIT = 10_000;
const TEST_TTL_MS = 1_000;
const DEV_LIMIT = 100;
const DEV_TTL_MS = 60_000;

export function isAuthThrottleRelaxed(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.NODE_ENV === 'test' || env.NODE_ENV === 'development';
}

function relaxedLimit(env: NodeJS.ProcessEnv): number {
  return env.NODE_ENV === 'test' ? TEST_LIMIT : DEV_LIMIT;
}

function relaxedTtl(env: NodeJS.ProcessEnv): number {
  return env.NODE_ENV === 'test' ? TEST_TTL_MS : DEV_TTL_MS;
}

export function authRouteThrottle(prodLimit: number, prodTtlMs: number) {
  return {
    default: {
      limit: () =>
        isAuthThrottleRelaxed() ? relaxedLimit(process.env) : prodLimit,
      ttl: () =>
        isAuthThrottleRelaxed() ? relaxedTtl(process.env) : prodTtlMs,
    },
  };
}
