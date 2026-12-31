import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

test.use({ timezoneId: 'Asia/Tokyo' });

async function login(context: BrowserContext, role: 'secretaria' | 'profesor' | 'estudiante') {
  const fixture = loadE2eFixture();
  const response = await context.request.post('/api/rec/auth/login', { data: { email: fixture.users[role].email, password: fixture.password } });
  expect(response.status()).toBe(201);
  const pair = await response.json();
  expect((await context.request.post('/api/auth/session', { data: { token: pair.access_token, refreshToken: pair.refresh_token } })).ok()).toBe(true);
  return Number((await (await context.request.get('/api/rec/users/me')).json()).id);
}

test('P0 teacher schedule supports director-only groups, stale requests, retries, mobile weekend blocks and honest deletion', async ({ page, context, browser }) => {
  test.setTimeout(150_000);
  const staff = await browser.newContext();
  const teacherId = await login(context, 'profesor');
  await login(staff, 'secretaria');
  const assignments = await (await context.request.get(`/api/rec/academic/teachers/${teacherId}/assignments`)).json();
  const first = assignments[0].group;
  const response = await staff.request.post('/api/rec/academic/groups', { data: { nombre: 'C36 Director sin clase', gradeId: first.grade.id } });
  expect(response.status()).toBe(201);
  const secondId = (await response.json()).id;
  const directed = await staff.request.put(`/api/rec/academic/groups/${secondId}/director`, { data: { directorId: teacherId } });
  expect(directed.ok()).toBe(true);
  const entry = await context.request.post(`/api/rec/schedule/groups/${secondId}/entries`, { data: { title: 'Bloque sábado C36', dayOfWeek: 6, startMinutes: 300, endMinutes: 360 } });
  expect(entry.status()).toBe(201);
  const entryId = (await entry.json()).id;
  const held: { release?: () => void } = {};
  let blockNext = false;
  let failNext = false;
  let failDelete = true;
  let eventId: number | null = null;
  const requests: string[] = [];
  await page.route(`**/api/rec/schedule/groups/${secondId}/overview`, async (route) => {
    if (blockNext) {
      blockNext = false;
      const response = await route.fetch();
      await new Promise<void>((resolve) => { held.release = resolve; });
      await route.fulfill({ response }).catch(() => {});
    } else if (failNext) {
      failNext = false;
      await route.fulfill({ status: 502, body: '{"message":"synthetic outage"}', contentType: 'application/json' });
    } else await route.continue();
  });
  await page.route(`**/api/rec/schedule/entries/${entryId}`, async (route) => {
    if (route.request().method() === 'DELETE' && failDelete) {
      failDelete = false;
      await route.fulfill({ status: 502, body: '{"message":"No se pudo eliminar (prueba)"}', contentType: 'application/json' });
    } else await route.continue();
  });
  page.on('request', (request) => { if (request.method() === 'GET') requests.push(new URL(request.url()).pathname); });
  try {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto('/docente/horarios');
    await dismissWelcomeIfPresent(page);
    const original = page.getByRole('button', { name: new RegExp(first.nombre) });
    const director = page.getByRole('button', { name: /C36 Director sin clase/ });
    await expect(director).toBeVisible();
    await expect(page.locator('#tour-hor-stats')).toBeVisible();
    blockNext = true;
    await director.click();
    await expect(page.getByText('Cargando horario del grupo…')).toBeVisible();
    await expect.poll(() => Boolean(held.release)).toBe(true);
    await original.click();
    await expect(page.locator('#tour-hor-stats')).toBeVisible();
    held.release?.();
    await expect(page.getByText('Bloque sábado C36')).toHaveCount(0);
    failNext = true;
    await director.click();
    await expect(page.getByText('No se pudo cargar el horario de este grupo.')).toBeVisible();
    await expect(page.locator('#tour-hor-stats')).toHaveCount(0);
    await page.getByRole('button', { name: 'Reintentar horario' }).click();
    await expect(page.getByText('Bloque sábado C36').first()).toBeVisible();
    await expect(page.getByText('Sábado', { exact: true })).toBeVisible();
    await expect(page.getByText('Puedes editar este horario')).toBeVisible();
    const mobileRow = page.getByText('Bloque sábado C36', { exact: true }).filter({ visible: true }).locator('../..');
    await mobileRow.getByRole('button', { name: 'Eliminar' }).click();
    await page.getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect(page.getByText('No se pudo eliminar (prueba)')).toBeVisible();
    await expect(page.getByText('Entrada eliminada', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect(page.getByText('Entrada eliminada', { exact: true })).toBeVisible();
    await expect(page.getByText('Bloque sábado C36')).toHaveCount(0);
    // The browser runs in Tokyo; schedule inputs still represent Colombia.
    await page.getByRole('button', { name: 'Evento', exact: true }).click();
    await page.getByLabel('Título', { exact: true }).fill('C36 Evento Colombia');
    await page.getByLabel('Inicio', { exact: true }).fill('2027-01-10T08:00');
    await page.getByLabel('Fin', { exact: true }).fill('2027-01-10T09:00');
    const eventResponse = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === `/api/rec/schedule/groups/${secondId}/events`);
    await page.getByRole('button', { name: 'Crear evento' }).click();
    const savedEvent = await eventResponse;
    expect(savedEvent.status()).toBe(201);
    const event = await savedEvent.json();
    eventId = event.id;
    expect(event.startAt).toBe('2027-01-10T13:00:00.000Z');
    expect(event.endAt).toBe('2027-01-10T14:00:00.000Z');
    await expect(page.getByText('Evento creado', { exact: true })).toBeVisible();
    expect(requests.filter((p) => /\/schedule\/groups\/\d+\/(entries|events|notes)$/.test(p))).toHaveLength(0);
    expect(requests.filter((p) => p === '/api/rec/academic/groups')).toHaveLength(0);
    expect(requests.filter((p) => p === '/api/rec/schedule/my-groups').length).toBeGreaterThanOrEqual(1);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    }
  } finally {
    held.release?.();
    await context.request.delete(`/api/rec/schedule/entries/${entryId}`);
    if (eventId) await context.request.delete(`/api/rec/schedule/events/${eventId}`);
    await staff.request.delete(`/api/rec/academic/groups/${secondId}`);
    await staff.close();
  }
});

test('P1 syllabus group selection preserves only valid pairs and student subject links do not refetch on URL changes', async ({ page, context, browser }) => {
  test.setTimeout(150_000);
  const staff = await browser.newContext(), student = await browser.newContext();
  const teacherId = await login(context, 'profesor');
  await login(staff, 'secretaria');
  const studentId = await login(student, 'estudiante');
  const fixture = loadE2eFixture();
  const assignments = await (await context.request.get(`/api/rec/academic/teachers/${teacherId}/assignments`)).json();
  const subject = assignments[0].subject;
  const first = assignments[0].group;
  const groupResponse = await staff.request.post('/api/rec/academic/groups', { data: { nombre: 'C36 Segundo temario', gradeId: first.grade.id } });
  expect(groupResponse.status()).toBe(201);
  const group = (await groupResponse.json()).id;
  const subjects = (await (await staff.request.get('/api/rec/academic/subjects', { params: { limit: 100 } })).json()).data;
  const spare = subjects.find((s: { nombre: string }) => s.nombre === fixture.spareSubject);
  expect(spare).toBeTruthy();
  const curriculum = await staff.request.post('/api/rec/academic/group-subjects', { data: { groupId: group, subjectId: spare.id } });
  expect(curriculum.status()).toBe(201);
  const link = (await curriculum.json()).id;
  const assigned = await staff.request.post('/api/rec/academic/teachers/assign', { data: { teacherId, groupId: group, subjectId: spare.id } });
  expect(assigned.status()).toBe(201);
  const assignment = (await assigned.json()).id;
  let syllabusId: number | null = null;
  try {
    await page.goto('/docente/temarios');
    await dismissWelcomeIfPresent(page);
    await page.getByRole('button', { name: 'Crear temario', exact: true }).click();
    await expect(page.getByLabel('Grupo', { exact: true })).toHaveValue(String(first.id));
    await expect(page.getByLabel('Materia', { exact: true })).toHaveValue(String(subject.id));
    await page.getByLabel('Grupo', { exact: true }).selectOption(String(group));
    await expect(page.getByLabel('Materia', { exact: true })).toHaveValue(String(spare.id));
    await page.getByLabel('Materia', { exact: true }).selectOption('0');
    await page.getByLabel('Título', { exact: true }).fill('C36 Temario creado');
    const submit = page.locator('#tour-tem-modal-crear-actions').getByRole('button', { name: /Crear|Guardar/ }).last();
    await expect(submit).toBeDisabled();
    await page.getByLabel('Materia', { exact: true }).selectOption(String(spare.id));
    const created = page.waitForResponse((res) => new URL(res.url()).pathname === '/api/rec/materials/syllabi' && res.request().method() === 'POST');
    await submit.click();
    const result = await created;
    expect(result.status()).toBe(201);
    syllabusId = (await result.json()).id;
    await expect(page.getByText('C36 Temario creado', { exact: true })).toBeVisible();
    const studentPage = await student.newPage();
    let failOnce = true;
    let calls = 0;
    let routeNavigations = 0;
    studentPage.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname === '/estudiante/temarios' && (url.searchParams.has('_rsc') || request.headers().rsc === '1')) routeNavigations++;
    });
    await studentPage.route('**/api/rec/materials/syllabi', async (route) => {
      calls++;
      if (failOnce) {
        failOnce = false;
        await route.fulfill({ status: 502, body: '{"message":"synthetic"}', contentType: 'application/json' });
      } else await route.continue();
    });
    const studentSubjects = await (await student.request.get(`/api/rec/academic/students/${studentId}/subjects`)).json();
    const actualSubject = studentSubjects.find((s: { subject: { id: number } }) => s.subject.id === subject.id);
    expect(actualSubject).toBeTruthy();
    await studentPage.goto(`/estudiante/temarios?materia=${subject.id}`);
    await dismissWelcomeIfPresent(studentPage);
    await expect(studentPage.getByText('No se pudieron cargar tus temarios.')).toBeVisible();
    await studentPage.getByRole('button', { name: 'Reintentar temarios' }).click();
    await studentPage.getByRole('button', { name: 'Mostrar filtros' }).click();
    await expect(studentPage.getByRole('combobox', { name: 'Materia', exact: true })).toHaveValue(String(subject.id));
    const before = calls;
    const beforeNavigation = routeNavigations;
    await studentPage.getByRole('combobox', { name: 'Materia', exact: true }).selectOption('0');
    await expect(studentPage).not.toHaveURL(/materia=/);
    await expect(studentPage.getByRole('combobox', { name: 'Materia', exact: true })).toHaveValue('0');
    await studentPage.getByRole('combobox', { name: 'Materia', exact: true }).selectOption(String(subject.id));
    await expect(studentPage).toHaveURL(new RegExp(`materia=${subject.id}`));
    expect(calls).toBe(before);
    expect(routeNavigations).toBe(beforeNavigation);
  } finally {
    if (syllabusId) await context.request.delete(`/api/rec/materials/syllabi/${syllabusId}`);
    await staff.request.delete(`/api/rec/academic/teachers/assignments/${assignment}`);
    await staff.request.delete(`/api/rec/academic/group-subjects/${link}`);
    await staff.request.delete(`/api/rec/academic/groups/${group}`);
    await staff.close(); await student.close();
  }
});
