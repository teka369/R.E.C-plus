import { test, expect } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

test.describe('Asignación de materias (SECRETARIA)', () => {
  test('asigna E2E Libre y la relación persiste en escritorio y móvil', async ({ page }) => {
    const fixture = loadE2eFixture();
    const assignmentLabel = `${fixture.spareSubject} · ${fixture.groupOptionLabel}`;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/secretaria/docentes');
    const row = page.getByRole('row', { name: fixture.users.profesorLibre.email });
    await expect(row).toBeVisible({ timeout: 20_000 });

    // The fixture starts with an unassigned teacher. Check the actual relation
    // before creating it so reruns can verify persistence without duplicating it.
    await row.getByRole('button', { name: 'Ver asignaciones' }).click();
    const list = row.getByRole('list', { name: 'Asignaciones' });
    await expect(list).toBeAttached();
    await expect(row.getByText('Cargando asignaciones…')).toHaveCount(0);
    if ((await list.getByText(assignmentLabel, { exact: true }).count()) === 0) {
      await row.getByLabel('Grupo', { exact: true }).selectOption({ label: fixture.groupOptionLabel });
      const subject = row.getByLabel('Materia', { exact: true });
      await expect(subject.locator('option', { hasText: fixture.spareSubject })).toHaveCount(1);
      await subject.selectOption({ label: fixture.spareSubject });
      await row.getByRole('button', { name: 'Asignar materia' }).click();
      await expect(row.getByText('Asignado correctamente')).toBeVisible();
    }
    await expect(list.getByText(assignmentLabel, { exact: true })).toBeVisible();
    await expect(list.getByText(assignmentLabel, { exact: true })).toHaveCount(1);

    // Real server-backed persistence, not only optimistic assignment state.
    await page.reload();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.getByRole('button', { name: 'Ver asignaciones' }).click();
    await expect(list.getByText(assignmentLabel, { exact: true })).toBeVisible();
    await expect(list.getByText(assignmentLabel, { exact: true })).toHaveCount(1);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    const card = page.getByRole('listitem').filter({ hasText: fixture.users.profesorLibre.email });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await card.getByText('Acciones', { exact: true }).click();
    await card.getByRole('button', { name: 'Ver asignaciones' }).click();
    await expect(card.getByRole('list', { name: 'Asignaciones' }).getByText(assignmentLabel, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
