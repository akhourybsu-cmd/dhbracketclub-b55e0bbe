import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CareerPulse } from './DraftStatsHub';

const points = [
  { draftId: 'a', topic: 'Breakfast', score: 38, rank: 1, date: '2026-03-01' },
  { draftId: 'b', topic: 'Island getaway', score: 26.5, rank: 4, date: '2026-03-08' },
  { draftId: 'c', topic: 'Movie stars', score: 45, rank: 2, date: '2026-03-15' },
];

describe('Career Pulse', () => {
  it('opens on the latest draft, displays the selected result, and stops at both ends', () => {
    render(<CareerPulse points={points} />);
    const previous = screen.getByRole('button', { name: 'Previous draft score' });
    const next = screen.getByRole('button', { name: 'Next draft score' });
    const slider = screen.getByRole('slider', { name: 'Inspect draft scores' });
    expect(next).toBeDisabled();
    expect(slider).toHaveValue('3');
    expect(slider).toHaveAttribute('aria-valuetext','Movie stars · 45.0 pts · Rank 2');
    fireEvent.click(previous);
    expect(screen.getByText('Island getaway')).toBeVisible();
    expect(screen.getByText('26.5 pts · Rank 4')).toBeVisible();
    fireEvent.change(slider, { target: { value: '1' } });
    expect(screen.getByText('Breakfast')).toBeVisible();
    expect(previous).toBeDisabled();
    fireEvent.click(next);
    expect(slider).toHaveValue('2');
  });

  it('tracks the same selected draft if the list changes and clears the chart for a single score', () => {
    const { rerender } = render(<CareerPulse points={points} />);
    fireEvent.click(screen.getByRole('button', { name: 'Previous draft score' }));
    rerender(<CareerPulse points={points.slice(1)} />);
    expect(screen.getByRole('slider')).toHaveValue('1');
    expect(screen.getByText('Island getaway')).toBeVisible();
    rerender(<CareerPulse points={points.slice(2)} />);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.getByText('Your trend unlocks at draft #2')).toBeVisible();
  });
});
