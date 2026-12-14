import { useId } from 'react';
import { PERIOD_OPTIONS } from 'domain-constants';

export { PERIOD_OPTIONS };

function PeriodFilter({ period, date, onChange, showPeriod = true, showDate = true }) {
  const dateId = useId();

  return (
    <div className={`period-filter${showPeriod ? '' : ' period-filter--end'}`}>
      {showPeriod && (
        <div className="segmented" role="group" aria-label="Periodo">
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={`segmented__button ${period === option.key ? 'segmented__button--active' : ''}`}
              aria-pressed={period === option.key}
              onClick={() => onChange({ period: option.key, date })}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {showDate && (
        <label className="field" htmlFor={dateId}>
          <span className="field__label">Fecha de referencia</span>
          <input
            id={dateId}
            className="control"
            type="date"
            value={date}
            onChange={(event) => onChange({ period, date: event.target.value })}
          />
        </label>
      )}
    </div>
  );
}

export default PeriodFilter;
