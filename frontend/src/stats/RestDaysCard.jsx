import Card from '../components/Card.jsx';
import {
  FIXED_DAYS_LABEL,
  formatFixedDayNames,
  LOOSE_DAYS_LABEL,
} from '../settings/restDayLabels.js';

const EMPTY_REST = { quota: 0, fixedDays: [], looseTotal: 0, looseAvailable: 0 };

/**
 * Resumen de la semana en curso: días fijos y descansos sueltos disponibles.
 * Los valores se muestran en negrita para que resalten.
 */
function RestDaysCard({ rest = EMPTY_REST }) {
  const fixedNames = formatFixedDayNames(rest.fixedDays);

  return (
    <Card title="Días libres" description="Semana en curso">
      {fixedNames && (
        <p className="rest-days__line">
          {FIXED_DAYS_LABEL}: <strong className="rest-days__value">{fixedNames}</strong>
        </p>
      )}
      {rest.looseTotal > 0 && (
        <p className="rest-days__line">
          {LOOSE_DAYS_LABEL}: <strong className="rest-days__value">{rest.looseAvailable}</strong>
        </p>
      )}
    </Card>
  );
}

export default RestDaysCard;
