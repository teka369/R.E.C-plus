import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

test('Secretaría confirms deletion, preserves linked academic history and can retry unused configuration', async ({ page, context }) => {
  test.setTimeout(120_000);
  const fixture = loadE2eFixture();
  const logged = await context.request.post('/api/rec/auth/login', { data: { email: fixture.users.secretaria.email, password: fixture.password } });
  expect(logged.status()).toBe(201);
  const pair = await logged.json();
  expect((await context.request.post('/api/auth/session', { data: { token: pair.access_token, refreshToken: pair.refresh_token } })).ok()).toBeTruthy();
  const catalog = await (await context.request.get('/api/rec/academic/groups?limit=100')).json();
  const history = catalog.data.find((group: { nombre: string }) => group.nombre === fixture.group);
  expect(history).toBeTruthy();
  const gradeResponse = await context.request.post('/api/rec/academic/grades', { data: { nombre: 'Catálogo ciclo 38 vacío' } });
  expect(gradeResponse.status()).toBe(201);
  const grade = await gradeResponse.json();
  const groupResponse = await context.request.post('/api/rec/academic/groups', { data: { nombre: 'Sin historial 38', gradeId: grade.id } });
  expect(groupResponse.status()).toBe(201);
  const group = await groupResponse.json();
  const groupPath = '/api/rec/academic/groups/' + group.id;
  const gradePath = '/api/rec/academic/grades/' + grade.id;
  const protectedPath = '/api/rec/academic/groups/' + history.id;
  let deletes = 0;
  page.on('request', request => { if (request.method() === 'DELETE' && request.url().includes('/api/rec/academic/')) deletes++; });
  try {
    await page.goto('/secretaria/academico?tab=resumen');
    await dismissWelcomeIfPresent(page);
    const protectedButton = page.getByRole('button', { name: 'Eliminar grupo ' + fixture.groupOptionLabel, exact: true });
    const gradeButton = page.getByRole('button', { name: 'Eliminar grado ' + grade.nombre, exact: true });
    const groupButton = page.getByRole('button', { name: 'Eliminar grupo ' + grade.nombre + '-' + group.nombre, exact: true });
    const dialog = page.getByRole('dialog');
    await protectedButton.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(protectedButton).toBeFocused();
    expect(deletes).toBe(0);

    await protectedButton.click();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(dialog.getByRole('button', { name: 'Sí, eliminar' })).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
    const protectedResult = page.waitForResponse(response => response.url().endsWith(protectedPath) && response.request().method() === 'DELETE');
    await dialog.getByRole('button', { name: 'Sí, eliminar' }).click();
    expect((await protectedResult).status()).toBe(409);
    await expect(dialog.getByRole('alert')).toContainText('historial académico');
    expect((await context.request.get(protectedPath)).status()).toBe(200);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(protectedButton).toBeVisible();

    await gradeButton.click();
    const linkedGrade = page.waitForResponse(response => response.url().endsWith(gradePath) && response.request().method() === 'DELETE');
    await dialog.getByRole('button', { name: 'Sí, eliminar' }).click();
    expect((await linkedGrade).status()).toBe(409);
    await expect(dialog.getByRole('alert')).toContainText('grupos vinculados');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(gradeButton).toBeVisible();
    await expect(groupButton).toBeVisible();

    let failOnce = true;
    await page.route('**' + groupPath, route => {
      if (route.request().method() !== 'DELETE' || !failOnce) return route.continue();
      failOnce = false;
      return route.fulfill({ status: 502, json: { message: 'Fallo de red sintético' } });
    });
    await groupButton.click();
    await dialog.getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Fallo de red sintético');
    expect((await context.request.get(groupPath)).status()).toBe(200);
    await dialog.getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(groupButton).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Se eliminó el grupo' })).toBeVisible();
    expect((await context.request.get(groupPath)).status()).toBe(404);
    await gradeButton.click();
    await dialog.getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(gradeButton).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Se eliminó el grado' })).toBeVisible();
    expect((await context.request.get(gradePath)).status()).toBe(404);
    expect((await context.request.get(protectedPath)).status()).toBe(200);
    expect(deletes).toBe(5);
  } finally {
    // Only the two synthetic unused records created above; never touch the
    // protected fixture. Preserve failures; do not bypass the API.
    if ((await context.request.get(groupPath)).status() === 200) expect((await context.request.delete(groupPath)).status()).toBe(200);
    if ((await context.request.get(gradePath)).status() === 200) expect((await context.request.delete(gradePath)).status()).toBe(200);
  }
});
