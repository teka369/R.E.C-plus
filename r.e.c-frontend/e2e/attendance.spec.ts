import { test, expect } from '@playwright/test';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';
import { displayName, loadE2eFixture } from './fixtures/load-fixture';

test('Las faltas se guardan una vez por materia y no se trasladan al primer corte', async ({ page }) => {
  test.setTimeout(60_000);
  const fixture = loadE2eFixture();
  const student = displayName(fixture.users.asistencia);
  const filter = page.getByLabel('Corte (filtro)');
  const justified = page.getByRole('spinbutton', { name: 'Justificadas', exact: true });
  const unjustified = page.getByRole('spinbutton', { name: 'Injustificadas', exact: true });

  async function open() {
    await dismissWelcomeIfPresent(page);
    await expect(page.getByLabel('Grupo activo')).toContainText(fixture.teacherGroupLabel, { timeout: 20_000 });
    await page.getByRole('button', { name: student }).click();
    await page.getByRole('button', { name: fixture.subject, exact: true }).click();
    await expect(page.getByText('Inasistencias acumuladas de la materia')).toBeVisible();
  }

  async function save(count: number) {
    const request = page.waitForRequest(req =>
      req.method() === 'POST' && req.url().includes('/performance/groups/') && req.url().endsWith('/academic'),
    );
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    expect((await request).postDataJSON()).toMatchObject({
      inasistenciasJustificadas: 3,
      inasistenciasInjustificadas: count,
    });
    await expect(page.getByText('Gestión académica actualizada correctamente')).toBeVisible();
  }

  await page.goto('/docente/gestion-academica');
  await open();
  await filter.selectOption('2');
  await justified.fill('3');
  await unjustified.fill('2');
  await filter.selectOption('4');
  await expect(justified).toHaveValue('3');
  await save(2);

  await page.reload();
  await open();
  for (const slot of ['all', '1', '2', '3', '4']) {
    await filter.selectOption(slot);
    await expect(justified).toHaveValue('3');
    await expect(unjustified).toHaveValue('2');
    await expect(page.getByText('Total acumulado: 5', { exact: true })).toBeVisible();
  }
  await unjustified.fill('1');
  await save(1);
  await page.reload();
  await open();
  await expect(justified).toHaveValue('3');
  await expect(unjustified).toHaveValue('1');
  await expect(page.getByText('Total acumulado: 4', { exact: true })).toBeVisible();
});
