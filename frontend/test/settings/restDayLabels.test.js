import { describe, expect, it } from 'vitest';

import {
  FIXED_DAYS_LABEL,
  formatFixedDayNames,
  LOOSE_DAYS_LABEL,
  WEEKDAY_NAMES,
} from '../../src/settings/restDayLabels.js';

describe('restDayLabels · etiquetas', () => {
  it('nombra los días fijos y los descansos disponibles', () => {
    expect(FIXED_DAYS_LABEL).toBe('Días libres fijos');
    expect(LOOSE_DAYS_LABEL).toBe('Días de descanso disponibles');
  });
});

describe('restDayLabels · días fijos', () => {
  it('no devuelve nombres si no hay días fijos', () => {
    expect(formatFixedDayNames([])).toBe('');
    expect(formatFixedDayNames()).toBe('');
  });

  it('devuelve solo el nombre con un único día', () => {
    expect(formatFixedDayNames([5])).toBe('sábado');
  });

  it('ordena los días y usa coma y «y» antes del último', () => {
    expect(formatFixedDayNames([6, 5])).toBe('sábado y domingo');
    expect(formatFixedDayNames([0, 5, 6])).toBe('lunes, sábado y domingo');
  });

  it('ignora índices fuera del rango de la semana', () => {
    expect(formatFixedDayNames([5, 9])).toBe('sábado');
  });

  it('expone los nombres con lunes = 0', () => {
    expect(WEEKDAY_NAMES).toHaveLength(7);
    expect(WEEKDAY_NAMES[0]).toBe('lunes');
    expect(WEEKDAY_NAMES[6]).toBe('domingo');
  });
});
