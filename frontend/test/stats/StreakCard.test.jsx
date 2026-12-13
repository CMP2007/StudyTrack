import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import StreakCard from '../../src/stats/StreakCard.jsx';

function hintLine() {
  return screen.getByText(/Mejor racha/).closest('p');
}

describe('StreakCard · racha actual y mejor racha', () => {
  it('muestra la racha actual y destaca el valor de la mejor racha', () => {
    render(<StreakCard streak={{ current: 2, best: 5 }} />);

    expect(screen.getByText('2')).toBeTruthy();
    expect(hintLine().textContent).toBe('🔥 Mejor racha: 5 días');
    expect(hintLine().querySelector('strong').textContent).toBe('5');
  });

  it('usa el singular cuando la mejor racha es de un día', () => {
    render(<StreakCard streak={{ current: 1, best: 1 }} />);

    expect(hintLine().textContent).toBe('🔥 Mejor racha: 1 día');
  });
});
