import { useCallback, useEffect, useRef, useState } from 'react';
import { NOTES_MAX } from 'domain-constants';
import { todayString } from '../utils/date.js';
import {
  HIDDEN_TICK_MS,
  MAX_SECONDS,
  VISIBLE_TICK_MS,
  elapsedSeconds,
  isBelowMinimum,
  proposedMinutes,
} from './liveTimer.js';
import {
  clearStoredTimer,
  defaultStorage,
  readStoredTimer,
  saveTimer,
} from './liveTimerStorage.js';

export const RESTORE_NOTICE =
  'El cronómetro se ha restaurado en pausa. Pulsa Continuar para seguir contando.';
export const MAX_NOTICE = 'Se ha alcanzado el máximo de 23:59. Finaliza la clase.';
export const MINIMUM_NOTICE = 'La clase debe durar al menos 15 minutos.';

/** Lee el estado inicial una sola vez y normaliza el cronómetro guardado. */
function initialTimerState() {
  const storage = defaultStorage();
  const { timer: stored, error } = readStoredTimer(storage);
  const empty = {
    storage,
    timer: null,
    restoreNotice: '',
    maxNotice: '',
    storageWarning: false,
  };

  if (error) return { ...empty, storageWarning: true };
  if (!stored) return empty;

  return {
    storage,
    timer: {
      themeId: stored.themeId,
      notes: stored.notes,
      startedOn: stored.startedOn,
      // Nunca se reanuda solo: un estado en marcha se restaura en pausa.
      status: stored.status === 'running' ? 'paused' : stored.status,
      baseSeconds: stored.accumulatedSeconds,
    },
    restoreNotice: stored.status === 'running' ? RESTORE_NOTICE : '',
    maxNotice: stored.status === 'stopped' ? MAX_NOTICE : '',
    storageWarning: false,
  };
}

/**
 * Máquina de estados del cronómetro de clases en vivo.
 *
 * El tiempo se calcula siempre desde `Date.now()` (nunca sumando ticks), así
 * que el throttling de una pestaña oculta no provoca deriva. Persiste en
 * `localStorage` y tolera que el almacén no esté disponible.
 */
export function useLiveTimer() {
  const [initial] = useState(initialTimerState);
  const storageRef = useRef(initial.storage);
  const storageWarnedRef = useRef(false);
  const runStartedAtRef = useRef(null);
  const previousStatusRef = useRef(null);

  const [timer, setTimer] = useState(initial.timer);
  const timerRef = useRef(initial.timer);
  const [dialog, setDialog] = useState(null);
  const [draft, setDraft] = useState(null);
  const [restoreNotice, setRestoreNotice] = useState(initial.restoreNotice);
  const [maxNotice, setMaxNotice] = useState(initial.maxNotice);
  const [minimumNotice, setMinimumNotice] = useState('');
  const [storageWarning, setStorageWarning] = useState(initial.storageWarning);
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');

  const applyTimer = useCallback((next) => {
    timerRef.current = next;
    setTimer(next);
  }, []);

  const warnStorage = useCallback(() => {
    if (storageWarnedRef.current) return;
    storageWarnedRef.current = true;
    setStorageWarning(true);
  }, []);

  const persist = useCallback(
    (next, seconds) => {
      const saved = {
        version: 1,
        themeId: next.themeId,
        notes: next.notes,
        startedOn: next.startedOn,
        status: next.status === 'running' ? 'running' : 'paused',
        accumulatedSeconds: Math.max(0, Math.min(MAX_SECONDS, seconds)),
      };

      if (!saveTimer(storageRef.current, saved)) warnStorage();
    },
    [warnStorage],
  );

  const currentSeconds = useCallback(() => {
    const current = timerRef.current;
    if (!current) return 0;
    if (current.status !== 'running') return current.baseSeconds;

    const startedAt = runStartedAtRef.current ?? Date.now();
    return Math.min(MAX_SECONDS, elapsedSeconds(current.baseSeconds, startedAt, Date.now()));
  }, []);

  const stopAtMax = useCallback(() => {
    const current = timerRef.current;
    if (!current) return;

    runStartedAtRef.current = null;
    const next = { ...current, status: 'stopped', baseSeconds: MAX_SECONDS };
    applyTimer(next);
    setMaxNotice(MAX_NOTICE);
    persist(next, MAX_SECONDS);
  }, [applyTimer, persist]);

  const restoreStatus = useCallback(
    (seconds, status) => {
      const current = timerRef.current;
      if (!current) return;

      const next = { ...current, status, baseSeconds: seconds };
      runStartedAtRef.current = status === 'running' ? Date.now() : null;
      applyTimer(next);
      persist(next, seconds);
    },
    [applyTimer, persist],
  );

  const tick = useCallback(() => {
    const current = timerRef.current;
    if (!current || current.status !== 'running') return;

    const seconds = currentSeconds();
    if (seconds >= MAX_SECONDS) {
      stopAtMax();
      return;
    }
    persist(current, seconds);
  }, [currentSeconds, persist, stopAtMax]);

  // Un único temporizador cuyo periodo depende de la visibilidad: 1 s visible
  // y 60 s oculta (el navegador puede frenarlo todavía más).
  const running = timer?.status === 'running';

  useEffect(() => {
    if (!running) return undefined;

    const id = setInterval(tick, visible ? VISIBLE_TICK_MS : HIDDEN_TICK_MS);
    return () => clearInterval(id);
  }, [running, visible, tick]);

  useEffect(() => {
    function handleVisibilityChange() {
      const isVisible = document.visibilityState !== 'hidden';
      setVisible(isVisible);

      const current = timerRef.current;
      if (!current || current.status !== 'running') return;

      const seconds = currentSeconds();
      if (seconds >= MAX_SECONDS) {
        stopAtMax();
        return;
      }
      persist(current, seconds);
    }

    function handlePersist() {
      const current = timerRef.current;
      if (!current || current.status !== 'running') return;

      const seconds = currentSeconds();
      if (seconds >= MAX_SECONDS) {
        stopAtMax();
        return;
      }
      persist(current, seconds);
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('freeze', handlePersist);
    window.addEventListener('pagehide', handlePersist);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('freeze', handlePersist);
      window.removeEventListener('pagehide', handlePersist);
    };
  }, [currentSeconds, persist, stopAtMax]);

  const start = useCallback(
    ({ themeId, notes = '' }) => {
      const next = {
        themeId,
        notes: String(notes).slice(0, NOTES_MAX),
        startedOn: todayString(),
        status: 'running',
        baseSeconds: 0,
      };

      runStartedAtRef.current = Date.now();
      applyTimer(next);
      setRestoreNotice('');
      setMaxNotice('');
      setMinimumNotice('');
      setDialog(null);
      setDraft(null);
      persist(next, 0);
    },
    [applyTimer, persist],
  );

  const pause = useCallback(() => {
    const current = timerRef.current;
    if (!current || current.status !== 'running') return;

    restoreStatus(currentSeconds(), 'paused');
    setMinimumNotice('');
  }, [currentSeconds, restoreStatus]);

  const resume = useCallback(() => {
    const current = timerRef.current;
    if (!current || current.status !== 'paused') return;

    restoreStatus(current.baseSeconds, 'running');
    // El aviso de restauración solo tiene sentido mientras está en pausa.
    setRestoreNotice('');
    setMinimumNotice('');
  }, [restoreStatus]);

  const openDialog = useCallback(
    (kind, seconds) => {
      const current = timerRef.current;
      if (!current) return;

      previousStatusRef.current = current.status;
      const next = { ...current, status: 'paused', baseSeconds: seconds };
      runStartedAtRef.current = null;
      applyTimer(next);
      persist(next, seconds);
      setDialog(kind);
    },
    [applyTimer, persist],
  );

  const requestDiscard = useCallback(() => {
    openDialog('discard', currentSeconds());
  }, [currentSeconds, openDialog]);

  const requestFinalize = useCallback(() => {
    const current = timerRef.current;
    if (!current) return;

    const seconds = currentSeconds();
    const minutes = proposedMinutes(seconds);

    if (isBelowMinimum(minutes)) {
      setMinimumNotice(MINIMUM_NOTICE);
      restoreStatus(seconds, current.status);
      return;
    }

    setMinimumNotice('');
    setDraft({
      themeId: current.themeId,
      date: current.startedOn,
      durationMinutes: minutes,
      notes: current.notes,
    });
    openDialog('final', seconds);
  }, [currentSeconds, openDialog, restoreStatus]);

  const cancelDialog = useCallback(() => {
    const status = previousStatusRef.current;
    if (timerRef.current && status) {
      restoreStatus(currentSeconds(), status);
    }

    previousStatusRef.current = null;
    setDialog(null);
    setDraft(null);
  }, [currentSeconds, restoreStatus]);

  const clearTimer = useCallback(() => {
    runStartedAtRef.current = null;
    previousStatusRef.current = null;
    applyTimer(null);
    setDialog(null);
    setDraft(null);
    setRestoreNotice('');
    setMaxNotice('');
    setMinimumNotice('');
    clearStoredTimer(storageRef.current);
  }, [applyTimer]);

  return {
    timer,
    getElapsedSeconds: currentSeconds,
    dialog,
    draft,
    restoreNotice,
    maxNotice,
    minimumNotice,
    storageWarning,
    start,
    pause,
    resume,
    requestFinalize,
    requestDiscard,
    cancelDialog,
    confirmDiscard: clearTimer,
    completeFinalize: clearTimer,
  };
}
