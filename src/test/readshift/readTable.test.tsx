import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReadTable } from '@/components/readshift/ReadTable';
import { ReadPhase } from '@/components/readshift/ReadPhase';
import Rehearsal from '@/components/readshift/Rehearsal';
import { chooseAuthor, loadBallot, pickArgs, type ReadBallot } from '@/lib/readshift/ballot';
import type { RsGame, RsGuess, RsParticipant, RsRound } from '@/lib/readshift/dbTypes';
import * as api from '@/lib/readshift/api';

vi.mock('@/components/readshift/CumulativeStandings', () => ({ CumulativeStandings: () => null }));
vi.mock('@/lib/readshift/api', () => ({ savePick: vi.fn(), pokeAdvance: vi.fn() }));

const cards = [{ id: 'a', body: 'One' }, { id: 'b', body: 'Two' }];
const authors = [{ id: 'j', name: 'Jo' }, { id: 'x', name: 'Alex' }];
const empty: ReadBallot = { picks: {}, strong: null };
const press = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

function Table() {
  const [ballot, change] = useState(empty);
  return <ReadTable cards={cards} authors={authors} ballot={ballot} prompt="Who?" onChange={change} />;
}

describe('READSHIFT at the table', () => {
  it('supports arming, reviewing, moving and clearing the single Strong Read', () => {
    render(<Table />);
    press(/Strong Read/);
    press(/^Jo$/);
    press(/Next unmatched/);
    expect(screen.getByText('Two')).toBeInTheDocument();
    press(/^Alex$/);
    press(/Strong Read/);
    press(/Review my reads/);
    expect(screen.getAllByLabelText('Strong Read')).toHaveLength(1);
    press(/One.*Jo/);
    expect(screen.getByRole('button', { name: /Strong Read/ })).toHaveAttribute('aria-pressed','false');
    press(/Previous answer/);
    expect(screen.getByRole('button', { name: /Strong Read/ })).toHaveAttribute('aria-pressed','true');
    press(/^Alex$/);
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Strong Read/ })).toHaveAttribute('aria-pressed','false');
  });

  it('uses only the current reader and sends the expected previous values', () => {
    const before = loadBallot([
      { reader_user_id: 'me', answer_id: 'a', guessed_user_id: 'j', is_strong_read: true },
      { reader_user_id: 'other', answer_id: 'b', guessed_user_id: 'x' },
    ] as RsGuess[], 'me');
    expect(before).toEqual({ picks: { a: 'j' }, strong: 'a' });
    const next = chooseAuthor(before, 'b', 'x', true);
    expect(pickArgs('r','me',before,next)).toEqual({
      _round_id: 'r', _reader: 'me', _answer: 'b', _guess: 'x',
      _expected_guess: null, _expected_star: 'a', _starred: true,
    });
    expect(pickArgs('r','me',next,chooseAuthor(next,'b','x',false))).toMatchObject({
      _guess: null, _expected_guess: 'x', _expected_star: 'b', _starred: false,
    });
  });

  it('finishes all three scenes at the real table without submitting a club ballot', () => {
    const exit = vi.fn();
    render(<Rehearsal onExit={exit} />);
    for (const order of [['Sol','Mira','Kit'], ['Kit','Sol','Mira'], ['Mira','Kit','Sol']]) {
      press(/Strong Read/);
      order.forEach((name,index) => {
        press(new RegExp('^' + name));
        press(index === 2 ? /Reveal answers/ : /Next unmatched/);
      });
      expect(screen.getByText(/3 of 3 right · 8 points/)).toBeInTheDocument();
      press(/Next scene|Back to lobby/);
    }
    expect(exit).toHaveBeenCalledOnce();
    expect(api.savePick).not.toHaveBeenCalled();
  });

  it('rolls back unconfirmed writes and lets the reader retry once', async () => {
    vi.mocked(api.savePick).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
    render(<ReadPhase game={{id:'g', phase:'read'} as RsGame} round={{id:'r',phase:'read'} as RsRound}
      readCards={cards.map(c => ({answer_id:c.id,body:c.body}))} authorPool={['me','j','x']}
      myGuesses={[]} myAnswer={null} participants={authors.map(a => ({
        user_id:a.id, profiles:{display_name:a.name},
      })) as RsParticipant[]} progress={{submitted:0,total:4}} userId="me" onSaved={vi.fn()} />);
    press(/^Jo$/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Save not confirmed');
    expect(screen.getByText('0/2')).toBeInTheDocument();
    press(/Retry/);
    await waitFor(() => expect(screen.getByRole('button', {name:/Next unmatched/})).toBeEnabled());
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(api.savePick).toHaveBeenCalledTimes(2);
  });
});
