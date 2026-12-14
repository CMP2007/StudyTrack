import Card from '../components/Card.jsx';
import { formatMinutes } from '../utils/time.js';
import { formatPercent } from './percentages.js';

function RestPeriodSection({ restPeriod }) {
  if (!restPeriod || restPeriod.takenDays === 0) return null;

  const { takenDays, activeDays, goalDays, totalMinutes, topSubjects } = restPeriod;
  const dayLabel = takenDays === 1 ? 'día' : 'días';

  return (
    <section className="stats-section" aria-labelledby="rest-period-title">
      <h3 className="stats-section__title" id="rest-period-title">Días libres</h3>
      <div className="cards">
        <Card title="Días tomados">
          <div className="metric">
            <span className="metric__value">{takenDays}</span>
            <span className="metric__unit">{dayLabel}</span>
          </div>
        </Card>

        <Card title="Actividad en días libres">
          <div className="metric">
            <span className="metric__value">{formatMinutes(totalMinutes)}</span>
          </div>
          <p className="metric__hint">
            Con actividad: <strong>{activeDays} de {takenDays}</strong>{' '}
            ({formatPercent(activeDays, takenDays)})
          </p>
          <p className="metric__hint">
            Con meta: <strong>{goalDays} de {takenDays}</strong>{' '}
            ({formatPercent(goalDays, takenDays)})
          </p>
        </Card>

        <Card title="Temáticas en días libres">
          {topSubjects?.length ? (
            <ul className="subjects rest-subjects">
              {topSubjects.map((subject) => (
                <li key={subject.themeId} className="subject">
                  <div className="subject__top">
                    <span className="subject__name">{subject.name}</span>
                    <span className="subject__stats">
                      <span className="subject__value">{formatMinutes(subject.minutes)}</span>
                      <span className="subject__percent">
                        {formatPercent(subject.minutes, totalMinutes)}
                      </span>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Sin actividad en días libres.</p>
          )}
        </Card>
      </div>
    </section>
  );
}

export default RestPeriodSection;
