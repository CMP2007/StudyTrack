import { useRef, useState } from 'react';
import Card from '../components/Card.jsx';
import GoalSettingsForm from '../settings/GoalSettingsForm.jsx';
import { formatMinutes, GOAL_MINUTES, goalProgress } from '../utils/time.js';

/** Tarjeta «Meta de hoy» con la rueda de ajustes y su formulario emergente. */
function GoalTodayCard({ today, selected, recovery = false, recoveryMessage = '' }) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef(null);
  const minutes = today?.minutes ?? 0;
  const goalMinutes = today?.goalMinutes ?? GOAL_MINUTES;
  const met = Boolean(today?.goalMet);
  const restDay = Boolean(today?.restDay);
  const progress = goalProgress(minutes, goalMinutes);

  return (
    <Card
      className="card--center goal-card"
      title={selected ? 'Meta del día' : 'Meta de hoy'}
      description={recovery ? 'Configuración no válida' : `Objetivo: ${formatMinutes(goalMinutes)}`}
      action={
        <button
          ref={toggleRef}
          type="button"
          className="button button--ghost goal-card__settings"
          aria-label="Cambiar meta y días libres"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <span aria-hidden="true">⚙</span>
        </button>
      }
    >
      {recovery ? (
        <div className="goal-card__recovery">
          <p className="error">
            {recoveryMessage || 'La configuración guardada no es válida.'}
          </p>
          <p className="metric__hint">
            Guarda una configuración válida para sustituir la actual.
          </p>
        </div>
      ) : (
        <>
          <div className="metric">
            <span className="metric__value">{formatMinutes(minutes)}</span>
            {!met && <span className="metric__unit">de {formatMinutes(goalMinutes)}</span>}
          </div>

          {met && (
            <p className="goal-status">
              <span className="check-round" aria-hidden="true">
                ✓
              </span>
              {restDay ? 'Día libre con meta cumplida' : '¡Meta cumplida!'}
            </p>
          )}

          {restDay && !met && <p className="goal-rest">Día libre</p>}

          <div
            className="progress"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`progress__bar ${met ? 'progress__bar--done' : ''}`}
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className="metric__hint">{progress}% de la meta</p>
        </>
      )}

      {open && (
        <GoalSettingsForm
          open={open}
          onClose={() => setOpen(false)}
          recovery={recovery}
        />
      )}
    </Card>
  );
}

export default GoalTodayCard;
