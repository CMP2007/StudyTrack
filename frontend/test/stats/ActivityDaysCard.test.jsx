import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ActivityDaysCard from '../../src/stats/ActivityDaysCard.jsx';

/** Devuelve el texto de la fila que contiene la etiqueta. */
function breakdown(label) {
  return screen.getByText(label).closest('li').textContent;
}

describe('ActivityDaysCard · días libres estudiados (RF-30)', () => {
  it('muestra las tres categorías y suman los días con actividad', () => {
    render(<ActivityDaysCard activeDays={10} goalDays={6} restDays={2} />);

    expect(breakdown('Meta cumplida')).toContain('6');
    expect(breakdown('Sin meta')).toContain('2');
    expect(breakdown('Días libres estudiados')).toContain('2');
    expect(screen.getByText('10')).toBeTruthy();
  });

  it('no repite el porcentaje global: vive en su propia tarjeta', () => {
    render(<ActivityDaysCard activeDays={10} goalDays={6} restDays={2} />);

    expect(screen.queryByText(/% de cumplimiento de la meta/)).toBeNull();
  });

  it('usa singular cuando solo hay un día de cada categoría', () => {
    render(<ActivityDaysCard activeDays={1} goalDays={1} restDays={1} />);

    expect(screen.getByText('día con clases')).toBeTruthy();
    expect(breakdown('Meta cumplida')).toContain('día');
    expect(breakdown('Días libres estudiados')).toContain('día');
  });

  it('no deja valores negativos si los datos no cuadran', () => {
    render(<ActivityDaysCard activeDays={1} goalDays={0} restDays={2} />);

    expect(breakdown('Sin meta')).toContain('0');
    expect(screen.queryByText(/% de cumplimiento de la meta/)).toBeNull();
  });
});
