import Card from '../components/Card.jsx';

/** Tarjeta reutilizable de días perdidos; la descripción indica el ámbito. */
function LostDaysCard({ lostDays = 0, description }) {
  return (
    <Card title="Días perdidos" description={description}>
      <div className="metric">
        <span className="metric__value">{lostDays}</span>
        <span className="metric__unit">{lostDays === 1 ? 'día' : 'días'}</span>
      </div>
      <p className="metric__hint">Sin clases ni meta, no libres</p>
    </Card>
  );
}

export default LostDaysCard;
