import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ComplianceCard from '../../src/stats/ComplianceCard.jsx';

describe('ComplianceCard · porcentaje global', () => {
  it('muestra el porcentaje y los días computables que calcula el backend', () => {
    render(<ComplianceCard goalDays={6} computableDays={8} percent={75} />);

    expect(screen.getByText('Cumplimiento de la meta')).toBeTruthy();
    expect(screen.getByText('Histórico completo')).toBeTruthy();
    expect(screen.getByText('75%')).toBeTruthy();
    expect(screen.getByText('6 de 8 días')).toBeTruthy();
  });

  it('usa el singular con un solo día computable', () => {
    render(<ComplianceCard goalDays={1} computableDays={1} percent={100} />);

    expect(screen.getByText('100%')).toBeTruthy();
    expect(screen.getByText('1 de 1 día')).toBeTruthy();
  });

  it('muestra 0 % cuando no hay días computables', () => {
    render(<ComplianceCard goalDays={0} computableDays={0} percent={0} />);

    expect(screen.getByText('0%')).toBeTruthy();
    expect(screen.getByText('0 de 0 días')).toBeTruthy();
  });

  it('no recalcula el porcentaje: muestra el dato recibido', () => {
    render(<ComplianceCard goalDays={1} computableDays={2} percent={77} />);

    expect(screen.getByText('77%')).toBeTruthy();
    expect(screen.queryByText('50%')).toBeNull();
  });
});
