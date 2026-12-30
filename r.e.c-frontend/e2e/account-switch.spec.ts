import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

const header = 'X-Rec-Session-Revision';
const changedTitle = 'La sesión cambió en otra pestaña';
const fixture = () => loadE2eFixture();

async function establish(context: BrowserContext, role: 'estudiante' | 'profesor' = 'estudiante') {
  const f = fixture();
  const login = await context.request.post('/api/rec/auth/login', {
    data: { email: f.users[role].email, password: f.password },
  });
  expect(login.status()).toBe(201);
  const tokens = await login.json();
  const session = await context.request.post('/api/auth/session', {
    data: { token: tokens.access_token, refreshToken: tokens.refresh_token },
  });
  expect(session.ok()).toBe(true);
  const revision = session.headers()[header.toLowerCase()];
  expect(revision).toBeTruthy();
  return revision;
}

async function me(context: BrowserContext) {
  const response = await context.request.get('/api/rec/users/me');
  expect(response.ok()).toBe(true);
  return response.json();
}

test('P0 fence BFF: acepta rotación propia y veta nueva familia incluso del mismo usuario', async ({ context }) => {
  const original = await establish(context);
  expect((await context.request.post('/api/auth/refresh', { headers: { [header]: original } })).status()).toBe(200);
  expect((await context.request.get('/api/rec/users/me', { headers: { [header]: original } })).status()).toBe(200);
  const next = await establish(context);
  expect(next.split('.')[0]).not.toBe(original.split('.')[0]);
  const originalUser = await me(context);
  const stale = await context.request.get('/api/rec/users/me', { headers: { [header]: original } });
  const refresh = await context.request.post('/api/auth/refresh', { headers: { [header]: original } });
  expect(stale.status()).toBe(409);
  expect(await stale.json()).toMatchObject({ code: 'REC_SESSION_CHANGED' });
  expect(refresh.status()).toBe(409);
  expect(await refresh.json()).toMatchObject({ changed: true });
  expect(await me(context)).toMatchObject({ id: originalUser.id, email: originalUser.email });
  expect((await context.request.get('/api/rec/users/me', { headers: { [header]: 'malformed' } })).status()).toBe(409);
});

for (const delay401 of [false, true]) {
  test(`P0 cuenta distinta: ${delay401 ? '401 tardío no reintenta' : 'escritura nueva en UI antigua no cruza'}`, async ({ context, page }) => {
    test.setTimeout(60_000);
    const original = await establish(context);
    await page.goto('/profile');
    const name = page.getByLabel('Nombres', { exact: true });
    await expect(name).toHaveValue(fixture().users.estudiante.nombres, { timeout: 20_000 });
    await name.fill(delay401 ? "Edicion sintetica tardia" : "Edicion sintetica directa");
    let writes = 0;
    let renewals = 0;
    let sentRevision: string | undefined;
    let before: Awaited<ReturnType<typeof me>>;
    page.on('request', request => {
      if (new URL(request.url()).pathname === '/api/auth/refresh') renewals++;
    });
    await page.route('**/api/rec/users/me', async route => {
      if (route.request().method() !== 'PATCH') return route.continue();
      writes++;
      sentRevision = route.request().headers()[header.toLowerCase()];
      if (delay401 && writes === 1) {
        // Renew after a delayed rejection, but the shared browser cookie jar
        // now belongs to a teacher. Never replay the student's mutation there.
        await establish(context, 'profesor');
        before = await me(context);
        return route.fulfill({ status: 401, json: { message: 'Rechazo tardío sintético' } });
      }
      return route.continue();
    });
    if (!delay401) {
      await establish(context, 'profesor');
      before = await me(context);
    }
    await page.getByRole('button', { name: 'Guardar Cambios' }).click();
    await expect.poll(async () => {
      if (await page.getByRole('heading', { name: changedTitle }).isVisible()) return 'changed';
      if (before && (await me(context)).nombres !== before.nombres) return 'crossed into another account';
      return 'pending';
    }, { timeout: 20_000 }).not.toBe('pending');
    expect((await me(context)).nombres).toBe(before!.nombres);
    await expect(page.getByRole('heading', { name: changedTitle })).toBeVisible();
    expect(sentRevision?.split('.')[0]).toBe(original.split('.')[0]);
    expect(writes).toBe(1);
    expect(renewals).toBe(0);
    expect(await me(context)).toMatchObject({ id: before!.id, nombres: before!.nombres, email: before!.email });
  });
}

test('P0 pestañas: login real en otra pestaña oculta el panel anterior sin borrar la nueva sesión', async ({ context, page }) => {
  await establish(context);
  await page.goto('/profile');
  await expect(page.getByLabel('Correo', { exact: true })).toHaveValue(fixture().users.estudiante.email);
  const second = await context.newPage();
  await second.goto('/login?reauth=1');
  await second.locator('#login-email').fill(fixture().users.profesor.email);
  await second.locator('#login-password').fill(fixture().password);
  await second.getByRole('button', { name: 'Ingresar' }).click();
  await expect(second).toHaveURL(/\/docente$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: changedTitle })).toBeVisible();
  await expect(page.getByLabel('Correo', { exact: true })).toHaveCount(0);
  expect(await me(context)).toMatchObject({ email: fixture().users.profesor.email });
});

test('P0 misma familia: renovación y reintento válido; solicitudes normales sin GET de sesión', async ({ context, page }) => {
  const original = await establish(context);
  await page.goto('/profile');
  const name = page.getByLabel('Nombres', { exact: true });
  await expect(name).toHaveValue(fixture().users.estudiante.nombres);
  const save = page.getByRole('button', { name: 'Guardar Cambios' });
  let inspections = 0;
  let renewals = 0;
  let writes = 0;
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname === '/api/auth/session' && !url.searchParams.has('socket')) inspections++;
    if (url.pathname === '/api/auth/refresh') renewals++;
  });
  // A normal write must not inspect or rotate the session per request.
  await name.fill('Nombre sintetico temporal');
  await save.click();
  await expect(page.getByText('Perfil actualizado correctamente.')).toBeVisible();
  expect(inspections).toBe(0);
  expect(renewals).toBe(0);

  await page.route('**/api/rec/users/me', async route => {
    if (route.request().method() !== 'PATCH') return route.continue();
    writes++;
    expect(route.request().headers()[header.toLowerCase()]?.split('.')[0]).toBe(original.split('.')[0]);
    if (writes === 1) return route.fulfill({ status: 401, json: { message: 'Renovación sintética' } });
    return route.continue();
  });
  await name.fill(fixture().users.estudiante.nombres);
  await save.click();
  await expect(page.getByText('Perfil actualizado correctamente.')).toBeVisible();
  expect(writes).toBe(2);
  expect(renewals).toBe(1);
  expect(inspections).toBe(1); // lock-time check only on the rejected request
  expect(await me(context)).toMatchObject({ nombres: fixture().users.estudiante.nombres });
});
