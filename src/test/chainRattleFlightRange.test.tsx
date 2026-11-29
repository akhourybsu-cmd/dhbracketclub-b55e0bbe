import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChainFlightRange } from '@/components/pocket/chain-rattle/ChainFlightRange';
import { CHAIN_DISCS, getChainDisc } from '@/lib/arcade/chainDiscs';
import { OPEN_AIR_TEE, simulateOpenAirShot } from '@/lib/arcade/chainOpenAir';
import { PARK_METERS_PER_UNIT } from '@/lib/arcade/chainParkCourses';

afterEach(cleanup);

describe('Chain Rattle disc test range', () => {
  it('compares every disc at the same scale and reports its simulated carry and final lie', () => {
    const draw = (id: string) => (
      <ChainFlightRange
        disc={getChainDisc(id)}
        onDiscChange={vi.fn()}
        reducedMotion
        onThrow={vi.fn()}
        onBack={vi.fn()}
      />
    );
    const view = render(draw(CHAIN_DISCS[0].id));
    const traces = new Set<string>();
    let scale = '';
    for (const disc of CHAIN_DISCS) {
      view.rerender(draw(disc.id));
      const svg = screen.getByRole('img');
      const flight = simulateOpenAirShot([270, 100, 1], disc.profile, undefined, 'park-v2');
      const contact = flight.events.find((event) => event.kind === 'land')!;
      const carry = Math.round(
        Math.hypot(contact.x - OPEN_AIR_TEE.x, contact.y - OPEN_AIR_TEE.y) * PARK_METERS_PER_UNIT,
      );
      const offset = (flight.landing.x - OPEN_AIR_TEE.x) * PARK_METERS_PER_UNIT;
      const width = Math.round(Math.abs(offset));
      const lie = width ? width + ' m ' + (offset < 0 ? 'left' : 'right') : 'on line';
      expect(svg).toHaveAccessibleName(
        disc.name + ', 100% power. Carry ' + carry + ' meters. Lie ' + lie + '.',
      );
      const trace = svg.querySelector('[data-range-trace]')!.getAttribute('d')!;
      traces.add(trace);
      const xy = trace
        .slice(1)
        .split('L')
        .map((point) => point.split(' ').map(Number));
      expect(xy.every(([x, y]) => x > 0 && x < 200 && y > 0 && y < 170)).toBe(true);
      const ruler = Array.from(svg.querySelectorAll('text'), (mark) => mark.textContent).join(' ');
      if (scale) expect(ruler).toBe(scale);
      scale = ruler;
    }
    expect(traces.size).toBe(6);
  });

  it('allows changing power, mirroring the release, replay, and exit without running an animation in reduced motion', () => {
    const onDiscChange = vi.fn();
    const onBack = vi.fn(),
      onThrow = vi.fn();
    const disc = getChainDisc('quarry-line');
    const view = render(
      <ChainFlightRange
        disc={disc}
        onDiscChange={onDiscChange}
        reducedMotion
        onThrow={onThrow}
        onBack={onBack}
      />,
    );
    const trace = () => view.container.querySelector('[data-range-trace]')!.getAttribute('d');
    const drive = trace();
    fireEvent.click(screen.getByRole('button', { name: 'Switch to left finish' }));
    expect(trace()).not.toBe(drive);
    expect(screen.getByRole('status')).toHaveTextContent(/Lie .*left/);
    fireEvent.click(screen.getByRole('button', { name: 'Approach' }));
    expect(screen.getByRole('button', { name: 'Approach' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Putt' }));
    expect(screen.getByRole('img')).toHaveAccessibleName(/25% power/);
    const soft = trace();
    fireEvent.click(screen.getByRole('button', { name: 'Throw again' }));
    expect(trace()).toBe(soft);
    expect(onThrow).toHaveBeenCalledTimes(4);
    fireEvent.click(screen.getByRole('button', { name: 'Next disc' }));
    expect(onDiscChange).toHaveBeenCalledWith(getChainDisc('daybreak'));
    view.rerender(
      <ChainFlightRange
        disc={getChainDisc('daybreak')}
        reducedMotion
        onDiscChange={onDiscChange}
        onThrow={onThrow}
        onBack={onBack}
      />,
    );
    expect(screen.getByRole('img')).toHaveAccessibleName(/Daybreak, 25% power/);
    expect(screen.getByRole('button', { name: 'Switch to right finish' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(view.container.querySelector('circle[stroke-width=".8"]')).toBeNull();
  });
});
