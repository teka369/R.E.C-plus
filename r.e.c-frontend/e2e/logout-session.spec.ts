import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function establish(
  context: BrowserContext,
  role: 'estudiante' | 'profesor' = 'estudiante',
) {
  const fixture = loadE2eFixture();
  const login = await context.request.post('/api/rec/auth/login', {
    data: { email: fixture.users[role].email, password: fixture.password },
  });
  expect(login.status()).toBe(201);
  const tokens = await login.json();
  const session = await context.request.post('/api/auth/session', {
    data: { token: tokens.access_token, refreshToken: tokens.refresh_token },
  });
  expect(session.ok()).toBeTruthy();
  return tokens;
}

test('P0 BFF logout: revoca refresh real y borra cookies', async ({
  context,
}) => {
  const tokens = await establish(context);
  const logout = await context.request.delete('/api/auth/session');
  expect(logout.status()).toBe(200);
  expect(logout.headers()['cache-control']).toContain('no-store');
  expect(
    (await context.cookies()).filter((c) =>
      [
        'rec_token',
        'rec_refresh',
        'rec_role',
        'rec_uid',
        'rec_session_rev',
      ].includes(c.name),
    ),
  ).toHaveLength(0);
  expect(
    (
      await context.request.post('/api/rec/auth/refresh', {
        data: { refresh_token: tokens.refresh_token },
      })
    ).status(),
  ).toBe(401);
});

test('P0 BFF logout: no revive sucesor si logout compite con refresh', async ({
  context,
}) => {
  const tokens = await establish(context);
  const oldRevision = (await context.cookies()).find(
    (c) => c.name === 'rec_session_rev',
  )!.value;
  const [refresh, logout] = await Promise.all([
    context.request.post('/api/auth/refresh'),
    context.request.delete('/api/auth/session', {
      headers: { 'X-Rec-Session-Revision': oldRevision },
    }),
  ]);
  expect([200, 401]).toContain(refresh.status());
  expect(logout.status()).toBe(200);
  expect(logout.headers()['cache-control']).toContain('no-store');
  // Network order may leave a refresh response's cookies, but the server
  // cannot rotate either the original token or any successor.
  expect(
    (
      await context.request.post('/api/rec/auth/refresh', {
        data: { refresh_token: tokens.refresh_token },
      })
    ).status(),
  ).toBe(401);
  expect((await context.request.post('/api/auth/refresh')).status()).toBe(401);
  expect((await context.request.get('/api/rec/users/me')).status()).toBe(401);
});

test('P0 BFF logout: revisión de otra cuenta no borra ni revoca la sesión nueva', async ({
  context,
}) => {
  await establish(context);
  const oldRevision = (await context.cookies()).find(
    (c) => c.name === 'rec_session_rev',
  )!.value;
  await establish(context, 'profesor');
  const cookie = (await context.cookies()).find(
    (c) => c.name === 'rec_refresh',
  )!.value;
  const stale = await context.request.delete('/api/auth/session', {
    headers: { 'X-Rec-Session-Revision': oldRevision },
  });
  expect(stale.status()).toBe(409);
  expect(await stale.json()).toMatchObject({ changed: true });
  expect(
    stale
      .headersArray()
      .filter(
        (h) =>
          h.name.toLowerCase() === 'set-cookie' && h.value.startsWith('rec_'),
      ),
  ).toEqual([]);
  expect(
    (await context.cookies()).find((c) => c.name === 'rec_refresh')!.value,
  ).toBe(cookie);
  expect((await context.request.post('/api/auth/refresh')).status()).toBe(200);
  expect(
    await (await context.request.get('/api/auth/session')).json(),
  ).toMatchObject({ role: 'PROFESOR' });
});

test('P0 BFF refresh malformado devuelve 401 y logout elimina credenciales inválidas', async ({
  context,
}) => {
  await establish(context);
  const current = (await context.cookies()).find(
    (c) => c.name === 'rec_refresh',
  )!;
  await context.addCookies([
    { ...current, value: 'invalid-refresh-not-valid-jwt' },
  ]);
  expect((await context.request.post('/api/auth/refresh')).status()).toBe(401);
  await context.addCookies([{ ...current, value: 'short' }]);
  expect((await context.request.post('/api/auth/refresh')).status()).toBe(401);
  const logout = await context.request.delete('/api/auth/session');
  expect(logout.status()).toBe(200);
  expect(logout.headers()['cache-control']).toContain('no-store');
  expect(
    (await context.cookies()).some((c) => c.name === 'rec_refresh' && c.value),
  ).toBe(false);
});

test('P0 logout visible: no confirma cierre si falla la conexión, permite reintentar', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  const tokens = await establish(context);
  await page.goto('/estudiante');
  await dismissWelcomeIfPresent(page, 8_000);
  await expect(
    page.getByRole('button', { name: 'Cerrar sesión' }),
  ).toBeVisible();
  await page.route('**/api/auth/session', async (route) => {
    if (route.request().method() === 'DELETE') await route.abort();
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(
    page.getByRole('heading', { name: 'No se pudo cerrar la sesión' }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'No pudimos confirmar',
  );
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(
    0,
  );
  expect(
    (await context.cookies()).some((c) => c.name === 'rec_refresh' && c.value),
  ).toBe(true);
  await page.unroute('**/api/auth/session');
  await page
    .getByRole('button', { name: 'Reintentar cierre de sesión' })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  expect(
    (
      await context.request.post('/api/rec/auth/refresh', {
        data: { refresh_token: tokens.refresh_token },
      })
    ).status(),
  ).toBe(401);
});

test('P0 logout visible: pestaña anterior no puede cerrar la cuenta distinta', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  await establish(context);
  await page.goto('/estudiante');
  await dismissWelcomeIfPresent(page, 8_000);
  await expect(
    page.getByRole('link', { name: /Ir a perfil.*Reporte/ }),
  ).toBeVisible({ timeout: 20_000 });
  await establish(context, 'profesor');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(
    page.getByRole('heading', { name: 'La sesión cambió en otra pestaña' }),
  ).toBeVisible();
  expect(
    await (await context.request.get('/api/auth/session')).json(),
  ).toMatchObject({ ok: true, role: 'PROFESOR' });
  expect((await context.request.post('/api/auth/refresh')).status()).toBe(200);
});

test('P0 logout visible: confirma cierre local pero avisa revocación no confirmada', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  await establish(context);
  await page.goto('/estudiante');
  await dismissWelcomeIfPresent(page, 8_000);
  await page.route('**/api/auth/session', async (route) => {
    if (route.request().method() === 'DELETE') {
      // Simulated BFF result: a real outage is tested separately against
      // an unreachable local upstream. This tests the actual UI branch.
      await route.fulfill({
        status: 502,
        json: { ok: false, localCleared: true, revocation: 'unconfirmed' },
      });
    } else await route.continue();
  });
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(
    page.getByRole('heading', { name: 'Sesión cerrada en este navegador' }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'no confirmó la revocación',
  );
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
});
