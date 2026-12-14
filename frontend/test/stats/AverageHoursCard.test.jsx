import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AverageHoursCard from '../../src/stats/AverageHoursCard.jsx';

describe('AverageHoursCard', () => {
  it('muestra los dos promedios con sus etiquetas', () => {
    render(
      <AverageHoursCard
        averageActiveDayMinutes={120}
        averageTotalDayMinutes={80}
        description="Semana actual"
      />,
    );

    expect(screen.getByText('Horas promedio')).toBeTruthy();
    expect(screen.getByText('2h')).toBeTruthy();
    expect(screen.getByText('1h 20m')).toBeTruthy();
    expect(screen.getByText('Días activos')).toBeTruthy();
    expect(screen.getByText('Días totales (activos + libres)')).toBeTruthy();
  });

  it('muestra «Sin datos» cuando no hay denominador', () => {
    render(
      <AverageHoursCard averageActiveDayMinutes={null} averageTotalDayMinutes={null} />,
    );

    expect(screen.getAllByText('Sin datos')).toHaveLength(2);
  });
});
