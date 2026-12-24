import { render, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../src/api/ApiError.js';
import { DataRefreshProvider } from '../../src/context/DataRefreshContext.jsx';
import StatsDashboard from '../../src/stats/StatsDashboard.jsx';
import { buildSettings, buildStats } from '../fixtures/contracts.js';

const { statsApiMock, settingsApiMock, todayStringMock } = vi.hoisted(() => ({
  statsApiMock: { get: vi.fn() },
  settingsApiMock: { get: vi.fn(), save: vi.fn() },
  todayStringMock: vi.fn(() => '2026-10-10'),
}));

vi.mock('../../src/stats/stats.api.js', () => ({ statsApi: statsApiMock }));
vi.mock('../../src/settings/settings.api.js', () => ({ settingsApi: settingsApiMock }));

vi.mock('../../src/utils/date.js', async (importOriginal) => {
  const actual = await importOriginal();

  return { ...actual, todayString: todayStringMock };
});

const CLAMP_NOTICE =
  'El rango solicitado se ha recortado a los límites admitidos (1990-01-01 – 9999-12-31).';

beforeEach(() => {
  statsApiMock.get.mockReset();
  settingsApiMock.get.mockReset();
  settingsApiMock.save.mockReset();
  settingsApiMock.get.mockResolvedValue(buildSettings());
  todayStringMock.mockReturnValue('2026-10-10');
});

function renderDashboard() {
  return render(
    <DataRefreshProvider>
      <StatsDashboard />
    </DataRefreshProvider>,
  );
}

describe('StatsDashboard · aviso de recorte (RF-11)', () => {
  it('muestra el aviso con role="status" y el texto exacto', async () => {
    statsApiMock.get.mockResolvedValue(buildStats({ notice: CLAMP_NOTICE }));

    renderDashboard();

    const notice = await screen.findByRole('status');
    expect(notice.textContent).toBe(CLAMP_NOTICE);
    expect(screen.getByText('Meta de hoy')).toBeTruthy();
  });

  it('no muestra aviso cuando notice es null', async () => {
    statsApiMock.get.mockResolvedValue(buildStats({ notice: null }));

    renderDashboard();

    expect(await screen.findByText('Meta de hoy')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('StatsDashboard · fecha de referencia', () => {
  it('permite elegir la fecha que enfoca las tarjetas', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    const input = await screen.findByLabelText('Fecha de referencia');
    expect(input.closest('.period-filter').classList.contains('period-filter--end')).toBe(true);
    fireEvent.change(input, { target: { value: '2026-10-15' } });

    await waitFor(() =>
      expect(statsApiMock.get).toHaveBeenLastCalledWith(
        expect.objectContaining({ date: '2026-10-15' }),
      ),
    );
    expect(input.value).toBe('2026-10-15');
    expect(screen.getByText(/Mostrando datos del/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeTruthy();
  });

  it('mantiene la semana y atenúa el resto de tarjetas al enfocar una fecha', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    const input = await screen.findByLabelText('Fecha de referencia');
    fireEvent.change(input, { target: { value: '2026-10-15' } });

    await waitFor(() =>
      expect(statsApiMock.get).toHaveBeenLastCalledWith(
        expect.objectContaining({ date: '2026-10-15' }),
      ),
    );

    const cards = document.querySelector('.cards');
    expect(cards.classList.contains('cards--focused')).toBe(true);
    expect(screen.getByText('Esta semana')).toBeTruthy();
    expect(screen.queryByText('Horas del día')).toBeNull();
    expect(screen.getByText('Esta semana').closest('.card').textContent).toContain('4h');
    expect(
      screen.getByText(/Materia más estudiada/).closest('p').textContent,
    ).toBe('Materia más estudiada: Matemáticas');

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

    expect(cards.classList.contains('cards--focused')).toBe(false);
  });
});

describe('StatsDashboard · cumplimiento global', () => {
  it('coloca el porcentaje en una tarjeta propia al final, después de días libres', async () => {
    statsApiMock.get.mockResolvedValue(
      buildStats({
        rest: { quota: 3, fixedDays: [5], looseTotal: 2, looseAvailable: 1 },
      }),
    );

    renderDashboard();

    expect(await screen.findByText('Cumplimiento de la meta')).toBeTruthy();
    expect(screen.getByText('60%')).toBeTruthy();

    const cards = [...document.querySelectorAll('.cards > .card')];
    expect(cards.at(-1).querySelector('.card__title').textContent).toBe(
      'Cumplimiento de la meta',
    );
    expect(cards.at(-2).querySelector('.card__title').textContent).toBe('Días libres');
    expect(cards.at(-3).querySelector('.card__title').textContent).toBe('Días perdidos');
    expect(cards.at(-4).querySelector('.card__title').textContent).toBe('Días con actividad');
    expect(within(cards.at(-1)).getByText('6 de 10 días')).toBeTruthy();
  });

  it('sitúa Días perdidos tras Días con actividad y antes del cumplimiento sin cupo', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    expect(await screen.findByText('Días perdidos')).toBeTruthy();
    const titles = [...document.querySelectorAll('.cards > .card .card__title')].map(
      (title) => title.textContent,
    );
    expect(titles).toEqual([
      'Meta de hoy',
      'Esta semana',
      'Racha',
      'Días con actividad',
      'Días perdidos',
      'Cumplimiento de la meta',
    ]);

    const lost = screen.getByText('Días perdidos').closest('.card');
    expect(within(lost).getByText('Histórico completo')).toBeTruthy();
    expect(within(lost).getByText('2')).toBeTruthy();
    expect(within(lost).getByText('días')).toBeTruthy();
    expect(within(lost).getByText('Sin clases ni meta, no libres')).toBeTruthy();
  });
});

describe('StatsDashboard · rango del calendario', () => {
  it('ofrece 2 semanas entre Semana y Mes, y pide el heatmap 2w al elegirlo', async () => {
    todayStringMock.mockReturnValue('2026-10-15');
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    const select = await screen.findByLabelText('Rango');
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Semana',
      '2 semanas',
      'Mes',
      '3 meses',
      '6 meses',
      'Últimos 12 meses',
      'Año natural',
    ]);

    fireEvent.change(select, { target: { value: '2w' } });

    await waitFor(() =>
      expect(statsApiMock.get).toHaveBeenLastCalledWith(
        expect.objectContaining({ heatmap: '2w', heatmapDate: '2026-10-15' }),
      ),
    );
  });

  it('resalta el día actual que devuelve el heatmap', async () => {
    todayStringMock.mockReturnValue('2026-10-15');
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    const todayCell = await waitFor(() => {
      const cell = document.querySelector('.heatmap__cell--today');
      expect(cell).toBeTruthy();
      return cell;
    });

    expect(todayCell.getAttribute('aria-current')).toBe('date');
    expect(todayCell.getAttribute('title')).toContain('15 oct 2026');
  });
});

describe('StatsDashboard · días libres (RF-25 a RF-29)', () => {
  it('muestra la tarjeta con el resumen de la semana cuando hay cupo', async () => {
    statsApiMock.get.mockResolvedValue(
      buildStats({
        rest: { quota: 3, fixedDays: [5], looseTotal: 2, looseAvailable: 1 },
      }),
    );

    renderDashboard();

    expect(await screen.findByText('Días libres')).toBeTruthy();
    expect(screen.getByText('Días libres fijos:').closest('p').textContent).toBe(
      'Días libres fijos: sábado',
    );
    expect(screen.getByText('Días de descanso disponibles:').closest('p').textContent).toBe(
      'Días de descanso disponibles: 1',
    );
    expect(screen.getByText('Días libres').closest('.card').closest('.cards')).toBeTruthy();
  });

  it('no muestra la tarjeta cuando el cupo es 0', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    await screen.findByText('Meta de hoy');
    expect(screen.queryByText('Días libres')).toBeNull();
  });

  it('mantiene la tarjeta visible con 0 descansos disponibles', async () => {
    statsApiMock.get.mockResolvedValue(
      buildStats({
        rest: { quota: 2, fixedDays: [], looseTotal: 2, looseAvailable: 0 },
      }),
    );

    renderDashboard();

    expect(await screen.findByText('Días de descanso disponibles:')).toBeTruthy();
    expect(screen.getByText('Días de descanso disponibles:').textContent).toBe(
      'Días de descanso disponibles: 0',
    );
  });
});

describe('StatsDashboard · configuración guardada inválida (RF-13)', () => {
  const INVALID_MESSAGE =
    'La configuración guardada con vigencia 2026-01-01 no es válida: meta fuera de rango. Corrige la configuración desde Inicio.';

  it('muestra el error, no pinta métricas y permite sustituirla desde Inicio', async () => {
    statsApiMock.get
      .mockRejectedValueOnce(new ApiError(INVALID_MESSAGE, 422))
      .mockResolvedValue(buildStats());
    settingsApiMock.save.mockResolvedValue(buildSettings());

    renderDashboard();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(INVALID_MESSAGE);
    expect(screen.queryByText('Días con actividad')).toBeNull();
    expect(screen.queryByText('Calendario de actividad')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Cambiar meta y días libres' }));

    const hours = await screen.findByRole('spinbutton', { name: /horas/i });
    expect(hours.value).toBe('3');
    expect(screen.getByRole('spinbutton', { name: /días libres a la semana/i }).value).toBe('0');
    expect(screen.getByText(/se sustituirá la configuración no válida/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(settingsApiMock.save).toHaveBeenCalledWith({
        goalMinutes: 180,
        quota: 0,
        fixedDays: [],
      }),
    );

    expect(await screen.findByText('Meta de hoy')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getByText('Días con actividad')).toBeTruthy();
  });
});

describe('StatsDashboard · rango recordado', () => {
  it('arranca con el rango guardado y lo pide a la API', async () => {
    window.localStorage.setItem('studytrack.period.home.v1', 'month');
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    const select = await screen.findByLabelText('Rango');
    expect(select.value).toBe('month');
    await waitFor(() =>
      expect(statsApiMock.get).toHaveBeenLastCalledWith(
        expect.objectContaining({ heatmap: 'month' }),
      ),
    );
  });

  it('guarda el rango al cambiarlo sin tocar el de Estadísticas', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    const select = await screen.findByLabelText('Rango');
    fireEvent.change(select, { target: { value: '3m' } });

    expect(window.localStorage.getItem('studytrack.period.home.v1')).toBe('3m');
    expect(window.localStorage.getItem('studytrack.period.stats.v1')).toBe(null);
  });

  it('ignora un día suelto guardado para Inicio', async () => {
    window.localStorage.setItem('studytrack.period.home.v1', 'day');
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    const select = await screen.findByLabelText('Rango');
    expect(select.value).toBe('week');
  });

  it('no ofrece «Todos los registros» en el calendario', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());

    renderDashboard();

    const select = await screen.findByLabelText('Rango');
    const labels = [...select.options].map((option) => option.textContent);

    expect(labels).not.toContain('Todos los registros');
    expect(labels).toContain('Año natural');
  });
});
