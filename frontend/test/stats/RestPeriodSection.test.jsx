import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RestPeriodSection from '../../src/stats/RestPeriodSection.jsx';

const REST_PERIOD = {
  takenDays: 2,
  activeDays: 1,
  goalDays: 1,
  totalMinutes: 120,
  topSubjects: [
    { themeId: 'theme-1', name: 'Matemáticas', minutes: 80, sessions: 1 },
    { themeId: 'theme-2', name: 'Física', minutes: 40, sessions: 1 },
  ],
};

describe('RestPeriodSection', () => {
  it('oculta la sección cuando no hay días libres tomados', () => {
    const { container } = render(
      <RestPeriodSection restPeriod={{ ...REST_PERIOD, takenDays: 0 }} />,
    );

    expect(container.firstChild).toBeNull();
  });

  it('muestra las tres tarjetas con los días tomados y la actividad', () => {
    render(<RestPeriodSection restPeriod={REST_PERIOD} />);

    expect(screen.getByText('Días libres')).toBeTruthy();
    expect(screen.getByText('Días tomados')).toBeTruthy();
    expect(screen.getByText('Actividad en días libres')).toBeTruthy();
    expect(screen.getByText('Temáticas en días libres')).toBeTruthy();
    expect(screen.getByText(/Con actividad:/)).toBeTruthy();
    expect(screen.getByText(/Con meta:/)).toBeTruthy();
    expect(screen.getAllByText('1 de 2')).toHaveLength(2);
  });

  it('muestra los porcentajes de actividad y meta sobre los días tomados', () => {
    render(<RestPeriodSection restPeriod={REST_PERIOD} />);

    expect(screen.getAllByText(/\(50 %\)/)).toHaveLength(2);
  });

  it('muestra cuántos días libres se han tomado', () => {
    render(<RestPeriodSection restPeriod={REST_PERIOD} />);

    const card = screen.getByText('Días tomados').closest('.card');

    expect(within(card).getByText('2')).toBeTruthy();
    expect(within(card).getByText('días')).toBeTruthy();
  });

  it('muestra el tiempo total estudiado en los días libres', () => {
    render(<RestPeriodSection restPeriod={REST_PERIOD} />);

    const card = screen.getByText('Actividad en días libres').closest('.card');

    expect(within(card).getByText('2h')).toBeTruthy();
  });

  it('muestra el tiempo y el porcentaje de cada temática del top 3', () => {
    render(<RestPeriodSection restPeriod={REST_PERIOD} />);

    expect(screen.getByText('Matemáticas')).toBeTruthy();
    expect(screen.getByText('Física')).toBeTruthy();
    expect(screen.getByText('1h 20m')).toBeTruthy();
    expect(screen.getByText('67 %')).toBeTruthy();
    expect(screen.getByText('33 %')).toBeTruthy();
  });

  it('muestra el estado vacío si no hay actividad en días libres', () => {
    render(
      <RestPeriodSection
        restPeriod={{
          takenDays: 2,
          activeDays: 0,
          goalDays: 0,
          totalMinutes: 0,
          topSubjects: [],
        }}
      />,
    );

    expect(screen.getByText('0m')).toBeTruthy();
    expect(screen.getByText('Sin actividad en días libres.')).toBeTruthy();
    expect(screen.getAllByText(/\(0 %\)/)).toHaveLength(2);
  });
});
