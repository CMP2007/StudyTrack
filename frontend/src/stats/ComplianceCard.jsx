import Card from '../components/Card.jsx';

/**
 * Porcentaje global de días con meta cumplida. Recibe el porcentaje y el
 * denominador ya calculados por el backend con el criterio de cumplimiento.
 */
function ComplianceCard({ goalDays = 0, computableDays = 0, percent = 0 }) {
  return (
    <Card
      className="card--center compliance-card"
      title="Cumplimiento de la meta"
      description="Histórico completo"
    >
      <div className="metric">
        <span className="metric__value">{percent}%</span>
      </div>
      <p className="metric__hint">
        {goalDays} de {computableDays} {computableDays === 1 ? 'día' : 'días'}
      </p>
    </Card>
  );
}

export default ComplianceCard;
