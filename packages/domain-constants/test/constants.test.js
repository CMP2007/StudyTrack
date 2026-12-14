import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  HEALTH_WARNING_MINUTES,
  HEATMAP_PERIODS,
  PERIODS,
  PERIOD_OPTIONS,
  REST_QUOTA_MAX,
} from '../index.js';

describe('domain-constants · periodos', () => {
  it('mantiene alineadas las claves de PERIODS y PERIOD_OPTIONS', () => {
    assert.deepEqual(
      PERIOD_OPTIONS.map((option) => option.key),
      PERIODS,
    );
  });

  it('no repite claves y da etiqueta a todas las opciones', () => {
    assert.equal(new Set(PERIODS).size, PERIODS.length);
    assert.equal(new Set(PERIOD_OPTIONS.map((option) => option.key)).size, PERIOD_OPTIONS.length);

    PERIOD_OPTIONS.forEach((option) => {
      assert.equal(typeof option.label, 'string');
      assert.ok(option.label.length > 0);
    });
  });

  it('ofrece 2 semanas entre semana y mes', () => {
    assert.deepEqual(PERIODS.slice(0, 4), ['day', 'week', '2w', 'month']);

    const twoWeeks = PERIOD_OPTIONS.find((option) => option.key === '2w');
    assert.equal(twoWeeks?.label, '2 semanas');
  });

  it('aclara las etiquetas de 12 meses, año natural y todos los registros', () => {
    const labels = Object.fromEntries(PERIOD_OPTIONS.map((option) => [option.key, option.label]));

    assert.equal(labels['12m'], 'Últimos 12 meses');
    assert.equal(labels.year, 'Año natural');
    assert.equal(labels.all, 'Todos los registros');
    assert.equal(PERIODS.at(-1), 'all');
  });

  it('deja «Todos los registros» fuera del calendario de actividad', () => {
    assert.equal(HEATMAP_PERIODS.includes('all'), false);
    assert.equal(HEATMAP_PERIODS.includes('year'), true);
  });
});

describe('domain-constants · configuración diaria', () => {
  it('fija el cupo máximo de días libres y el umbral del aviso de salud', () => {
    assert.equal(REST_QUOTA_MAX, 6);
    assert.equal(HEALTH_WARNING_MINUTES, 600);
  });
});
