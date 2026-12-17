import { useEffect, useState } from 'react';
import { HIDDEN_TICK_MS, VISIBLE_TICK_MS } from './liveTimer.js';

/**
 * Reloj local de la tarjeta. Mantiene el segundo mostrado fuera de `App` para
 * que el tick no vuelva a renderizar toda la aplicación: solo se actualiza
 * este componente mientras el cronómetro está en marcha.
 */
export function useLiveClock(getElapsedSeconds, running) {
  const [seconds, setSeconds] = useState(getElapsedSeconds);
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');

  useEffect(() => {
    setSeconds(getElapsedSeconds());
  }, [getElapsedSeconds, running]);

  useEffect(() => {
    if (!running) return undefined;

    const id = setInterval(
      () => setSeconds(getElapsedSeconds()),
      visible ? VISIBLE_TICK_MS : HIDDEN_TICK_MS,
    );
    return () => clearInterval(id);
  }, [getElapsedSeconds, running, visible]);

  useEffect(() => {
    function handleVisibilityChange() {
      setVisible(document.visibilityState !== 'hidden');
      setSeconds(getElapsedSeconds());
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [getElapsedSeconds]);

  // En pausa o detenido el valor se calcula directo desde el estado del
  // cronómetro: no hace falta esperar al efecto tras una transición.
  return running ? seconds : getElapsedSeconds();
}
