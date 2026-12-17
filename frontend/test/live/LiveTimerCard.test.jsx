import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataRefreshProvider } from '../../src/context/DataRefreshContext.jsx';
import LiveTimerCard from '../../src/live/LiveTimerCard.jsx';
import { MAX_NOTICE, MINIMUM_NOTICE, RESTORE_NOTICE } from '../../src/live/useLiveTimer.js';
import { buildTheme } from '../fixtures/contracts.js';

const { themesApiMock } = vi.hoisted(() => ({
  themesApiMock: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() },
}));

vi.mock('../../src/themes/themes.api.js', () => ({ themesApi: themesApiMock }));

const TIMER = {
  themeId: 'theme-1',
  notes: '',
  startedOn: '2026-12-03',
  status: 'running',
  baseSeconds: 0,
};

function renderCard(props = {}) {
  const { displaySeconds = 0, ...cardProps } = props;
  const handlers = {
    onPause: vi.fn(),
    onResume: vi.fn(),
    onRequestDiscard: vi.fn(),
    onRequestFinalize: vi.fn(),
  };

  const view = render(
    <DataRefreshProvider>
      <LiveTimerCard
        timer={TIMER}
        getElapsedSeconds={() => displaySeconds}
        {...handlers}
        {...cardProps}
      />
    </DataRefreshProvider>,
  );

  return { ...handlers, view };
}

async function renderReadyCard(props = {}) {
  const result = renderCard(props);
  await screen.findByText('Matemáticas');
  return result;
}

beforeEach(() => {
  themesApiMock.list.mockReset();
  themesApiMock.list.mockResolvedValue([buildTheme({ id: 'theme-1', name: 'Matemáticas' })]);
});

describe('LiveTimerCard · expansión y controles', () => {
  it('empieza contraída y muestra el nombre, el reloj, el estado y el umbral', async () => {
    await renderReadyCard();

    const toggle = screen.getByRole('button', { name: 'Expandir controles del cronómetro' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBeTruthy();
    expect(screen.getByText('Matemáticas')).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toBe('00:00:00');
    expect(screen.getByRole('timer').getAttribute('aria-live')).toBe('off');
    expect(screen.getByText('En marcha')).toBeTruthy();
    expect(screen.getByText('Menos de 15 min')).toBeTruthy();
    expect(screen.getByText('En marcha').closest('.live-timer__side')).not.toBeNull();
    expect(screen.getByText('Menos de 15 min').closest('.live-timer__side')).not.toBeNull();
    expect(toggle.closest('.live-timer__main')).not.toBeNull();
    expect(toggle.contains(screen.getByText('Matemáticas'))).toBe(true);
    expect(toggle.contains(screen.getByRole('timer'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
  });

  it('expande y contrae al pulsar cualquier zona fuera de los controles', async () => {
    await renderReadyCard();
    const card = screen.getByRole('region', { name: 'Cronómetro de clase en vivo' });

    fireEvent.click(screen.getByText('En marcha'));
    expect(
      screen.getByRole('button', { name: 'Contraer controles del cronómetro' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeTruthy();

    fireEvent.click(card);
    expect(
      screen.getByRole('button', { name: 'Expandir controles del cronómetro' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
  });

  it('se expande y contrae con el botón sin perder el foco de teclado', async () => {
    await renderReadyCard();
    const toggle = screen.getByRole('button', { name: 'Expandir controles del cronómetro' });

    toggle.focus();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Contraer controles del cronómetro');
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
  });

  it('pulsar un control no contrae la tarjeta', async () => {
    const { onPause } = await renderReadyCard();
    fireEvent.click(screen.getByRole('button', { name: 'Expandir controles del cronómetro' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));

    expect(onPause).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'Contraer controles del cronómetro' })
        .getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('se contrae cuando el foco sale de la tarjeta', async () => {
    await renderReadyCard();
    const card = screen.getByRole('region', { name: 'Cronómetro de clase en vivo' });
    fireEvent.click(screen.getByRole('button', { name: 'Expandir controles del cronómetro' }));

    fireEvent.focusOut(card, { relatedTarget: document.body });

    expect(
      screen.getByRole('button', { name: 'Expandir controles del cronómetro' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
    expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
  });

  it('no se contrae si el foco pasa a otro control de la tarjeta', async () => {
    await renderReadyCard();
    const card = screen.getByRole('region', { name: 'Cronómetro de clase en vivo' });
    fireEvent.click(screen.getByRole('button', { name: 'Expandir controles del cronómetro' }));
    const pause = screen.getByRole('button', { name: 'Pausar' });

    fireEvent.focusOut(card, { relatedTarget: pause });

    expect(
      screen.getByRole('button', { name: 'Contraer controles del cronómetro' })
        .getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('se contrae al pulsar fuera aunque no haya recibido el foco (restauración tras recargar)', async () => {
    await renderReadyCard({ restoreNotice: RESTORE_NOTICE });
    const card = screen.getByRole('region', { name: 'Cronómetro de clase en vivo' });

    expect(
      screen.getByRole('button', { name: 'Contraer controles del cronómetro' }),
    ).toBeTruthy();

    fireEvent.pointerDown(card);
    expect(
      screen.getByRole('button', { name: 'Contraer controles del cronómetro' }),
    ).toBeTruthy();

    fireEvent.pointerDown(document.body);
    expect(
      screen.getByRole('button', { name: 'Expandir controles del cronómetro' }),
    ).toBeTruthy();
  });

  it('no se contrae al perder el foco mientras un diálogo del cronómetro está abierto', async () => {
    const { view } = await renderReadyCard();
    view.rerender(
      <DataRefreshProvider>
        <LiveTimerCard
          timer={TIMER}
          getElapsedSeconds={() => 0}
          keepExpanded
          onPause={vi.fn()}
          onResume={vi.fn()}
          onRequestDiscard={vi.fn()}
          onRequestFinalize={vi.fn()}
        />
      </DataRefreshProvider>,
    );
    const card = screen.getByRole('region', { name: 'Cronómetro de clase en vivo' });

    fireEvent.focusOut(card, { relatedTarget: document.body });
    fireEvent.pointerDown(document.body);

    expect(
      screen.getByRole('button', { name: 'Contraer controles del cronómetro' })
        .getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('muestra Continuar en pausa y ningún botón de reanudar detenido', async () => {
    const { onResume, view } = await renderReadyCard({ timer: { ...TIMER, status: 'paused' } });
    fireEvent.click(screen.getByRole('button', { name: 'Expandir controles del cronómetro' }));

    expect(screen.getByText('En pausa')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(onResume).toHaveBeenCalledTimes(1);

    view.unmount();
    await renderReadyCard({ timer: { ...TIMER, status: 'stopped' } });
    fireEvent.click(screen.getByRole('button', { name: 'Expandir controles del cronómetro' }));

    expect(screen.getByText('Detenido en 23:59')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Finalizar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeTruthy();
  });

  it('muestra el texto solo cuando el umbral es inválido y deja el color cuando es válido', async () => {
    const { view } = await renderReadyCard({ displaySeconds: 869 });

    expect(screen.getByText('Menos de 15 min')).toBeTruthy();
    expect(document.querySelector('.live-timer--below-min')).not.toBeNull();
    expect(document.querySelector('.live-timer--ready')).toBeNull();

    view.unmount();
    await renderReadyCard({ displaySeconds: 870 });

    expect(screen.queryByText('Menos de 15 min')).toBeNull();
    expect(screen.queryByText('Duración válida')).toBeNull();
    expect(document.querySelector('.live-timer__threshold')).toBeNull();
    expect(document.querySelector('.live-timer--ready')).not.toBeNull();
    expect(document.querySelector('.live-timer--below-min')).toBeNull();
  });
});

describe('LiveTimerCard · avisos', () => {
  it('los muestra aunque la tarjeta esté contraída y se abre con restauración o máximo', async () => {
    let { view } = await renderReadyCard({ restoreNotice: RESTORE_NOTICE });
    expect(screen.getByText(RESTORE_NOTICE)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Contraer controles del cronómetro' }),
    ).toBeTruthy();

    view.unmount();
    ({ view } = await renderReadyCard({ maxNotice: MAX_NOTICE }));
    expect(screen.getByText(MAX_NOTICE)).toBeTruthy();

    view.unmount();
    ({ view } = await renderReadyCard({ minimumNotice: MINIMUM_NOTICE }));
    expect(screen.getByText(MINIMUM_NOTICE)).toBeTruthy();

    view.unmount();
    await renderReadyCard({ storageWarning: true });
    expect(screen.getByText(/No se puede guardar el cronómetro/)).toBeTruthy();
  });

  it('se expande al mostrar el aviso de máximo', async () => {
    await renderReadyCard({ maxNotice: MAX_NOTICE });

    expect(screen.getByText(MAX_NOTICE)).toBeTruthy();
    const toggle = screen.getByRole('button', { name: 'Contraer controles del cronómetro' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('se mantiene expandida mientras un diálogo del cronómetro está abierto', async () => {
    const { view } = await renderReadyCard();
    expect(
      screen.getByRole('button', { name: 'Expandir controles del cronómetro' }),
    ).toBeTruthy();

    view.rerender(
      <DataRefreshProvider>
        <LiveTimerCard
          timer={TIMER}
          getElapsedSeconds={() => 0}
          keepExpanded
          onPause={vi.fn()}
          onResume={vi.fn()}
          onRequestDiscard={vi.fn()}
          onRequestFinalize={vi.fn()}
        />
      </DataRefreshProvider>,
    );

    expect(
      screen.getByRole('button', { name: 'Contraer controles del cronómetro' }),
    ).toBeTruthy();
  });
});

describe('LiveTimerCard · posición anclada', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  function mockRects(anchorTop = 84) {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
      if (this.classList?.contains('live-anchor')) {
        return { top: anchorTop, right: 884, bottom: anchorTop + 42, left: 664, width: 220, height: 42 };
      }
      if (this.classList?.contains('live-timer')) {
        return { top: 0, right: 0, bottom: 0, left: 0, width: 360, height: 90 };
      }
      return { top: 0, right: 0, bottom: 0, left: 0, width: 0, height: 0 };
    });
  }

  it('se coloca sobre el hueco del botón y se recoloca al cambiar el ancho', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 900 });
    const anchor = document.createElement('span');
    anchor.className = 'live-anchor';
    mockRects();

    await renderReadyCard({ anchorRef: { current: anchor } });
    const card = screen.getByRole('region', { name: 'Cronómetro de clase en vivo' });

    expect(card.style.getPropertyValue('--live-timer-top')).toBe('84px');
    expect(card.style.getPropertyValue('--live-timer-left')).toBe('524px');

    act(() => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 700 });
      window.dispatchEvent(new Event('resize'));
    });

    expect(card.style.getPropertyValue('--live-timer-left')).toBe('328px');
  });

  it('usa la posición del documento aunque la página esté desplazada', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 900 });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 500 });
    const anchor = document.createElement('span');
    anchor.className = 'live-anchor';
    mockRects(84 - 500);

    await renderReadyCard({ anchorRef: { current: anchor } });
    const card = screen.getByRole('region', { name: 'Cronómetro de clase en vivo' });

    expect(card.style.getPropertyValue('--live-timer-top')).toBe('84px');
  });
});

describe('LiveTimerCard · temática', () => {
  it('avisa si la temática ya no existe y exige elegir otra', async () => {
    themesApiMock.list.mockResolvedValue([]);

    renderCard();

    expect(await screen.findByText('Temática eliminada')).toBeTruthy();
    expect(screen.getByText(/La temática de esta clase ya no existe/)).toBeTruthy();
  });

  it('muestra el error del catálogo y permite reintentar', async () => {
    themesApiMock.list
      .mockRejectedValueOnce(new Error('Backend caído'))
      .mockResolvedValue([buildTheme({ id: 'theme-1', name: 'Matemáticas' })]);

    renderCard();

    expect(await screen.findByText('Backend caído')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Matemáticas')).toBeTruthy();
    expect(themesApiMock.list).toHaveBeenCalledTimes(2);
  });
});
