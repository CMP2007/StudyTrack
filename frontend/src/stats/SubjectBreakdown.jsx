import { formatMinutes } from '../utils/time.js';
import { formatPercent, roundPercent } from './percentages.js';

function SubjectBreakdown({ subjects }) {
  if (!subjects?.length) return <p className="muted">Sin datos en este periodo.</p>;

  const total = subjects.reduce((sum, subject) => sum + subject.minutes, 0);

  return (
    <ul className="subjects">
      {subjects.map((subject) => {
        const percentage = roundPercent(subject.minutes, total);

        return (
          <li key={subject.themeId} className="subject">
            <div className="subject__top">
              <span className="subject__name">{subject.name}</span>
              <span className="subject__stats">
                <span className="subject__value">{formatMinutes(subject.minutes)}</span>
                <span className="subject__percent">
                  {formatPercent(subject.minutes, total)}
                </span>
              </span>
            </div>
            <div
              className="subject__track"
              role="progressbar"
              aria-label={`${subject.name}: porcentaje del tiempo`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percentage}
            >
              <div className="subject__bar" style={{ width: `${percentage}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default SubjectBreakdown;
