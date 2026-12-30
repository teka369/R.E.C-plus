import { expect, test } from '@playwright/test';
import { decodeJwt, SignJWT } from 'jose';
import { loadE2eFixture } from './fixtures/load-fixture';

test('P0 socket: JWT never in URL, expired connection renews and reconnects', async ({ page, context, request }) => {
  test.setTimeout(70_000);
  const fixture = loadE2eFixture();
  const backend = process.env.INTERNAL_API_URL ?? 'http://127.0.0.1:4000';
  const parsed = new URL(backend);
  if (process.env.E2E_DATABASE !== '1' || !['127.0.0.1', 'localhost'].includes(parsed.hostname)) {
    throw new Error('Socket E2E requires the disposable local API');
  }
  const login = await request.post(`${backend}/auth/login`, { data: { email: fixture.users.estudiante.email, password: fixture.password } });
  const secretary = await request.post(`${backend}/auth/login`, { data: { email: fixture.users.secretaria.email, password: fixture.password } });
  expect(login.status()).toBe(201);
  expect(secretary.status()).toBe(201);
  const tokens = await login.json();
  const secretaryTokens = await secretary.json();
  const claims = decodeJwt(tokens.access_token);
  const expiry = Math.floor(Date.now() / 1000) + 22;
  const short = await new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime(expiry)
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  expect((await context.request.post('/api/auth/session', { data: { token: short, refreshToken: tokens.refresh_token } })).ok()).toBe(true);

  const urls: string[] = [];
  let connected = 0;
  page.on('websocket', ws => {
    if (!ws.url().includes('/socket.io/')) return;
    urls.push(ws.url());
    ws.on('framereceived', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('40/app,')) connected++;
    });
  });
  await page.goto('/estudiante');
  await expect.poll(() => connected, { timeout: 16_000 }).toBeGreaterThanOrEqual(1);
  expect(urls.every(url => !new URL(url).searchParams.has('token'))).toBe(true);
  await expect.poll(() => Math.floor(Date.now() / 1000), { timeout: 25_000 }).toBeGreaterThanOrEqual(expiry + 1);

  // This genuine API mutation attempts to deliver to the expired socket.
  // It must disconnect, read the shared cookie, rotate and reconnect.
  const notification = await request.post(`${backend}/communication/notifications`, {
    headers: { Authorization: `Bearer ${secretaryTokens.access_token}` },
    data: { userId: Number(claims.sub), title: 'Prueba de conexión', body: 'Notificación sintética de QA' },
  });
  expect(notification.status()).toBe(201);
  await expect.poll(() => connected, { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
  expect(urls.every(url => !new URL(url).searchParams.has('token'))).toBe(true);
  expect((await context.cookies()).find(c => c.name === 'rec_refresh')?.value).not.toBe(tokens.refresh_token);
  expect((await (await context.request.get('/api/auth/session')).json()).ok).toBe(true);
});
