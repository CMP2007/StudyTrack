import { useState } from 'react';
import Card from '../components/Card.jsx';
import StatusNotice from '../components/StatusNotice.jsx';
import { formatDateLong, todayString } from '../utils/date.js';
import { useStats } from './useStats.js';
import ActivityDaysCard from './ActivityDaysCard.jsx';
import ActivityHeatmap from './ActivityHeatmap.jsx';
import ComplianceCard from './ComplianceCard.jsx';
import GoalTodayCard from './GoalTodayCard.jsx';
import LostDaysCard from './LostDaysCard.jsx';
import PeriodFilter, { PERIOD_OPTIONS } from './PeriodFilter.jsx';
import { readStoredPeriod, saveStoredPeriod } from './periodPreference.js';
import RestDaysCard from './RestDaysCard.jsx';
import StreakCard from './StreakCard.jsx';
import { useHeatmapWidth } from './useHeatmapWidth.js';
import WeeklyHoursCard from './WeeklyHoursCard.jsx';

const HEATMAP_OPTIONS = PERIOD_OPTIONS.filter(
  (option) => option.key !== 'day' && option.key !== 'all',
);

/** Pestaña Inicio: resumen y calendario. Al elegir un día, las tarjetas se enfocan en él. */
function StatsDashboard() {
  const [heatmapRange, setHeatmapRange] = useState(() => readStoredPeriod('home'));
  const [selectedDate, setSelectedDate] = useState(null);
  const { ref: gridRef, width: availableWidth } = useHeatmapWidth();

  function handleHeatmapRangeChange(event) {
    const nextRange = event.target.value;
    setHeatmapRange(nextRange);
    saveStoredPeriod('home', nextRange);
  }

  const referenceDate = selectedDate || todayString();
  const { stats, loading, error, errorStatus } = useStats({
    period: 'week',
    date: referenceDate,
    heatmap: heatmapRange,
    heatmapDate: todayString(),
  });
  const recovery = errorStatus === 422;

  if (error && !recovery) return <p className="error">{error}</p>;
  if (!stats && !recovery) {
    return <p className="muted">{loading ? 'Cargando resumen…' : 'Sin datos.'}</p>;
  }

  return (
    <div className="dashboard">
      <PeriodFilter
        period="week"
        date={referenceDate}
        showPeriod={false}
        onChange={({ date }) => setSelectedDate(date || null)}
      />

      {selectedDate && !recovery && (
        <div className="selection-banner">
          <span>
            Mostrando datos del <strong>{formatDateLong(selectedDate)}</strong> en «Meta del día»
          </span>
          <button type="button" className="button button--ghost" onClick={() => setSelectedDate(null)}>
            Deshacer
          </button>
        </div>
      )}

      {recovery && <p className="error" role="alert">{error}</p>}
      {stats?.notice && <StatusNotice>{stats.notice}</StatusNotice>}

      <div className={`cards${selectedDate ? ' cards--focused' : ''}`}>
        {recovery ? (
          <GoalTodayCard recovery recoveryMessage={error} />
        ) : (
          <>
            <GoalTodayCard today={stats.today} selected={Boolean(selectedDate)} />
            <WeeklyHoursCard
              minutes={stats.summary.totalMinutes}
              topSubject={stats.summary.subjects[0] ?? null}
            />
            <StreakCard streak={stats.global.streak} />
            <ActivityDaysCard
              activeDays={stats.global.activeDays}
              goalDays={stats.global.goalDays}
              restDays={stats.global.restDays}
            />
            <LostDaysCard
              lostDays={stats.global.lostDays}
              description="Histórico completo"
            />
            {stats.rest.quota > 0 && <RestDaysCard rest={stats.rest} />}
            <ComplianceCard
              goalDays={stats.global.goalDays}
              computableDays={stats.global.computableDays}
              percent={stats.global.compliancePercent}
            />
          </>
        )}
      </div>

      {!recovery && (
        <Card>
          <div className="heatmap-layout">
            <div className="heatmap-panel heatmap-panel--controls">
              <header className="card__header">
                <h3 className="card__title">Calendario de actividad</h3>
                <p className="card__description">Pulsa un día para enfocar las tarjetas en esa fecha</p>
              </header>
              <label className="field">
                <span className="field__label">Rango</span>
                <select className="control control--select" value={heatmapRange} onChange={handleHeatmapRangeChange}>
                  {HEATMAP_OPTIONS.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="heatmap-panel heatmap-panel--grid" ref={gridRef}>
              <ActivityHeatmap
                days={stats.heatmap.days}
                rangeKey={stats.heatmap.range}
                from={stats.heatmap.from}
                to={stats.heatmap.to}
                selectedDate={selectedDate}
                today={todayString()}
                availableWidth={availableWidth}
                onSelectDate={(date) => setSelectedDate((current) => (current === date ? null : date))}
              />
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

export default StatsDashboard;
