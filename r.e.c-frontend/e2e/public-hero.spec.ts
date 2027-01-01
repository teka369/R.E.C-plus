import { expect, test } from '@playwright/test';

const formerHeroPhoto =
  /hero-mobile-|hero-unsplash-|books-bookstore-book-reading|educacion-chile|engaging-lectures|iStock-|64481f3d|How-to-Improve-Student-Engagement|universidad-autonoma-facultad/;

test('public landing works without JavaScript; access and explanation are immediate', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await page.goto('/');
    const hero = page.getByTestId('public-hero');
    await expect(hero.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(hero.getByRole('link', { name: 'Entrar como estudiante o docente' })).toHaveAttribute('href', '/login');
    await expect(hero.getByRole('link', { name: 'Acceso secretaría' })).toHaveAttribute('href', '/acceso-secretaria');
    await expect(hero.getByRole('link', { name: 'Hablar con el equipo' })).toHaveAttribute('href', '/Contacto');
    await expect(hero.getByRole('heading', { name: 'Cada rol, su momento.' })).toBeVisible();
    await expect(hero.getByRole('listitem')).toHaveCount(3);
    await expect(hero.getByText('Ejemplo de flujo académico, no datos reales.')).toBeVisible();
  } finally {
    await context.close();
  }
});

for (const width of [320, 390, 768, 1440]) {
  test(`public hero fits ${width}px with reduced motion and visible access`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const photoRequests: string[] = [];
    page.on('request', request => {
      if (formerHeroPhoto.test(decodeURIComponent(request.url()))) {
        photoRequests.push(request.url());
      }
    });
    await page.goto('/');
    const hero = page.getByTestId('public-hero');
    const actions = hero.getByTestId('hero-actions');
    await expect(actions).toHaveCSS('opacity', '1');
    await expect(hero.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(actions.getByRole('link', { name: 'Entrar como estudiante o docente' })).toBeVisible();
    await expect(hero.getByRole('listitem')).toHaveCount(3);

    const geometry = await hero.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const visible = Array.from(element.querySelectorAll('h1, h2, li, a'));
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        clipped: visible.some(node => {
          const box = node.getBoundingClientRect();
          return box.left < bounds.left - 1 || box.right > bounds.right + 1;
        }),
        animation: getComputedStyle(element.querySelector('[data-testid="journey-emblem"]')!).animationName,
      };
    });
    expect(geometry.overflow).toBe(false);
    expect(geometry.clipped).toBe(false);
    expect(geometry.animation).toBe('none');
    await expect(hero.getByTestId('journey-emblem')).toHaveCSS('background-image', /rec-mark\.svg/);

    // Covers the old 5.2-second autoplay period on desktop. Other viewports
    // verify the SSR/hydration path without artificially extending the suite.
    if (width === 1440) {
      await page.waitForTimeout(5500);
      await expect(actions).toHaveCSS('opacity', '1');
    }
    expect(photoRequests).toEqual([]);
    await expect(hero.locator('img')).toHaveCount(0);

    const entry = actions.getByRole('link', { name: 'Entrar como estudiante o docente' });
    await entry.focus();
    await expect(entry).toBeFocused();
  });
}

test('desktop uses progressive decorative scroll motion without hiding content', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const hero = page.getByTestId('public-hero');
  const actions = hero.getByTestId('hero-actions');
  const emblem = hero.getByTestId('journey-emblem');
  await expect(actions).toHaveCSS('opacity', '1');
  const support = await page.evaluate(() => CSS.supports('animation-timeline: view()'));
  if (support) {
    const animation = await emblem.evaluate(node => getComputedStyle(node).animationName);
    expect(animation).not.toBe('none');
  }
  await page.evaluate(() => window.scrollTo(0, 180));
  await expect(actions).toHaveCSS('opacity', '1');
  await expect(hero.getByRole('listitem')).toHaveCount(3);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(actions.getByRole('link', { name: 'Acceso secretaría' })).toBeVisible();
});
