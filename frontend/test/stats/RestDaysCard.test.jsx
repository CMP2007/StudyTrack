import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import RestDaysCard from '../../src/stats/RestDaysCard.jsx';

function buildRest(overrides = {}) {
  return {
    quota: 1,
    fixedDays: [],
    looseTotal: 0,
    looseAvailable: 0,
    ...overrides,
  };
}

function lineWith(label) {
  return screen.getByText(label).closest('p');
}

describe('RestDaysCard · días libres (RF-25 a RF-29)', () => {
  it('muestra solo los días fijos bajo la etiqueta «Días libres fijos» y en negrita', () => {
    render(<RestDaysCard rest={buildRest({ fixedDays: [5] })} />);

    expect(screen.getByText('Días libres')).toBeTruthy();
    expect(lineWith('Días libres fijos:').textContent).toBe('Días libres fijos: sábado');
    expect(screen.getByText('sábado').tagName).toBe('STRONG');
    expect(screen.queryByText('Días de descanso disponibles:')).toBeNull();
  });

  it('muestra varios días fijos con coma y «y», y en negrita', () => {
    render(<RestDaysCard rest={buildRest({ quota: 2, fixedDays: [5, 6] })} />);

    expect(lineWith('Días libres fijos:').textContent).toBe('Días libres fijos: sábado y domingo');
    expect(screen.getByText('sábado y domingo').tagName).toBe('STRONG');
  });

  it('muestra solo los sueltos disponibles, en negrita', () => {
    render(<RestDaysCard rest={buildRest({ quota: 2, looseTotal: 2, looseAvailable: 2 })} />);

    const line = lineWith('Días de descanso disponibles:');
    expect(line.textContent).toBe('Días de descanso disponibles: 2');
    expect(line.querySelector('strong').textContent).toBe('2');
    expect(screen.queryByText('Días libres fijos:')).toBeNull();
  });

  it('muestra la línea de fijos y la de disponibles en el caso híbrido', () => {
    render(
      <RestDaysCard rest={buildRest({ quota: 3, fixedDays: [5], looseTotal: 2, looseAvailable: 1 })} />,
    );

    expect(lineWith('Días libres fijos:').textContent).toBe('Días libres fijos: sábado');
    expect(lineWith('Días de descanso disponibles:').textContent).toBe(
      'Días de descanso disponibles: 1',
    );
  });

  it('sigue visible cuando no quedan sueltos disponibles', () => {
    render(<RestDaysCard rest={buildRest({ quota: 2, looseTotal: 2, looseAvailable: 0 })} />);

    expect(lineWith('Días de descanso disponibles:').textContent).toBe(
      'Días de descanso disponibles: 0',
    );
  });

  it('no fija una altura propia: usa la rejilla de tarjetas', () => {
    render(
      <div className="cards">
        <RestDaysCard rest={buildRest({ fixedDays: [5] })} />
      </div>,
    );

    const card = screen.getByText('Días libres').closest('.card');

    expect(card.closest('.cards')).toBeTruthy();
    expect(card.style.height).toBe('');
    expect(card.getAttribute('style')).toBeNull();
  });
});
