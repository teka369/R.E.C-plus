import { test, expect } from '@playwright/test';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';
import { loadE2eFixture } from './fixtures/load-fixture';

test.describe('Reporte académico del estudiante', () => {
  test('muestra la materia, la nota 3.70 y la observación sembrada', async ({
    page,
  }) => {
    const fixture = loadE2eFixture();
    await page.goto('/estudiante/gestion-academica');
    await dismissWelcomeIfPresent(page);
    const subject = page.getByRole('button', {
      name: fixture.subject,
      exact: true,
    });
    await expect(subject).toBeVisible({ timeout: 20_000 });
    await subject.click();
    await expect(
      page.getByText(`Nota final registrada: ${fixture.report.notaFinalText}`),
    ).toBeVisible();
    await expect(page.getByText(fixture.report.observaciones)).toBeVisible();
  });
});

test('P0: notas sin período permanecen consultables sin contaminar las notas actuales', async ({page}) => {
  const fixture = loadE2eFixture();
  await page.goto('/estudiante/gestion-academica');
  await dismissWelcomeIfPresent(page);
  const current = page.getByRole('button',{name:fixture.subject,exact:true});
  await expect(current).toHaveAccessibleDescription(/3\.70/);
  const legacy = page.locator('details').filter({hasText:'Registros anteriores sin período confirmado'});
  await expect(legacy).toBeVisible();
  await legacy.locator('summary').click();
  await expect(legacy).toContainText('Nota final: 1.25');
  await expect(legacy).toContainText('Inasistencias: 9');
  await expect(page.locator('#tour-est-ges-kpis')).not.toContainText('9 inasistencias');
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
  }
});
test('P0: la tarjeta académica no anida controles ni causa errores de hidratación', async ({
  page,
}) => {
  const fixture = loadE2eFixture();
  const errors: string[] = [];
  page.on('console', (message) => {
    if (
      /(<button>.*(descendant|contain|nested)|hydration)/i.test(message.text())
    )
      errors.push(message.text());
  });
  page.on('pageerror', (error) => {
    if (/hydration/i.test(error.message)) errors.push(error.message);
  });
  await page.goto('/estudiante/gestion-academica');
  await dismissWelcomeIfPresent(page);
  await expect(page.getByRole('button', { name: fixture.subject, exact: true })).toBeVisible({
    timeout: 20_000,
  });
  expect({
    nestedButtons: await page.locator('button button').count(),
    hydrationErrors: errors,
  }).toEqual({
    nestedButtons: 0,
    hydrationErrors: [],
  });
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`P0: ayuda de cobertura y tarjeta accesible a ${width}px`, async ({
    page,
  }, testInfo) => {
    const fixture = loadE2eFixture();
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 760 });
    await page.goto('/estudiante/gestion-academica');
    await dismissWelcomeIfPresent(page);
    const card = page.getByRole('button', {
      name: fixture.subject,
      exact: true,
    });
    const help = page.getByRole('button', {
      name: `Cobertura 100% de ${fixture.subject}: información`,
      exact: true,
    });
    const tip = page.locator('[role="tooltip"][data-state="open"]');
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card).toHaveAttribute('aria-expanded', 'false');
    await expect(card).toHaveAccessibleDescription(/3\.70/);
    // Real computed colors (including color-mix), not merely CSS tokens.
    const contrast = await help.evaluate((element) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!;
      const pixel = (color: string) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      };
      const luminance = ([r, g, b]: number[]) =>
        [r, g, b]
          .map((value) => {
            const v = value / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          })
          .reduce(
            (sum, value, index) =>
              sum + value * [0.2126, 0.7152, 0.0722][index],
            0,
          );
      const foreground = pixel(getComputedStyle(element).color);
      let parent: Element | null = element;
      let background = [255, 255, 255, 255];
      while (parent) {
        const candidate = pixel(getComputedStyle(parent).backgroundColor);
        if (candidate[3] === 255) {
          background = candidate;
          break;
        }
        parent = parent.parentElement;
      }
      const [bright, dark] = [
        luminance(foreground),
        luminance(background),
      ].sort((a, b) => b - a);
      return (bright + 0.05) / (dark + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    const controls = await card.getAttribute('aria-controls');
    expect(controls).toBeTruthy();
    const panel = page.locator(`[id="${controls}"]`);
    await expect(panel).toBeHidden();

    await help.focus();
    await expect
      .poll(() =>
        help.evaluate((element) => {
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
    await expect(tip).toContainText('100%: esta materia');
    await expect(card).toHaveAttribute('aria-expanded', 'false');
    const box = await tip.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(
      (width === 1440 ? 900 : 760) + 1,
    );
    expect(
      await tip.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
    ).toBe(true);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth + 1,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`coverage-${width}.png`),
    });
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await expect(help).toBeFocused();
    await expect(card).toHaveAttribute('aria-expanded', 'false');

    if (width === 1440) {
      await card.focus();
      await help.hover();
      await expect(tip).toBeVisible();
      await tip.hover();
      await expect(tip).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(tip).toHaveCount(0);
    }

    await card.focus();
    await page.keyboard.press('Enter');
    await expect(card).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toBeVisible();
    await expect(panel.getByText(fixture.report.observaciones)).toBeVisible();
    if (width === 1440) {
      await panel.getByRole('button', { name: 'Simular', exact: true }).click();
      await panel
        .getByRole('button', { name: 'Agregar nota hipotética' })
        .click();
      await panel.locator('input[type="number"]').last().fill('4');
      await expect(panel.getByText('Promedio simulado')).toBeVisible();
      await panel.getByRole('button', { name: 'Salir', exact: true }).click();
      await expect(panel.getByText('Promedio simulado')).toHaveCount(0);
      await page.getByLabel('Corte (filtro)').selectOption('1');
      await expect(
        page.getByRole('button', {
          name: `Cobertura 0% de ${fixture.subject}: información`,
          exact: true,
        }),
      ).toBeVisible();
      await page.getByLabel('Corte (filtro)').selectOption('all');
      await expect(help).toBeVisible();
    }
    await card.focus();
    await page.keyboard.press('Space');
    await expect(card).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toBeHidden();
  });
}

test.describe('P0 ayuda táctil', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test('un toque muestra la explicación sin expandir; otro la cierra', async ({
    page,
  }) => {
    const fixture = loadE2eFixture();
    await page.goto('/estudiante/gestion-academica');
    await dismissWelcomeIfPresent(page);
    const card = page.getByRole('button', {
      name: fixture.subject,
      exact: true,
    });
    const help = page.getByRole('button', {
      name: `Cobertura 100% de ${fixture.subject}: información`,
      exact: true,
    });
    const tip = page.locator('[role="tooltip"][data-state="open"]');
    await expect(help).toBeVisible({ timeout: 20_000 });
    await help.tap();
    await expect(tip).toBeVisible();
    await expect(card).toHaveAttribute('aria-expanded', 'false');
    await help.tap();
    await expect(tip).toHaveCount(0);
    await help.tap();
    await expect(tip).toBeVisible();
    await card.tap();
    await expect(tip).toHaveCount(0);
    await expect(card).toHaveAttribute('aria-expanded', 'true');
  });
});

test('Cortes sin notas, ajuste manual y máximo real con una actividad pendiente', async ({ page }) => {
  const fixture = loadE2eFixture();
  await page.route(/\/performance\/students\/\d+\/academic\?v=2$/, async route => {
    const response = await route.fetch();
    const data = await response.json();
    const record = data.records.find((r: { subject: { nombre: string } }) => r.subject.nombre === fixture.subject);
    record.evaluaciones = [{ title: 'Taller', grade: 2, weight: 80, termSlot: 1, orden: 1 }];
    Object.assign(record, { notaFinal: 3.7, finalSource: 'OVERRIDE', finalOverride: 3.7 });
    await route.fulfill({ response, json: { ...data, termSlotsAvailable: [1, 2] } });
  });
  await page.goto('/estudiante/gestion-academica');
  await dismissWelcomeIfPresent(page);
  const card = page.getByRole('button', { name: fixture.subject, exact: true });
  const filter = page.getByLabel('Corte (filtro)');
  await expect(card).toHaveAccessibleDescription(/3\.70/);
  await card.click();
  await filter.selectOption('2');
  await expect(card).toHaveAccessibleDescription(/Sin nota/);
  await filter.selectOption('1');
  await expect(card).toHaveAccessibleDescription(/2\.00/);
  await page.getByRole('button', { name: 'Simular', exact: true }).click();
  await page.getByRole('button', { name: 'Agregar nota hipotética' }).click();
  await page.getByLabel('Peso simulado de Hipotética 2').fill('20');
  await expect(page.getByText(/el máximo posible es 2\.60/)).toBeVisible();
  await page.getByLabel('Nota simulada de Hipotética 2').fill('4');
  await expect(page.getByText('2.40', { exact: true })).toBeVisible();
  await filter.selectOption('all');
  await expect(card).toHaveAccessibleDescription(/3\.70/);
  await expect(page.getByText('Promedio simulado')).toHaveCount(0);
});

test('P0 competencias: cabecera y boletín respetan pesos, corte vacío y definitiva cero', async ({ page }) => {
  await page.route(/\/performance\/students\/\d+\/academic\?v=2$/, async route => {
    const response = await route.fetch();
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    await route.fulfill({ response, json: {
      ...body,
      gradingMode: 'COMPETENCY',
      competencyWeights: { COGNITIVE: 20, PROCEDURAL: 80, ATTITUDINAL: 0, SELF_EVAL: 0, CO_EVAL: 0 },
      summary: { ...body.summary, promedioGeneral: 0, materiasConRegistro: 1 },
      records: [{
        ...body.records[0],
        subject: { id: 987, nombre: 'Competencias QA' },
        notaFinal: 0, promedioMateria: 4.4, finalSource: 'OVERRIDE', finalOverride: 0,
        evaluaciones: [
          { title: 'Cognitivo QA', orden: 1, termSlot: 1, grade: 2, weight: 80, competencyCategory: 'COGNITIVE' },
          { title: 'Procedimental QA', orden: 2, termSlot: 1, grade: 5, weight: 20, competencyCategory: 'PROCEDURAL' },
          { title: 'Sin categoría QA', orden: 3, termSlot: 2, grade: 5, weight: 100, competencyCategory: null },
        ],
      }],
    } });
  });
  await page.goto('/estudiante/gestion-academica');
  await dismissWelcomeIfPresent(page);
  const card = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Competencias QA' }) });
  const filter = page.getByLabel('Corte (filtro)');
  const kpis = page.locator('#tour-est-ges-kpis');
  await expect(card.locator('header')).toContainText('Nota final: 0.00');
  await expect(kpis).toContainText('Promedio general 0.00');
  await filter.selectOption('1');
  await expect(card.locator('header')).toContainText('Promedio del corte: 4.40');
  await expect(kpis).toContainText('4.40');
  await expect(card.getByText('Nota final: 0.00')).toHaveCount(0);
  await filter.selectOption('2');
  await expect(card.locator('header')).toContainText('Promedio del corte: —');
  await expect(kpis).toContainText('0 materias con nota');
  await filter.selectOption('all');
  await expect(card.locator('header')).toContainText('Nota final: 0.00');
});

test('T015 historial sin política verificada conserva notas sin recalcular ni simular', async ({ page }) => {
  const fixture = loadE2eFixture();
  await page.route(/\/performance\/students\/\d+\/academic\?v=2$/, async route => {
    const response = await route.fetch();
    const data = await response.json();
    const record = data.records.find((r: { subject: { nombre: string } }) => r.subject.nombre === fixture.subject);
    record.evaluaciones = [{ title: 'Taller histórico', grade: 2, weight: 80, termSlot: 1, orden: 1 }];
    Object.assign(record, { notaFinal: 4, promedioMateria: null, finalSource: 'OVERRIDE', finalOverride: 4 });
    const historical = {
      ...data, records: [record], gradingPolicyStatus: 'UNVERIFIED',
      academicPeriod: { ...data.academicPeriod, estado: 'CLOSED' },
      summary: { ...data.summary, promedioGeneral: null },
      gradingMode: undefined, competencyWeights: undefined, simulatorInputs: undefined,
    };
    await route.fulfill({ response, json: historical });
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/estudiante/gestion-academica');
  await dismissWelcomeIfPresent(page);
  await expect(page.getByText(/no tiene una política de calificación verificada/)).toBeVisible();
  await expect(page.getByRole('heading', { name: fixture.subject, exact: true })).toBeVisible();
  await expect(page.getByText('Definitiva registrada: 4.00')).toBeVisible();
  await expect(page.getByText('Taller histórico: 2.00')).toBeVisible();
  await expect(page.getByLabel('Corte (filtro)')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Simular', exact: true })).toHaveCount(0);
  await expect(page.locator('#tour-est-ges-kpis')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
