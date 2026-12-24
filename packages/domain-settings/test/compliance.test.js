import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { summarizeCompliance } from '../index.js';

function state(date, overrides = {}) {
  return { date, goalMet: false, restDay: false, ...overrides };
}

function summarize(states, activityDates = [], options = {}) {
  return summarizeCompliance({
    states,
    activityDates: new Set(activityDates),
    firstRecord: '2026-10-10',
    from: '2026-10-10',
    to: '2026-10-20',
    today: '2026-10-15',
    ...options,
  });
}

describe('summarizeCompliance · clasificación de días (RF-3, RF-7, RF-15 a RF-17)', () => {
  it('cuenta meta cumplida, sin meta con actividad y perdidos', () => {
    const result = summarize(
      [
        state('2026-10-10', { goalMet: true }),
        state('2026-10-11'),
        state('2026-10-12'),
        state('2026-10-13', { goalMet: true }),
      ],
      ['2026-10-10', '2026-10-11'],
    );

    assert.deepEqual(result, {
      goalDays: 2,
      withoutGoalDays: 1,
      lostDays: 1,
      computableDays: 4,
      compliancePercent: 50,
    });
  });

  it('excluye los días libres sin meta y cuenta los libres con meta', () => {
    const result = summarize(
      [
        state('2026-10-10', { restDay: true }),
        state('2026-10-11', { restDay: true, goalMet: true }),
        state('2026-10-12', { restDay: true }),
      ],
      ['2026-10-12'],
    );

    assert.deepEqual(result, {
      goalDays: 1,
      withoutGoalDays: 0,
      lostDays: 0,
      computableDays: 1,
      compliancePercent: 100,
    });
  });

  it('hoy con clases y sin meta cuenta como sin meta, no como perdido', () => {
    const result = summarize([state('2026-10-15')], ['2026-10-15']);

    assert.equal(result.withoutGoalDays, 1);
    assert.equal(result.lostDays, 0);
    assert.equal(result.computableDays, 1);
  });

  it('hoy con clases y meta cumplida entra como meta cumplida', () => {
    const result = summarize([state('2026-10-15', { goalMet: true })], ['2026-10-15']);

    assert.equal(result.goalDays, 1);
    assert.equal(result.computableDays, 1);
    assert.equal(result.compliancePercent, 100);
  });

  it('hoy sin clases se ignora aunque no sea libre', () => {
    const result = summarize([state('2026-10-15')]);

    assert.equal(result.lostDays, 0);
    assert.equal(result.computableDays, 0);
    assert.equal(result.compliancePercent, 0);
  });

  it('hoy sin clases y libre tampoco cuenta', () => {
    const result = summarize([state('2026-10-15', { restDay: true })]);

    assert.deepEqual(result, {
      goalDays: 0,
      withoutGoalDays: 0,
      lostDays: 0,
      computableDays: 0,
      compliancePercent: 0,
    });
  });

  it('excluye los días anteriores al primer registro', () => {
    const result = summarize(
      [state('2026-10-09'), state('2026-10-10')],
      [],
      { firstRecord: '2026-10-10' },
    );

    assert.equal(result.lostDays, 1);
    assert.equal(result.computableDays, 1);
  });

  it('excluye los días posteriores a hoy y los que quedan fuera del rango', () => {
    const result = summarize(
      [
        state('2026-10-09'),
        state('2026-10-11'),
        state('2026-10-16'),
        state('2026-10-21'),
      ],
      [],
      { from: '2026-10-10', to: '2026-10-20' },
    );

    assert.equal(result.lostDays, 1);
    assert.equal(result.computableDays, 1);
  });

  it('sin primer registro deja todo a cero', () => {
    const result = summarize([state('2026-10-11')], [], { firstRecord: null });

    assert.deepEqual(result, {
      goalDays: 0,
      withoutGoalDays: 0,
      lostDays: 0,
      computableDays: 0,
      compliancePercent: 0,
    });
  });

  it('redondea el porcentaje al entero más cercano', () => {
    const result = summarize(
      [
        state('2026-10-10', { goalMet: true }),
        state('2026-10-11'),
        state('2026-10-12'),
      ],
      ['2026-10-11'],
    );

    assert.equal(result.computableDays, 3);
    assert.equal(result.compliancePercent, 33);
  });

  it('un día libre estudiado sin meta no es sin meta ni perdido', () => {
    const result = summarize(
      [
        state('2026-10-10', { restDay: true }),
        state('2026-10-11', { goalMet: true }),
      ],
      ['2026-10-10'],
    );

    assert.equal(result.withoutGoalDays, 0);
    assert.equal(result.lostDays, 0);
    assert.equal(result.computableDays, 1);
    assert.equal(result.compliancePercent, 100);
  });
});
