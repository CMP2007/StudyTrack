import { GOAL_MINUTES } from 'domain-constants';
import { formatDateLong } from '../utils/date.js';
import { formatMinutes } from '../utils/time.js';
import { heatmapLevel } from './heatmapLevel.js';

/** Texto accesible del día: minutos, «sin clases» o la indicación de día libre. */
function describeDay(day) {
  const hasClasses = day.minutes > 0;

  if (day.restDay) {
    return hasClasses ? `${formatMinutes(day.minutes)} · día libre` : 'día libre';
  }

  return hasClasses ? formatMinutes(day.minutes) : 'sin clases';
}

/** Celda del calendario: nivel de actividad, meta, día libre, selección y día actual. */
function HeatCell({ day, selected = false, today = false, onSelect }) {
  if (!day) return <span className="heatmap__cell heatmap__cell--empty" aria-hidden="true" />;

  const goalMinutes = day.goalMinutes ?? GOAL_MINUTES;
  const restWorked = day.restDay && day.minutes > 0;
  const dateLabel = `${formatDateLong(day.date)}: ${describeDay(day)}`;
  const className = [
    'heatmap__cell',
    `heatmap__cell--l${heatmapLevel(day.minutes, goalMinutes)}`,
    day.goalMet ? 'heatmap__cell--goal' : '',
    day.restDay ? 'heatmap__cell--rest' : '',
    restWorked ? 'heatmap__cell--rest-worked' : '',
    selected ? 'heatmap__cell--selected' : '',
    today ? 'heatmap__cell--today' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={className}
      title={dateLabel}
      aria-label={today ? `${dateLabel} (hoy)` : dateLabel}
      aria-current={today ? 'date' : undefined}
      aria-pressed={selected}
      onClick={() => onSelect?.(day.date)}
    />
  );
}

export default HeatCell;
