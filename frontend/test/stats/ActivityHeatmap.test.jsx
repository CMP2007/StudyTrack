import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ActivityHeatmap from '../../src/stats/ActivityHeatmap.jsx';
import { layoutWidth } from '../../src/stats/heatmapLayout.js';
import { HEATMAP_LEVEL_COUNT, HEATMAP_LEVEL_MAX } from '../../src/stats/heatmapLevel.js';

function makeDay(date, minutes = 0, goalMet = false, extra = {}) {
  return { date, minutes, goalMinutes: 180, goalMet, restDay: false, ...extra };
}

function rangeDays(from, to) {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number);
  const [toYear, toMonth, toDay] = to.split('-').map(Number);
  const start = Date.UTC(fromYear, fromMonth - 1, fromDay);
  const end = Date.UTC(toYear, toMonth - 1, toDay);
  const days = [];

  for (let time = start; time <= end; time += 24 * 60 * 60 * 1000) {
    const date = new Date(time);
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    days.push(makeDay(`${date.getUTCFullYear()}-${month}-${day}`));
  }

  return days;
}

function calendarCells(container) {
  return [...container.querySelectorAll('.heatmap__calendar .heatmap__cell')];
}

const WEEKDAY_LABELS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

function weekdayLabels(container) {
  return [...container.querySelectorAll('.heatmap__weekday')].map(
    (element) => element.textContent,
  );
}

describe('ActivityHeatmap · calendario', () => {
  it('semana: 7 celdas en una fila de lunes a domingo', () => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2026-10-12', '2026-10-18')}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
      />,
    );

    const cells = calendarCells(container);

    expect(cells).toHaveLength(7);
    expect(cells[0].getAttribute('title')).toContain('12 oct 2026');
    expect(cells[6].getAttribute('title')).toContain('18 oct 2026');
    expect(container.querySelector('.heatmap__calendar-label').textContent).toBe('12–18 oct');
  });

  it('2 semanas: 14 celdas con la semana anterior arriba y una única etiqueta', () => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2026-10-05', '2026-10-18')}
        rangeKey="2w"
        from="2026-10-05"
        to="2026-10-18"
      />,
    );

    const cells = calendarCells(container);
    const labels = container.querySelectorAll('.heatmap__calendar-label');

    expect(cells).toHaveLength(14);
    expect(cells[0].getAttribute('title')).toContain('5 oct 2026');
    expect(cells[7].getAttribute('title')).toContain('12 oct 2026');
    expect(labels).toHaveLength(1);
    expect(labels[0].textContent).toBe('5–18 oct');
  });

  it('mes: reparte dos semanas por fila, con huecos al inicio y al final', () => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2026-10-01', '2026-10-31')}
        rangeKey="month"
        from="2026-10-01"
        to="2026-10-31"
      />,
    );

    const cells = calendarCells(container);
    const rows = [...container.querySelectorAll('.heatmap__calendar-row')];

    expect(cells).toHaveLength(35);
    // Cabecera + 3 filas de parejas de semanas (5 semanas en octubre de 2026).
    expect(rows).toHaveLength(4);
    expect(weekdayLabels(container)).toEqual([...WEEKDAY_LABELS, ...WEEKDAY_LABELS]);
    expect(rows[1].querySelectorAll('.heatmap__cell')).toHaveLength(14);
    expect(rows[2].querySelectorAll('.heatmap__cell')).toHaveLength(14);
    expect(rows[3].querySelectorAll('.heatmap__cell')).toHaveLength(7);
    for (let index = 0; index < 3; index += 1) {
      expect(cells[index].className).toContain('heatmap__cell--empty');
    }
    expect(cells[3].getAttribute('title')).toContain('1 oct 2026');
    expect(cells[34].className).toContain('heatmap__cell--empty');
    expect(container.querySelector('.heatmap__calendar-label').textContent).toBe('octubre');
  });

  it.each([
    ['semana', 'week', '2026-10-12', '2026-10-18'],
    ['2 semanas', '2w', '2026-10-05', '2026-10-18'],
  ])('%s: rotula la cabecera de lunes a domingo', (_name, rangeKey, from, to) => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays(from, to)}
        rangeKey={rangeKey}
        from={from}
        to={to}
      />,
    );

    expect(weekdayLabels(container)).toEqual(WEEKDAY_LABELS);
  });

  it('omite un día con fecha inválida y no lo coloca en la columna del lunes', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[
          makeDay('fecha-rota', 60),
          makeDay('2026-10-14', 90),
        ]}
        rangeKey="week"
        from="2026-10-14"
        to="2026-10-14"
      />,
    );

    const cells = calendarCells(container);

    expect(cells).toHaveLength(7);
    expect(cells[0].className).toContain('heatmap__cell--empty');
    expect(cells[1].className).toContain('heatmap__cell--empty');
    expect(cells[2].getAttribute('title')).toContain('14 oct 2026');
    for (let index = 3; index < 7; index += 1) {
      expect(cells[index].className).toContain('heatmap__cell--empty');
    }
    expect(container.innerHTML).not.toContain('fecha-rota');
  });

  it('coloca cada día en su día de la semana aunque la serie tenga huecos y desorden', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[makeDay('2026-10-15', 60), makeDay('2026-10-12', 30)]}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
      />,
    );

    const cells = calendarCells(container);

    expect(cells[0].getAttribute('title')).toContain('12 oct 2026');
    expect(cells[1].className).toContain('heatmap__cell--empty');
    expect(cells[2].className).toContain('heatmap__cell--empty');
    expect(cells[3].getAttribute('title')).toContain('15 oct 2026');
  });

  it('muestra "Sin datos" si todos los días tienen fecha inválida', () => {
    const { getByText } = render(
      <ActivityHeatmap days={[makeDay('fecha-rota', 60)]} />,
    );

    expect(getByText('Sin datos para este rango.')).toBeTruthy();
  });

  it('aplica el nivel de la escala a cada celda según sus minutos', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[
          makeDay('2026-10-12', 30),
          makeDay('2026-10-13', 90),
          makeDay('2026-10-14', 150),
          makeDay('2026-10-15', 200, true),
          makeDay('2026-10-16', 0),
        ]}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-16"
      />,
    );

    const cells = calendarCells(container);

    expect(cells[0].className).toContain('heatmap__cell--l1');
    expect(cells[1].className).toContain('heatmap__cell--l2');
    expect(cells[2].className).toContain('heatmap__cell--l3');
    expect(cells[3].className).toContain('heatmap__cell--l4');
    expect(cells[4].className).toContain('heatmap__cell--l0');
    expect(cells[3].className).toContain('heatmap__cell--goal');
  });

  it('pinta una celda de leyenda por nivel de la escala', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[makeDay('2026-10-14', 90)]}
        rangeKey="week"
        from="2026-10-14"
        to="2026-10-14"
      />,
    );

    const legend = container.querySelectorAll('.heatmap__legend .heatmap__cell');

    expect(legend).toHaveLength(HEATMAP_LEVEL_COUNT);
    expect(legend[0].className).toContain('heatmap__cell--l0');
    expect(legend[legend.length - 1].className).toContain(`heatmap__cell--l${HEATMAP_LEVEL_MAX}`);
  });
});

describe('ActivityHeatmap · hoy y accesibilidad', () => {
  it('resalta el día actual y lo anuncia a las tecnologías de asistencia', () => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2026-10-12', '2026-10-18')}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
        today="2026-10-15"
      />,
    );

    const cells = calendarCells(container);
    const todayCells = cells.filter((cell) => cell.className.includes('heatmap__cell--today'));

    expect(todayCells).toHaveLength(1);
    expect(todayCells[0].getAttribute('aria-current')).toBe('date');
    expect(todayCells[0].getAttribute('aria-label')).toContain('(hoy)');
  });

  it('no pinta el borde de hoy si la fecha queda fuera del rango', () => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2026-10-12', '2026-10-18')}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
        today="2026-10-20"
      />,
    );

    const cells = calendarCells(container);

    expect(cells.some((cell) => cell.className.includes('heatmap__cell--today'))).toBe(false);
    expect(cells.some((cell) => cell.getAttribute('aria-current') === 'date')).toBe(false);
  });

  it('mantiene hoy, meta y selección a la vez', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[makeDay('2026-10-15', 200, true)]}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
        today="2026-10-15"
        selectedDate="2026-10-15"
      />,
    );

    const cell = calendarCells(container)[3];

    expect(cell.className).toContain('heatmap__cell--today');
    expect(cell.className).toContain('heatmap__cell--goal');
    expect(cell.className).toContain('heatmap__cell--selected');
  });

  it('anuncia fecha y minutos, y avisa al pulsar una celda', () => {
    const onSelectDate = vi.fn();
    const { container } = render(
      <ActivityHeatmap
        days={[makeDay('2026-10-14', 90)]}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
        onSelectDate={onSelectDate}
      />,
    );

    const cell = calendarCells(container)[2];

    expect(cell.getAttribute('aria-label')).toContain('mié 14 oct 2026: 1h 30m');
    fireEvent.click(cell);
    expect(onSelectDate).toHaveBeenCalledWith('2026-10-14');
  });

  it('muestra ambos años en la cabecera y en la etiqueta al cruzar el año', () => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2026-12-28', '2027-01-10')}
        rangeKey="2w"
        from="2026-12-28"
        to="2027-01-10"
      />,
    );

    expect(container.querySelector('.heatmap__year').textContent).toBe('2026–2027');
    expect(container.querySelector('.heatmap__calendar-label').textContent).toBe(
      '28 dic 2026 – 10 ene 2027',
    );
  });
});

describe('ActivityHeatmap · días libres y meta por día (RF-18, RF-19)', () => {
  it('usa la meta del día para el nivel de intensidad', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[
          makeDay('2026-10-12', 60, false, { goalMinutes: 90 }),
          makeDay('2026-10-13', 60, false, { goalMinutes: 180 }),
        ]}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
      />,
    );

    const cells = calendarCells(container);

    expect(cells[0].className).toContain('heatmap__cell--l3');
    expect(cells[1].className).toContain('heatmap__cell--l2');
  });

  it('indica un día libre sin clases con «día libre» en vez de «sin clases»', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[makeDay('2026-10-14', 0, false, { restDay: true })]}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
      />,
    );

    const cell = calendarCells(container)[2];

    expect(cell.className).toContain('heatmap__cell--rest');
    expect(cell.className).not.toContain('heatmap__cell--rest-worked');
    expect(cell.getAttribute('aria-label')).toContain('día libre');
    expect(cell.getAttribute('aria-label')).not.toContain('sin clases');
    expect(cell.getAttribute('title')).toContain('día libre');
  });

  it('indica un día libre con clases mostrando sus minutos', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[makeDay('2026-10-14', 90, false, { restDay: true })]}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
      />,
    );

    const cell = calendarCells(container)[2];

    expect(cell.className).toContain('heatmap__cell--rest');
    expect(cell.className).toContain('heatmap__cell--rest-worked');
    expect(cell.getAttribute('aria-label')).toContain('mié 14 oct 2026: 1h 30m · día libre');
  });

  it('mantiene día libre, meta, selección y hoy a la vez', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[makeDay('2026-10-15', 200, true, { restDay: true })]}
        rangeKey="week"
        from="2026-10-12"
        to="2026-10-18"
        today="2026-10-15"
        selectedDate="2026-10-15"
      />,
    );

    const cell = calendarCells(container)[3];

    expect(cell.className).toContain('heatmap__cell--rest');
    expect(cell.className).toContain('heatmap__cell--rest-worked');
    expect(cell.className).toContain('heatmap__cell--goal');
    expect(cell.className).toContain('heatmap__cell--selected');
    expect(cell.className).toContain('heatmap__cell--today');
    expect(cell.getAttribute('aria-current')).toBe('date');
    expect(cell.getAttribute('aria-label')).toContain('día libre');
  });
});

describe('ActivityHeatmap · grupos', () => {
  it('3 meses: calcula una celda mayor de 14 px y no desborda el ancho disponible', () => {
    const availableWidth = 638;
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2026-07-17', '2026-10-17')}
        rangeKey="3m"
        from="2026-07-17"
        to="2026-10-17"
        availableWidth={availableWidth}
      />,
    );

    const groupsElement = container.querySelector('.heatmap__groups');
    const cellSize = parseFloat(groupsElement.style.getPropertyValue('--heatmap-cell-size'));
    const groupWidths = [...container.querySelectorAll('.heatmap__group')].map((group) => ({
      columns: group.querySelectorAll('.heatmap__week').length,
      labelWidth: 0,
    }));
    const width = layoutWidth(groupWidths, cellSize, availableWidth);

    expect(groupWidths.length).toBeGreaterThan(1);
    expect(cellSize).toBeGreaterThan(14);
    expect(width).toBeLessThanOrEqual(availableWidth);
  });

  it.each(['6m', '12m', 'year'])('%s: mantiene la celda fija de 14 px', (rangeKey) => {
    const ranges = {
      '6m': ['2026-04-17', '2026-10-17'],
      '12m': ['2025-10-17', '2026-10-17'],
      year: ['2026-01-01', '2026-12-31'],
    };
    const [from, to] = ranges[rangeKey];
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays(from, to)}
        rangeKey={rangeKey}
        from={from}
        to={to}
        availableWidth={638}
      />,
    );

    const groupsElement = container.querySelector('.heatmap__groups');

    expect(container.querySelectorAll('.heatmap__group').length).toBeGreaterThan(1);
    expect(groupsElement.style.getPropertyValue('--heatmap-cell-size')).toBe('');
    expect(container.querySelector('.heatmap__year')).toBeTruthy();
    expect(container.querySelectorAll('.heatmap__legend .heatmap__cell')).toHaveLength(
      HEATMAP_LEVEL_COUNT,
    );
  });

  it.each([
    ['3m', '2026-09-09', '2026-12-09'],
    ['6m', '2026-06-09', '2026-12-09'],
    ['12m', '2025-12-09', '2026-12-09'],
    ['year', '2026-01-01', '2026-12-31'],
  ])('%s: cada grupo muestra la columna de días lun–dom', (rangeKey, from, to) => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays(from, to)}
        rangeKey={rangeKey}
        from={from}
        to={to}
        availableWidth={638}
      />,
    );

    const groups = [...container.querySelectorAll('.heatmap__group')];

    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      const axis = group.querySelector('.heatmap__days');
      expect(axis).toBeTruthy();
      expect([...axis.querySelectorAll('span')].map((span) => span.textContent)).toEqual(
        WEEKDAY_LABELS,
      );
    }
  });

  it('3 meses: cada día se queda en el grupo de su mes', () => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2026-09-28', '2026-10-04')}
        rangeKey="3m"
        from="2026-09-28"
        to="2026-10-04"
      />,
    );

    const groups = [...container.querySelectorAll('.heatmap__group')];
    const byLabel = new Map(
      groups.map((group) => [group.querySelector('.heatmap__group-label').textContent, group]),
    );

    expect([...byLabel.keys()]).toEqual(['septiembre', 'octubre']);

    const september = byLabel.get('septiembre');
    const october = byLabel.get('octubre');
    const septemberCells = [
      ...september.querySelectorAll('.heatmap__cell:not(.heatmap__cell--empty)'),
    ];
    const octoberCells = [
      ...october.querySelectorAll('.heatmap__cell:not(.heatmap__cell--empty)'),
    ];

    // La semana que cruza el mes se repite en ambos grupos, pero cada uno solo
    // pinta sus días y deja huecos en los del mes vecino.
    expect(september.querySelectorAll('.heatmap__week')).toHaveLength(1);
    expect(october.querySelectorAll('.heatmap__week')).toHaveLength(1);
    expect(septemberCells).toHaveLength(3);
    expect(octoberCells).toHaveLength(4);
    expect(septemberCells.every((cell) => cell.getAttribute('title').includes(' sep '))).toBe(true);
    expect(octoberCells.every((cell) => cell.getAttribute('title').includes(' oct '))).toBe(true);
    expect(september.querySelectorAll('.heatmap__cell--empty').length).toBeGreaterThan(0);
    expect(october.querySelectorAll('.heatmap__cell--empty').length).toBeGreaterThan(0);
  });

  it('mantiene hoy, meta y selección a la vez dentro de los grupos', () => {
    const { container } = render(
      <ActivityHeatmap
        days={[makeDay('2026-10-15', 200, true)]}
        rangeKey="6m"
        from="2026-04-17"
        to="2026-10-17"
        today="2026-10-15"
        selectedDate="2026-10-15"
      />,
    );

    const cell = [...container.querySelectorAll('.heatmap__cell')].find((element) =>
      element.getAttribute('title')?.includes('15 oct 2026'),
    );

    expect(cell.className).toContain('heatmap__cell--today');
    expect(cell.className).toContain('heatmap__cell--goal');
    expect(cell.className).toContain('heatmap__cell--selected');
    expect(cell.getAttribute('aria-current')).toBe('date');
  });

  it('etiqueta los meses con el año cuando el rango cruza de año', () => {
    const { container } = render(
      <ActivityHeatmap
        days={rangeDays('2025-10-17', '2026-10-17')}
        rangeKey="12m"
        from="2025-10-17"
        to="2026-10-17"
      />,
    );

    const labels = [...container.querySelectorAll('.heatmap__group-label')].map(
      (element) => element.textContent,
    );

    expect(container.querySelector('.heatmap__year').textContent).toBe('2025–2026');
    expect(labels).toContain('octubre 2025');
    expect(labels).toContain('octubre 2026');
  });
});
