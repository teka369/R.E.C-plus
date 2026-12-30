import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { collectCatalogPages, type CatalogPage } from '../lib/catalog-pagination';

test('secretaría muestra y permite elegir registros de la segunda página del catálogo', async ({ page }) => {
  test.setTimeout(60_000);
  const fixture = loadE2eFixture();
  await page.goto('/acceso-secretaria');
  await page.locator('#secretaria-email').fill(fixture.catalog.email);
  await page.locator('#secretaria-password').fill(fixture.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL(/\/secretaria(?:\/|$)/, { timeout: 30_000 });
  const pages = { groups: [] as number[], subjects: [] as number[] };
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (response.status() !== 200 || !response.request().frame().url().includes('/secretaria/academico')) return;
    for (const catalog of ['groups', 'subjects'] as const) {
      if (url.pathname === `/api/rec/academic/${catalog}`) {
        pages[catalog].push(Number(url.searchParams.get('page')));
      }
    }
  });
  await page.goto('/secretaria/academico?tab=asignaciones');
  await expect(page.getByRole('heading', { name: 'Grupos y estructura' })).toBeVisible();
  await expect(page.getByText(`1 grado · ${fixture.catalog.total} grupos · ${fixture.catalog.total} materias.`, { exact: false })).toBeVisible({ timeout: 20_000 });

  const form = page.locator('#sec-asignacion');
  const group = form.getByLabel('Grupo', { exact: true });
  const subject = form.getByLabel('Materia', { exact: true });
  await expect(group.locator('option')).toHaveCount(fixture.catalog.total + 1);
  await expect(subject.locator('option')).toHaveCount(fixture.catalog.total + 1);
  for (const responses of Object.values(pages)) {
    expect(responses).toEqual([1, 2]);
  }
  await group.selectOption({ label: `${fixture.catalog.grade}-${fixture.catalog.group}` });
  await subject.selectOption({ label: fixture.catalog.subject });
  await expect(form.getByRole('button', { name: 'Asignar' })).toBeEnabled();
  await expect(group.locator('option', { hasText: 'E2E Grupo A' })).toHaveCount(0);
  await expect(subject.locator('option', { hasText: 'E2E Matematicas' })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(form.getByRole('button', { name: 'Asignar' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('no presenta catálogos parciales si una página falla y permite reintentar', async ({ page }) => {
  test.setTimeout(60_000);
  const fixture = loadE2eFixture();
  await page.goto('/acceso-secretaria');
  await page.locator('#secretaria-email').fill(fixture.catalog.email);
  await page.locator('#secretaria-password').fill(fixture.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL(/\/secretaria(?:\/|$)/, { timeout: 30_000 });

  let rejected = false;
  await page.route('**/api/rec/academic/groups?*', async (route) => {
    const url = new URL(route.request().url());
    if (route.request().frame().url().includes('/secretaria/academico') && url.searchParams.get('page') === '2' && !rejected) {
      rejected = true;
      await route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"E2E temporal"}' });
      return;
    }
    await route.continue();
  });
  await page.goto('/secretaria/academico?tab=asignaciones');
  await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar la estructura completa' })).toBeVisible();
  expect(rejected).toBe(true);
  await expect(page.locator('#sec-asignacion')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText(`1 grado · ${fixture.catalog.total} grupos · ${fixture.catalog.total} materias.`, { exact: false })).toBeVisible();
  await expect(page.locator('#sec-asignacion').getByLabel('Grupo', { exact: true }).locator('option')).toHaveCount(fixture.catalog.total + 1);
});

function fakePage(total: number, page: number, limit: number): CatalogPage<{ id: number }> {
  return {
    data: Array.from({ length: Math.min(limit, Math.max(0, total - (page - 1) * limit)) }, (_, i) => ({ id: (page - 1) * limit + i + 1 })),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

test.describe('Recolector compartido de páginas', () => {
  for (const [total, requests] of [[0, 1], [20, 1], [21, 1], [100, 1], [105, 2]] as const) {
    test(`recupera ${total} filas con ${requests} peticiones`, async () => {
      const calls: number[] = [];
      const result = await collectCatalogPages(async (page, limit) => {
        calls.push(page);
        expect(limit).toBe(100);
        return fakePage(total, page, limit);
      });
      expect(result.map(row => row.id)).toEqual(Array.from({ length: total }, (_, i) => i + 1));
      expect(calls).toEqual(Array.from({ length: requests }, (_, i) => i + 1));
    });
  }

  test('rechaza una página duplicada o un total que cambia', async () => {
    await expect(collectCatalogPages(async (page, limit) => {
      const result = fakePage(105, page, limit);
      if (page === 2) result.data[0].id = 100;
      return result;
    })).rejects.toThrow('El catálogo cambió');
    await expect(collectCatalogPages(async (page, limit) => fakePage(page === 1 ? 105 : 106, page, limit))).rejects.toThrow('El catálogo cambió');
  });

  test('no devuelve resultados parciales cuando la próxima página falla', async () => {
    await expect(collectCatalogPages(async (page, limit) => {
      if (page === 2) throw new Error('Red caída');
      return fakePage(105, page, limit);
    })).rejects.toThrow('Red caída');
  });

  test('interrumpe el recorrido al cancelar', async () => {
    const controller = new AbortController();
    const calls: number[] = [];
    await expect(collectCatalogPages(async (page, limit) => {
      calls.push(page);
      controller.abort();
      return fakePage(105, page, limit);
    }, controller.signal)).rejects.toThrow();
    expect(calls).toEqual([1]);
  });
});
