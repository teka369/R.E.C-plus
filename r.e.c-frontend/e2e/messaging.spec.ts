import { test, expect } from '@playwright/test';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';
import { loadE2eFixture } from './fixtures/load-fixture';

test.describe('Observaciones (PROFESOR → ESTUDIANTE)', () => {
  test('crea una observación y sigue en el listado tras recargar', async ({
    page,
  }) => {
    const fixture = loadE2eFixture();
    const title = `E2E feedback ${Date.now()}`;
    const content = 'Observación E2E persistida en el listado del grupo.';

    await page.goto('/docente/feedback');
    await dismissWelcomeIfPresent(page);
    await expect(page.getByRole('button', { name: 'Nueva observación' })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole('button', { name: 'Nueva observación' }).click();
    await expect(page.getByRole('heading', { name: 'Nueva observación' })).toBeVisible();

    const form = page.locator('#feedback-form');
    const studentOption = `${fixture.users.nota.nombres} ${fixture.users.nota.apellidos}`;
    await expect(
      form.getByLabel('Estudiante').locator('option', { hasText: studentOption }),
    ).toHaveCount(1);
    await form.getByLabel('Estudiante').selectOption({ label: studentOption });
    await form.getByLabel('Título').fill(title);
    await form
      .getByLabel('Contenido')
      .fill(content);
    await page.getByRole('button', { name: 'Crear observación' }).click();

    await expect(page.getByText('Observación creada correctamente')).toBeVisible();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: title })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(content)).toBeVisible();
  });
});
