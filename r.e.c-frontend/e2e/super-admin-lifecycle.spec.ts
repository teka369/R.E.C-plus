import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

test('P0 superadmin: baja sin pérdida, confirmación del API y recuperación en móvil', async ({ page }) => {
  test.setTimeout(90_000);
  const fixture = loadE2eFixture();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/acceso-secretaria');
  await page.locator('#secretaria-email').fill(fixture.users.superAdmin.email);
  await page.locator('#secretaria-password').fill(fixture.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/super-admin$/);
  const search = page.getByRole('textbox', { name: 'Buscar colegio' });
  await search.fill(fixture.rollover.institution);
  await expect(page.getByText('Datos protegidos · usa Suspender').filter({visible: true})).toBeVisible();
  await expect(page.getByRole('button', { name: `Eliminar registro vacío de ${fixture.rollover.institution}` })).toHaveCount(0);

  const create = async (label: string) => {
    const nombre = 'Ciclo39 ' + label;
    const created = await page.request.post('/api/rec/institutions', {data: { nombre, slug: 'c39-' + label + '-' + Date.now() }});
    expect(created.status()).toBe(201);
    return await created.json() as { publicId: string; nombre: string };
  };
  const empty = await create('vacio');
  const stale = await create('con-periodo');
  await page.getByRole('button', {name: 'Actualizar lista'}).click();
  await search.fill(empty.nombre);
  const trigger = page.getByRole('button', {name: `Eliminar registro vacío de ${empty.nombre}`});
  await trigger.click();
  const dialog = page.getByRole('dialog', {name: '¿Eliminar el registro vacío?'});
  const confirm = dialog.getByRole('button', {name: 'Eliminar registro vacío'});
  const field = dialog.getByLabel('Escribe el nombre exacto del colegio para confirmar');
  await expect(dialog).toBeVisible();
  await expect(confirm).toBeDisabled();
  await field.fill('No coincide');
  await expect(confirm).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({width, height: 844});
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate(el => el.scrollWidth - el.clientWidth), {message: `Diálogo sin desbordamiento a ${width}px`}).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({width: 390, height: 844});
  const path = `**/api/rec/institutions/${empty.publicId}`;
  let calls = 0;
  await page.route(path, async route => {
    if (route.request().method() !== 'DELETE') return route.continue();
    calls++;
    expect(route.request().postDataJSON()).toEqual({confirmationName: empty.nombre});
    if (calls === 1) return route.fulfill({status: 502, contentType: 'application/json', body: JSON.stringify({message: 'Fallo sintético de red'})});
    return route.continue();
  });
  await field.fill(empty.nombre);
  await confirm.click();
  await expect(dialog.getByRole('alert')).toContainText('Fallo sintético de red');
  await expect(field).toHaveValue(empty.nombre);
  const response = page.waitForResponse(r => r.url().endsWith('/institutions/' + empty.publicId) && r.request().method() === 'DELETE');
  await confirm.click();
  expect((await response).status()).toBe(200);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({hasText: 'Registro vacío'})).toBeVisible();
  await expect(trigger).toHaveCount(0);
  await expect(page.getByRole('heading', {name: 'Instituciones', exact: true})).toBeFocused();
  expect(calls).toBe(2);

  // The eligibility rendered earlier is only advisory. A newly added
  // period changes DB state while the dialog is open.
  await search.fill(stale.nombre);
  await page.getByRole('button', {name: `Eliminar registro vacío de ${stale.nombre}`}).click();
  const period = await page.request.post(`/api/rec/institutions/${stale.publicId}/periods`, {data: {nombre:'Ciclo39 período',codigo:'C39',fechaInicio:'2027-01-01',fechaFin:'2027-06-30'}});
  expect(period.status()).toBe(201);
  await field.fill(stale.nombre);
  const conflict = page.waitForResponse(r => r.url().endsWith('/institutions/' + stale.publicId) && r.request().method() === 'DELETE');
  await confirm.click();
  expect((await conflict).status()).toBe(409);
  await expect(dialog.getByRole('alert')).toContainText('Suspéndela');
  await dialog.getByRole('button', {name: 'Cancelar'}).click();
  await page.getByRole('button', {name: 'Actualizar lista'}).click();
  await expect(page.getByText('Datos protegidos · usa Suspender').filter({visible: true})).toBeVisible();
  await expect(page.getByRole('button', {name: `Eliminar registro vacío de ${stale.nombre}`})).toHaveCount(0);
  page.once('dialog', d => { expect(d.message()).toContain('No se perderán datos'); return d.accept(); });
  await page.getByRole('button', {name: `Suspender ${stale.nombre}`}).click();
  await expect(page.getByRole('button', {name: `Reactivar ${stale.nombre}`})).toBeVisible();
  expect((await page.request.get(`/api/rec/institutions/${stale.publicId}/periods`)).status()).toBe(200);
  page.once('dialog', d => d.accept());
  await page.getByRole('button', {name: `Reactivar ${stale.nombre}`}).click();
  await expect(page.getByRole('button', {name: `Suspender ${stale.nombre}`})).toBeVisible();
  const periods = await page.request.get(`/api/rec/institutions/${stale.publicId}/periods`);
  expect(await periods.json()).toEqual(expect.arrayContaining([expect.objectContaining({nombre: 'Ciclo39 período'})]));
});
