import { test, expect } from '@playwright/test';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';
import { displayName, loadE2eFixture } from './fixtures/load-fixture';
import { testUser } from './fixtures/users';

test.describe('Ingreso de notas (PROFESOR)', () => {
  test('guarda 4.2 y el valor sigue tras recargar', async ({ page }) => {
    test.setTimeout(60_000);
    const fixture = loadE2eFixture();
    const student = displayName(fixture.users.nota);

    await page.goto('/docente/gestion-academica');
    await dismissWelcomeIfPresent(page);
    await expect(page.getByLabel('Grupo activo')).toContainText(
      fixture.teacherGroupLabel,
      { timeout: 20_000 },
    );
    await expect(
      page.getByText('No tienes grupos asignados'),
    ).toHaveCount(0);

    await page.getByRole('button', { name: student }).click();
    const legacy = page.locator('details').filter({hasText:'Registros anteriores sin período confirmado'});
    await expect(legacy).toBeVisible();
    await legacy.locator('summary').click();
    await expect(legacy).toContainText('Nota final: 1.25');
    await page.getByRole('button', { name: fixture.subject, exact: true }).click();
    // A legacy grade must not populate the current period editor.
    await expect(page.getByPlaceholder('Nota')).toHaveCount(0);
    await page.getByRole('button', { name: 'Nueva evaluación' }).click();
    await page.getByPlaceholder('Título de la evaluación').fill('Quiz E2E');
    await page.getByPlaceholder('Nota').fill('4.2');
    const save = page.waitForRequest(req => req.method()==='POST' && req.url().includes('/performance/groups/') && req.url().endsWith('/academic'));
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    expect((await save).postDataJSON().expectedAcademicPeriodId).toBeGreaterThan(0);
    await expect(
      page.getByText('Gestión académica actualizada correctamente'),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Grupo activo')).toContainText(
      fixture.teacherGroupLabel,
      { timeout: 20_000 },
    );
    await page.getByRole('button', { name: student }).click();
    await page.getByRole('button', { name: fixture.subject, exact: true }).click();
    await expect(page.getByPlaceholder('Título de la evaluación')).toHaveValue(
      'Quiz E2E',
    );
    await expect(page.getByPlaceholder('Nota')).toHaveValue('4.2');
  });

  test.describe('sin sesión de docente', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('ESTUDIANTE no entra a gestión docente ni asigna materias', async ({
      page,
    }) => {
      test.setTimeout(60_000);
      const user = testUser('ESTUDIANTE');

      await page.goto('/login');
      await page.fill('#login-email', user.email);
      await page.fill('#login-password', user.password);
      await page.getByRole('button', { name: 'Ingresar' }).click();
      await expect(page).toHaveURL(/\/estudiante/, { timeout: 30_000 });
      await dismissWelcomeIfPresent(page);

      await page.goto('/docente/gestion-academica');
      await expect(page).toHaveURL(/\/estudiante/, { timeout: 15_000 });

      const denied = await page.request.post(
        '/api/rec/academic/teachers/assign',
        {
          data: { teacherId: 1, groupId: 1, subjectId: 1 },
        },
      );
      expect(denied.status()).toBe(403);
    });
  });
});

test('P0: docente comparte la ayuda accesible y mantiene controles independientes', async ({
  page,
}) => {
  const fixture = loadE2eFixture();
  await page.goto('/docente/gestion-academica');
  await dismissWelcomeIfPresent(page);
  await expect(page.getByLabel('Grupo activo')).toContainText(
    fixture.teacherGroupLabel,
    { timeout: 20_000 },
  );
  const groupHelp = page.getByRole('button', {
    name: 'Información sobre cobertura del grupo',
  });
  await groupHelp.focus();
  await expect(
    page.locator('[role="tooltip"][data-state="open"]'),
  ).toContainText('Porcentaje de estudiantes');
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="tooltip"][data-state="open"]')).toHaveCount(
    0,
  );
  await page
    .getByRole('button', { name: displayName(fixture.users.nota) })
    .click();
  const subject = page.getByRole('button', {
    name: fixture.subject,
    exact: true,
  });
  await expect(subject).toHaveAttribute('aria-expanded', 'false');
  await subject.focus();
  await page.keyboard.press('Enter');
  await expect(subject).toHaveAttribute('aria-expanded', 'true');
  await expect(
    page.getByRole('button', { name: 'Nueva evaluación' }),
  ).toBeVisible();
  await expect(page.locator('button button')).toHaveCount(0);
});

test('P0: docente conserva borrador de nota al cambiar el filtro de período', async ({
  page,
}) => {
  const fixture = loadE2eFixture();
  await page.goto('/docente/gestion-academica');
  await dismissWelcomeIfPresent(page);
  await expect(page.getByLabel('Grupo activo')).toContainText(
    fixture.teacherGroupLabel,
    { timeout: 20_000 },
  );
  await page
    .getByRole('button', { name: displayName(fixture.users.nota) })
    .click();
  await page
    .getByRole('button', { name: fixture.subject, exact: true })
    .click();
  await page.getByRole('button', { name: 'Nueva evaluación' }).click();
  await page
    .getByPlaceholder('Título de la evaluación')
    .last()
    .fill('Borrador local QA');
  await page.getByPlaceholder('Nota').last().fill('4.25');
  const filter = page.getByLabel('Período (filtro)');
  await filter.selectOption('2');
  await filter.selectOption('all');
  await expect(
    page.getByPlaceholder('Título de la evaluación').last(),
  ).toHaveValue('Borrador local QA');
  await expect(page.getByPlaceholder('Nota').last()).toHaveValue('4.25');
});
