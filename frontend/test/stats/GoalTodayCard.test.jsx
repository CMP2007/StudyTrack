import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DataRefreshProvider } from '../../src/context/DataRefreshContext.jsx';
import GoalTodayCard from '../../src/stats/GoalTodayCard.jsx';
import { buildSettings } from '../fixtures/contracts.js';

const { settingsApiMock } = vi.hoisted(() => ({
  settingsApiMock: { get: vi.fn(), save: vi.fn() },
}));

vi.mock('../../src/settings/settings.api.js', () => ({ settingsApi: settingsApiMock }));

function renderCard(props = {}) {
  return render(
    <DataRefreshProvider>
      <GoalTodayCard {...props} />
    </DataRefreshProvider>,
  );
}

beforeEach(() => {
  settingsApiMock.get.mockReset();
  settingsApiMock.save.mockReset();
  settingsApiMock.get.mockResolvedValue(buildSettings({ goalMinutes: 240, quota: 1, fixedDays: [5] }));
});

describe('GoalTodayCard · métricas y meta vigente', () => {
  it('usa la meta del día y su progreso (RF-15)', () => {
    renderCard({
      today: { date: '2026-10-15', minutes: 60, goalMinutes: 120, goalMet: false, restDay: false },
    });

    expect(screen.getByText('Objetivo: 2h')).toBeTruthy();
    expect(screen.getByText('1h')).toBeTruthy();
    expect(screen.getByText('de 2h')).toBeTruthy();
    expect(screen.getByText('50% de la meta')).toBeTruthy();
    expect(screen.getByText('Meta de hoy')).toBeTruthy();
  });

  it('titula «Meta del día» cuando hay una fecha seleccionada', () => {
    renderCard({
      today: { date: '2026-10-15', minutes: 0, goalMinutes: 180, goalMet: false, restDay: false },
      selected: true,
    });

    expect(screen.getByText('Meta del día')).toBeTruthy();
  });
});

describe('GoalTodayCard · día libre (RF-19)', () => {
  it('indica «Día libre» cuando la fecha es libre y no llegó a la meta', () => {
    renderCard({
      today: { date: '2026-10-15', minutes: 60, goalMinutes: 180, goalMet: false, restDay: true },
    });

    expect(screen.getByText('Día libre')).toBeTruthy();
    expect(screen.queryByText('¡Meta cumplida!')).toBeNull();
  });

  it('muestra el estado combinado «Día libre con meta cumplida»', () => {
    renderCard({
      today: { date: '2026-10-15', minutes: 200, goalMinutes: 180, goalMet: true, restDay: true },
    });

    expect(screen.getByText('Día libre con meta cumplida')).toBeTruthy();
    expect(screen.queryByText('Día libre')).toBeNull();
    expect(screen.queryByText('¡Meta cumplida!')).toBeNull();
  });
});

describe('GoalTodayCard · rueda y formulario (RF-1, RF-2)', () => {
  it('coloca la rueda en la cabecera, a la derecha del título', () => {
    renderCard({
      today: { date: '2026-10-15', minutes: 30, goalMinutes: 180, goalMet: false, restDay: false },
    });

    const gear = screen.getByRole('button', { name: 'Cambiar meta y días libres' });
    const header = gear.closest('.card__header');

    expect(header).toBeTruthy();
    expect(gear.closest('.card__body')).toBeNull();
    expect(header.lastElementChild).toBe(gear.closest('.card__action'));
    expect(header.firstElementChild).toBe(screen.getByText('Meta de hoy').closest('.card__heading'));
  });

  it('abre el formulario con la configuración vigente y el foco en el primer campo', async () => {
    renderCard({
      today: { date: '2026-10-15', minutes: 30, goalMinutes: 180, goalMet: false, restDay: false },
    });

    const gear = screen.getByRole('button', { name: 'Cambiar meta y días libres' });
    expect(gear.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(gear);

    const hours = await screen.findByRole('spinbutton', { name: /horas/i });
    expect(gear.getAttribute('aria-expanded')).toBe('true');
    await waitFor(() => expect(hours.value).toBe('4'));
    expect(screen.getByRole('spinbutton', { name: /días libres a la semana/i }).value).toBe('1');
    await waitFor(() => expect(document.activeElement).toBe(hours));
  });

  it('cierra el formulario con el diálogo y devuelve el foco a la rueda', async () => {
    renderCard({
      today: { date: '2026-10-15', minutes: 30, goalMinutes: 180, goalMet: false, restDay: false },
    });

    const gear = screen.getByRole('button', { name: 'Cambiar meta y días libres' });
    gear.focus();
    fireEvent.click(gear);
    await screen.findByRole('spinbutton', { name: /horas/i });

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(screen.queryByRole('spinbutton', { name: /horas/i })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(gear));
  });
});

describe('GoalTodayCard · recuperación (RF-13)', () => {
  it('no muestra métricas y explica el problema', () => {
    renderCard({
      recovery: true,
      recoveryMessage: 'La configuración guardada con vigencia 2026-01-01 no es válida.',
    });

    expect(
      screen.getByText('La configuración guardada con vigencia 2026-01-01 no es válida.'),
    ).toBeTruthy();
    expect(screen.getByText('Configuración no válida')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByText(/% de la meta/)).toBeNull();
  });

  it('abre el formulario con 180/0/[] y avisa de la sustitución', () => {
    renderCard({ recovery: true, recoveryMessage: 'Configuración inválida.' });

    fireEvent.click(screen.getByRole('button', { name: 'Cambiar meta y días libres' }));

    expect(screen.getByRole('spinbutton', { name: /horas/i }).value).toBe('3');
    expect(screen.getByRole('spinbutton', { name: /minutos/i }).value).toBe('0');
    expect(screen.getByRole('spinbutton', { name: /días libres a la semana/i }).value).toBe('0');
    expect(screen.getByText(/se sustituirá la configuración no válida/)).toBeTruthy();
    expect(settingsApiMock.get).not.toHaveBeenCalled();
  });
});
