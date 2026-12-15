import { createTheme, expect, startLiveTimer, test } from '../fixtures.js';

async function dismissSeedPrompt(page) {
  const startWithoutData = page.getByRole('button', { name: 'Empezar sin datos' });
  // El aviso depende de la carga de sesiones: se espera un momento a que
  // aparezca antes de decidir que no hay nada que descartar.
  await startWithoutData.waitFor({ state: 'visible', timeout: 2000 }).catch(() => {});
  if (await startWithoutData.isVisible()) {
    await startWithoutData.click();
    await expect(page.getByRole('dialog', { name: 'Datos de ejemplo' })).toBeHidden();
  }
}

async function openApp(page) {
  await page.clock.install({ time: new Date('2026-12-03T10:00:00') });
  await page.goto('/');
  await page.getByRole('button', { name: 'Registrar clase en vivo' }).waitFor();
  await dismissSeedPrompt(page);
}

test('inicia, pausa, continúa, recarga, cruza el umbral y finaliza la clase', async ({ page }) => {
  await openApp(page);
  await createTheme(page, 'Matemáticas');
  await startLiveTimer(page, { themeName: 'Matemáticas', notes: 'Clase en vivo' });

  const card = page.getByRole('region', { name: 'Cronómetro de clase en vivo' });
  await expect(card.getByRole('timer')).toHaveText('00:00:00');
  await expect(card.getByText('En marcha', { exact: true })).toBeVisible();
  await expect(card.getByText('Menos de 15 min')).toBeVisible();

  await page.clock.fastForward(60_000);
  await expect(card.getByRole('timer')).toHaveText('00:01:00');

  await card.getByRole('button', { name: 'Expandir controles del cronómetro' }).click();
  await card.getByRole('button', { name: 'Pausar' }).click();
  await expect(card.getByText('En pausa', { exact: true })).toBeVisible();

  await page.clock.fastForward(60_000);
  await expect(card.getByRole('timer')).toHaveText('00:01:00');

  await card.getByRole('button', { name: 'Continuar' }).click();
  await expect(card.getByText('En marcha', { exact: true })).toBeVisible();

  // De 1:00 a 14:29; luego un segundo más para cruzar el mínimo.
  await page.clock.fastForward(809_000);
  await expect(card.getByRole('timer')).toHaveText('00:14:29');
  await expect(card.getByText('Menos de 15 min')).toBeVisible();

  await page.clock.fastForward(1_000);
  await expect(card.getByRole('timer')).toHaveText('00:14:30');
  await expect(card).toHaveClass(/live-timer--ready/);
  await expect(card.getByText('Menos de 15 min')).toHaveCount(0);
  await expect(card.getByText('Duración válida')).toHaveCount(0);

  await page.reload();
  await dismissSeedPrompt(page);

  const restored = page.getByRole('region', { name: 'Cronómetro de clase en vivo' });
  await expect(page.getByText(/El cronómetro se ha restaurado en pausa/)).toBeVisible();
  // La recarga mientras corre puede añadir el segundo que tarda en dispararse
  // `pagehide`; el tiempo restaurado debe seguir siendo 14:30 o 14:31.
  await expect(restored.getByRole('timer')).toHaveText(/^00:14:3[01]$/);
  await expect(restored.getByText('En pausa', { exact: true })).toBeVisible();

  // Tras recargar la tarjeta está expandida sin foco; un clic fuera la contrae.
  await page.getByRole('heading', { name: 'StudyTrack' }).click();
  await expect(
    restored.getByRole('button', { name: 'Expandir controles del cronómetro' }),
  ).toBeVisible();

  await restored.getByRole('button', { name: 'Expandir controles del cronómetro' }).click();
  await restored.getByRole('button', { name: 'Finalizar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Finalizar clase' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('15m')).toBeVisible();
  await expect(dialog.getByLabel('Temática', { exact: true })).toHaveValue(/.+/);
  await dialog.getByLabel(/Observaciones/).fill('Nota final');
  await dialog.getByRole('button', { name: 'Guardar' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Registrar clase en vivo' })).toBeVisible();

  await page.getByRole('tab', { name: 'Historial' }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Matemáticas' });
  await expect(row).toBeVisible();
  await expect(row.getByText('15m')).toBeVisible();
});

async function measureLayout(page) {
  return page.evaluate(() => {
    const rect = (selector) => {
      const box = document.querySelector(selector).getBoundingClientRect();
      // Coordenadas del documento: el scroll no debe confundirse con un
      // desplazamiento de layout.
      return {
        x: box.x + window.scrollX,
        y: box.y + window.scrollY,
        width: box.width,
        height: box.height,
      };
    };

    return {
      header: rect('.app__header'),
      tabs: rect('.tabs'),
      content: rect('.app__content'),
    };
  });
}

function expectSameLayout(actual, expected) {
  for (const key of ['header', 'tabs', 'content']) {
    expect(Math.abs(actual[key].x - expected[key].x)).toBeLessThanOrEqual(1);
    expect(Math.abs(actual[key].y - expected[key].y)).toBeLessThanOrEqual(1);
    expect(Math.abs(actual[key].width - expected[key].width)).toBeLessThanOrEqual(1);
    expect(Math.abs(actual[key].height - expected[key].height)).toBeLessThanOrEqual(1);
  }
}

test('mantiene el layout estable y la tarjeta compacta en escritorio, tableta y móvil', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  // Sin animación la tarjeta se mide en su posición final, sin transformaciones.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page);
  await createTheme(page, 'Historia');

  const before = await measureLayout(page);
  const startButton = await page
    .getByRole('button', { name: 'Registrar clase en vivo' })
    .boundingBox();
  await startLiveTimer(page, { themeName: 'Historia' });

  const card = page.getByRole('region', { name: 'Cronómetro de clase en vivo' });
  // «Reducir movimiento» debe dejar la tarjeta sin animación: una duración
  // acortada aún pinta el fotograma inicial y desplaza la y al medir.
  expect(await card.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');

  const afterStart = await measureLayout(page);
  expectSameLayout(afterStart, before);

  const collapsed = await card.boundingBox();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(Math.abs(collapsed.y - startButton.y)).toBeLessThanOrEqual(1);
  expect(
    Math.abs(collapsed.x + collapsed.width - (startButton.x + startButton.width)),
  ).toBeLessThanOrEqual(1);
  expect(collapsed.width).toBeGreaterThan(330);
  expect(collapsed.width).toBeLessThan(390);
  expect(collapsed.height).toBeLessThanOrEqual(96);
  expect(collapsed.width).toBeGreaterThan(collapsed.height);

  await card.getByRole('button', { name: 'Expandir controles del cronómetro' }).click();
  await expect(card.getByRole('button', { name: 'Pausar' })).toBeVisible();

  const expanded = await card.boundingBox();
  expect(expanded.height).toBeLessThanOrEqual(140);
  expect(expanded.height).toBeGreaterThan(collapsed.height);
  expect(expanded.width).toBeGreaterThan(expanded.height);
  expect(Math.abs(expanded.y - collapsed.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(expanded.x - collapsed.x)).toBeLessThanOrEqual(1);
  expectSameLayout(await measureLayout(page), afterStart);

  // Al mover el foco fuera, la tarjeta se contrae sin mover el resto.
  await page.getByRole('tab', { name: 'Historial' }).focus();
  await expect(
    card.getByRole('button', { name: 'Expandir controles del cronómetro' }),
  ).toBeVisible();
  expectSameLayout(await measureLayout(page), afterStart);

  // La tarjeta queda anclada al documento: al hacer scroll se desplaza con la
  // página en vez de seguir al usuario.
  await page.addStyleTag({ content: 'body { min-height: 3000px; }' });
  await page.evaluate(() => window.scrollTo(0, 400));
  const scrolled = await page.evaluate(() => {
    const box = document.querySelector('.live-timer').getBoundingClientRect();
    return { x: box.x, y: box.y };
  });
  expect(Math.abs(scrolled.y - (collapsed.y - 400))).toBeLessThanOrEqual(1);
  expect(Math.abs(scrolled.x - collapsed.x)).toBeLessThanOrEqual(1);
  await page.evaluate(() => window.scrollTo(0, 0));

  // Fila compacta (760–799 px): pestañas y botones a su tamaño natural,
  // juntos y sin el hueco que dejaba la columna de acciones del cronómetro.
  await page.setViewportSize({ width: 760, height: 800 });
  await expect.poll(async () => (await card.boundingBox()).width).toBeGreaterThan(600);
  const tablet = await card.boundingBox();
  const app = await page.locator('.app').boundingBox();
  const brand = await page.locator('.app__brand').boundingBox();
  const actions = await page.locator('.app__actions').boundingBox();
  const tabletTabs = await page.getByRole('tablist').boundingBox();
  const tabletNewClass = await page.getByRole('button', { name: '+ Nueva clase' }).boundingBox();
  expect(Math.abs(actions.y - brand.y)).toBeLessThanOrEqual(1);
  expect(tabletTabs.width).toBeLessThan(340);
  expect(tabletNewClass.width).toBeLessThan(300);
  expect(actions.width).toBeLessThan(400);
  expect(Math.abs(tabletTabs.x - app.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(actions.x + actions.width - (app.x + app.width))).toBeLessThanOrEqual(1);
  const tabsToActionsGap = actions.x - (tabletTabs.x + tabletTabs.width);
  expect(tabsToActionsGap).toBeGreaterThanOrEqual(16);
  expect(tablet.y + tablet.height).toBeGreaterThan(780);
  expect(tablet.y + tablet.height).toBeLessThanOrEqual(790);
  await page.evaluate(() => window.scrollTo(0, 400));
  const tabletWhileScrolling = await card.boundingBox();
  expect(Math.abs(tabletWhileScrolling.y - tablet.y)).toBeLessThanOrEqual(1);
  await page.evaluate(() => window.scrollTo(0, 0));

  // A 759 px o menos, pestañas y botones pasan juntos a ancho completo.
  await page.setViewportSize({ width: 700, height: 800 });
  await expect.poll(async () => (await card.boundingBox()).width).toBeLessThan(700);
  const narrowApp = await page.locator('.app').boundingBox();
  const narrowBrand = await page.locator('.app__brand').boundingBox();
  const narrowActions = await page.locator('.app__actions').boundingBox();
  const narrowTabs = await page.getByRole('tablist').boundingBox();
  const narrowNewClass = await page.getByRole('button', { name: '+ Nueva clase' }).boundingBox();
  expect(Math.abs(narrowTabs.width - narrowApp.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(narrowNewClass.width - narrowApp.width)).toBeLessThanOrEqual(1);
  expect(narrowActions.y).toBeGreaterThan(narrowBrand.y + narrowBrand.height);

  // Móvil: la tarjeta ocupa el ancho completo justo bajo los botones, en el
  // flujo, y empuja el contenido en vez de flotar sobre él.
  await page.setViewportSize({ width: 375, height: 800 });
  // Espera a que la media query móvil sustituya el ancho de tableta.
  await expect.poll(async () => (await card.boundingBox()).width).toBeLessThan(360);
  const mobile = await card.boundingBox();
  const tabs = await page.getByRole('tablist').boundingBox();
  const newClass = await page.getByRole('button', { name: '+ Nueva clase' }).boundingBox();
  const mobileHeader = await page.locator('.app__header').boundingBox();
  const content = await page.locator('.app__content').boundingBox();

  expect(mobile.width).toBeGreaterThan(340);
  expect(mobile.width).toBeLessThan(360);
  expect(mobile.y).toBeGreaterThan(tabs.y + tabs.height);
  expect(mobile.y).toBeGreaterThan(newClass.y + newClass.height);
  expect(mobile.y - (mobileHeader.y + mobileHeader.height)).toBeGreaterThanOrEqual(9);
  expect(mobile.y - (mobileHeader.y + mobileHeader.height)).toBeLessThanOrEqual(11);
  expect(content.y).toBeGreaterThan(mobile.y + mobile.height);

  const horizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(horizontalOverflow).toBeLessThanOrEqual(1);
});

test('descarta con confirmación y restaura el estado si se cancela', async ({ page }) => {
  await openApp(page);
  await createTheme(page, 'Física');
  await startLiveTimer(page, { themeName: 'Física' });

  const card = page.getByRole('region', { name: 'Cronómetro de clase en vivo' });
  await page.clock.fastForward(60_000);
  await expect(card.getByRole('timer')).toHaveText('00:01:00');

  await card.getByRole('button', { name: 'Expandir controles del cronómetro' }).click();
  await card.getByRole('button', { name: 'Descartar' }).click();

  const dialog = page.getByRole('dialog', { name: 'Descartar la clase en vivo' });
  await expect(dialog).toBeVisible();
  await expect(card.getByText('En pausa', { exact: true })).toBeVisible();

  await dialog.getByRole('button', { name: 'Seguir con la clase' }).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByText('En marcha', { exact: true })).toBeVisible();

  await page.clock.fastForward(1_000);
  await expect(card.getByRole('timer')).toHaveText('00:01:01');

  await card.getByRole('button', { name: 'Descartar' }).click();
  const confirm = page.getByRole('dialog', { name: 'Descartar la clase en vivo' });
  await confirm.getByRole('button', { name: 'Descartar' }).click();

  await expect(card).toBeHidden();
  await expect(page.getByRole('button', { name: 'Registrar clase en vivo' })).toBeVisible();

  await page.getByRole('tab', { name: 'Historial' }).click();
  await expect(page.getByText(/No hay clases registradas/)).toBeVisible();
});
