import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_NOTICE,
  MINIMUM_NOTICE,
  RESTORE_NOTICE,
  useLiveTimer,
} from '../../src/live/useLiveTimer.js';
import { MAX_SECONDS, formatTimer } from '../../src/live/liveTimer.js';
import { STORAGE_KEY } from '../../src/live/liveTimerStorage.js';
import { useLiveClock } from '../../src/live/useLiveClock.js';

const START = new Date('2026-12-03T10:00:00');

function Harness() {
  const live = useLiveTimer();
  const seconds = useLiveClock(live.getElapsedSeconds, live.timer?.status === 'running');

  return (
    <div>
      <p data-testid="display">{formatTimer(seconds)}</p>
      <p data-testid="status">{live.timer?.status ?? 'none'}</p>
      <p data-testid="dialog">{live.dialog ?? 'none'}</p>
      <p data-testid="draft">{live.draft ? JSON.stringify(live.draft) : 'none'}</p>
      <p data-testid="restore">{live.restoreNotice}</p>
      <p data-testid="max">{live.maxNotice}</p>
      <p data-testid="minimum">{live.minimumNotice}</p>
      <p data-testid="storage">{live.storageWarning ? 'warn' : ''}</p>
      <button type="button" onClick={() => live.start({ themeId: 'theme-1', notes: '  nota  ' })}>
        start
      </button>
      <button type="button" onClick={live.pause}>pause</button>
      <button type="button" onClick={live.resume}>resume</button>
      <button type="button" onClick={live.requestFinalize}>finalize</button>
      <button type="button" onClick={live.requestDiscard}>discard</button>
      <button type="button" onClick={live.cancelDialog}>cancel</button>
      <button type="button" onClick={live.confirmDiscard}>confirm-discard</button>
      <button type="button" onClick={live.completeFinalize}>complete</button>
    </div>
  );
}

function renderTimer() {
  return render(<Harness />);
}

function click(name) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function advance(ms) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function stored() {
  return JSON.parse(window.localStorage.getItem(STORAGE_KEY));
}

function seedStorage(timer) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
}

function setVisibility(state) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
}

function storedTimer(overrides = {}) {
  return {
    version: 1,
    themeId: 'theme-1',
    notes: '',
    startedOn: '2026-12-03',
    status: 'paused',
    accumulatedSeconds: 90,
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  window.localStorage.clear();
  setVisibility('visible');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  setVisibility('visible');
});

describe('useLiveTimer · marcha, pausa y reanudación', () => {
  it('empieza en cero y avanza cada segundo', () => {
    renderTimer();
    click('start');

    expect(screen.getByTestId('display').textContent).toBe('00:00:00');
    expect(screen.getByTestId('status').textContent).toBe('running');

    advance(1000);
    expect(screen.getByTestId('display').textContent).toBe('00:00:01');
    advance(2000);
    expect(screen.getByTestId('display').textContent).toBe('00:00:03');
  });

  it('no vuelve a renderizar el componente en cada tick, aunque guarde cada segundo', () => {
    let renders = 0;

    function RenderCountHarness() {
      renders += 1;
      const live = useLiveTimer();
      return (
        <button type="button" onClick={() => live.start({ themeId: 'theme-1', notes: '' })}>
          start
        </button>
      );
    }

    render(<RenderCountHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'start' }));
    const rendersAfterStart = renders;

    advance(1000);
    advance(1000);

    expect(renders).toBe(rendersAfterStart);
    expect(stored().accumulatedSeconds).toBe(2);
  });

  it('guarda cada segundo mientras está en marcha y visible', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    renderTimer();
    click('start');
    setItem.mockClear();

    advance(1000);
    advance(1000);

    expect(setItem).toHaveBeenCalledTimes(2);
    expect(stored().status).toBe('running');
    expect(stored().accumulatedSeconds).toBe(2);
  });

  it('pausa sin perder el tiempo y continúa desde ahí', () => {
    renderTimer();
    click('start');
    advance(5000);

    click('pause');
    expect(screen.getByTestId('status').textContent).toBe('paused');
    expect(screen.getByTestId('display').textContent).toBe('00:00:05');
    expect(stored().status).toBe('paused');
    expect(stored().accumulatedSeconds).toBe(5);

    advance(10000);
    expect(screen.getByTestId('display').textContent).toBe('00:00:05');

    click('resume');
    expect(screen.getByTestId('status').textContent).toBe('running');
    advance(2000);
    expect(screen.getByTestId('display').textContent).toBe('00:00:07');
  });

  it('no deriva cuando el reloj del sistema avanza de golpe', () => {
    renderTimer();
    click('start');

    vi.setSystemTime(new Date(START.getTime() + 59000));
    advance(1000);

    expect(screen.getByTestId('display').textContent).toBe('00:01:00');
  });
});

describe('useLiveTimer · finalizar y mínimo', () => {
  it('con 14:29 avisa, no abre el formulario y reanuda el estado anterior', () => {
    renderTimer();
    click('start');
    advance(869000);

    click('finalize');

    expect(screen.getByTestId('minimum').textContent).toBe(MINIMUM_NOTICE);
    expect(screen.getByTestId('dialog').textContent).toBe('none');
    expect(screen.getByTestId('draft').textContent).toBe('none');
    expect(screen.getByTestId('status').textContent).toBe('running');

    advance(1000);
    expect(screen.getByTestId('display').textContent).toBe('00:14:30');
  });

  it('con 14:30 pausa, calcula 15 minutos y abre el formulario final', () => {
    renderTimer();
    click('start');
    advance(870000);

    click('finalize');

    expect(screen.getByTestId('status').textContent).toBe('paused');
    expect(screen.getByTestId('dialog').textContent).toBe('final');
    expect(JSON.parse(screen.getByTestId('draft').textContent)).toEqual({
      themeId: 'theme-1',
      date: '2026-12-03',
      durationMinutes: 15,
      notes: '  nota  ',
    });
  });

  it('cancelar el formulario final conserva el tiempo y reanuda si estaba en marcha', () => {
    renderTimer();
    click('start');
    advance(900000);
    click('finalize');
    expect(screen.getByTestId('status').textContent).toBe('paused');

    click('cancel');

    expect(screen.getByTestId('dialog').textContent).toBe('none');
    expect(screen.getByTestId('draft').textContent).toBe('none');
    expect(screen.getByTestId('status').textContent).toBe('running');
    expect(screen.getByTestId('display').textContent).toBe('00:15:00');
  });
});

describe('useLiveTimer · medianoche', () => {
  it('propone la fecha de inicio aunque la clase cruce la medianoche', () => {
    vi.setSystemTime(new Date('2026-12-03T23:50:00'));
    renderTimer();
    click('start');

    vi.setSystemTime(new Date('2026-12-04T00:10:00'));
    advance(1000);

    click('finalize');

    expect(screen.getByTestId('dialog').textContent).toBe('final');
    expect(JSON.parse(screen.getByTestId('draft').textContent)).toEqual({
      themeId: 'theme-1',
      date: '2026-12-03',
      durationMinutes: 20,
      notes: '  nota  ',
    });
  });
});

describe('useLiveTimer · descarte', () => {
  it('pausa al abrir la confirmación y reanuda al cancelar', () => {
    renderTimer();
    click('start');
    advance(5000);

    click('discard');
    expect(screen.getByTestId('dialog').textContent).toBe('discard');
    expect(screen.getByTestId('status').textContent).toBe('paused');

    click('cancel');
    expect(screen.getByTestId('status').textContent).toBe('running');
    expect(screen.getByTestId('display').textContent).toBe('00:00:05');
  });

  it('mantiene la pausa si se cancela desde pausa', () => {
    renderTimer();
    click('start');
    advance(5000);
    click('pause');
    click('discard');

    click('cancel');

    expect(screen.getByTestId('status').textContent).toBe('paused');
    expect(screen.getByTestId('display').textContent).toBe('00:00:05');
  });

  it('confirmar descarta el tiempo y borra el almacén', () => {
    renderTimer();
    click('start');
    advance(5000);
    click('discard');
    click('confirm-discard');

    expect(screen.getByTestId('status').textContent).toBe('none');
    expect(screen.getByTestId('display').textContent).toBe('00:00:00');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('completar el guardado limpia el cronómetro y el almacén', () => {
    renderTimer();
    click('start');
    advance(900000);
    click('finalize');
    click('complete');

    expect(screen.getByTestId('status').textContent).toBe('none');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('useLiveTimer · guardado al abrir diálogos', () => {
  it('guarda el tiempo acumulado al abrir el formulario final', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    renderTimer();
    click('start');
    advance(900000);
    setItem.mockClear();

    click('finalize');

    expect(setItem).toHaveBeenCalledTimes(1);
    expect(stored()).toEqual(
      storedTimer({ status: 'paused', accumulatedSeconds: 900, notes: '  nota  ' }),
    );
  });

  it('guarda el tiempo acumulado al abrir la confirmación de descarte', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    renderTimer();
    click('start');
    advance(5000);
    setItem.mockClear();

    click('discard');

    expect(setItem).toHaveBeenCalledTimes(1);
    expect(stored()).toEqual(
      storedTimer({ status: 'paused', accumulatedSeconds: 5, notes: '  nota  ' }),
    );
  });
});

describe('useLiveTimer · máximo', () => {
  it('se detiene al llegar a 23:59, avisa y guarda como pausa en el máximo', () => {
    renderTimer();
    click('start');

    vi.setSystemTime(new Date(START.getTime() + MAX_SECONDS * 1000));
    advance(1000);

    expect(screen.getByTestId('status').textContent).toBe('stopped');
    expect(screen.getByTestId('display').textContent).toBe('23:59:00');
    expect(screen.getByTestId('max').textContent).toBe(MAX_NOTICE);
    expect(stored()).toEqual(
      storedTimer({ status: 'paused', accumulatedSeconds: MAX_SECONDS, notes: '  nota  ' }),
    );

    advance(5000);
    expect(screen.getByTestId('display').textContent).toBe('23:59:00');
  });

  it('no permite continuar y cancelar el descarte no lo reanuda', () => {
    renderTimer();
    click('start');
    vi.setSystemTime(new Date(START.getTime() + MAX_SECONDS * 1000));
    advance(1000);

    click('resume');
    expect(screen.getByTestId('status').textContent).toBe('stopped');

    click('discard');
    click('cancel');
    expect(screen.getByTestId('status').textContent).toBe('stopped');
  });
});

describe('useLiveTimer · restauración', () => {
  it('restaura en marcha como pausa con aviso', () => {
    seedStorage(storedTimer({ status: 'running', accumulatedSeconds: 90 }));

    renderTimer();

    expect(screen.getByTestId('status').textContent).toBe('paused');
    expect(screen.getByTestId('display').textContent).toBe('00:01:30');
    expect(screen.getByTestId('restore').textContent).toBe(RESTORE_NOTICE);
  });

  it('restaura en pausa sin aviso', () => {
    seedStorage(storedTimer({ status: 'paused', accumulatedSeconds: 90 }));

    renderTimer();

    expect(screen.getByTestId('status').textContent).toBe('paused');
    expect(screen.getByTestId('restore').textContent).toBe('');
  });

  it('al continuar desaparece el aviso de restauración y vuelve a contar', () => {
    seedStorage(storedTimer({ status: 'running', accumulatedSeconds: 90 }));

    renderTimer();
    expect(screen.getByTestId('restore').textContent).toBe(RESTORE_NOTICE);

    click('resume');

    expect(screen.getByTestId('restore').textContent).toBe('');
    expect(screen.getByTestId('status').textContent).toBe('running');

    advance(1000);
    expect(screen.getByTestId('display').textContent).toBe('00:01:31');
  });

  it('restaura el máximo como detenido con aviso', () => {
    seedStorage(storedTimer({ status: 'paused', accumulatedSeconds: MAX_SECONDS }));

    renderTimer();

    expect(screen.getByTestId('status').textContent).toBe('stopped');
    expect(screen.getByTestId('display').textContent).toBe('23:59:00');
    expect(screen.getByTestId('max').textContent).toBe(MAX_NOTICE);
  });

  it('ignora un estado inválido y no deja tarjeta', () => {
    seedStorage(storedTimer({ startedOn: '2026-02-31' }));

    renderTimer();

    expect(screen.getByTestId('status').textContent).toBe('none');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('useLiveTimer · visibilidad y eventos del navegador', () => {
  it('con la página oculta guarda cada minuto y no actualiza cada segundo', () => {
    setVisibility('hidden');
    renderTimer();
    click('start');

    advance(1000);
    expect(screen.getByTestId('display').textContent).toBe('00:00:00');

    advance(59000);
    expect(screen.getByTestId('display').textContent).toBe('00:01:00');
    expect(stored().accumulatedSeconds).toBe(60);
  });

  it('al volver a visible recalcula, guarda y recupera el intervalo de un segundo', () => {
    setVisibility('hidden');
    renderTimer();
    click('start');
    advance(60000);

    vi.setSystemTime(new Date(START.getTime() + 125000));
    act(() => {
      setVisibility('visible');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByTestId('display').textContent).toBe('00:02:05');
    expect(stored().accumulatedSeconds).toBe(125);

    advance(1000);
    expect(screen.getByTestId('display').textContent).toBe('00:02:06');
  });

  it('guarda al ocultar, al congelar y al cerrar la página', () => {
    renderTimer();
    click('start');
    advance(5000);

    act(() => {
      setVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(stored().accumulatedSeconds).toBe(5);

    vi.setSystemTime(new Date(START.getTime() + 8000));
    act(() => {
      document.dispatchEvent(new Event('freeze'));
    });
    expect(stored().accumulatedSeconds).toBe(8);

    vi.setSystemTime(new Date(START.getTime() + 9000));
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(stored().accumulatedSeconds).toBe(9);
  });
});

describe('useLiveTimer · fallo de almacenamiento', () => {
  it('avisa una vez y sigue funcionando en memoria si no puede guardar', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('lleno');
    });

    renderTimer();
    click('start');

    expect(screen.getByTestId('storage').textContent).toBe('warn');
    expect(screen.getByTestId('status').textContent).toBe('running');

    advance(1000);
    expect(screen.getByTestId('display').textContent).toBe('00:00:01');
  });

  it('avisa si el almacén lanza al leer al montar', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });

    renderTimer();

    expect(screen.getByTestId('storage').textContent).toBe('warn');
    expect(screen.getByTestId('status').textContent).toBe('none');
  });
});
