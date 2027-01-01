import { expect, test, type Locator } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function assertMark(mark: Locator) {
  await expect(mark).toBeVisible();
  await mark.scrollIntoViewIfNeeded();
  await expect(mark).toHaveAttribute('src', '/brand/rec-mark.svg');
  await expect(mark).toHaveAttribute('alt', '');
  await expect(mark).toHaveAttribute('aria-hidden', 'true');
  await expect(mark).toHaveCSS('filter', 'none');
  await expect.poll(() => mark.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
}

for (const { width, colorScheme } of [
  { width: 320, colorScheme: 'light' as const },
  { width: 390, colorScheme: 'dark' as const },
  { width: 1440, colorScheme: 'dark' as const },
]) {
  test(`REC Education: marca pública ${width}px / ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const legacyImages: string[] = [];
    page.on('request', request => {
      if (/logo(?:2)?\.webp/.test(decodeURIComponent(request.url()))) legacyImages.push(request.url());
    });
    await page.goto('/');
    const nav = page.locator('.rec-nav-glass');
    const home = nav.getByRole('link', { name: 'Ir a inicio' });
    await expect(home).toHaveAttribute('href', '/');
    await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme));
    await assertMark(home.locator('[data-rec-mark]'));
    await assertMark(page.locator('footer [data-rec-mark]'));
    const signature = page.getByTestId('rec-brand-signature');
    await assertMark(signature.locator('[data-rec-mark]'));
    for (const container of [home, page.locator('footer'), signature]) {
      const wordmark = container.locator('[data-rec-wordmark]');
      await expect(wordmark.getByText('R·E·C', { exact: true })).toBeVisible();
      await expect(wordmark.getByText('EDUCATION', { exact: true })).toBeVisible();
      await expect(wordmark.getByText('R.E.C Education', { exact: true })).toHaveClass('sr-only');
    }
    const stacked = await signature.evaluate(node => {
      const mark = node.querySelector('[data-rec-mark]')!.getBoundingClientRect();
      const name = node.querySelector('[data-rec-wordmark]')!.getBoundingClientRect();
      return mark.bottom <= name.top && Math.abs((mark.left + mark.right) - (name.left + name.right)) < 2;
    });
    expect(stacked).toBe(true);
    await expect(page.locator('link[rel="icon"][href="/brand/rec-mark.svg"]')).toHaveCount(1);
    await expect(page.locator('link[rel="apple-touch-icon"][href="/brand/rec-apple-touch.png"]')).toHaveAttribute('sizes', '180x180');
    const variant = colorScheme === 'dark' ? 'rec-education-dark.svg' : 'rec-education.svg';
    const lockup = await page.request.get(`/brand/${variant}`);
    expect(lockup.ok()).toBe(true);
    expect(await lockup.text()).toContain('<title id="title">R.E.C Education</title>');
    const icon = await page.request.get('/brand/rec-apple-touch.png');
    expect(icon.ok()).toBe(true);
    const bytes = await icon.body();
    expect(bytes.readUInt32BE(16)).toBe(180);
    expect(bytes.readUInt32BE(20)).toBe(180);
    if (width < 768) {
      await nav.getByRole('button', { name: 'Abrir menú' }).click();
      const drawer = page.locator('aside').getByRole('link', { name: 'Ir a inicio' });
      await assertMark(drawer.locator('[data-rec-mark]'));
      await expect(drawer.locator('[data-rec-wordmark]').getByText('EDUCATION', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Cerrar menú' }).click();
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect(legacyImages).toEqual([]);
  });
}

test('marca REC en el shell docente conserva navegación al colapsar y en móvil', async ({ page, context }) => {
  const f = loadE2eFixture();
  const res = await context.request.post('/api/rec/auth/login', {
    data: { email: f.users.profesor.email, password: f.password },
  });
  expect(res.status()).toBe(201);
  const pair = await res.json();
  expect((await context.request.post('/api/auth/session', {
    data: { token: pair.access_token, refreshToken: pair.refresh_token },
  })).ok()).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/docente');
  await dismissWelcomeIfPresent(page, 7_000);
  const sidebar = page.locator('.rec-sidebar');
  const home = sidebar.getByRole('link', { name: 'Ir a inicio' });
  const toggle = sidebar.getByRole('button', { name: 'Alternar sidebar' });
  await assertMark(home.locator('[data-rec-mark]'));
  await toggle.click();
  await expect(home).not.toContainText('Inicio');
  await assertMark(home.locator('[data-rec-mark]'));
  const header = await home.evaluate(node => {
    const mark = node.getBoundingClientRect();
    const toggle = node.parentElement!.querySelector('[aria-label="Alternar sidebar"]')!.getBoundingClientRect();
    const container = node.parentElement!.getBoundingClientRect();
    return { separate: mark.right <= toggle.left + 1, inside: mark.left >= container.left && toggle.right <= container.right + 1 };
  });
  expect(header).toEqual({ separate: true, inside: true });
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(home).toContainText('Inicio');
  await assertMark(home.locator('[data-rec-mark]'));
  await expect(sidebar.getByRole('button', { name: 'Abrir navegación' })).toBeVisible();
  await expect(home).toHaveAttribute('href', '/');
});
