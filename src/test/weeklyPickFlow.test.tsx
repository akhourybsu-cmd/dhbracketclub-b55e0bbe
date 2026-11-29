import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GamePickCard } from '@/components/pickem/GamePickCard';
import { TiebreakerInput } from '@/components/pickem/TiebreakerInput';
import { isGameLocked, weekLockAt, type NflGame, type NflPick, type NflTeam } from '@/hooks/usePickem';

afterEach(cleanup);

function team(id: string, name: string): NflTeam {
  return { id, abbr: id.toUpperCase(), name, city: name, conference: 'AFC', division: 'North', primary_color: null, logo_url: null };
}
const game: NflGame = {
  id: 'game', week_id: 'week', season_id: 'season', status: 'scheduled', kickoff_at: '2099-02-07T23:00:00Z',
  away_team_id: 'sf', home_team_id: 'la', away_team: team('sf', 'Niners'), home_team: team('la', 'Rams'),
  away_score: null, home_score: null, winner_team_id: null,
};
function pick(teamId: string): NflPick {
  return { id: 'pick', game_id: game.id, week_id: game.week_id, season_id: game.season_id, user_id: 'member', picked_team_id: teamId, is_correct: null, points_awarded: 0 };
}
function Board({ write }: { write: (teamId: string, removing: boolean) => Promise<void> }) {
  const [saved, setSaved] = useState<NflPick | undefined>(pick('sf'));
  return <GamePickCard game={game} pick={saved} onPick={async (teamId, removing) => {
    await write(teamId, removing);
    setSaved(removing ? undefined : pick(teamId));
  }} />;
}

describe('Weekly Pick’em feedback', () => {
  it('keeps the saved side until confirmation, rejects repeated input in flight and supports deliberate removal', async () => {
    let finish: () => void;
    const write = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; })).mockResolvedValue(undefined);
    render(<Board write={write} />);
    const away = screen.getByRole('button', { name: /pick niners/i });
    const home = screen.getByRole('button', { name: /pick rams/i });
    fireEvent.click(home);
    expect(screen.getByRole('status')).toHaveTextContent('Saving LA');
    expect(away).toBeDisabled();
    expect(away).toHaveAttribute('aria-pressed', 'true');
    expect(home).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(home);
    expect(write).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(home).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Your pick · LA');
    fireEvent.click(home);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Pick removed'));
    expect(write).toHaveBeenLastCalledWith('la', true);
  });

  it('retains the prior selection on failure and retries the intended replacement', async () => {
    const write = vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue(undefined);
    render(<Board write={write} />);
    fireEvent.click(screen.getByRole('button', { name: /pick rams/i }));
    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(screen.getByRole('button', { name: /pick niners/i })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Your pick · LA'));
    expect(write.mock.calls).toEqual([['la', false], ['la', false]]);
  });

  it('reconciles a lost response when a refresh confirms the intended pick', async () => {
    const write = vi.fn().mockRejectedValue(new Error('response lost'));
    const board = render(<GamePickCard game={game} pick={pick('sf')} onPick={write} />);
    fireEvent.click(screen.getByRole('button', { name: /pick rams/i }));
    await screen.findByRole('button', { name: 'Retry' });
    board.rerender(<GamePickCard game={game} pick={pick('la')} onPick={write} />);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Your pick · LA');
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('keeps settled results quiet on mount and blocks changes past the true deadline', () => {
    const write = vi.fn();
    const { container } = render(<GamePickCard game={{ ...game, status: 'live' }} pick={pick('la')} onPick={write} />);
    const chosen = screen.getByRole('button', { name: /pick rams/i });
    expect(chosen).toBeDisabled();
    expect(chosen).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('.is-confirmed')).toBeNull();
    fireEvent.click(chosen);
    expect(write).not.toHaveBeenCalled();
  });

  it('uses the commissioner’s later deadline for a reopened matchup', () => {
    const extended: NflGame = { ...game, kickoff_at: '2026-12-12T21:00:00Z', pickem_unlock_until: '2026-12-11T21:00:00Z' };
    const before = Date.parse('2026-12-11T20:00:00Z');
    expect(isGameLocked(extended, undefined, undefined, before)).toBe(false);
    expect(weekLockAt([extended], undefined, before)?.toISOString()).toBe('2026-12-11T21:00:00.000Z');
    expect(isGameLocked(extended, undefined, undefined, Date.parse(extended.pickem_unlock_until!))).toBe(true);
  });

  it('sends only the completed tiebreaker value and keeps a failed draft available for retry', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValue(undefined);
    const view = render(<TiebreakerInput game={game} predicted={42} onChange={save} />);
    const input = screen.getByRole('spinbutton', { name: 'Predict total combined points' });
    fireEvent.change(input, { target: { value: '4' } });
    fireEvent.change(input, { target: { value: '49' } });
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    view.rerender(<TiebreakerInput game={game} predicted={49} onChange={save} locked />);
    expect(input).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Saved · 49');
    expect(save.mock.calls).toEqual([[49], [49]]);
  });
});
