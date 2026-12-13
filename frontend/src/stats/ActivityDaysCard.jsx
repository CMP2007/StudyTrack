import Card from '../components/Card.jsx';

/** Resumen global de actividad: días con clases, meta y libres estudiados. */
function ActivityDaysCard({ activeDays = 0, goalDays = 0, restDays = 0 }) {
  const notMet = Math.max(0, activeDays - goalDays - restDays);

  return (
    <Card title="Días con actividad" description="Histórico completo">
      <div className="metric">
        <span className="metric__value">{activeDays}</span>
        <span className="metric__unit">{activeDays === 1 ? 'día con clases' : 'días con clases'}</span>
      </div>

      <ul className="goal-breakdown">
        <li>
          <span className="goal-breakdown__label">Meta cumplida</span>
          <span className="goal-breakdown__value">
            {goalDays} <span className="goal-breakdown__unit">{goalDays === 1 ? 'día' : 'días'}</span>
          </span>
        </li>
        <li>
          <span className="goal-breakdown__label">Sin meta</span>
          <span className="goal-breakdown__value">
            {notMet} <span className="goal-breakdown__unit">{notMet === 1 ? 'día' : 'días'}</span>
          </span>
        </li>
        <li>
          <span className="goal-breakdown__label">Días libres estudiados</span>
          <span className="goal-breakdown__value">
            {restDays} <span className="goal-breakdown__unit">{restDays === 1 ? 'día' : 'días'}</span>
          </span>
        </li>
      </ul>
    </Card>
  );
}

export default ActivityDaysCard;
