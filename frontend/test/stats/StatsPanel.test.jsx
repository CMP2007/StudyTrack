import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContractError } from 'domain-contracts';
import { ApiError } from '../../src/api/ApiError.js';
import { DataRefreshProvider, useDataRefresh } from '../../src/context/DataRefreshContext.jsx';
import StatsPanel from '../../src/stats/StatsPanel.jsx';
import { buildSession, buildStats } from '../fixtures/contracts.js';

const { sessionsApiMock, statsApiMock } = vi.hoisted(() => ({
  sessionsApiMock: { list: vi.fn() },
  statsApiMock: { get: vi.fn() },
}));

vi.mock('../../src/sessions/sessions.api.js', () => ({ sessionsApi: sessionsApiMock }));
vi.mock('../../src/stats/stats.api.js', () => ({ statsApi: statsApiMock }));

function renderPanel() {
  return render(
    <DataRefreshProvider>
      <StatsPanel onEdit={vi.fn()} onDelete={vi.fn()} />
    </DataRefreshProvider>,
  );
}

/** Panel con un botón que fuerza la recarga de métricas, como hace App al editar. */
function RefreshHarness() {
  const { refreshStats } = useDataRefresh();

  return (
    <>
      <button type="button" onClick={refreshStats}>
        Actualizar
      </button>
      <StatsPanel onEdit={vi.fn()} onDelete={vi.fn()} />
    </>
  );
}

beforeEach(() => {
  sessionsApiMock.list.mockReset();
  statsApiMock.get.mockReset();
});

describe('StatsPanel · periodos y etiquetas', () => {
  it('ofrece 2 semanas entre Semana y Mes, y pide el periodo 2w', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    const group = await screen.findByRole('group', { name: 'Periodo' });
    const labels = [...group.querySelectorAll('button')].map((button) => button.textContent);

    expect(labels).toEqual([
      'Día',
      'Semana',
      '2 semanas',
      'Mes',
      '3 meses',
      '6 meses',
      'Últimos 12 meses',
      'Año natural',
      'Todos los registros',
    ]);

    fireEvent.click(screen.getByRole('button', { name: '2 semanas' }));

    await waitFor(() =>
      expect(statsApiMock.get).toHaveBeenLastCalledWith(
        expect.objectContaining({ period: '2w' }),
      ),
    );
  });
});

describe('StatsPanel · tarjetas nuevas', () => {
  it('muestra los promedios y elimina la tarjeta global', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText('Horas promedio')).toBeTruthy();
    const card = screen.getByText('Horas promedio').closest('.card');

    expect(within(card).getByText('2h')).toBeTruthy();
    expect(within(card).getByText('1h 20m')).toBeTruthy();
    expect(within(card).getByText('Días activos')).toBeTruthy();
    expect(within(card).getByText('Días totales (activos + libres)')).toBeTruthy();
    expect(screen.queryByText('Global')).toBeNull();
  });

  it('muestra «Sin datos» en los promedios sin denominador', async () => {
    const stats = buildStats();
    stats.summary.averageActiveDayMinutes = null;
    stats.summary.averageTotalDayMinutes = null;
    statsApiMock.get.mockResolvedValue(stats);
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    const card = (await screen.findByText('Horas promedio')).closest('.card');
    expect(within(card).getAllByText('Sin datos')).toHaveLength(2);
  });

  it('muestra los días con meta y la mejor racha sin porcentaje en la tarjeta de meta', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText('Días que alcanzaron su meta')).toBeTruthy();
    const card = screen.getByText('Días que alcanzaron su meta').closest('.card');
    expect(within(card).queryByText('Días meta del periodo')).toBeNull();
    expect(within(card).queryByText(/%/)).toBeNull();
    expect(within(card).queryByText(/de cumplimiento/)).toBeNull();
    expect(within(card).queryByText(/sin meta/i)).toBeNull();
    expect(card.querySelector('.card__description')).toBeNull();
    expect(within(card).getByText('1')).toBeTruthy();
    expect(within(card).getByText('día')).toBeTruthy();
    expect(within(card).getByText(/🔥 Mejor racha:/)).toBeTruthy();
    expect(within(card).getByText('5 días')).toBeTruthy();
    expect(card.querySelector('.goal-card__streak').textContent).toBe(
      '🔥 Mejor racha: 5 días',
    );
  });

  it('ordena las tarjetas y muestra Días perdidos y Cumplimiento con la descripción del periodo', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText('Horas del periodo')).toBeTruthy();
    const cards = [...document.querySelectorAll('.cards > .card')];
    expect(cards.map((card) => card.querySelector('.card__title').textContent)).toEqual([
      'Horas del periodo',
      'Horas promedio',
      'Días que alcanzaron su meta',
      'Días perdidos',
      'Cumplimiento de la meta',
      'Clase más larga',
    ]);

    const lost = cards[3];
    expect(lost.querySelector('.card__description').textContent).toBe('Semana actual');
    expect(within(lost).getByText('1')).toBeTruthy();
    expect(within(lost).getByText('día')).toBeTruthy();
    expect(within(lost).getByText('Sin clases ni meta, no libres')).toBeTruthy();

    const compliance = cards[4];
    expect(compliance.querySelector('.card__description').textContent).toBe('Semana actual');
    expect(within(compliance).getByText('33%')).toBeTruthy();
    expect(within(compliance).getByText('Sin meta')).toBeTruthy();
    expect(within(compliance).getAllByText('1 día')).toHaveLength(2);
    expect(within(compliance).getAllByText('33 %')).toHaveLength(2);

    const lostRow = compliance
      .querySelectorAll('.compliance-detail__label')[1]
      .closest('li');
    expect(within(lostRow).getByText('Días perdidos')).toBeTruthy();
    expect(within(compliance).queryByText(/con meta|Meta cumplida/i)).toBeNull();
  });

  it('mantiene Días perdidos visible con cero y muestra 0 % sin días computables', async () => {
    const stats = buildStats();
    stats.summary.lostDays = 0;
    stats.summary.withoutGoalDays = 0;
    stats.summary.computableDays = 0;
    stats.summary.compliancePercent = 0;
    statsApiMock.get.mockResolvedValue(stats);
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    await screen.findByText('Horas del periodo');
    const lost = screen
      .getByText('Días perdidos', { selector: 'h3.card__title' })
      .closest('.card');
    expect(within(lost).getByText('0')).toBeTruthy();
    expect(within(lost).getByText('días')).toBeTruthy();

    const compliance = screen
      .getByText('Cumplimiento de la meta', { selector: 'h3.card__title' })
      .closest('.card');
    expect(within(compliance).getByText('0%')).toBeTruthy();
    expect(within(compliance).getAllByText('0 días')).toHaveLength(2);
    expect(within(compliance).getAllByText('0 %')).toHaveLength(2);
  });

  it('muestra «<1 %» en el detalle de cumplimiento cuando redondea a cero', async () => {
    const stats = buildStats();
    stats.summary.withoutGoalDays = 1;
    stats.summary.lostDays = 1;
    stats.summary.computableDays = 300;
    stats.summary.compliancePercent = 0;
    statsApiMock.get.mockResolvedValue(stats);
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    await screen.findByText('Horas del periodo');
    const compliance = screen
      .getByText('Cumplimiento de la meta', { selector: 'h3.card__title' })
      .closest('.card');
    expect(within(compliance).getByText('0%')).toBeTruthy();
    expect(within(compliance).getAllByText('<1 %')).toHaveLength(2);
    expect(within(compliance).getAllByText('1 día')).toHaveLength(2);
  });
});

describe('StatsPanel · días libres', () => {
  it('oculta la sección cuando no hay días libres tomados', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    await screen.findByText('Horas del periodo');
    expect(screen.queryByText('Días tomados')).toBeNull();
  });

  it('muestra las tres tarjetas con actividad y temáticas', async () => {
    statsApiMock.get.mockResolvedValue(
      buildStats({
        restPeriod: {
          takenDays: 2,
          activeDays: 1,
          goalDays: 1,
          totalMinutes: 120,
          topSubjects: [
            { themeId: 'theme-1', name: 'Matemáticas', minutes: 80, sessions: 1 },
            { themeId: 'theme-2', name: 'Física', minutes: 40, sessions: 1 },
          ],
        },
      }),
    );
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText('Días libres')).toBeTruthy();
    expect(screen.getByText('Días tomados')).toBeTruthy();
    expect(screen.getByText('Actividad en días libres')).toBeTruthy();
    expect(screen.getByText('Temáticas en días libres')).toBeTruthy();

    const section = screen.getByText('Días libres').closest('section');
    expect(within(section).getByText(/Con actividad:/)).toBeTruthy();
    expect(within(section).getAllByText(/\(50 %\)/)).toHaveLength(2);
    expect(within(section).getByText('1h 20m')).toBeTruthy();
    expect(within(section).getByText('67 %')).toBeTruthy();
  });

  it('coloca la sección entre «Horas por temática» y «Registros del periodo»', async () => {
    statsApiMock.get.mockResolvedValue(
      buildStats({
        restPeriod: {
          takenDays: 1,
          activeDays: 0,
          goalDays: 0,
          totalMinutes: 0,
          topSubjects: [],
        },
      }),
    );
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    await screen.findByText('Días tomados');

    const subjects = screen.getByText('Horas por temática').closest('.card');
    const section = screen.getByText('Días libres').closest('section');
    const records = screen.getByText('Registros del periodo').closest('.card');

    expect(
      subjects.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      section.compareDocumentPosition(records) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe('StatsPanel', () => {
  it('no fija una cifra de horas en la tarjeta de días con meta (RF-17)', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText('Días que alcanzaron su meta')).toBeTruthy();
    expect(screen.queryByText(/3h/)).toBeNull();
  });

  it('muestra el error de la carga de sesiones en la lista, no "No hay clases"', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockRejectedValue(new Error('Fallo cargando las clases'));

    renderPanel();

    expect(await screen.findByText('Fallo cargando las clases')).toBeTruthy();
    expect(screen.queryByText(/No hay clases/)).toBeNull();
  });

  it('muestra las clases del periodo cuando todo carga correctamente', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([buildSession()]);

    renderPanel();

    expect(await screen.findByText('Horas del periodo')).toBeTruthy();
    expect((await screen.findAllByText('4h')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Matemáticas')).length).toBeGreaterThan(0);
  });

  it('pide las clases del periodo y no las refiltra en el cliente', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    // La API es la autoridad del rango: una clase fuera del periodo se pinta tal cual.
    const outOfRange = buildSession({ id: 'fuera', themeName: 'Física', date: '2026-11-01' });
    sessionsApiMock.list.mockResolvedValue([outOfRange]);

    renderPanel();

    expect(await screen.findByText('Física')).toBeTruthy();
    expect(sessionsApiMock.list).toHaveBeenCalledWith({
      from: '2026-10-12',
      to: '2026-10-18',
      q: '',
      themeId: '',
      signal: expect.any(AbortSignal),
    });
  });

  it('muestra el error de contrato y ninguna tarjeta si la primera carga es inválida', async () => {
    statsApiMock.get.mockRejectedValue(
      new ContractError(
        '/api/stats',
        'summary.totalMinutes debe ser un número finito (recibido: undefined)',
      ),
    );
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText(/summary\.totalMinutes/)).toBeTruthy();
    expect(screen.queryByText('0m')).toBeNull();
    expect(screen.queryByText('Horas del periodo')).toBeNull();
  });

  it('muestra el error de red en español y no datos falsos', async () => {
    statsApiMock.get.mockRejectedValue(
      new ApiError(
        'No se pudo conectar con el servicio. Comprueba tu conexión e inténtalo de nuevo.',
        0,
      ),
    );
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText(/No se pudo conectar con el servicio/)).toBeTruthy();
    expect(screen.queryByText('0m')).toBeNull();
    expect(screen.queryByText('Horas del periodo')).toBeNull();
  });

  it('muestra el error explícito si la configuración guardada es inválida (RF-13)', async () => {
    statsApiMock.get.mockRejectedValue(
      new ApiError(
        'La configuración guardada con vigencia 2026-01-01 no es válida: meta fuera de rango. Corrige la configuración desde Inicio.',
        422,
      ),
    );

    renderPanel();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Corrige la configuración desde Inicio');
    expect(screen.queryByText('Horas del periodo')).toBeNull();
    expect(screen.queryByText('Global')).toBeNull();
    expect(sessionsApiMock.list).not.toHaveBeenCalled();
  });

  it('oculta los datos anteriores cuando una recarga incumple el contrato', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([buildSession()]);

    render(
      <DataRefreshProvider>
        <RefreshHarness />
      </DataRefreshProvider>,
    );

    expect(await screen.findByText('Horas del periodo')).toBeTruthy();

    statsApiMock.get.mockRejectedValue(
      new ContractError('/api/stats', 'today.goalMet debe ser un booleano (recibido: "sí")'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    expect(await screen.findByText(/today\.goalMet/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Horas del periodo')).toBeNull());
    expect(screen.queryAllByText('4h')).toHaveLength(0);
    expect(screen.queryAllByText('Matemáticas')).toHaveLength(0);
  });

  it('muestra el aviso de recorte antes de las tarjetas sin ocultarlas', async () => {
    const notice =
      'El rango solicitado se ha recortado a los límites admitidos (1990-01-01 – 9999-12-31).';
    statsApiMock.get.mockResolvedValue(buildStats({ notice }));
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect((await screen.findByRole('status')).textContent).toBe(notice);
    expect(screen.getByText('Horas del periodo')).toBeTruthy();
    expect(screen.getByText('Días que alcanzaron su meta')).toBeTruthy();
  });

  it('no muestra aviso cuando notice es null', async () => {
    statsApiMock.get.mockResolvedValue(buildStats({ notice: null }));
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    expect(await screen.findByText('Horas del periodo')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('StatsPanel · periodo recordado', () => {
  it('arranca con el periodo guardado y lo pide a la API', async () => {
    window.localStorage.setItem('studytrack.period.stats.v1', 'month');
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    const group = await screen.findByRole('group', { name: 'Periodo' });
    const month = [...group.querySelectorAll('button')].find(
      (button) => button.textContent === 'Mes',
    );

    expect(month.getAttribute('aria-pressed')).toBe('true');
    await waitFor(() =>
      expect(statsApiMock.get).toHaveBeenLastCalledWith(
        expect.objectContaining({ period: 'month' }),
      ),
    );
  });

  it('guarda el periodo al elegirlo, pero no la fecha de referencia', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    await screen.findByRole('group', { name: 'Periodo' });
    fireEvent.click(screen.getByRole('button', { name: '2 semanas' }));

    expect(window.localStorage.getItem('studytrack.period.stats.v1')).toBe('2w');
    expect(window.localStorage.getItem('studytrack.period.home.v1')).toBe(null);

    fireEvent.change(screen.getByLabelText('Fecha de referencia'), {
      target: { value: '2026-10-15' },
    });

    expect(window.localStorage.getItem('studytrack.period.stats.v1')).toBe('2w');
  });

  it('oculta la fecha en «Todos los registros» y la recupera al volver', async () => {
    statsApiMock.get.mockResolvedValue(buildStats());
    sessionsApiMock.list.mockResolvedValue([]);

    renderPanel();

    const dateInput = await screen.findByLabelText('Fecha de referencia');
    const previousDate = dateInput.value;

    fireEvent.click(screen.getByRole('button', { name: 'Todos los registros' }));

    await waitFor(() => {
      expect(screen.queryByLabelText('Fecha de referencia')).toBeNull();
    });
    expect(window.localStorage.getItem('studytrack.period.stats.v1')).toBe('all');

    fireEvent.click(screen.getByRole('button', { name: 'Semana' }));

    expect(await screen.findByLabelText('Fecha de referencia')).toHaveProperty(
      'value',
      previousDate,
    );
  });
});
