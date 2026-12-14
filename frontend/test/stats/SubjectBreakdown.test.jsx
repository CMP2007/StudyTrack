import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SubjectBreakdown from '../../src/stats/SubjectBreakdown.jsx';

const SUBJECTS = [
  { themeId: 'theme-1', name: 'Matemáticas', minutes: 240, sessions: 2 },
  { themeId: 'theme-2', name: 'Física', minutes: 120, sessions: 1 },
];

describe('SubjectBreakdown · nombres actuales (RF-33)', () => {
  it('muestra el nombre de cada temática del contrato', () => {
    render(<SubjectBreakdown subjects={SUBJECTS} />);

    expect(screen.getByText('Matemáticas')).toBeTruthy();
    expect(screen.getByText('Física')).toBeTruthy();
    expect(screen.getByText('4h')).toBeTruthy();
    expect(screen.getByText('2h')).toBeTruthy();
  });

  it('usa el identificador de la temática como clave de cada fila', () => {
    render(<SubjectBreakdown subjects={SUBJECTS} />);

    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('avisa cuando no hay datos en el periodo', () => {
    render(<SubjectBreakdown subjects={[]} />);

    expect(screen.getByText('Sin datos en este periodo.')).toBeTruthy();
  });

  it('muestra el porcentaje sobre el total a la derecha de las horas', () => {
    render(<SubjectBreakdown subjects={SUBJECTS} />);

    expect(screen.getByText('67 %')).toBeTruthy();
    expect(screen.getByText('33 %')).toBeTruthy();
  });

  it('ajusta la barra al porcentaje del total', () => {
    const { container } = render(<SubjectBreakdown subjects={SUBJECTS} />);
    const bars = [...container.querySelectorAll('.subject__bar')];

    expect(bars.map((bar) => bar.style.width)).toEqual(['67%', '33%']);
  });

  it('muestra «<1 %» cuando la temática tiene tiempo pero redondea a 0', () => {
    render(
      <SubjectBreakdown
        subjects={[
          { themeId: 'theme-1', name: 'Matemáticas', minutes: 1000, sessions: 1 },
          { themeId: 'theme-2', name: 'Física', minutes: 1, sessions: 1 },
        ]}
      />,
    );

    expect(screen.getByText('<1 %')).toBeTruthy();
  });
});
