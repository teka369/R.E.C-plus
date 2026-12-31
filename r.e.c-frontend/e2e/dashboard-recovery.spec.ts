import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { disposeUsedAcademicGroup } from './fixtures/dispose-academic-group';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function login(
  context: BrowserContext,
  role: 'secretaria' | 'profesor' | 'estudiante',
) {
  const f = loadE2eFixture();
  const response = await context.request.post('/api/rec/auth/login', {
    data: { email: f.users[role].email, password: f.password },
  });
  expect(response.status()).toBe(201);
  const pair = await response.json();
  expect(
    (
      await context.request.post('/api/auth/session', {
        data: { token: pair.access_token, refreshToken: pair.refresh_token },
      })
    ).ok(),
  ).toBe(true);
  return Number(
    (await (await context.request.get('/api/rec/users/me')).json()).id,
  );
}

test('P0 dashboard counts full recovery and material history without downloading the catalog', async ({
  browser,
  page,
  context,
}) => {
  test.setTimeout(180_000);
  const staff = await browser.newContext(),
    student = await browser.newContext();
  const teacherId = await login(context, 'profesor');
  await login(staff, 'secretaria');
  await login(student, 'estudiante');
  const f = loadE2eFixture();
  const config = await (
    await staff.request.get('/api/rec/recovery/config')
  ).json();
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
  const a = assignments.find(
    (row: { group: { nombre: string }; subject: { nombre: string } }) =>
      row.group.nombre === f.group && row.subject.nombre === f.subject,
  );
  expect(a).toBeTruthy();
  const requests: number[] = [],
    materials: number[] = [];
  let secondGroup: number | null = null,
    secondCurriculum: number | null = null,
    secondAssignment: number | null = null,
    retired = false;
  try {
    for (let i = 0; i < 23; i++) {
      const result = await student.request.post('/api/rec/recovery/requests', {
        data: {
          subjectId: a.subject.id,
          type: 'RECOVERY',
          reason: 'Prueba de panel ciclo 35 número ' + i,
        },
      });
      expect(result.status()).toBe(201);
      requests.push(Number((await result.json()).id));
    }
    for (let i = 0; i < 25; i++) {
      const result = await context.request.post('/api/rec/materials/study', {
        data: {
          subjectId: a.subject.id,
          groupId: a.group.id,
          title: 'Material panel ciclo 35 ' + i,
          type: 'LINK',
          visibility: 'GROUP',
          resourceUrl: 'https://example.com/practica',
        },
      });
      expect(result.status()).toBe(201);
      materials.push(Number((await result.json()).id));
    }
    const newGroup = await staff.request.post('/api/rec/academic/groups', {
      data: { nombre: 'Grupo panel ciclo 35', gradeId: a.group.grade.id },
    });
    expect(newGroup.status()).toBe(201);
    secondGroup = Number((await newGroup.json()).id);
    const curriculum = await staff.request.post(
      '/api/rec/academic/group-subjects',
      { data: { groupId: secondGroup, subjectId: a.subject.id } },
    );
    expect(curriculum.status()).toBe(201);
    secondCurriculum = Number((await curriculum.json()).id);
    const teacherAssignment = await staff.request.post(
      '/api/rec/academic/teachers/assign',
      { data: { teacherId, groupId: secondGroup, subjectId: a.subject.id } },
    );
    expect(teacherAssignment.status()).toBe(201);
    secondAssignment = Number((await teacherAssignment.json()).id);
    for (const visibility of ['GRADE', 'GROUP']) {
      const res = await context.request.post('/api/rec/materials/study', {
        data: {
          groupId: secondGroup,
          subjectId: a.subject.id,
          title: 'Material alterno ' + visibility,
          type: 'LINK',
          visibility,
          resourceUrl: 'https://example.com/practica',
        },
      });
      expect(res.status()).toBe(201);
      materials.push(Number((await res.json()).id));
    }
    const teacherPaths: string[] = [],
      studentPaths: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'GET') {
        teacherPaths.push(new URL(req.url()).pathname);
      }
    });
    const studentPage = await student.newPage();
    studentPage.on('request', (req) => {
      if (req.method() === 'GET') {
        studentPaths.push(new URL(req.url()).pathname);
      }
    });
    await Promise.all([page.goto('/docente'), studentPage.goto('/estudiante')]);
    await dismissWelcomeIfPresent(page, 7000);
    await dismissWelcomeIfPresent(studentPage, 7000);
    // The existing dashboard used first pages (20), making both counts wrong.
    await expect(page.locator('#tour-docente-pulso')).toContainText(
      '23 solicitudes pendientes',
      { timeout: 15000 },
    );
    await expect(studentPage.locator('#tour-est-metricas')).toContainText(
      '23 recuperaciones pendientes',
      { timeout: 15000 },
    );
    const materialCount = (
      await (
        await context.request.get('/api/rec/materials/study?mine=true&limit=1')
      ).json()
    ).meta.total;
    await expect(page.locator('#resumen-periodo')).toContainText(
      `${materialCount} materiales`,
      { timeout: 15000 },
    );
    expect(
      teacherPaths.filter((p) => /\/recovery\/groups\/\d+\/requests$/.test(p)),
    ).toEqual([]);
    expect(
      studentPaths.filter((p) => p.endsWith('/recovery/requests/my')),
    ).toEqual([]);
    expect(teacherPaths.filter((p) => p.endsWith('/materials/study'))).toEqual(
      [],
    );
    expect(studentPaths.filter((p) => p.endsWith('/materials/study'))).toEqual(
      [],
    );
    expect(
      teacherPaths.filter((p) => p.endsWith('/materials/syllabi')),
    ).toEqual([]);
    expect(
      studentPaths.filter((p) => p.endsWith('/materials/syllabi')),
    ).toEqual([]);
    for (const paths of [teacherPaths, studentPaths]) {
      expect(
        paths.filter((p) => p.endsWith('/recovery/dashboard-summary')).length,
      ).toBeGreaterThanOrEqual(1);
      expect(
        paths.filter((p) => p.endsWith('/recovery/dashboard-summary')).length,
      ).toBeLessThanOrEqual(2);
      expect(
        paths.filter((p) => p.endsWith('/materials/dashboard-summary')).length,
      ).toBeGreaterThanOrEqual(1);
      expect(
        paths.filter((p) => p.endsWith('/materials/dashboard-summary')).length,
      ).toBeLessThanOrEqual(2);
    }
    const studentRow = studentPage
      .locator('#tour-est-progreso-materias')
      .getByRole('listitem')
      .filter({ hasText: f.subject });
    await expect(studentRow).toContainText('26 materiales');
    await expect(
      studentRow.getByRole('link', { name: 'Materiales' }),
    ).toHaveAttribute('href', `/estudiante/materiales?materia=${a.subject.id}`);
    await expect(
      page
        .getByRole('list', { name: 'Pendientes vigentes' })
        .getByRole('listitem'),
    ).toHaveCount(4);
    for (const p of [page, studentPage])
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
    // A 502 does not masquerade as a zero history, and other sections stay available.
    await page.route('**/api/rec/recovery/dashboard-summary', (route) =>
      route.fulfill({ status: 502, json: { message: 'Fallo sintético' } }),
    );
    await page.reload();
    await dismissWelcomeIfPresent(page, 7000);
    await expect(page.locator('#tour-docente-pulso')).toContainText(
      'Recuperaciones no disponibles',
    );
    await expect(
      page
        .getByRole('region', { name: 'Resumen de recuperaciones' })
        .getByRole('alert'),
    ).toBeVisible();
    await expect(page.locator('#resumen-periodo')).toContainText(
      `${materialCount} materiales`,
    );
    await page.unroute('**/api/rec/recovery/dashboard-summary');
    await page
      .getByRole('button', { name: 'Reintentar recuperaciones' })
      .click();
    await expect(page.locator('#tour-docente-pulso')).toContainText(
      '23 solicitudes pendientes',
    );
    await studentPage.route('**/api/rec/materials/dashboard-summary', (route) =>
      route.fulfill({ status: 502, json: { message: 'Fallo sintético' } }),
    );
    await studentPage.reload();
    await dismissWelcomeIfPresent(studentPage, 7000);
    await expect(studentPage.locator('#tour-est-hero')).toContainText(
      'Grupo no disponible',
    );
    await expect(studentPage.locator('#tour-est-metricas')).toContainText(
      '23 recuperaciones pendientes',
    );
    await studentPage.unroute('**/api/rec/materials/dashboard-summary');
    await studentPage
      .getByRole('button', { name: 'Reintentar materias' })
      .click();
    await expect(studentRow).toContainText('26 materiales');
    // Removing assignment preserves history but removes operational workload.
    expect(
      (
        await staff.request.delete(
          `/api/rec/academic/teachers/assignments/${a.id}`,
        )
      ).ok(),
    ).toBe(true);
    retired = true;
    await Promise.all([page.reload(), studentPage.reload()]);
    await expect(page.locator('#tour-docente-pulso')).toContainText(
      '0 solicitudes pendientes',
    );
    await expect(studentPage.locator('#tour-est-metricas')).toContainText(
      '0 recuperaciones pendientes',
    );
    for (const p of [page, studentPage]) {
      await expect(
        p.getByRole('region', { name: 'Resumen de recuperaciones' }),
      ).toContainText('23 pendientes anteriores');
      await expect(
        p.getByRole('region', { name: 'Resumen de recuperaciones' }),
      ).toContainText('Historial completo: 23 pendientes');
      await expect(
        p.getByRole('list', { name: 'Pendientes vigentes' }),
      ).toHaveCount(0);
    }
  } finally {
    if (retired)
      expect(
        (
          await staff.request.post('/api/rec/academic/teachers/assign', {
            data: { teacherId, groupId: a.group.id, subjectId: a.subject.id },
          })
        ).ok(),
      ).toBe(true);
    for (const id of materials)
      await context.request.delete(`/api/rec/materials/study/${id}`);
    for (const id of requests)
      await context.request.delete(`/api/rec/recovery/requests/${id}`);
    if (secondAssignment)
      await staff.request.delete(
        `/api/rec/academic/teachers/assignments/${secondAssignment}`,
      );
    if (secondCurriculum)
      await staff.request.delete(
        `/api/rec/academic/group-subjects/${secondCurriculum}`,
      );
    if (secondGroup)
      await disposeUsedAcademicGroup(staff.request, secondGroup, 'Grupo panel ciclo 35');
    await staff.request.post('/api/rec/recovery/config', {
      data: {
        startAt:
          config.startAt ?? new Date(Date.now() - 2 * 86_400_000).toISOString(),
        endAt: config.endAt ?? new Date(Date.now() - 86_400_000).toISOString(),
      },
    });
    await staff.close();
    await student.close();
  }
});
