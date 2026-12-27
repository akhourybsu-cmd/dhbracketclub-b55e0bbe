import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Rehearsal from '@/components/readshift/Rehearsal';

// Drive the rehearsal at the table boundary. The scoring engine is real.
vi.mock('@/components/readshift/ReadTable', () => ({
  ReadTable: ({ prompt, cards, authors, ballot, practice, onChange, onReveal }: {
    prompt: string;
    cards: { id: string }[];
    authors: { id: string }[];
    ballot: { picks: Record<string, string> };
    practice: boolean;
    onChange: (value: { picks: Record<string, string>; strong: string | null }) => void;
    onReveal: () => void;
  }) => (
    <>
      {practice && <span>{prompt}</span>}
      <span>{Object.keys(ballot.picks).length} chosen</span>
      {['sol mira kit', 'kit sol mira', 'mira kit sol', 'kit mira sol'].map(order => (
        <button key={order} onClick={() => {
          const ids = order.split(' ');
          const picks = Object.fromEntries(cards.map((card, i) => {
            expect(authors.some(a => a.id === ids[i])).toBe(true);
            return [card.id, ids[i]];
          }));
          onChange({ picks, strong: cards[0].id });
        }}>{order}</button>
      ))}
      <button onClick={onReveal}>Reveal</button>
    </>
  ),
}));

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('READSHIFT rehearsal', () => {
  it('scores three different sets, explains each writer and resets between sets', () => {
    render(<Rehearsal onExit={vi.fn()} />);
    const sets = [
      ['TELL', 'sol mira kit', 'Sol even timed'],
      ['BLUR', 'kit sol mira', 'for family'],
      ['FRAME', 'mira kit sol', 'movie title'],
    ];
    sets.forEach(([signal, order, explanation], i) => {
      expect(screen.getByText(signal)).toBeInTheDocument();
      expect(screen.getByText('0 chosen')).toBeInTheDocument();
      expect(screen.queryByText(new RegExp(explanation))).toBeNull();
      press(order);
      press('Reveal');
      expect(screen.getByText('3 of 3 right · 8 points')).toBeVisible();
      expect(screen.getByText('Strong Read +2')).toBeVisible();
      expect(screen.getByText('Perfect +3')).toBeVisible();
      expect(screen.getByText(new RegExp(explanation))).toBeVisible();
      press(i === 2 ? 'Play again' : 'Next scene');
    });
    expect(screen.getByText('TELL')).toBeVisible();
    expect(screen.getByText('0 chosen')).toBeVisible();
  });

  it('requires a complete ballot and gives no extra points for a missed star', () => {
    const exit = vi.fn();
    render(<Rehearsal onExit={exit} />);
    press('Reveal');
    expect(screen.queryByRole('status')).toBeNull();
    press('kit mira sol');
    press('Reveal');
    expect(screen.getByText('1 of 3 right · 1 point')).toBeVisible();
    expect(screen.getByText('You picked Kit')).toBeVisible();
    expect(screen.getByText('Strong Read +0')).toBeVisible();
    expect(screen.getByText('Perfect +0')).toBeVisible();
    press('Exit practice');
    expect(exit).toHaveBeenCalledOnce();
  });
});
