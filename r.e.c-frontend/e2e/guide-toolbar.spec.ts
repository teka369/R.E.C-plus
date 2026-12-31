import { expect, test, type Page, type Locator } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

const cases = [
  {
    role: 'profesor',
    path: 'docente',
    total: 10,
    actions: '#tour-docente-acciones',
  },
  {
    role: 'estudiante',
    path: 'estudiante',
    total: 9,
    actions: '#tour-est-acciones',
  },
] as const;

async function login(page: Page, item: (typeof cases)[number]) {
  const f = loadE2eFixture();
  const response = await page.context().request.post('/api/rec/auth/login', {
    data: { email: f.users[item.role].email, password: f.password },
  });
  expect(response.status()).toBe(201);
  const tokens = await response.json();
  expect(
    (
      await page.context().request.post('/api/auth/session', {
        data: {
          token: tokens.access_token,
          refreshToken: tokens.refresh_token,
        },
      })
    ).ok(),
  ).toBe(true);
  await page.addInitScript((path) => {
    const key = `recedu_${path}_tour_progress_v1`;
    if (!localStorage.getItem(key))
      localStorage.setItem(key, JSON.stringify({ panel: true }));
  }, item.path);
  // Independently exercise the countdown + sticky guide collision with a
  // realistic open-window response, not the state left by another test.
  await page.route('**/api/rec/recovery/config', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      json: {
        academicPeriodId: 1,
        active: true,
        startAt: new Date(Date.now() - 86_400_000).toISOString(),
        endAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
    });
  });
  await page.goto('/' + item.path);
  await dismissWelcomeIfPresent(page, 8_000);
}

async function expectReadable(locator: Locator) {
  const ratio = await locator.evaluate((element) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    const pixel = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    };
    const lum = ([r, g, b]: number[]) =>
      [r, g, b]
        .map((value) => {
          const v = value / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        })
        .reduce(
          (sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i],
          0,
        );
    const fg = pixel(getComputedStyle(element).color);
    let parent: Element | null = element;
    let bg = [255, 255, 255, 255];
    while (parent) {
      const candidate = pixel(getComputedStyle(parent).backgroundColor);
      if (candidate[3] === 255) {
        bg = candidate;
        break;
      }
      parent = parent.parentElement;
    }
    const [bright, dark] = [lum(bg), lum(fg)].sort((a, b) => b - a);
    return (bright + 0.05) / (dark + 0.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
}

for (const item of cases) {
  test.describe(`Guía compacta: ${item.path}`, () => {
    test.use({ hasTouch: true, reducedMotion: 'reduce' });

    test('progreso, dimensiones, controles táctiles y navegación por secciones', async ({
      page,
    }, testInfo) => {
      test.setTimeout(90_000);
      await login(page, item);
      const dock = page.getByRole('complementary', {
        name: `Guía ${item.path}`,
      });
      const toggle = dock.getByRole('button', { name: /secciones y voz/ });
      const replay = dock.getByRole('button', {
        name: 'Repetir guía de esta sección',
      });
      const progress = dock.getByRole('progressbar');
      await expect(progress).toHaveAttribute(
        'aria-valuenow',
        String(Math.round(100 / item.total)),
      );
      await expect(dock).toContainText(`1/${item.total}`);
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      const detailsId = await toggle.getAttribute('aria-controls');
      expect(detailsId).toBeTruthy();
      const details = dock.locator(`[id="${detailsId}"]`);
      await expect(details).toBeHidden();
      await expect(replay).toBeEnabled();
      await expect(page.locator('.driver-popover')).toHaveCount(0);

      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 760 });
        await expect
          .poll(async () => {
            const box = await dock.boundingBox();
            return box?.height ?? 1000;
          })
          .toBeLessThanOrEqual(90);
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
          )
          .toBe(true);
        const box = await dock.boundingBox();
        console.log('GUIDE', item.path, width, box?.height);
        expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect((await replay.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        if (width === 320)
          await testInfo.attach('compacta-320', {
            body: await page.screenshot(),
            contentType: 'image/png',
          });
      }

      await page.setViewportSize({ width: 320, height: 760 });
      await toggle.tap();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(details).toBeVisible();
      const countdown = page.locator('[data-recovery-countdown]');
      await expect(countdown).toBeVisible();
      await expect
        .poll(async () => {
          const banner = await countdown.boundingBox();
          const footer = await dock.boundingBox();
          return Boolean(
            banner && footer && banner.y + banner.height <= footer.y + 1,
          );
        })
        .toBe(true);
      await expect(dock.getByText(/Sección actual:/)).toBeVisible();
      await expect(
        details.getByRole('link', { name: /Panel .*guía completada/ }),
      ).toHaveAttribute('aria-current', 'location');
      const modules = details.getByRole('navigation', {
        name: 'Secciones de la guía',
      });
      await expect(modules.getByRole('link')).toHaveCount(item.total);
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1,
          ),
        )
        .toBe(true);
      expect((await dock.boundingBox())!.height).toBeLessThan(760 / 2);
      await testInfo.attach('expandida-320', {
        body: await page.screenshot(),
        contentType: 'image/png',
      });
      // Match the real theme provider's system setting in light and dark.
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        await expect
          .poll(() =>
            page.evaluate(() =>
              document.documentElement.classList.contains('dark'),
            ),
          )
          .toBe(colorScheme === 'dark');
        for (const control of [
          replay,
          toggle,
          dock.getByText(`1/${item.total} · ${Math.round(100 / item.total)}%`, {
            exact: true,
          }),
          modules.getByRole('link', { name: /Panel .*guía completada/ }),
          modules.getByRole('link', { name: 'Materiales, guía pendiente' }),
          details.getByRole('button', { name: 'Silenciar voz' }),
        ])
          await expectReadable(control);
        if (colorScheme === 'dark') {
          await testInfo.attach('expandida-oscura-320', {
            body: await page.screenshot(),
            contentType: 'image/png',
          });
        }
      }
      await page.emulateMedia({ colorScheme: 'light' });
      const mute = details.getByRole('button', { name: 'Silenciar voz' });
      await mute.tap();
      await expect(
        details.getByRole('button', { name: 'Activar voz' }),
      ).toBeVisible();
      await details.getByRole('button', { name: 'Activar voz' }).focus();
      await page.keyboard.press('Escape');
      await expect(details).toBeHidden();
      await expect(toggle).toBeFocused();
      await toggle.press('Enter');
      await expect(details).toBeVisible();
      await expect(
        details.getByRole('button', { name: 'Activar voz' }),
      ).toBeVisible();
      await modules
        .getByRole('link', { name: 'Materiales, guía pendiente' })
        .tap();
      await expect(page).toHaveURL(
        new RegExp('/' + item.path + '/materiales$'),
      );
      await expect(details).toBeHidden();
      await expect(progress).toHaveAttribute(
        'aria-valuenow',
        String(Math.round(100 / item.total)),
      );
      await expect(page.locator('.driver-popover')).toHaveCount(0);
      await toggle.tap();
      await expect(
        modules.getByRole('link', { name: 'Materiales, guía pendiente' }),
      ).toHaveAttribute('aria-current', 'location');
      await expect(
        details.getByRole('button', { name: 'Activar voz' }),
      ).toBeVisible();

      // Landscape / on-screen keyboard: footer becomes normal document content.
      await page.setViewportSize({ width: 760, height: 390 });
      await expect(dock).toHaveCSS('position', 'static');
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              getComputedStyle(document.documentElement).scrollPaddingBottom,
          ),
        )
        .toBe('0px');
    });

    test('foco no tapado, preferencia persistente y replay del tour real', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 390, height: 760 });
      await login(page, item);
      const dock = page.getByRole('complementary', {
        name: `Guía ${item.path}`,
      });
      await expect(dock).toBeVisible();
      const target = page.locator(item.actions).getByRole('link').first();
      await expect(target).toBeVisible();
      // Put a real dashboard link under the sticky footer, then focus it
      // without native scrolling to verify the dock's focus recovery.
      const covered = await target.evaluate((element) => {
        const footer = document
          .querySelector('.rec-guide-dock')!
          .getBoundingClientRect();
        const rect = element.getBoundingClientRect();
        window.scrollBy(
          0,
          rect.top + rect.height / 2 - (footer.top + footer.height / 2),
        );
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        return Boolean(hit?.closest('.rec-guide-dock'));
      });
      expect(covered).toBe(true);
      await target.evaluate((element: HTMLElement) =>
        element.focus({ preventScroll: true }),
      );
      await expect
        .poll(() =>
          target.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            return element.contains(
              document.elementFromPoint(
                rect.left + rect.width / 2,
                rect.top + rect.height / 2,
              ),
            );
          }),
        )
        .toBe(true);
      const checkbox = page.getByRole('checkbox', { name: 'Mostrar barra' });
      await checkbox.uncheck();
      await expect(dock).toHaveCount(0);
      await expect
        .poll(() =>
          page.evaluate(() =>
            document.documentElement.style.getPropertyValue(
              '--rec-guide-scroll-space',
            ),
          ),
        )
        .toBe('');
      await page.reload();
      await expect(checkbox).not.toBeChecked();
      await expect(dock).toHaveCount(0);
      await checkbox.check();
      await expect(dock).toBeVisible();
      await expect(checkbox).toBeChecked();
      await page.reload();
      await expect(dock).toBeVisible();
      await expect(checkbox).toBeChecked();

      await page.setViewportSize({ width: 1440, height: 900 });
      await dock
        .getByRole('button', { name: /mostrar secciones y voz/ })
        .click();
      await dock.getByRole('button', { name: 'Silenciar voz' }).click();
      await dock
        .getByRole('button', { name: 'Repetir guía de esta sección' })
        .click();
      await expect(
        page.locator('.driver-popover.recedu-driver-tour-popover'),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        dock.getByRole('button', { name: /secciones y voz/ }),
      ).toHaveAttribute('aria-expanded', 'false');
      await page.locator('.driver-popover-close-btn').click();
      await expect(page.locator('.driver-popover')).toHaveCount(0);
    });
  });
}
