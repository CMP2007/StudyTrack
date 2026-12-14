import { describe, expect, it } from 'vitest';
import { formatPercent, percentOf, roundPercent } from '../../src/stats/percentages.js';

describe('percentages', () => {
  it('calcula la parte sobre el total y redondea al entero', () => {
    expect(percentOf(240, 360)).toBeCloseTo(66.67, 1);
    expect(roundPercent(240, 360)).toBe(67);
    expect(roundPercent(120, 360)).toBe(33);
  });

  it('muestra «<1 %» cuando hay tiempo pero el entero redondeado es 0', () => {
    expect(formatPercent(1, 300)).toBe('<1 %');
  });

  it('muestra 0 % sin tiempo o sin total', () => {
    expect(formatPercent(0, 120)).toBe('0 %');
    expect(formatPercent(10, 0)).toBe('0 %');
  });

  it('no propaga NaN ni Infinity', () => {
    expect(percentOf(Number.NaN, 100)).toBe(0);
    expect(percentOf(10, Number.POSITIVE_INFINITY)).toBe(0);
    expect(formatPercent(Number.NaN, 100)).toBe('0 %');
  });
});
