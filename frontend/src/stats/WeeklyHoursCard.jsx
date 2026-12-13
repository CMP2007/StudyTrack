import Card from '../components/Card.jsx';
import { formatMinutes } from '../utils/time.js';

/** Horas de la semana y materia con más minutos estudiados. */
function WeeklyHoursCard({ minutes, topSubject }) {
  return (
    <Card className="card--center" title="Esta semana" description="Horas estudiadas de lunes a domingo">
      <div className="metric">
        <span className="metric__value">{formatMinutes(minutes)}</span>
      </div>
      <p className="metric__hint">
        Materia más estudiada: <strong>{topSubject?.name ?? 'Sin clases'}</strong>
      </p>
    </Card>
  );
}

export default WeeklyHoursCard;
