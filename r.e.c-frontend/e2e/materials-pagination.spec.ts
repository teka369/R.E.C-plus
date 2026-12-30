import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function login(context: BrowserContext, role: 'profesor' | 'estudiante') {
  const fixture = loadE2eFixture();
  const result = await context.request.post('/api/rec/auth/login', {
    data: { email: fixture.users[role].email, password: fixture.password },
  });
  expect(result.status()).toBe(201);
  const pair = await result.json();
  expect((await context.request.post('/api/auth/session', {
    data: { token: pair.access_token, refreshToken: pair.refresh_token },
  })).ok()).toBe(true);
  const profile = await context.request.get('/api/rec/users/me');
  expect(profile.ok()).toBe(true);
  return (await profile.json()).id as number;
}

const prefix = 'Material sintético ciclo22';
const title = (i: number) => `${prefix} ${String(i).padStart(2, '0')}`;

async function assertResponsive(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await expect.poll(async () => page.evaluate(() => ({
    overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    width: window.innerWidth,
  })), { message: `Ancho ${width}px sin desbordamiento después de transición` }).toEqual({ overflow: 0, width });
}

test('P0/P1 materiales: ambos roles encuentran registros antiguos, navegan páginas reales y recuperan fallos', async ({ page, context, browser }) => {
  test.setTimeout(120_000);
  const f = loadE2eFixture();
  const teacherId = await login(context, 'profesor');
  const assignmentsResponse = await context.request.get(`/api/rec/academic/teachers/${teacherId}/assignments`);
  expect(assignmentsResponse.ok()).toBe(true);
  const assignments = await assignmentsResponse.json();
  const assignment = assignments.find((a: { group: { nombre: string }; subject: { nombre: string } }) =>
    a.group.nombre === f.group && a.subject.nombre === f.subject);
  expect(assignment).toBeTruthy();
  const ids: number[] = [];
  const student = await browser.newContext();
  try {
    // Synthetic resources only; sequential requests avoid notification spikes.
    for (let i = 0; i < 25; i++) {
      const res = await context.request.post('/api/rec/materials/study', {
        data: {
          groupId: assignment.group.id, subjectId: assignment.subject.id,
          title: title(i), description: 'Recurso de práctica', type: 'LINK',
          resourceUrl: 'https://example.com/material-sintetico', visibility: 'GROUP',
        },
      });
      expect(res.status()).toBe(201);
      ids.push((await res.json()).id);
    }

    const pages: number[] = [];
    let wholeCatalog = 0;
    page.on('request', req => {
      const u = new URL(req.url());
      if (u.pathname === '/api/rec/materials/study') pages.push(Number(u.searchParams.get('page')));
      if (['/api/rec/academic/groups','/api/rec/academic/grades','/api/rec/academic/subjects'].includes(u.pathname)) wholeCatalog++;
    });
    await page.goto(`/docente/materiales?q=${encodeURIComponent(prefix)}&page=2`);
    await dismissWelcomeIfPresent(page, 7_000);
    await expect(page.getByText('25 materiales encontrados · página 2 de 3')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(title(12), { exact: true })).toBeVisible();
    await expect(page.getByText(title(24), { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByText(title(0), { exact: true })).toBeVisible();
    expect(pages).toEqual([2, 3]);
    expect(wholeCatalog).toBe(0);
    for (const width of [320,390,768,1024,1440]) await assertResponsive(page, width);

    await page.getByRole('textbox', { name: 'Buscar' }).fill(title(0));
    await expect(page.getByText('1 material encontrado · página 1 de 1')).toBeVisible();
    await expect(page.getByText(title(0), { exact: true })).toBeVisible();

    // Error must not be represented as zero materials; retry retains search.
    let fail = true;
    await page.route('**/api/rec/materials/study?**', route => {
      if (!fail) return route.continue();
      fail = false;
      return route.fulfill({ status: 502, json: { message: 'Fallo sintético de red' } });
    });
    await page.getByRole('textbox', { name: 'Buscar' }).fill(title(1));
    await expect(page.getByRole('alert').filter({ hasText: 'Fallo sintético de red' })).toBeVisible();
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect(page.getByText(title(1), { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Buscar' })).toHaveValue(title(1));

    await login(student, 'estudiante');
    const studentPage = await student.newPage();
    const studentRequests: number[] = [];
    let studentCatalogRequests = 0;
    studentPage.on('request', req => {
      const u = new URL(req.url());
      if (u.pathname === '/api/rec/materials/study') studentRequests.push(Number(u.searchParams.get('page')));
      if (['/api/rec/academic/groups','/api/rec/academic/grades','/api/rec/academic/subjects'].includes(u.pathname)) studentCatalogRequests++;
    });
    await studentPage.goto(`/estudiante/materiales?q=${encodeURIComponent(prefix)}&page=3`);
    await dismissWelcomeIfPresent(studentPage, 7_000);
    await expect(studentPage.getByText(title(0), { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(studentPage.getByText(title(0), { exact: true })).toHaveCount(1); // no duplicate DOM
    expect(studentRequests).toEqual([3]);
    expect(studentCatalogRequests).toBe(0);
    for (const width of [320,390,768,1024,1440]) await assertResponsive(studentPage, width);
    await studentPage.getByRole('button', { name: 'Tarjetas' }).click();
    await expect(studentPage.locator('img[src="https://example.com/material-sintetico"]')).toHaveCount(0);
    await studentPage.getByRole('textbox', { name: 'Buscar' }).fill('sin coincidencia ciclo22');
    await expect(studentPage.getByText('No hay materiales que coincidan con tu búsqueda y filtros.')).toBeVisible();
    await expect(studentPage.getByRole('textbox', { name: 'Buscar' })).toHaveValue('sin coincidencia ciclo22');
  } finally {
    await student.close();
    for (const id of ids) await context.request.delete(`/api/rec/materials/study/${id}`);
  }
});
