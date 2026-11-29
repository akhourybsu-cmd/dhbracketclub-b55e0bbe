import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChainParkClubhouse, ChainParkScorecard } from '@/components/pocket/chain-rattle/ChainParkClubhouse';
import { CHAIN_PARK_COURSES, getChainParkCourse } from '@/lib/arcade/chainParkCourses';
import { pickUpParkHole, startParkRound, throwParkShot } from '@/lib/arcade/chainParkRound';
import { STARTER_DISC } from '@/lib/arcade/chainDiscs';
import { isChainShot } from '../../supabase/functions/_shared/arcade/chainRattle';
import routes from './fixtures/chainParkRetunedProofs.json';

const owner = { clubId: 'clubhouse-club', userId: 'clubhouse-member' };
const choose = (name: string) => screen.getByRole('button', { name: `Choose ${name}` });
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Park clubhouse', () => {
  it('shows the named courses and authored par, previews without starting, and lets Pocket A launch the focused card', () => {
    const play = vi.fn(),
      card = vi.fn(),
      back = vi.fn();
    const { container } = render(
      <ChainParkClubhouse owner={owner} onPlay={play} onScorecard={card} onBack={back} />,
    );
    for (const course of CHAIN_PARK_COURSES) {
      const button = choose(course.name);
      expect(button).toHaveTextContent(`${course.holes.length} holes`);
      expect(button).toHaveTextContent(`Par ${course.holes.reduce((total, hole) => total + hole.par, 0)}`);
    }
    expect(container.querySelectorAll('[data-park-badge]')).toHaveLength(2);
    fireEvent.click(choose('Kestrel Ridge'), { detail: 1 });
    expect(choose('Kestrel Ridge')).toHaveAttribute('aria-pressed', 'true');
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'View scorecard' }));
    expect(card).toHaveBeenCalledWith('ridge-eighteen', null);
    fireEvent.click(choose('Kestrel Ridge'), { detail: 0 });
    expect(play).toHaveBeenCalledWith('ridge-eighteen');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(back).toHaveBeenCalledOnce();
  });

  it('distinguishes an unfinished round from the last completed card and personal best', () => {
    let last = startParkRound(owner, 'park-nine', STARTER_DISC);
    for (let index = 0; index < 9; index++) last = pickUpParkHole(owner, last);
    const active = startParkRound(owner, 'park-nine', STARTER_DISC);
    const card = vi.fn(),
      play = vi.fn();
    render(<ChainParkClubhouse owner={owner} onPlay={play} onScorecard={card} onBack={() => {}} />);
    expect(screen.getByText('Round in progress')).toBeVisible();
    expect(screen.getAllByText(`${last.totalStrokes} (+${last.toPar})`)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'View scorecard' }));
    expect(card.mock.lastCall?.[1].id).toBe(active.id);
    fireEvent.click(screen.getByRole('button', { name: 'Last scorecard' }));
    expect(card.mock.lastCall?.[1].id).toBe(last.id);
    fireEvent.click(screen.getByRole('button', { name: 'Resume Alderbrook Park' }));
    expect(play).toHaveBeenCalledWith('park-nine');
  });
});

describe('Park scorecard', () => {
  it('keeps future scores blank, flips the printed nines, and returns to the caller', () => {
    const back = vi.fn();
    render(<ChainParkScorecard courseId="ridge-eighteen" round={null} onBack={back} />);
    expect(screen.getByText('Course preview')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /^Hole .*no score/ })).toHaveLength(9);
    fireEvent.click(screen.getByRole('button', { name: 'Back nine' }));
    expect(screen.getByRole('button', { name: /^Hole 18,.*no score/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Hole 9,/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back' })).toHaveAttribute('data-chain-default-choice');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(back).toHaveBeenCalledOnce();
  });

  it('scores completed holes from real throws and leaves the live hole out of relative par', () => {
    let round = startParkRound(owner, 'park-nine', STARTER_DISC);
    for (const shot of routes['park-nine'][0]) {
      if (!isChainShot(shot)) throw new Error('Invalid fixture command');
      round = throwParkShot(owner, round, shot).round;
    }
    round = throwParkShot(owner, round, [0, 1, 1]).round;
    const par = getChainParkCourse('park-nine').holes[0].par;
    const scored = round.scores[0];
    expect(scored.strokes).toBeLessThan(par);
    render(<ChainParkScorecard courseId="park-nine" round={round} onBack={() => {}} />);
    expect(screen.getByRole('button', { name: /^Hole 1,.*under par/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /^Hole 2,.*1 stroke, in play/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText(`${par - scored.strokes} under par through 1`)).toBeVisible();
    expect(screen.getByText(`${round.totalStrokes} strokes`)).toBeVisible();
  });

  it('shows completed over-par, pick-up details and a clubhouse return with a fresh round action', () => {
    let round = startParkRound(owner, 'ridge-eighteen', STARTER_DISC);
    for (let index = 0; index < 18; index++) round = pickUpParkHole(owner, round);
    const back = vi.fn(),
      play = vi.fn();
    const view = render(
      <ChainParkScorecard
        courseId="ridge-eighteen"
        round={round}
        onBack={back}
        backLabel="Clubhouse"
        onPlay={play}
      />,
    );
    expect(screen.getByText('Round complete')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back nine' }));
    const scores = within(screen.getByRole('group', { name: 'Back nine hole scores' }));
    fireEvent.click(scores.getByRole('button', { name: /^Hole 18,.*4 over par/ }));
    expect(screen.getByText('Picked up')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Play Kestrel Ridge' }));
    expect(play).toHaveBeenCalledWith('ridge-eighteen');
    fireEvent.click(screen.getByRole('button', { name: 'Clubhouse' }));
    expect(back).toHaveBeenCalledOnce();
    view.rerender(
      <ChainParkScorecard
        courseId="ridge-eighteen"
        round={round}
        onBack={back}
        onPlay={play}
        resumeAvailable
      />,
    );
    expect(screen.getByText('Round complete')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Resume Kestrel Ridge' })).toHaveTextContent('Resume round');
  });
});
