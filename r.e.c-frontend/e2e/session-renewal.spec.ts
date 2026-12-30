import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

async function establish(context: BrowserContext) {
  const fixture = loadE2eFixture();
  const login = await context.request.post('/api/rec/auth/login', {
    data: { email: fixture.users.estudiante.email, password: fixture.password },
  });
  expect(login.status()).toBe(201);
  const tokens = await login.json();
  const session = await context.request.post('/api/auth/session', {
    data: { token: tokens.access_token, refreshToken: tokens.refresh_token },
  });
  expect(session.ok()).toBeTruthy();
}

const authCookies = ['rec_token', 'rec_role', 'rec_uid', 'rec_refresh', 'rec_session_rev'];

test('P0 refresh: un perdedor concurrente no borra cookies del ganador', async ({ context }) => {
  await establish(context);
  const responses = await Promise.all([
    context.request.post('/api/auth/refresh'),
    context.request.post('/api/auth/refresh'),
  ]);
  expect(responses.map(r => r.status()).sort()).toEqual([200, 401]);
  const failed = responses.find(r => r.status() === 401)!;
  expect(failed.headersArray().filter(h => h.name.toLowerCase() === 'set-cookie' &&
    authCookies.some(name => h.value.startsWith(name + '=')))).toEqual([]);
  const current = await context.request.get('/api/auth/session');
  expect((await current.json()).ok).toBe(true);
  // Actual successor is usable; backend remains single-use.
  expect((await context.request.post('/api/auth/refresh')).status()).toBe(200);
});

test('P0 refresh: consultar la sesión no debe consumir el refresh token', async ({ context }) => {
  await establish(context);
  const before = (await context.cookies()).find(c => c.name === 'rec_refresh')!.value;
  await context.clearCookies({ name: 'rec_token' });
  const response = await context.request.get('/api/auth/session?socket=1');
  const body = await response.json();
  expect(body).toMatchObject({ ok: false, needsRefresh: true });
  expect(body.accessToken).toBeUndefined();
  expect(response.headersArray().filter(h => h.name.toLowerCase() === 'set-cookie' &&
    authCookies.some(name => h.value.startsWith(name + '=')))).toEqual([]);
  expect((await context.cookies()).find(c => c.name === 'rec_refresh')!.value).toBe(before);
});

test('P0 refresh: dos pestañas reales comparten una sola renovación de la sesión', async ({ context, page }) => {
  test.setTimeout(60_000);
  await establish(context);
  await context.clearCookies({ name: 'rec_token' });
  const other = await context.newPage();
  let renewals = 0;
  const observe = (p: typeof page) => p.on('request', r => {
    if (new URL(r.url()).pathname === '/api/auth/refresh' && r.method() === 'POST') renewals++;
  });
  observe(page); observe(other);
  await Promise.all([page.goto('/'), other.goto('/')]);
  await expect.poll(async () => {
    const r = await context.request.get('/api/auth/session');
    return (await r.json()).ok;
  }, { timeout: 20_000 }).toBe(true);
  await expect.poll(() => renewals, { timeout: 10_000 }).toBe(1);
  const [first, second] = await Promise.all([page, other].map(p => p.evaluate(async () =>
    (await fetch('/api/auth/session', { cache: 'no-store' })).json())));
  expect(first).toMatchObject({ ok: true, role: 'ESTUDIANTE' });
  expect(second).toMatchObject({ ok: true, role: 'ESTUDIANTE' });
  expect(first.revision).toBeTruthy();
  expect(first.revision).toBe(second.revision);
  await other.close();
});

test('P0 refresh: una falla temporal no cierra sesión ni retorna al login', async ({ context, page }) => {
  await establish(context);
  const before = (await context.cookies()).find(c => c.name === 'rec_refresh')!.value;
  await page.route('**/api/rec/users/me', route => route.fulfill({ status: 401, json: { message: 'E2E: renovar' } }));
  await page.route('**/api/auth/refresh', route => route.fulfill({ status: 502, json: { ok: false } }));
  const failure = page.waitForResponse(r => new URL(r.url()).pathname === '/api/auth/refresh' && r.status() === 502);
  await page.goto('/estudiante');
  await failure;
  await expect(page).toHaveURL(/\/estudiante(?:\/|$)/);
  expect((await context.cookies()).find(c => c.name === 'rec_refresh')?.value).toBe(before);
  expect((await (await context.request.get('/api/auth/session')).json()).ok).toBe(true);
});

test('P0 refresh: rechazo definitivo permite volver a ingresar sin borrar cookies nuevas de otra pestaña', async ({ context, page }) => {
  await establish(context);
  const before = (await context.cookies()).find(c => c.name === 'rec_refresh')!.value;
  await page.route('**/api/rec/users/me', route => route.fulfill({ status: 401, json: { message: 'E2E: renovar' } }));
  await page.route('**/api/auth/refresh', route => route.fulfill({ status: 401, json: { ok: false } }));
  await page.goto('/estudiante');
  await expect(page).toHaveURL(/\/login\?reauth=1/, { timeout: 20_000 });
  await expect(page.locator('#login-email')).toBeVisible();
  expect((await context.cookies()).find(c => c.name === 'rec_refresh')?.value).toBe(before);
});

test('P0 refresh: navegador sin Web Locks conserva la sesión ganadora', async ({ context, page }) => {
  test.setTimeout(60_000);
  await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
  await establish(context);
  await context.clearCookies({ name: 'rec_token' });
  const other = await context.newPage();
  await Promise.all([page.goto('/'), other.goto('/')]);
  await expect.poll(async () => (await (await context.request.get('/api/auth/session')).json()).ok,
    { timeout: 20_000 }).toBe(true);
  expect((await context.cookies()).find(c => c.name === 'rec_refresh')).toBeTruthy();
  await other.close();
});

test('P0 refresh: un nuevo login sin refresh no hereda el del usuario anterior', async ({ context }) => {
  await establish(context);
  const access = (await context.cookies()).find(c => c.name === 'rec_token')!.value;
  expect((await context.request.post('/api/auth/session', { data: { token: access } })).ok()).toBe(true);
  expect((await context.cookies()).find(c => c.name === 'rec_refresh')).toBeUndefined();
  const state = await (await context.request.get('/api/auth/session')).json();
  expect(state).toMatchObject({ ok: true, canRefresh: false });
});
