import Card from '../components/Card.jsx';
import { formatPercent } from './percentages.js';

/** Cumplimiento del periodo con el desglose de días sin meta y perdidos. */
function StatsComplianceCard({
  description,
  percent = 0,
  withoutGoalDays = 0,
  lostDays = 0,
  computableDays = 0,
}) {
  const rows = [
    { key: 'without-goal', label: 'Sin meta', days: withoutGoalDays },
    { key: 'lost', label: 'Días perdidos', days: lostDays },
  ];

  return (
    <Card title="Cumplimiento de la meta" description={description}>
      <div className="metric">
        <span className="metric__value">{percent}%</span>
      </div>

      <ul className="compliance-detail">
        {rows.map(({ key, label, days }) => (
          <li className="compliance-detail__row" key={key}>
            <span className="compliance-detail__label">{label}</span>
            <span className="compliance-detail__value">
              <span>
                {days} {days === 1 ? 'día' : 'días'}
              </span>
              <span className="compliance-detail__percent">
                {formatPercent(days, computableDays)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default StatsComplianceCard;
