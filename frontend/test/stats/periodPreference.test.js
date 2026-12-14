import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PERIOD,
  STORAGE_KEYS,
  defaultStorage,
  readStoredPeriod,
  saveStoredPeriod,
} from '../../src/stats/periodPreference.js';

function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial));

  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

describe('periodPreference · lectura', () => {
  it('usa semana cuando no hay nada guardado', () => {
    expect(readStoredPeriod('home', createStorage())).toBe(DEFAULT_PERIOD);
    expect(readStoredPeriod('stats', createStorage())).toBe(DEFAULT_PERIOD);
  });

  it('recupera el periodo guardado de cada pestaña', () => {
    const storage = createStorage({
      [STORAGE_KEYS.home]: 'month',
      [STORAGE_KEYS.stats]: 'year',
    });

    expect(readStoredPeriod('home', storage)).toBe('month');
    expect(readStoredPeriod('stats', storage)).toBe('year');
  });

  it('descarta valores desconocidos y vuelve a semana', () => {
    const storage = createStorage({
      [STORAGE_KEYS.home]: 'trimestre',
      [STORAGE_KEYS.stats]: 'ayer',
    });

    expect(readStoredPeriod('home', storage)).toBe(DEFAULT_PERIOD);
    expect(readStoredPeriod('stats', storage)).toBe(DEFAULT_PERIOD);
  });

  it('no admite el día suelto en Inicio, pero sí en Estadísticas', () => {
    const storage = createStorage({
      [STORAGE_KEYS.home]: 'day',
      [STORAGE_KEYS.stats]: 'day',
    });

    expect(readStoredPeriod('home', storage)).toBe(DEFAULT_PERIOD);
    expect(readStoredPeriod('stats', storage)).toBe('day');
  });

  it('no admite «Todos los registros» en Inicio, pero sí en Estadísticas', () => {
    const storage = createStorage({
      [STORAGE_KEYS.home]: 'all',
      [STORAGE_KEYS.stats]: 'all',
    });

    expect(readStoredPeriod('home', storage)).toBe(DEFAULT_PERIOD);
    expect(readStoredPeriod('stats', storage)).toBe('all');
  });

  it('cae en semana si no hay almacén o si lanza al leer', () => {
    const broken = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {},
    };

    expect(readStoredPeriod('home', null)).toBe(DEFAULT_PERIOD);
    expect(readStoredPeriod('home', broken)).toBe(DEFAULT_PERIOD);
    expect(readStoredPeriod('desconocida', createStorage())).toBe(DEFAULT_PERIOD);
  });
});

describe('periodPreference · escritura', () => {
  it('guarda el periodo de forma independiente por pestaña', () => {
    const storage = createStorage();

    expect(saveStoredPeriod('home', '3m', storage)).toBe(true);
    expect(saveStoredPeriod('stats', 'year', storage)).toBe(true);

    expect(storage.getItem(STORAGE_KEYS.home)).toBe('3m');
    expect(storage.getItem(STORAGE_KEYS.stats)).toBe('year');
    expect(readStoredPeriod('home', storage)).toBe('3m');
    expect(readStoredPeriod('stats', storage)).toBe('year');
  });

  it('rechaza periodos no admitidos para la pestaña', () => {
    const storage = createStorage();

    expect(saveStoredPeriod('home', 'day', storage)).toBe(false);
    expect(saveStoredPeriod('home', 'all', storage)).toBe(false);
    expect(saveStoredPeriod('stats', 'all', storage)).toBe(true);
    expect(saveStoredPeriod('stats', 'trimestre', storage)).toBe(false);
    expect(saveStoredPeriod('desconocida', 'month', storage)).toBe(false);
    expect(storage.getItem(STORAGE_KEYS.home)).toBe(null);
  });

  it('no lanza si el almacén no existe o falla al escribir', () => {
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error('lleno');
      },
    };

    expect(saveStoredPeriod('stats', 'month', null)).toBe(false);
    expect(saveStoredPeriod('stats', 'month', broken)).toBe(false);
  });

  it('usa el localStorage del navegador por defecto', () => {
    expect(defaultStorage()).toBe(window.localStorage);
  });
});
