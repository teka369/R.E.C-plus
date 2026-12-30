import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function login(context: BrowserContext, role: 'secretaria' | 'profesor' | 'estudiante') {
  const f = loadE2eFixture();
  const result = await context.request.post('/api/rec/auth/login', { data: { email: f.users[role].email, password: f.password } });
  expect(result.status()).toBe(201);
  const pair = await result.json();
  expect((await context.request.post('/api/auth/session', { data: { token: pair.access_token, refreshToken: pair.refresh_token } })).ok()).toBe(true);
  return (await (await context.request.get('/api/rec/users/me')).json()).id as number;
}

test('Secretaría can review historical results after closure, with bounded pages and retry; student writes fail closed', async ({ browser, page, context }) => {
  test.setTimeout(120_000);
  const f = loadE2eFixture();
  await login(context, 'secretaria');
  const teacher = await browser.newContext();
  const student = await browser.newContext();
  const ids: number[] = [];
  const date = (offset: number) => new Date(Date.now() + offset).toISOString();
  const config = (startAt: string, endAt: string) => context.request.post('/api/rec/recovery/config', { data: { startAt, endAt } });
  try {
    const teacherId = await login(teacher, 'profesor');
    const studentId = await login(student, 'estudiante');
    const assignments = await (await teacher.request.get(`/api/rec/academic/teachers/${teacherId}/assignments`)).json();
    const a = assignments.find((row: { group: { nombre: string }; subject: { nombre: string } }) => row.group.nombre === f.group && row.subject.nombre === f.subject);
    expect(a).toBeTruthy();
    // Ongoing individual support is separate from formal recovery.
    expect((await config(date(86_400_000), date(172_800_000))).status()).toBe(201);
    const support = await teacher.request.post('/api/rec/communication/feedback', { data: {
      studentId, groupId: a.group.id, subjectId: a.subject.id,
      title: 'Seguimiento previo a la ventana', content: 'Practicar ejercicios guiados antes de la evaluación.',
      tipo: 'SEGUIMIENTO', estado: 'PENDIENTE',
    } });
    expect(support.status()).toBe(201);
    const feedback = await student.request.get(`/api/rec/communication/feedback/student/${studentId}`);
    expect(feedback.ok()).toBe(true);
    expect((await feedback.json()).data).toEqual(expect.arrayContaining([expect.objectContaining({ title: 'Seguimiento previo a la ventana', tipo: 'SEGUIMIENTO' })]));
    expect((await teacher.request.delete(`/api/rec/communication/feedback/${(await support.json()).id}`)).ok()).toBe(true);
    expect((await config(date(-86_400_000), date(86_400_000))).status()).toBe(201);
    for (let i = 0; i < 13; i++) {
      const created = await student.request.post('/api/rec/recovery/requests', { data: { subjectId: a.subject.id, type: 'RECOVERY', reason: `Solicitud sintética de prueba ${i}` } });
      expect(created.status()).toBe(201);
      ids.push((await created.json()).id);
    }
    expect((await teacher.request.patch(`/api/rec/recovery/requests/${ids[0]}/status`, { data: { status: 'COMPLETED', finalScore: 2, teacherComment: 'Resultado histórico de prueba' } })).ok()).toBe(true);
    expect((await config(date(-172_800_000), date(-86_400_000))).status()).toBe(201);

    await page.goto('/secretaria/recuperaciones');
    await dismissWelcomeIfPresent(page, 7_000);
    const history = page.getByRole('region', { name: 'Historial y resultados' });
    await expect(history).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Periodo finalizado', { exact: true })).toBeVisible();
    await history.getByLabel('Grupo', { exact: true }).selectOption(String(a.group.id));
    await expect(history.getByText('13 solicitudes · página 1 de 2')).toBeVisible();
    await expect(history.locator('li')).toHaveCount(12);
    await history.getByRole('button', { name: 'Siguiente' }).click();
    await expect(history.getByText('13 solicitudes · página 2 de 2')).toBeVisible();
    await expect(history.getByText('Resultado histórico de prueba')).toBeVisible();
    await expect(history.getByText('Nota final: 2')).toBeVisible();
    await expect(history.getByText('Completada', { exact: true })).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth))).toBe(0);
    }
    let fail = true;
    await page.route('**/api/rec/recovery/groups/*/requests?**', route => {
      if (!fail) return route.continue();
      fail = false;
      return route.fulfill({ status: 502, json: { message: 'Fallo sintético' } });
    });
    await history.getByRole('button', { name: 'Anterior' }).click();
    await expect(history.getByRole('alert')).toBeVisible();
    await expect(history.locator('li')).toHaveCount(0);
    await history.getByRole('button', { name: 'Reintentar historial' }).click();
    await expect(history.getByText('13 solicitudes · página 1 de 2')).toBeVisible();

    const studentPage = await student.newPage();
    await studentPage.route('**/api/rec/recovery/config', route => route.fulfill({ status: 502, json: { message: 'Fallo sintético' } }));
    await studentPage.goto('/estudiante/recuperaciones');
    await dismissWelcomeIfPresent(studentPage, 7_000);
    await expect(studentPage.getByText('No se pudo verificar el periodo.', { exact: false })).toBeVisible();
    await expect(studentPage.getByRole('button', { name: 'Nueva solicitud' })).toBeDisabled();
    await studentPage.unroute('**/api/rec/recovery/config');
    await studentPage.getByRole('button', { name: 'Reintentar periodo' }).click();
    await expect(studentPage.getByText('El periodo de recuperación está inactivo.', { exact: false })).toBeVisible();
    await expect(studentPage.getByRole('button', { name: 'Nueva solicitud' })).toBeDisabled();
    await expect(studentPage.getByRole('link', { name: 'Consultar mis observaciones' })).toHaveAttribute('href', '/estudiante/feedback');
  } finally {
    for (const id of ids) await context.request.delete(`/api/rec/recovery/requests/${id}`);
    await teacher.close();
    await student.close();
  }
});
