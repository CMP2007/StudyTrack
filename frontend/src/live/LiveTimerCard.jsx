import { useEffect, useId, useRef, useState } from 'react';
import { formatTimer, isBelowMinimum, proposedMinutes } from './liveTimer.js';
import { useAnchoredPosition } from './useAnchoredPosition.js';
import { useLiveClock } from './useLiveClock.js';
import { useThemes } from '../themes/useThemes.js';

const STATUS_TEXT = {
  running: 'En marcha',
  paused: 'En pausa',
  stopped: 'Detenido en 23:59',
};

/**
 * Tarjeta del cronómetro. Empieza contraída; el botón de expansión y los
 * controles son hermanos para que pulsar un control no la contraiga. El reloj
 * no se anuncia cada segundo (`aria-live="off"`); el estado y el umbral, que
 * solo cambian en transiciones, sí se anuncian con `role="status"`.
 */
function LiveTimerCard({
  timer,
  getElapsedSeconds,
  restoreNotice = '',
  maxNotice = '',
  minimumNotice = '',
  storageWarning = false,
  keepExpanded = false,
  anchorRef,
  onPause,
  onResume,
  onRequestDiscard,
  onRequestFinalize,
}) {
  const { themes, loaded, error: themesError, reload } = useThemes();
  const [expanded, setExpanded] = useState(false);
  const cardRef = useRef(null);
  const controlsId = useId();
  const anchorStyle = useAnchoredPosition(anchorRef, cardRef);
  const displaySeconds = useLiveClock(getElapsedSeconds, timer.status === 'running');

  useEffect(() => {
    if (restoreNotice || maxNotice || keepExpanded) setExpanded(true);
  }, [restoreNotice, maxNotice, keepExpanded]);

  // Al restaurar tras recargar, la tarjeta se expande sin recibir el foco, así
  // que el `blur` no puede cerrarla. Un clic fuera también debe contraerla.
  useEffect(() => {
    if (!expanded) return undefined;

    function handlePointerDown(event) {
      if (keepExpanded) return;
      if (cardRef.current?.contains(event.target)) return;
      setExpanded(false);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [expanded, keepExpanded]);

  const theme = themes.find((candidate) => candidate.id === timer.themeId);
  const themeMissing = loaded && !themesError && !theme;
  const themeName = theme?.name ?? (themeMissing ? 'Temática eliminada' : 'Cargando temática…');

  const minutes = proposedMinutes(displaySeconds);
  const belowMinimum = isBelowMinimum(minutes);

  function handleCardClick(event) {
    if (event.target.closest?.('button, a, input, select, textarea, [role="button"]')) return;

    // La sección recibe el foco para que el cierre por pérdida de foco también
    // funcione cuando se expande pulsando una zona no interactiva.
    event.currentTarget.focus();
    setExpanded((current) => !current);
  }

  function handleCardBlur(event) {
    if (keepExpanded) return;
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setExpanded(false);
  }

  return (
    <section
      ref={cardRef}
      className={`live-timer ${belowMinimum ? 'live-timer--below-min' : 'live-timer--ready'}${
        expanded ? ' live-timer--expanded' : ''
      }`}
      style={anchorStyle}
      aria-label="Cronómetro de clase en vivo"
      tabIndex={-1}
      onClick={handleCardClick}
      onBlur={handleCardBlur}
    >
      <div className="live-timer__main">
        <div className="live-timer__side">
          {belowMinimum && (
            <p className="live-timer__threshold" role="status">
              Menos de 15 min
            </p>
          )}
          <p className="live-timer__status" role="status">{STATUS_TEXT[timer.status]}</p>
        </div>

        <button
          type="button"
          className="live-timer__toggle"
          aria-expanded={expanded}
          aria-controls={controlsId}
          aria-label={expanded ? 'Contraer controles del cronómetro' : 'Expandir controles del cronómetro'}
          onClick={() => setExpanded((current) => !current)}
        >
          <span className="live-timer__theme">{themeName}</span>
          <span className="live-timer__clock" role="timer" aria-live="off">
            {formatTimer(displaySeconds)}
          </span>
        </button>
      </div>

      <div className="live-timer__notices">
        {restoreNotice && <p className="live-timer__notice" role="status">{restoreNotice}</p>}
        {maxNotice && <p className="live-timer__notice live-timer__notice--max" role="status">{maxNotice}</p>}
        {minimumNotice && <p className="error" role="alert">{minimumNotice}</p>}
        {storageWarning && (
          <p className="live-timer__notice live-timer__notice--warning" role="status">
            No se puede guardar el cronómetro en este navegador. Si recargas la página, se perderá.
          </p>
        )}
        {themesError && (
          <div className="live-timer__theme-error">
            <p className="error" role="alert">{themesError}</p>
            <button type="button" className="button button--ghost" onClick={reload}>
              Reintentar
            </button>
          </div>
        )}
        {themeMissing && (
          <p className="error" role="alert">
            La temática de esta clase ya no existe. Elige otra al finalizar.
          </p>
        )}
      </div>

      <div id={controlsId} className="live-timer__controls" hidden={!expanded}>
        {timer.status === 'running' && (
          <button type="button" className="button button--ghost" onClick={onPause}>
            Pausar
          </button>
        )}
        {timer.status === 'paused' && (
          <button type="button" className="button button--ghost" onClick={onResume}>
            Continuar
          </button>
        )}
        <button type="button" className="button button--ghost" onClick={onRequestDiscard}>
          Descartar
        </button>
        <button type="button" className="button button--primary" onClick={onRequestFinalize}>
          Finalizar
        </button>
      </div>
    </section>
  );
}

export default LiveTimerCard;
