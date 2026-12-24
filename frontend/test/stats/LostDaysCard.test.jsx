import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import LostDaysCard from '../../src/stats/LostDaysCard.jsx';

describe('LostDaysCard · días perdidos', () => {
  it('muestra el título, la descripción, la unidad y la nota', () => {
    render(<LostDaysCard lostDays={3} description="Histórico completo" />);

    expect(screen.getByText('Días perdidos')).toBeTruthy();
    expect(screen.getByText('Histórico completo')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('días')).toBeTruthy();
    expect(screen.getByText('Sin clases ni meta, no libres')).toBeTruthy();
  });

  it('usa el singular con un solo día perdido', () => {
    render(<LostDaysCard lostDays={1} description="Semana actual" />);

    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('día')).toBeTruthy();
    expect(screen.getByText('Semana actual')).toBeTruthy();
  });

  it('sigue visible con cero días perdidos', () => {
    render(<LostDaysCard lostDays={0} description="Histórico completo" />);

    expect(screen.getByText('Días perdidos')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
    expect(screen.getByText('días')).toBeTruthy();
    expect(screen.getByText('Sin clases ni meta, no libres')).toBeTruthy();
  });
});
