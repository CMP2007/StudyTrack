import Card from '../components/Card.jsx';

/**
 * Porcentaje global de días con meta cumplida. Los días libres estudiados no
 * cuentan en el denominador: solo los días computables (meta cumplida o no).
 */
function ComplianceCard({ activeDays = 0, goalDays = 0, restDays = 0 }) {
  const notMet = Math.max(0, activeDays - goalDays - restDays);
  const computable = goalDays + notMet;
  const percent = computable > 0 ? Math.round((goalDays / computable) * 100) : 0;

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
        {goalDays} de {computable} {computable === 1 ? 'día' : 'días'}
      </p>
    </Card>
  );
}

export default ComplianceCard;
