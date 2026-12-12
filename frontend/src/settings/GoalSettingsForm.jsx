import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  GOAL_MINUTES,
  HEALTH_WARNING_MINUTES,
  HOURS_MAX,
  MINUTES_MAX,
  REST_QUOTA_MAX,
} from 'domain-constants';
import { validateSettingsInput } from 'domain-settings';
import Modal from '../components/Modal.jsx';
import { WEEKDAY_NAMES } from './restDayLabels.js';
import { useSettings } from './useSettings.js';
import { splitDuration } from '../utils/time.js';

const DEFAULT_VALUES = { goalMinutes: GOAL_MINUTES, quota: 0, fixedDays: [] };

function emptyForm() {
  return { hours: '', minutes: '', quota: '0', fixedDays: [] };
}

function toForm(settings) {
  const { hours, minutes } = splitDuration(settings.goalMinutes);
  return {
    hours: String(hours),
    minutes: String(minutes),
    quota: String(settings.quota),
    fixedDays: [...settings.fixedDays].sort((a, b) => a - b),
  };
}

/** Campo vacío vale 0; un valor no entero o negativo se marca como inválido. */
function parseField(value) {
  const text = String(value ?? '').trim();
  if (text === '') return 0;
  if (!/^\d+$/.test(text)) return null;
  return Number(text);
}

/** Valida en vivo y devuelve errores por campo y el total de minutos. */
function validateForm(form) {
  const errors = {};
  const hours = parseField(form.hours);
  const minutes = parseField(form.minutes);
  const quota = parseField(form.quota);

  if (hours === null || hours > HOURS_MAX) {
    errors.hours = `Las horas deben ser un número entero entre 0 y ${HOURS_MAX}.`;
  }
  if (minutes === null || minutes > MINUTES_MAX) {
    errors.minutes = `Los minutos deben ser un número entero entre 0 y ${MINUTES_MAX}.`;
  }

  const goalMinutes = (hours ?? 0) * 60 + (minutes ?? 0);
  const domainErrors = validateSettingsInput({
    goalMinutes,
    quota: quota ?? Number.NaN,
    fixedDays: form.fixedDays,
  });

  for (const error of domainErrors) {
    if (error.field === 'goalMinutes') {
      if (!errors.hours && !errors.minutes) errors.minutes = error.message;
    } else if (!errors[error.field]) {
      errors[error.field] = error.message;
    }
  }

  return { errors, goalMinutes, quota };
}

/**
 * Formulario emergente de la meta diaria, el cupo semanal y los días fijos.
 *
 * Carga la configuración al abrir (salvo en modo recuperación, donde arranca con
 * valores válidos), valida en vivo con las reglas compartidas y mantiene los
 * valores si el guardado falla. El modal gestiona Escape, el foco y el cierre.
 */
function GoalSettingsForm({
  open,
  onClose,
  onSaved,
  recovery = false,
  initialValues = null,
}) {
  const { settings, loading, loaded, error: loadError, reload, save } = useSettings({
    enabled: open && !recovery,
  });
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const hoursRef = useRef(null);
  const hoursErrorId = useId();
  const minutesErrorId = useId();
  const quotaErrorId = useId();
  const fixedErrorId = useId();

  const { errors, goalMinutes, quota } = validateForm(form);
  const hasErrors = Object.keys(errors).length > 0;
  const showWarning = goalMinutes >= HEALTH_WARNING_MINUTES;

  const requestClose = useCallback(() => {
    if (saving) return;
    onClose?.();
  }, [saving, onClose]);

  // Al abrir se reinicia el formulario con la configuración vigente. En modo
  // recuperación se usan los valores válidos que entrega el contenedor.
  useEffect(() => {
    if (!open) {
      setForm(emptyForm());
      setSaveError('');
      return;
    }

    if (recovery) {
      setForm(toForm(initialValues ?? DEFAULT_VALUES));
      setSaveError('');
      return;
    }

    if (loaded && settings) {
      setForm(toForm(settings));
      setSaveError('');
    }
  }, [open, recovery, loaded, settings, initialValues]);

  useEffect(() => {
    if (!open) return;
    if (recovery || loaded) hoursRef.current?.focus();
  }, [open, recovery, loaded]);

  function update(field, value) {
    setForm((current) => {
      const next = { ...current, [field]: value };
      // Sin cupo no hay días fijos: al bajar el cupo a 0 se desmarcan.
      if (field === 'quota' && parseField(value) === 0) next.fixedDays = [];
      return next;
    });
  }

  function toggleFixedDay(day) {
    setForm((current) => ({
      ...current,
      fixedDays: current.fixedDays.includes(day)
        ? current.fixedDays.filter((item) => item !== day)
        : [...current.fixedDays, day].sort((a, b) => a - b),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (hasErrors || saving) return;

    setSaving(true);
    setSaveError('');
    try {
      const saved = await save({
        goalMinutes,
        quota: quota ?? 0,
        fixedDays: [...form.fixedDays].sort((a, b) => a - b),
      });
      onSaved?.(saved);
      onClose?.();
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  let content;

  if (!recovery && !loaded && !loadError) {
    content = <p className="muted">Cargando configuración…</p>;
  } else if (!recovery && loadError && !loaded) {
    content = (
      <div className="goal-settings__load-error">
        <p className="error" role="alert">{loadError}</p>
        <button type="button" className="button button--ghost" onClick={reload} disabled={loading}>
          Reintentar
        </button>
      </div>
    );
  } else {
    content = (
      <form className="form-grid" onSubmit={handleSubmit} noValidate>
        {recovery && (
          <p className="goal-settings__warning" role="status">
            Al guardar, se sustituirá la configuración no válida por la que indiques.
          </p>
        )}

        <fieldset className="field duration">
          <legend className="field__label">Meta diaria</legend>
          <div className="duration__inputs">
            <label className="duration__item">
              <input
                className="control"
                ref={hoursRef}
                type="number"
                min="0"
                max={HOURS_MAX}
                placeholder="0"
                value={form.hours}
                onChange={(event) => update('hours', event.target.value)}
                aria-invalid={errors.hours ? 'true' : undefined}
                aria-describedby={errors.hours ? hoursErrorId : undefined}
              />
              <span>horas</span>
            </label>
            <label className="duration__item">
              <input
                className="control"
                type="number"
                min="0"
                max={MINUTES_MAX}
                placeholder="0"
                value={form.minutes}
                onChange={(event) => update('minutes', event.target.value)}
                aria-invalid={errors.minutes ? 'true' : undefined}
                aria-describedby={errors.minutes ? minutesErrorId : undefined}
              />
              <span>minutos</span>
            </label>
          </div>
          {errors.hours && (
            <p className="error" role="alert" id={hoursErrorId}>{errors.hours}</p>
          )}
          {errors.minutes && (
            <p className="error" role="alert" id={minutesErrorId}>{errors.minutes}</p>
          )}
        </fieldset>

        <label className="field">
          <span className="field__label">Número de días libres a la semana</span>
          <input
            className="control"
            type="number"
            min="0"
            max={REST_QUOTA_MAX}
            value={form.quota}
            onChange={(event) => update('quota', event.target.value)}
            aria-invalid={errors.quota ? 'true' : undefined}
            aria-describedby={errors.quota ? quotaErrorId : undefined}
          />
          {errors.quota && (
            <p className="error" role="alert" id={quotaErrorId}>{errors.quota}</p>
          )}
        </label>

        <fieldset
          className="field"
          aria-describedby={errors.fixedDays ? fixedErrorId : undefined}
        >
          <legend className="field__label">Días libres fijos</legend>
          <div className="segmented" role="group" aria-label="Días libres fijos">
            {WEEKDAY_NAMES.map((name, day) => {
              const active = form.fixedDays.includes(day);

              return (
                <button
                  key={name}
                  type="button"
                  className={`segmented__button${active ? ' segmented__button--active' : ''}`}
                  aria-pressed={active}
                  onClick={() => toggleFixedDay(day)}
                  disabled={quota === 0}
                >
                  {name}
                </button>
              );
            })}
          </div>
          {quota === 0 && (
            <p className="muted">Con cupo 0 no hay días libres fijos.</p>
          )}
          {errors.fixedDays && (
            <p className="error" role="alert" id={fixedErrorId}>{errors.fixedDays}</p>
          )}
        </fieldset>

        {showWarning && (
          <p className="goal-settings__warning" role="status">
            Una meta de {HEALTH_WARNING_MINUTES / 60} h o más es muy exigente.
            Mantener horarios así durante periodos largos sin el descanso adecuado puede ser perjudicial para la salud.
          </p>
        )}

        {saveError && <p className="error" role="alert">{saveError}</p>}

        <div className="modal__actions">
          <button type="button" className="button button--ghost" onClick={requestClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="button button--primary" disabled={saving || hasErrors}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <Modal title="Meta y días libres" onClose={requestClose}>
      {content}
    </Modal>
  );
}

export default GoalSettingsForm;
