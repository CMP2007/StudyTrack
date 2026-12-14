import Card from '../components/Card.jsx';
import { formatMinutes } from '../utils/time.js';

function averageLabel(value) {
  return value == null ? 'Sin datos' : formatMinutes(value);
}

function AverageHoursCard({ averageActiveDayMinutes, averageTotalDayMinutes, description }) {
  return (
    <Card title="Horas promedio" description={description}>
      <div className="averages">
        <div className="average">
          <span className="metric__value">{averageLabel(averageActiveDayMinutes)}</span>
          <p className="metric__hint">Días activos</p>
        </div>
        <div className="average">
          <span className="metric__value">{averageLabel(averageTotalDayMinutes)}</span>
          <p className="metric__hint">Días totales (activos + libres)</p>
        </div>
      </div>
    </Card>
  );
}

export default AverageHoursCard;
