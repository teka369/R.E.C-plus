import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function login(context: BrowserContext, role: 'profesor' | 'estudiante') {
  const f = loadE2eFixture();
  const res = await context.request.post('/api/rec/auth/login', {
    data: { email: f.users[role].email, password: f.password },
  });
  expect(res.status()).toBe(201);
  const pair = await res.json();
  expect((await context.request.post('/api/auth/session', {
    data: { token: pair.access_token, refreshToken: pair.refresh_token },
  })).ok()).toBe(true);
}

function ranking(groupId: number, groupName: string, score: number, hasStats = true) {
  return { groupId, groupName, score, hasStats, promedioGeneral: hasStats ? 4 : null, aprobacion: hasStats ? 80 : null, asistenciaPromedio: 90 };
}

function evidence(progressAverage: number | null, progressRecordCount: number, academicRecordCount: number) {
  return {
    progressSource: 'SUBJECT_PROGRESS',
    progressAverage,
    highestSubjectProgressAverage: progressAverage,
    progressRecordCount,
    academicRecordCount,
    attendanceRate: null,
  };
}

function scoreComponent(raw: number, normalized: number, weight: number) {
  return { raw, normalized, weight, contribution: normalized * weight };
}

function scoreBreakdown(progress: number) {
  return {
    promedio: scoreComponent(4.56, 91.2, 0.45),
    asistencia: scoreComponent(progress, progress, 0.25),
    aprobacion: scoreComponent(0, 0, 0.25),
    recuperacionAusencias: scoreComponent(50, 50, 0.05),
    total: 43.5,
  };
}

test('ligas docente: descarta respuestas antiguas, reintenta sin datos ajenos y reconoce grupos sin ranking', async ({ page, context }) => {
  await login(context, 'profesor');
  await page.route('**/api/rec/academic/teachers/*/assignments', route => route.fulfill({
    json: [
      { id: 1, group: { id: 9001, nombre: 'Grupo lento', grade: { id: 801, nombre: 'Ocho' } }, subject: { id: 1, nombre: 'Materia' } },
      { id: 2, group: { id: 9002, nombre: 'Grupo actual', grade: { id: 802, nombre: 'Nueve' } }, subject: { id: 1, nombre: 'Materia' } },
      { id: 3, group: { id: 9003, nombre: 'Sin grado' }, subject: { id: 1, nombre: 'Materia' } },
    ],
  }));
  let started = 0;
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  let settled = 0;
  let fail = false;
  await page.route('**/api/rec/performance/groups/*', async route => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-1));
    if (id === 9001) {
      started++;
      await gate;
      await route.fulfill({ json: { groupId: id, promedioGeneral: 1.23 } }).catch(() => {});
      settled++;
      return;
    }
    await route.fulfill({ json: { groupId: id, promedioGeneral: 4.56, variacionPromedio: 1, variacionAprobacion: 50, reduccionAusencias: 50, asistenciaPromedio: 90, metricEvidence: evidence(0, 1, 2), scoreBreakdown: scoreBreakdown(0) } });
  });
  await page.route('**/api/rec/performance/grades/*/ranking', async route => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-2));
    if (id === 801) {
      started++;
      await gate;
      await route.fulfill({ json: [ranking(9001, 'Grupo lento', 30)] }).catch(() => {});
      settled++;
      return;
    }
    if (fail) {
      fail = false;
      await route.fulfill({ status: 502, json: { message: 'Fallo sintético de clasificación' } });
      return;
    }
    await route.fulfill({ json: [
      ranking(9999, 'Grupo sin notas', 99, false),
      { ...ranking(9002, 'Grupo actual', 72), metricEvidence: evidence(0, 1, 2) },
    ] });
  });
  try {
    await page.goto('/docente/ligas');
    await dismissWelcomeIfPresent(page, 7_000);
    const select = page.getByLabel('Grupo', { exact: true });
    await expect(select).toHaveValue('9001');
    await expect.poll(() => started).toBe(2);
    await select.selectOption('9002');
    await expect(page.locator('#tour-lig-metricas')).toContainText('Posición #1 de 1');
    await expect(page.locator('article').filter({ has: page.getByRole('heading', { name: 'Rendimiento Academico' }) }).getByText('4.56', { exact: true })).toBeVisible();
    const progressCard = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Progreso y ausencias registradas' }) });
    await expect(progressCard.getByText('No medida', { exact: true })).toBeVisible();
    await expect(progressCard.getByText('1 de 2', { exact: true })).toBeVisible();
    await expect(progressCard.getByText('0%', { exact: true }).first()).toBeVisible();
    await expect(progressCard.getByText('90%', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Progreso registrado', exact: true })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Grupo actual' }).getByText('0%', { exact: true })).toBeVisible();
    const traceProgress = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Progreso de materia', exact: true }) });
    await expect(traceProgress.getByRole('cell').nth(1)).toHaveText('0.00');
    await expect(traceProgress.getByRole('cell').nth(2)).toHaveText('0.00');
    await expect(page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Aprobación', exact: true }) }).getByRole('cell').nth(1)).toHaveText('Sin datos');
    await expect(page.getByText('Asistencia Promedio', { exact: true })).toHaveCount(0);
    await expect(page.getByText('50 pp', { exact: true })).toBeVisible();
    await expect(page.getByText('Último cambio observado de cada indicador del período activo. Recargar no reinicia las variaciones. pp = puntos porcentuales.')).toBeVisible();
    await expect(page.getByText('1 grupo sin datos suficientes para obtener posición.')).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Grupo sin notas' })).toHaveCount(0);
    release();
    await expect.poll(() => settled).toBe(2);
    await expect(page.locator('#tour-lig-metricas')).toContainText('72.0');
    await expect(page.getByText('1.23', { exact: true })).toHaveCount(0);

    fail = true;
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Fallo sintético de clasificación' })).toBeVisible();
    await expect(page.locator('#tour-lig-metricas')).toHaveCount(0);
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect(page.locator('#tour-lig-metricas')).toContainText('Posición #1 de 1');
    await expect(page.getByText('50 pp', { exact: true })).toBeVisible();
    await select.selectOption('9003');
    await expect(page.locator('#tour-lig-metricas')).toContainText('Posición sin dato de 0');
    await expect(page.getByRole('row').filter({ hasText: 'Grupo actual' })).toHaveCount(0);
  } finally {
    release();
  }
});

test('ligas estudiante: fallo de ranking permite reintentar, sin posición ficticia', async ({ page, context }) => {
  await login(context, 'estudiante');
  await page.route('**/api/rec/academic/students/*/group', route => route.fulfill({
    json: { id: 1, group: { id: 9010, nombre: 'Mi grupo', grade: { id: 803, nombre: 'Diez' } } },
  }));
  await page.route('**/api/rec/performance/groups/9010', route => route.fulfill({
    json: { groupId: 9010, promedioGeneral: null, asistenciaPromedio: 90, metricEvidence: evidence(null, 0, 0), scoreBreakdown: scoreBreakdown(0) },
  }));
  let fail = true;
  await page.route('**/api/rec/performance/grades/803/ranking', route => {
    if (fail) {
      fail = false;
      return route.fulfill({ status: 502, json: { message: 'Fallo sintético de clasificación' } });
    }
    return route.fulfill({ json: [ranking(9010, 'Mi grupo', 99, false), ranking(9011, 'Grupo con notas', 70)] });
  });
  await page.goto('/estudiante/ligas');
  await dismissWelcomeIfPresent(page, 7_000);
  await expect(page.getByRole('alert').filter({ hasText: 'Fallo sintético de clasificación' })).toBeVisible();
  await expect(page.locator('#tour-est-lig-posicion')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(page.locator('#tour-est-lig-posicion')).toContainText('Posición sin dato de 1');
  await expect(page.getByRole('row').filter({ hasText: 'Grupo con notas' })).toBeVisible();
  const progressCard = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Progreso y ausencias registradas' }) });
  await expect(progressCard.getByText('No medida', { exact: true })).toBeVisible();
  await expect(progressCard.getByText('0 de 0', { exact: true })).toBeVisible();
  await expect(progressCard.getByText('90%', { exact: true })).toHaveCount(0);
  const traceProgress = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Progreso de materia', exact: true }) });
  await expect(traceProgress.getByRole('cell').nth(1)).toHaveText('Sin datos');
  await expect(traceProgress.getByRole('cell').nth(2)).toHaveText('Sin datos');
  await expect(traceProgress.getByRole('cell').nth(4)).toHaveText('0.00');
  // An older backend alias still renders as progress, never as attendance.
  await expect(page.getByRole('row').filter({ hasText: 'Grupo con notas' }).getByText('90%', { exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Progreso registrado', exact: true })).toBeVisible();
  await expect(page.getByText('Asistencia Promedio', { exact: true })).toHaveCount(0);
  await expect(page.getByText('1 grupo sin datos suficientes para obtener posición.')).toBeVisible();
  await expect(page.getByText('Último cambio observado de cada indicador del período activo. Recargar no reinicia las variaciones. pp = puntos porcentuales.')).toBeVisible();
});
