/** Only a dedicated local Redis is allowed in a disposable test run. */
export function assertDisposableRedisUrl(value: string | undefined): string {
  if (!value) throw new Error('REDIS_URL local desechable obligatoria.');
  let url: URL;
  try {
    if (
      value !== value.trim() ||
      [...value].some(
        (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
      )
    )
      throw new Error();
    url = new URL(value);
  } catch {
    throw new Error('REDIS_URL de pruebas no válida.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const port = Number(url.port || '6379');
  if (
    url.protocol !== 'redis:' ||
    !['localhost', '127.0.0.1', '::1'].includes(host) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    value.includes('?') ||
    value.includes('#') ||
    (url.pathname !== '' &&
      url.pathname !== '/' &&
      !/^\/[0-9]+$/.test(url.pathname))
  ) {
    throw new Error(
      'REDIS_URL debe ser Redis loopback desechable sin parámetros de redirección.',
    );
  }
  return value;
}

export function assertOptionalDisposableRedis(env = process.env): void {
  if (
    env.REDIS_URL ||
    env.SOCKET_REDIS_TEST === '1' ||
    env.REDIS_TEST === '1'
  ) {
    assertDisposableRedisUrl(env.REDIS_URL);
  }
}
