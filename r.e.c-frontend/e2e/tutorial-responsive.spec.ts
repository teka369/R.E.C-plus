import { expect, test } from '@playwright/test';

const widths = [320, 390, 768, 1024, 1440];

test.describe('Manual público: identificación y responsive', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const width of widths) {
    test(`la etiqueta del manual permanece dentro de su tarjeta a ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/tutorial');
      await expect(page).toHaveURL(/\/tutorial$/);

      const card = page.getByRole('heading', { name: 'Lectura', exact: true }).locator('..');
      const badge = card.getByText('Aquí estás', { exact: true });
      await expect(badge).toBeVisible();
      await expect.poll(async () => {
        const cardBox = await card.boundingBox();
        const badgeBox = await badge.boundingBox();
        if (!cardBox || !badgeBox) return false;
        return badgeBox.x >= cardBox.x - 1 && badgeBox.y >= cardBox.y - 1 &&
          badgeBox.x + badgeBox.width <= cardBox.x + cardBox.width + 1 &&
          badgeBox.y + badgeBox.height <= cardBox.y + cardBox.height + 1;
      }).toBe(true);
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= window.innerWidth + 1,
      )).toBe(true);
    });
  }
});
