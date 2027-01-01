import { expect, test, type Locator } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function assertMark(mark: Locator, compact = false) {
  await expect(mark).toBeVisible();
  await mark.scrollIntoViewIfNeeded();
  await expect(mark).toHaveAttribute('src', compact ? '/brand/rec-favicon.svg' : '/brand/rec-mark.svg');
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
    const palette = await page.locator('html').evaluate(node => {
      const style = getComputedStyle(node);
      const token = (name: string) => style.getPropertyValue(name).trim().toLowerCase();
      const luminance = (value: string) => {
        if (!/^#[0-9a-f]{6}$/.test(value)) throw new Error('Expected hex token, got ' + value);
        const rgb = [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16) / 255)
          .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
        return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
      };
      const contrast = (left: string, right: string) => {
        const l = luminance(token(left)), r = luminance(token(right));
        return (Math.max(l, r) + .05) / (Math.min(l, r) + .05);
      };
      return {
        brand: ['forest', 'gold', 'cream', 'sage', 'coral'].map(name => token('--rec-brand-' + name)),
        contrast: [
          contrast('--rec-primary', '--rec-text-on-primary'),
          contrast('--rec-primary-strong', '--rec-text-on-primary'),
          contrast('--rec-cta', '--rec-text-on-cta'),
          contrast('--rec-bg-base', '--rec-text-primary'),
          contrast('--rec-bg-elevated', '--rec-title'),
          contrast('--rec-bg-muted', '--rec-text-muted'),
        ],
      };
    });
    expect(palette.brand).toEqual(['#214f46', '#dfbe77', '#fff3d5', '#82b29e', '#c86750']);
    for (const ratio of palette.contrast) expect(ratio).toBeGreaterThanOrEqual(4.5);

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
    await expect(page.locator('link[rel="icon"][href="/brand/rec-favicon.svg"]')).toHaveCount(1);
    await expect.poll(() => page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = Array.from(document.fonts).filter(font => font.status === 'loaded').map(font => font.family.replace(/["']/g, ''));
      return loaded.includes('REC Brand Display') && loaded.includes('REC Brand Sans');
    })).toBe(true);
    await expect(page.locator('link[rel="apple-touch-icon"][href="/brand/rec-apple-touch.png"]')).toHaveAttribute('sizes', '180x180');
    const variant = colorScheme === 'dark' ? 'rec-education-dark.svg' : 'rec-education.svg';
    const lockup = await page.request.get(`/brand/${variant}`);
    expect(lockup.ok()).toBe(true);
    expect(await lockup.text()).toContain('<title id="title">R.E.C Education — Refuerzo Educativo Complementario</title>');
    const icon = await page.request.get('/brand/rec-apple-touch.png');
    expect(icon.ok()).toBe(true);
    const bytes = await icon.body();
    expect(bytes.readUInt32BE(16)).toBe(180);
    expect(bytes.readUInt32BE(20)).toBe(180);
    const social = page.locator('meta[property="og:image"]').first();
    await expect(social).toHaveAttribute('content', /opengraph-image\.png/);
    const socialPath = new URL((await social.getAttribute('content'))!, page.url()).pathname;
    await expect(page.locator('meta[name="twitter:image"]').first()).toHaveAttribute('content', /opengraph-image\.png/);
    const og = await page.request.get(socialPath);
    expect(og.ok()).toBe(true);
    const ogBytes = await og.body();
    expect(ogBytes.readUInt32BE(16)).toBe(1200);
    expect(ogBytes.readUInt32BE(20)).toBe(630);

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
  await assertMark(home.locator('[data-rec-mark]'), true);
  await toggle.click();
  await expect(home).not.toContainText('Inicio');
  await assertMark(home.locator('[data-rec-mark]'), true);
  const header = await home.evaluate(node => {
    const mark = node.getBoundingClientRect();
    const toggle = node.parentElement!.querySelector('[aria-label="Alternar sidebar"]')!.getBoundingClientRect();
    const container = node.parentElement!.getBoundingClientRect();
    return { separate: mark.right <= toggle.left + 1, inside: mark.left >= container.left && toggle.right <= container.right + 1 };
  });
  expect(header).toEqual({ separate: true, inside: true });
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(home).toContainText('Inicio');
  await assertMark(home.locator('[data-rec-mark]'), true);
  await expect(sidebar.getByRole('button', { name: 'Abrir navegación' })).toBeVisible();
  await expect(home).toHaveAttribute('href', '/');
});
