import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

test('Secretaría finds accounts across pages, handles failures and archives an account with accurate wording', async ({ page, context }) => {
  test.setTimeout(150_000);
  const f = loadE2eFixture();
  const login = await context.request.post('/api/rec/auth/login', { data: { email: f.users.secretaria.email, password: f.password } });
  expect(login.status()).toBe(201);
  const pair = await login.json();
  expect((await context.request.post('/api/auth/session', { data: { token: pair.access_token, refreshToken: pair.refresh_token } })).ok()).toBe(true);
  const prefix = 'directorio-ciclo24';
  const queryUsers = (q: string) => context.request.get('/api/rec/users', { params: { q, page: 1, limit: 100 } });
  const rows = Array.from({ length: 22 }, (_, i) => ({
    nombres: 'Directorio', apellidos: `Prueba ${i}`,
    email: `${prefix}-${i}@test.edu`, role: 'ESTUDIANTE',
    ...(i === 0 ? {} : { password: f.password }),
  }));
  try {
    const bulk = await context.request.post('/api/rec/users/bulk', { data: rows });
    expect(bulk.status()).toBe(201);
    expect((await bulk.json()).created).toBe(22);
    const initial = await context.request.get('/api/rec/users?page=1&limit=20');
    expect((await initial.json()).data).not.toEqual(expect.arrayContaining([expect.objectContaining({ email: f.users.estudiante.email })]));
    const matching = await queryUsers(rows[0].email);
    const user = (await matching.json()).data[0];
    expect(user.mustChangePassword).toBe(true);
    await page.goto('/secretaria/usuarios');
    await dismissWelcomeIfPresent(page, 7_000);
    const search = page.getByRole('textbox', { name: 'Buscar' });
    await search.fill(f.users.estudiante.email);
    await expect(page.getByText('1 cuenta encontrada', { exact: false })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(f.users.estudiante.email, { exact: true }).filter({ visible: true })).toBeVisible();
    await search.fill(rows[0].email);
    await expect(page.getByText(rows[0].email, { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Debe cambiar la contraseña', { exact: true }).filter({ visible: true })).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth))).toBe(0);
    }
    let fail = true;
    await page.route('**/api/rec/users?**', route => {
      if (!fail) return route.continue();
      fail = false;
      return route.fulfill({ status: 502, json: { message: 'Fallo de prueba' } });
    });
    await search.fill(rows[1].email);
    await expect(page.getByRole('alert').filter({ hasText: 'Fallo de prueba' })).toBeVisible();
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText(rows[1].email, { exact: true }).filter({ visible: true })).toBeVisible();

    await page.goto(`/secretaria/usuarios/delete/${user.publicId}`);
    await expect(page.getByRole('heading', { name: /Dar de baja a Directorio/ })).toBeVisible();
    await expect(page.getByText(/se conservarán sus registros académicos/i)).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar baja' }).click();
    await expect(page).toHaveURL(/\/secretaria\/estudiantes/);
    expect((await (await queryUsers(rows[0].email)).json()).meta.total).toBe(0);
  } finally {
    // Only the uniquely named synthetic accounts created by this test.
    const res = await queryUsers(prefix);
    if (res.ok()) {
      for (const user of (await res.json()).data) {
        if (String(user.email).startsWith(prefix + '-')) await context.request.delete(`/api/rec/users/${user.publicId}`);
      }
    }
  }
});
