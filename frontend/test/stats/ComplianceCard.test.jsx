import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ComplianceCard from '../../src/stats/ComplianceCard.jsx';

describe('ComplianceCard · porcentaje global', () => {
  it('calcula el porcentaje solo con los días computables', () => {
    render(<ComplianceCard activeDays={10} goalDays={6} restDays={2} />);

    expect(screen.getByText('Cumplimiento de la meta')).toBeTruthy();
    expect(screen.getByText('75%')).toBeTruthy();
    expect(screen.getByText('6 de 8 días')).toBeTruthy();
  });

  it('muestra 0 % cuando no hay días computables', () => {
    render(<ComplianceCard activeDays={3} goalDays={0} restDays={3} />);

    expect(screen.getByText('0%')).toBeTruthy();
    expect(screen.getByText('0 de 0 días')).toBeTruthy();
  });

  it('no deja valores negativos si los datos no cuadran', () => {
    render(<ComplianceCard activeDays={1} goalDays={0} restDays={2} />);

    expect(screen.getByText('0%')).toBeTruthy();
  });
});
