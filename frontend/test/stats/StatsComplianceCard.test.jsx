import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import StatsComplianceCard from '../../src/stats/StatsComplianceCard.jsx';

function row(label) {
  return screen.getByText(label).closest('li');
}

describe('StatsComplianceCard · cumplimiento del periodo', () => {
  it('muestra el porcentaje principal y las filas Sin meta y Días perdidos', () => {
    render(
      <StatsComplianceCard
        description="Semana actual"
        percent={50}
        withoutGoalDays={1}
        lostDays={1}
        computableDays={4}
      />,
    );

    expect(screen.getByText('Cumplimiento de la meta')).toBeTruthy();
    expect(screen.getByText('Semana actual')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();

    const withoutGoal = row('Sin meta');
    expect(within(withoutGoal).getByText('1 día')).toBeTruthy();
    expect(within(withoutGoal).getByText('25 %')).toBeTruthy();

    const lost = screen
      .getAllByText('Días perdidos')
      .find((element) => element.classList.contains('compliance-detail__label'))
      .closest('li');
    expect(within(lost).getByText('1 día')).toBeTruthy();
    expect(within(lost).getByText('25 %')).toBeTruthy();
  });

  it('no muestra fila de días con meta', () => {
    render(
      <StatsComplianceCard
        description="Semana actual"
        percent={50}
        withoutGoalDays={1}
        lostDays={1}
        computableDays={4}
      />,
    );

    expect(screen.queryByText(/con meta/i)).toBeNull();
    expect(screen.queryByText('Meta cumplida')).toBeNull();
  });

  it('usa el plural con varias jornadas y calcula cada porcentaje sobre lo computable', () => {
    render(
      <StatsComplianceCard
        description="Mes"
        percent={40}
        withoutGoalDays={3}
        lostDays={1}
        computableDays={5}
      />,
    );

    expect(within(row('Sin meta')).getByText('3 días')).toBeTruthy();
    expect(within(row('Sin meta')).getByText('60 %')).toBeTruthy();
    expect(within(row('Días perdidos')).getByText('1 día')).toBeTruthy();
    expect(within(row('Días perdidos')).getByText('20 %')).toBeTruthy();
  });

  it('muestra «<1 %» cuando la cantidad es positiva pero redondea a cero', () => {
    render(
      <StatsComplianceCard
        description="Todos los registros"
        percent={0}
        withoutGoalDays={1}
        lostDays={1}
        computableDays={300}
      />,
    );

    expect(screen.getByText('0%')).toBeTruthy();
    expect(within(row('Sin meta')).getByText('<1 %')).toBeTruthy();
    expect(within(row('Días perdidos')).getByText('<1 %')).toBeTruthy();
  });

  it('muestra 0 % y filas a cero sin días computables', () => {
    render(
      <StatsComplianceCard
        description="Semana actual"
        percent={0}
        withoutGoalDays={0}
        lostDays={0}
        computableDays={0}
      />,
    );

    expect(screen.getByText('0%')).toBeTruthy();
    expect(within(row('Sin meta')).getByText('0 días')).toBeTruthy();
    expect(within(row('Sin meta')).getByText('0 %')).toBeTruthy();
    expect(within(row('Días perdidos')).getByText('0 días')).toBeTruthy();
    expect(within(row('Días perdidos')).getByText('0 %')).toBeTruthy();
  });
});
