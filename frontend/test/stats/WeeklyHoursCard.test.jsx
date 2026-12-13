import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import WeeklyHoursCard from '../../src/stats/WeeklyHoursCard.jsx';

function subjectLine() {
  return screen.getByText(/Materia más estudiada/).closest('p');
}

describe('WeeklyHoursCard · semana y materia más estudiada', () => {
  it('muestra las horas de la semana y la materia con más minutos', () => {
    render(
      <WeeklyHoursCard
        minutes={240}
        topSubject={{ themeId: 'theme-1', name: 'Matemáticas', minutes: 240, sessions: 2 }}
      />,
    );

    expect(screen.getByText('Esta semana')).toBeTruthy();
    expect(screen.getByText('4h')).toBeTruthy();
    expect(subjectLine().textContent).toBe('Materia más estudiada: Matemáticas');
    expect(subjectLine().querySelector('strong').textContent).toBe('Matemáticas');
  });

  it('indica «Sin clases» cuando la semana no tiene sesiones', () => {
    render(<WeeklyHoursCard minutes={0} topSubject={null} />);

    expect(subjectLine().textContent).toBe('Materia más estudiada: Sin clases');
  });
});
