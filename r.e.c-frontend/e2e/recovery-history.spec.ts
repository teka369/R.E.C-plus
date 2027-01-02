import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function login(
  context: BrowserContext,
  role: 'secretaria' | 'profesor' | 'estudiante',
) {
  const f = loadE2eFixture();
  const result = await context.request.post('/api/rec/auth/login', {
    data: { email: f.users[role].email, password: f.password },
  });
  expect(result.status()).toBe(201);
  const pair = await result.json();
  expect(
    (
      await context.request.post('/api/auth/session', {
        data: { token: pair.access_token, refreshToken: pair.refresh_token },
      })
    ).ok(),
  ).toBe(true);
  return (await (await context.request.get('/api/rec/users/me')).json())
    .id as number;
}

test('Secretaría can review historical results after closure, with bounded pages and retry; student writes fail closed', async ({
  browser,
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const f = loadE2eFixture();
  await login(context, 'secretaria');
  const teacher = await browser.newContext();
  const student = await browser.newContext();
  const ids: number[] = [];
  const date = (offset: number) => new Date(Date.now() + offset).toISOString();
  const config = (startAt: string, endAt: string) =>
    context.request.post('/api/rec/recovery/config', {
      data: { startAt, endAt },
    });
  try {
    const teacherId = await login(teacher, 'profesor');
    const studentId = await login(student, 'estudiante');
    const assignments = await (
      await teacher.request.get(
        `/api/rec/academic/teachers/${teacherId}/assignments`,
      )
    ).json();
    const a = assignments.find(
      (row: { group: { nombre: string }; subject: { nombre: string } }) =>
        row.group.nombre === f.group && row.subject.nombre === f.subject,
    );
    expect(a).toBeTruthy();
    // Ongoing individual support is separate from formal recovery.
    expect((await config(date(86_400_000), date(172_800_000))).status()).toBe(
      201,
    );
    const support = await teacher.request.post(
      '/api/rec/communication/feedback',
      {
        data: {
          studentId,
          groupId: a.group.id,
          subjectId: a.subject.id,
          title: 'Seguimiento previo a la ventana',
          content: 'Practicar ejercicios guiados antes de la evaluación.',
          tipo: 'SEGUIMIENTO',
          estado: 'PENDIENTE',
        },
      },
    );
    expect(support.status()).toBe(201);
    const feedback = await student.request.get(
      `/api/rec/communication/feedback/student/${studentId}`,
    );
    expect(feedback.ok()).toBe(true);
    expect((await feedback.json()).data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: 'Seguimiento previo a la ventana',
          tipo: 'SEGUIMIENTO',
        }),
      ]),
    );
    expect(
      (
        await teacher.request.delete(
          `/api/rec/communication/feedback/${(await support.json()).id}`,
        )
      ).ok(),
    ).toBe(true);
    expect((await config(date(-86_400_000), date(86_400_000))).status()).toBe(
      201,
    );
    for (let i = 0; i < 13; i++) {
      const created = await student.request.post('/api/rec/recovery/requests', {
        data: {
          subjectId: a.subject.id,
          type: 'RECOVERY',
          reason: `Solicitud sintética de prueba ${i}`,
        },
      });
      expect(created.status()).toBe(201);
      ids.push((await created.json()).id);
    }
    expect(
      (
        await teacher.request.patch(
          `/api/rec/recovery/requests/${ids[0]}/status`,
          {
            data: {
              status: 'COMPLETED',
              finalScore: 2,
              teacherComment: 'Resultado histórico de prueba',
            },
          },
        )
      ).ok(),
    ).toBe(true);
    expect((await config(date(-172_800_000), date(-86_400_000))).status()).toBe(
      201,
    );

    await page.goto('/secretaria');
    await dismissWelcomeIfPresent(page, 7_000);
    const review = page.getByRole('link', {
      name: /12 solicitudes de recuperación sin responder.*Revisar/,
    });
    await expect(review).toBeVisible({ timeout: 20_000 });
    await review.click();
    await expect(page).toHaveURL(/recuperaciones\/pendientes$/, { timeout: 20_000 });
    const inbox = page.getByRole('region', { name: 'Sin responder' });
    await expect(inbox).toContainText('12 solicitudes · página 1 de 2', {
      timeout: 20_000,
    });
    await expect(inbox.locator('li')).toHaveCount(10);
    await expect(inbox.locator('li').first()).toContainText(f.group);
    await expect(inbox.locator('li').first()).toContainText(f.subject);
    await inbox.locator('summary').first().click();
    await expect(
      inbox.getByText('Solicitud sintética de prueba 1', { exact: true }),
    ).toBeVisible();
    await inbox.getByRole('button', { name: 'Siguiente' }).click();
    await expect(inbox).toContainText('12 solicitudes · página 2 de 2');
    await expect(inbox.locator('li')).toHaveCount(2);
    const search = page.getByRole('searchbox', { name: 'Buscar' });
    await search.fill(f.group);
    const results = page.getByRole('region', { name: 'Resultados de la búsqueda' });
    await expect(results).toContainText('12 solicitudes · página 1 de 2');
    await page
      .getByRole('combobox', { name: 'Tipo', exact: true })
      .selectOption('REINFORCEMENT');
    await expect(results).toContainText('No hay coincidencias con estos filtros.');
    await expect(results.locator('li')).toHaveCount(0);
    await search.fill('a b c d e f g');
    await expect(page.getByText('Usa hasta seis palabras para buscar.')).toBeVisible();
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(inbox.locator('li')).toHaveCount(10);
    await page.route('**/api/rec/recovery/requests/pending/search', route =>
      route.fulfill({ status: 502, json: { message: 'Fallo sintético' } }),
      { times: 1 },
    );
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await expect(inbox.getByRole('alert')).toBeVisible();
    await expect(inbox.locator('li')).toHaveCount(0);
    await inbox.getByRole('button', { name: 'Reintentar' }).click();
    await expect(inbox.locator('li')).toHaveCount(10);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth - window.innerWidth,
      )).toBeLessThanOrEqual(0);
    }
    await page.getByRole('link', { name: 'Volver a Recuperaciones' }).click();
    await expect(page.getByRole('link', { name: 'Ver pendientes' })).toHaveAttribute(
      'href', '/secretaria/recuperaciones/pendientes', { timeout: 20_000 },
    );
    const history = page.getByRole('region', {
      name: 'Historial y resultados',
    });
    await expect(history).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByText('Periodo finalizado', { exact: true }),
    ).toBeVisible();
    await history
      .getByLabel('Grupo', { exact: true })
      .selectOption(String(a.group.id));
    await expect(
      history.getByText('13 solicitudes · página 1 de 2'),
    ).toBeVisible();
    await expect(history.locator('li')).toHaveCount(12);
    await history.getByRole('button', { name: 'Siguiente' }).click();
    await expect(
      history.getByText('13 solicitudes · página 2 de 2'),
    ).toBeVisible();
    await expect(
      history.getByText('Resultado histórico de prueba'),
    ).toBeVisible();
    await expect(history.getByText('Nota final: 2')).toBeVisible();
    await expect(
      history.getByText('Completada', { exact: true }),
    ).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() =>
          page.evaluate(() =>
            Math.max(
              0,
              document.documentElement.scrollWidth - window.innerWidth,
            ),
          ),
        )
        .toBe(0);
    }
    let fail = true;
    await page.route('**/api/rec/recovery/groups/*/requests?**', (route) => {
      if (!fail) return route.continue();
      fail = false;
      return route.fulfill({
        status: 502,
        json: { message: 'Fallo sintético' },
      });
    });
    await history.getByRole('button', { name: 'Anterior' }).click();
    await expect(history.getByRole('alert')).toBeVisible();
    await expect(history.locator('li')).toHaveCount(0);
    await history.getByRole('button', { name: 'Reintentar historial' }).click();
    await expect(
      history.getByText('13 solicitudes · página 1 de 2'),
    ).toBeVisible();

    const studentPage = await student.newPage();
    await studentPage.route('**/api/rec/recovery/config', (route) =>
      route.fulfill({ status: 502, json: { message: 'Fallo sintético' } }),
    );
    await studentPage.goto('/estudiante/recuperaciones');
    await dismissWelcomeIfPresent(studentPage, 7_000);
    await expect(
      studentPage.getByText('No se pudo verificar el periodo.', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(
      studentPage.getByRole('button', { name: 'Nueva solicitud' }),
    ).toBeDisabled();
    await studentPage.unroute('**/api/rec/recovery/config');
    await studentPage
      .getByRole('button', { name: 'Reintentar periodo' })
      .click();
    await expect(
      studentPage.getByText('El periodo de recuperación está inactivo.', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(
      studentPage.getByRole('button', { name: 'Nueva solicitud' }),
    ).toBeDisabled();
    await expect(
      studentPage.getByRole('link', { name: 'Consultar mis observaciones' }),
    ).toHaveAttribute('href', '/estudiante/feedback');
  } finally {
    for (const id of ids)
      await context.request.delete(`/api/rec/recovery/requests/${id}`);
    await teacher.close();
    await student.close();
  }
});

test('teacher and student can browse every recovery page and filter across the whole history', async ({
  browser,
  context,
}) => {
  test.setTimeout(120_000);
  const f = loadE2eFixture();
  await login(context, 'secretaria');
  const teacher = await browser.newContext();
  const student = await browser.newContext();
  let retired: {
    id: number;
    groupId: number;
    subjectId: number;
    teacherId: number;
  } | null = null;
  const ids: number[] = [];
  const date = (offset: number) => new Date(Date.now() + offset).toISOString();
  try {
    const teacherId = await login(teacher, 'profesor');
    await login(student, 'estudiante');
    const assignments = await (
      await teacher.request.get(
        `/api/rec/academic/teachers/${teacherId}/assignments`,
      )
    ).json();
    const a = assignments.find(
      (row: { group: { nombre: string }; subject: { nombre: string } }) =>
        row.group.nombre === f.group && row.subject.nombre === f.subject,
    );
    expect(a).toBeTruthy();
    expect(
      (
        await context.request.post('/api/rec/recovery/config', {
          data: { startAt: date(-86400000), endAt: date(86400000) },
        })
      ).status(),
    ).toBe(201);
    for (let i = 0; i < 23; i++) {
      const created = await student.request.post('/api/rec/recovery/requests', {
        data: {
          subjectId: a.subject.id,
          type: 'RECOVERY',
          reason: `Historia paginada de prueba ${i}`,
        },
      });
      expect(created.status()).toBe(201);
      ids.push((await created.json()).id);
    }
    expect(
      (
        await teacher.request.patch(
          `/api/rec/recovery/requests/${ids[0]}/status`,
          {
            data: {
              status: 'COMPLETED',
              finalScore: 4.1,
              teacherComment: 'Resultado en primera solicitud',
            },
          },
        )
      ).ok(),
    ).toBe(true);
    const studentPage = await student.newPage(),
      teacherPage = await teacher.newPage();
    for (const [p, path] of [
      [studentPage, '/estudiante/recuperaciones'],
      [teacherPage, '/docente/recuperaciones'],
    ] as const) {
      await p.goto(path);
      await dismissWelcomeIfPresent(p, 7000);
      const history = p.getByRole('region', {
        name: 'Solicitudes de recuperación',
      });
      await expect(
        history.getByText('23 solicitudes · página 1 de 2'),
      ).toBeVisible({ timeout: 20000 });
      await history.getByRole('button', { name: 'Siguiente' }).click();
      await expect(
        history.getByText('23 solicitudes · página 2 de 2'),
      ).toBeVisible();
      await history.getByLabel('Estado de solicitud').selectOption('COMPLETED');
      await expect(
        history.getByText('1 solicitud · página 1 de 1'),
      ).toBeVisible();
      await expect(
        p.locator('p').filter({ hasText: 'Resultado en primera solicitud' }),
      ).toBeVisible();
      for (const width of [320, 390, 768, 1024, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        await expect
          .poll(() =>
            p.evaluate(() =>
              Math.max(
                0,
                document.documentElement.scrollWidth - window.innerWidth,
              ),
            ),
          )
          .toBe(0);
      }
    }
    // Retry an actual network failure instead of claiming there are no requests.
    await studentPage.route('**/api/rec/recovery/requests/my?**', (route) =>
      route.fulfill({ status: 502, json: { message: 'Fallo sintético' } }),
    );
    const studentHistory = studentPage.getByRole('region', {
      name: 'Solicitudes de recuperación',
    });
    await studentHistory.getByLabel('Estado de solicitud').selectOption('ALL');
    await expect(studentHistory.getByRole('alert')).toBeVisible();
    await studentPage.unroute('**/api/rec/recovery/requests/my?**');
    await studentHistory
      .getByRole('button', { name: 'Reintentar solicitudes' })
      .click();
    await expect(
      studentHistory.getByText('23 solicitudes · página 1 de 2'),
    ).toBeVisible();
    const teacherHistory = teacherPage.getByRole('region', {
      name: 'Solicitudes de recuperación',
    });
    await teacherHistory.getByLabel('Estado de solicitud').selectOption('ALL');
    await expect(
      teacherHistory.getByText('23 solicitudes · página 1 de 2'),
    ).toBeVisible();
    for (const p of [studentPage, teacherPage]) {
      await p.getByRole('button', { name: 'Mensajes', exact: true }).click();
      await expect(
        p.getByText('Conectado en tiempo real', { exact: true }),
      ).toBeVisible({ timeout: 15000 });
    }
    const message = 'Mensaje confirmado por el servidor';
    await studentPage.getByLabel('Mensaje de recuperación').fill(message);
    await studentPage
      .getByRole('button', { name: 'Enviar', exact: true })
      .click();
    await expect(studentPage.getByText(message, { exact: true })).toHaveCount(
      1,
    );
    await expect(studentPage.getByLabel('Mensaje de recuperación')).toHaveValue(
      '',
    );
    await expect(teacherPage.getByText(message, { exact: true })).toHaveCount(
      1,
    );
    expect(
      (
        await (
          await student.request.get(
            `/api/rec/recovery/requests/${ids.at(-1)}/messages`,
          )
        ).json()
      ).filter((m: { body: string }) => m.body === message),
    ).toHaveLength(1);

    // Revoke the actual teacher assignment while both clients are connected.
    expect(
      (
        await context.request.delete(
          `/api/rec/academic/teachers/assignments/${a.id}`,
        )
      ).ok(),
    ).toBe(true);
    retired = {
      id: a.id,
      groupId: a.group.id,
      subjectId: a.subject.id,
      teacherId,
    };
    const draft = 'Este borrador no debe perderse';
    await studentPage.getByLabel('Mensaje de recuperación').fill(draft);
    await studentPage
      .getByRole('button', { name: 'Enviar', exact: true })
      .click();
    await expect(
      studentPage.getByText('La matrícula o asignación ya no está vigente.', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(studentPage.getByLabel('Mensaje de recuperación')).toHaveValue(
      draft,
    );
    const messages = await (
      await student.request.get(
        `/api/rec/recovery/requests/${ids.at(-1)}/messages`,
      )
    ).json();
    expect(messages.some((m: { body: string }) => m.body === draft)).toBe(
      false,
    );
    // The capability is authoritative on the server (see PG + socket test).
    // Simulate a closed response here to prove both web clients keep history
    // without providing a composer, including after reload.
    for (const p of [studentPage, teacherPage])
      await p.route('**/api/rec/communication/messages/capability', (route) =>
        route.fulfill({ status: 200, json: { freeMessagingEnabled: false } }),
      );
    await Promise.all([studentPage.reload(), teacherPage.reload()]);
    for (const p of [studentPage, teacherPage]) {
      await expect(
        p.getByText('Historial · solo consulta', { exact: true }).first(),
      ).toBeVisible({ timeout: 20000 });
      await expect(
        p.getByRole('button', {
          name:
            p === studentPage
              ? 'Eliminar solicitud pendiente'
              : 'Guardar cambios',
        }),
      ).toBeDisabled();
      // The tab includes the persisted message count after history loads.
      await p.getByRole('button', { name: 'Mensajes (1)', exact: true }).click({ timeout: 10000 });
      await expect(p.getByText('Mensajería libre no disponible.', { exact: false })).toBeVisible();
      await expect(p.getByLabel('Mensaje de recuperación')).toHaveCount(0);
      await expect(p.getByText(message, { exact: true })).toBeVisible();
    }
    await expect(
      teacherPage
        .getByRole('region', { name: 'Solicitudes de recuperación' })
        .getByText('23 solicitudes · página 1 de 2'),
    ).toBeVisible();
  } finally {
    if (retired) {
      const restored = await context.request.post(
        '/api/rec/academic/teachers/assign',
        {
          data: {
            teacherId: retired.teacherId,
            groupId: retired.groupId,
            subjectId: retired.subjectId,
          },
        },
      );
      expect(restored.status()).toBe(201);
    }
    for (const id of ids)
      await context.request.delete(`/api/rec/recovery/requests/${id}`);
    await teacher.close();
    await student.close();
  }
});

test('Secretaría schedules explicit dates, sees clock transitions and publishes safe files', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await login(context, 'secretaria');
  const initial = Date.now(),
    start = new Date(initial + 120000).toISOString(),
    end = new Date(initial + 240000).toISOString();
  expect(
    (
      await context.request.post('/api/rec/recovery/config', {
        data: { startAt: start, endAt: end },
      })
    ).status(),
  ).toBe(201);
  await page.clock.install({ time: new Date(initial) });
  await page.goto('/secretaria/recuperaciones/configuracion');
  await dismissWelcomeIfPresent(page, 7000);
  await expect(
    page.getByText('Periodo próximo — aún no ha comenzado', { exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(121000);
  await expect(
    page.getByText('Periodo activo — operaciones habilitadas', { exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(120000);
  await expect(
    page.getByText('Periodo finalizado — acceso de solo lectura', {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Activar ahora' }).click();
  await expect(
    page.getByLabel('Fecha y hora de fin', { exact: true }),
  ).toHaveValue('');
  await expect(
    page.getByRole('button', { name: 'Guardar configuración' }),
  ).toBeDisabled();
  const config = await (
    await context.request.get('/api/rec/recovery/config')
  ).json();
  expect(config.endAt).toBe(end);
  // Return browser clock to real time before navigating; no mutation under simulated time.
  await page.clock.setSystemTime(new Date());
  await page.goto('/secretaria/recuperaciones/horario');
  await page.route('**/api/rec/recovery/schedule', (route) =>
    route.fulfill({ status: 502, json: { message: 'Fallo sintético' } }),
  );
  await page.reload();
  await expect(
    page.getByText('No se pudo consultar el horario.', { exact: false }),
  ).toBeVisible();
  await page.unroute('**/api/rec/recovery/schedule');
  await page.getByRole('button', { name: 'Reintentar horario' }).click();
  await expect(
    page.getByText('Aún no hay horario publicado para el período vigente.'),
  ).toBeVisible();
  await page
    .getByLabel('Archivo del horario')
    .setInputFiles({
      name: 'horario.html',
      mimeType: 'text/html',
      buffer: Buffer.from('<html>Horario sintético</html>'),
    });
  await page.getByRole('button', { name: 'Publicar horario' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Selecciona un PDF' }),
  ).toContainText('Selecciona un PDF');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a+1sAAAAASUVORK5CYII=',
    'base64',
  );
  await page
    .getByLabel('Archivo del horario')
    .setInputFiles({ name: 'horario.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Publicar horario' }).click();
  await expect(
    page.getByText('Horario publicado correctamente.'),
  ).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Horario oficial de recuperación' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Descargar archivo actual' }),
  ).toBeVisible();
  const response = await context.request.get('/api/rec/recovery/schedule');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-disposition']).toMatch(/^attachment/);
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  expect(await response.body()).toEqual(png);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        page.evaluate(() =>
          Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        ),
      )
      .toBe(0);
  }
});

test('P0 activity creation survives failed attachment upload without duplicate activity and retries the same file', async ({
  page,
  context,
  browser,
}) => {
  test.setTimeout(120_000);
  const staff = await browser.newContext();
  const student = await browser.newContext();
  const teacherId = await login(context, 'profesor');
  await login(staff, 'secretaria');
  await login(student, 'estudiante');
  const config = await staff.request.get('/api/rec/recovery/config');
  const previous = await config.json();
  expect(
    (
      await staff.request.post('/api/rec/recovery/config', {
        data: {
          startAt: new Date(Date.now() - 86_400_000).toISOString(),
          endAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      })
    ).status(),
  ).toBe(201);
  const assignments = await (
    await context.request.get(
      `/api/rec/academic/teachers/${teacherId}/assignments`,
    )
  ).json();
  const f = loadE2eFixture();
  const assignment = assignments.find(
    (a: { group: { nombre: string }; subject: { nombre: string } }) =>
      a.group.nombre === f.group && a.subject.nombre === f.subject,
  );
  expect(assignment).toBeTruthy();
  const created = await student.request.post('/api/rec/recovery/requests', {
    data: {
      subjectId: assignment.subject.id,
      type: 'RECOVERY',
      reason: 'Solicitud sintética adjunto ciclo 34',
    },
  });
  expect(created.status()).toBe(201);
  const id = Number((await created.json()).id);
  const activityTitle = 'Taller de recuperación ciclo 34';
  const activitiesPath = `/api/rec/recovery/requests/${id}/activities`;
  const attachment = Buffer.from('Material propio de práctica');
  let activityPosts = 0,
    attachmentPosts = 0,
    failAttachment = true;
  try {
    await page.route(
      '**/api/rec/recovery/requests/*/activities',
      async (route) => {
        if (route.request().method() === 'POST') {
          activityPosts++;
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
        await route.continue();
      },
    );
    await page.route('**/api/rec/recovery/activities/*/attachment', (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      attachmentPosts++;
      if (failAttachment) {
        failAttachment = false;
        return route.fulfill({
          status: 502,
          json: { message: 'Fallo sintético de archivo' },
        });
      }
      return route.continue();
    });
    await page.goto('/docente/recuperaciones');
    await dismissWelcomeIfPresent(page, 7000);
    await expect(
      page.getByText('Solicitud sintética adjunto ciclo 34', { exact: true }),
    ).toBeVisible({ timeout: 20000 });
    await page.getByRole('button', { name: /^Actividades/ }).click();
    await page.getByRole('button', { name: /Nueva actividad/ }).click();
    await page.getByLabel('Título *', { exact: true }).fill(activityTitle);
    await page
      .getByLabel('Descripción *', { exact: true })
      .fill('Instrucciones de refuerzo');
    await page
      .getByLabel('Fecha límite *', { exact: true })
      .fill('2027-01-10T16:00');
    await page
      .getByLabel('Adjunto (opcional, máximo 10 MB)', { exact: true })
      .setInputFiles({
        name: 'refuerzo.txt',
        mimeType: 'text/plain',
        buffer: attachment,
      });
    const submit = page.getByRole('button', {
      name: 'Crear actividad',
      exact: true,
    });
    await submit.click();
    await expect(
      page.getByRole('button', { name: 'Guardando actividad…' }),
    ).toBeDisabled();
    await expect(
      page.getByText('La actividad se creó, pero el adjunto no se publicó.', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(
      page.getByText('Adjunto pendiente: refuerzo.txt'),
    ).toBeVisible();
    expect(activityPosts).toBe(1);
    const persisted = await (await context.request.get(activitiesPath)).json();
    expect(persisted).toHaveLength(1);
    expect(persisted[0]).toMatchObject({
      title: activityTitle,
      hasAttachment: false,
    });
    const aId = Number(persisted[0].id);
    await page
      .getByRole('button', { name: 'Reintentar adjunto', exact: true })
      .click();
    await expect(page.getByText('Adjunto pendiente: refuerzo.txt')).toHaveCount(
      0,
    );
    await expect(
      page.getByText('Adjunto publicado correctamente.'),
    ).toBeVisible();
    const downloaded = await student.request.get(
      `/api/rec/recovery/activities/${aId}/attachment`,
    );
    expect(downloaded.status()).toBe(200);
    expect(await downloaded.body()).toEqual(attachment);
    expect(activityPosts).toBe(1);
    expect(attachmentPosts).toBe(2);

    // Replacing a file also keeps the same selected file after a 502; the
    // previous publication is still readable until retry succeeds.
    await page.getByRole('button').filter({ hasText: activityTitle }).click();
    const replacement = Buffer.from('Material revisado');
    failAttachment = true;
    await page.getByLabel('Archivo para adjuntar').setInputFiles({
      name: 'revisado.txt',
      mimeType: 'text/plain',
      buffer: replacement,
    });
    const replace = page.getByRole('button', {
      name: 'Adjuntar archivo',
      exact: true,
    });
    await replace.click();
    await expect(
      page.getByText('Fallo sintético de archivo', { exact: false }),
    ).toBeVisible();
    await expect(replace).toBeEnabled();
    const old = await student.request.get(
      `/api/rec/recovery/activities/${aId}/attachment`,
    );
    expect(old.status()).toBe(200);
    expect(await old.body()).toEqual(attachment);
    const publishResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith(`/recovery/activities/${aId}/attachment`),
    );
    await replace.click();
    expect((await publishResponse).status()).toBe(201);
    await expect(
      page.getByText('Adjunto publicado correctamente.'),
    ).toBeVisible();
    const latest = await student.request.get(
      `/api/rec/recovery/activities/${aId}/attachment`,
    );
    expect(latest.status()).toBe(200);
    expect(await latest.body()).toEqual(replacement);
    expect(activityPosts).toBe(1);
    expect(attachmentPosts).toBe(4);
    expect(
      await (await context.request.get(activitiesPath)).json(),
    ).toHaveLength(1);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() =>
          page.evaluate(() =>
            Math.max(
              0,
              document.documentElement.scrollWidth - window.innerWidth,
            ),
          ),
        )
        .toBe(0);
    }
  } finally {
    expect(
      (await context.request.delete(`/api/rec/recovery/requests/${id}`)).ok(),
    ).toBeTruthy();
    if (previous.startAt && previous.endAt)
      await staff.request.post('/api/rec/recovery/config', {
        data: { startAt: previous.startAt, endAt: previous.endAt },
      });
    await staff.close();
    await student.close();
  }
});
