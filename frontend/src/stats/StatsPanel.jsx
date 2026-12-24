import { useState } from 'react';
import Card from '../components/Card.jsx';
import StatusNotice from '../components/StatusNotice.jsx';
import SessionList from '../sessions/SessionList.jsx';
import { useSessions } from '../sessions/useSessions.js';
import { todayString } from '../utils/date.js';
import { formatMinutes } from '../utils/time.js';
import AverageHoursCard from './AverageHoursCard.jsx';
import LongestClassCard from './LongestClassCard.jsx';
import LostDaysCard from './LostDaysCard.jsx';
import PeriodFilter from './PeriodFilter.jsx';
import { readStoredPeriod, saveStoredPeriod } from './periodPreference.js';
import RestPeriodSection from './RestPeriodSection.jsx';
import StatsComplianceCard from './StatsComplianceCard.jsx';
import SubjectBreakdown from './SubjectBreakdown.jsx';
import { useStats } from './useStats.js';

/** Pestaña Estadísticas: métricas por periodo y registros anteriores. */
function StatsPanel({ onEdit, onDelete }) {
  const [filter, setFilter] = useState(() => ({
    period: readStoredPeriod('stats'),
    date: todayString(),
  }));
  const { stats, loading, error } = useStats({
    period: filter.period,
    date: filter.date,
    heatmap: 'week',
  });
  // Las clases se piden con el rango que ya calculó el backend; él es la
  // autoridad del periodo y no se vuelve a filtrar en el cliente (B10-1).
  const {
    sessions: periodSessions,
    loading: sessionsLoading,
    error: sessionsError,
  } = useSessions(
    { from: stats?.period.from ?? '', to: stats?.period.to ?? '' },
    { enabled: Boolean(stats) },
  );

  // Solo se persiste el periodo: la fecha de referencia es un filtro.
  function handleFilterChange(nextFilter) {
    if (nextFilter.period !== filter.period) {
      saveStoredPeriod('stats', nextFilter.period);
    }
    setFilter(nextFilter);
  }

  return (
    <div className="panel">
      <PeriodFilter
        period={filter.period}
        date={filter.date}
        onChange={handleFilterChange}
        showDate={filter.period !== 'all'}
      />

      {error && <p className="error" role="alert">{error}</p>}
      {!error && !stats && (
        <p className="muted">{loading ? 'Cargando estadísticas…' : 'Sin datos.'}</p>
      )}

      {!error && stats && (
        <>
          {stats.notice && <StatusNotice>{stats.notice}</StatusNotice>}

          <div className="cards">
            <Card title="Horas del periodo" description={stats.period.label}>
              <div className="metric">
                <span className="metric__value">{formatMinutes(stats.summary.totalMinutes)}</span>
              </div>
              <p className="metric__hint">
                {stats.summary.totalSessions} {stats.summary.totalSessions === 1 ? 'clase' : 'clases'}
              </p>
            </Card>

            <AverageHoursCard
              averageActiveDayMinutes={stats.summary.averageActiveDayMinutes}
              averageTotalDayMinutes={stats.summary.averageTotalDayMinutes}
              description={stats.period.label}
            />

            <Card title="Días que alcanzaron su meta">
              <div className="metric">
                <span className="metric__value">{stats.summary.goalDays}</span>
                <span className="metric__unit">
                  {stats.summary.goalDays === 1 ? 'día' : 'días'}
                </span>
              </div>
              <p className="metric__hint goal-card__streak">
                🔥 Mejor racha: <strong>{stats.global.streak.best} días</strong>
              </p>
            </Card>

            <LostDaysCard
              lostDays={stats.summary.lostDays}
              description={stats.period.label}
            />

            <StatsComplianceCard
              description={stats.period.label}
              percent={stats.summary.compliancePercent}
              withoutGoalDays={stats.summary.withoutGoalDays}
              lostDays={stats.summary.lostDays}
              computableDays={stats.summary.computableDays}
            />

            <LongestClassCard longest={stats.summary.longestClass} />
          </div>

          <Card title="Horas por temática" description={stats.period.label}>
            <SubjectBreakdown subjects={stats.summary.subjects} />
          </Card>

          <RestPeriodSection restPeriod={stats.restPeriod} />

          <Card title="Registros del periodo" description="Puedes editar o eliminar">
            <SessionList
              sessions={periodSessions}
              loading={loading || sessionsLoading}
              error={error || sessionsError}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </Card>
        </>
      )}
    </div>
  );
}

export default StatsPanel;
