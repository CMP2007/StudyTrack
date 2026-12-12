import { cardWithTitle, createSession, createTheme, expect, test, todayIso } from '../fixtures.js';

const WEEKDAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const GEAR_NAME = 'Cambiar meta y días libres';

/** Día fijo distinto de hoy: evita que la racha dependa del día de la semana. */
function fixedDayName() {
  const mondayIndex = (new Date().getDay() + 6) % 7;
  return WEEKDAY_NAMES[(mondayIndex + 2) % 7];
}

test('RF-9, RF-15, RF-19 y RF-25: meta, días libres y racha de extremo a extremo', async ({
  appPage: page,
}) => {
  const goalCard = cardWithTitle(page, 'Meta de hoy');
  await expect(goalCard).toContainText('Objetivo: 3h');

  await createTheme(page, 'E2E meta');
  await createSession(page, {
    themeName: 'E2E meta',
    date: todayIso(),
    hours: 1,
    minutes: 30,
  });
  await expect(goalCard).toContainText('1h 30m');

  const gear = goalCard.getByRole('button', { name: GEAR_NAME });
  await gear.click();

  const dialog = page.getByRole('dialog', { name: 'Meta y días libres' });
  await expect(dialog).toBeVisible();

  const hours = dialog.getByRole('spinbutton', { name: 'horas' });
  const minutes = dialog.getByRole('spinbutton', { name: 'minutos' });
  const quota = dialog.getByRole('spinbutton', { name: 'Número de días libres a la semana' });
  const fixedDay = fixedDayName();

  await expect(hours).toHaveValue('3');

  // RF-5: el aviso de salud aparece a partir de 10 h, se puede seguir editando
  // y desaparece al bajar del umbral sin impedir el guardado.
  await hours.fill('10');
  await minutes.fill('0');
  await expect(dialog.getByRole('status')).toContainText('sin el descanso adecuado');
  await hours.fill('9');
  await minutes.fill('59');
  await expect(dialog.getByRole('status')).toHaveCount(0);

  await hours.fill('1');
  await minutes.fill('0');
  await quota.fill('2');
  const fixedDayButton = dialog.getByRole('button', { name: fixedDay });
  await fixedDayButton.click();
  await expect(fixedDayButton).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Guardar' }).click();

  await expect(dialog).toBeHidden();
  await expect(gear).toBeFocused();
  await expect(goalCard).toContainText('Objetivo: 1h');
  await expect(goalCard).toContainText('¡Meta cumplida!');

  const streakCard = cardWithTitle(page, 'Racha');
  await expect(streakCard).toContainText('1 día');
  await expect(streakCard).toContainText('Mejor racha: 1 día');

  const restCard = cardWithTitle(page, 'Días libres');
  await expect(restCard).toBeVisible();
  await expect(restCard).toContainText(`Días libres fijos: ${fixedDay}`);
  await expect(restCard).toContainText('Días de descanso disponibles: 1');

  // Subir la meta por encima de los 90 minutos del día retira la meta cumplida
  // y deja la racha actual a 0 sin tocar la clase registrada.
  await gear.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('spinbutton', { name: 'Número de días libres a la semana' })).toHaveValue(
    '2',
  );
  await expect(dialog.getByRole('button', { name: fixedDay })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dialog.getByRole('spinbutton', { name: 'horas' }).fill('2');
  await dialog.getByRole('spinbutton', { name: 'minutos' }).fill('0');
  await dialog.getByRole('button', { name: 'Guardar' }).click();

  await expect(dialog).toBeHidden();
  await expect(goalCard).toContainText('Objetivo: 2h');
  await expect(goalCard).toContainText('75% de la meta');
  await expect(goalCard).not.toContainText('¡Meta cumplida!');
  await expect(streakCard).toContainText('0 días');

  // La configuración es una versión persistida: sobrevive a una recarga.
  await page.reload();
  await expect(cardWithTitle(page, 'Meta de hoy')).toContainText('Objetivo: 2h');
  await expect(cardWithTitle(page, 'Días libres')).toContainText(`Días libres fijos: ${fixedDay}`);
});
