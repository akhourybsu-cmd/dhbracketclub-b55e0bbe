import { useDeepClaimAssay } from '@/hooks/useDeepClaimAssay';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeepClaimProspecting, RankPromotion } from '@/components/deepClaim/DeepClaimProspecting';
import { claimTargets, siteCrew } from '@/components/deepClaim/display';
import { assayKey, companyRank, EMPTY_ASSAY, readAssay, storeAssay } from '@/lib/deepClaim/prospecting';
import type { DeepClaimExpedition } from '@/lib/deepClaim/types';
import { phaseFourSnapshot } from './fixtures/deepClaimPhase4';

const scope = { userId: 'alex', clubId: 'club-1', companyId: 'ridge' };
const key = assayKey(scope);
const play = vi.fn();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const cash = vi.fn();
function Game({ rank = companyRank(phaseFourSnapshot()) }) {
  const assay = useDeepClaimAssay(scope, rank.level);
  return <DeepClaimProspecting assay={assay} rank={rank} view="bench" play={play} reducedMotion
    onAward={cash} onClose={vi.fn()} onView={vi.fn()} onGoals={vi.fn()} />;
}

afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

describe('Assay Bench', () => {
  it('keeps the prize on screen after equipping it, then resumes unfinished work after reload', () => {
    const view = render(<Game />);
    const rotate = () => fireEvent.click(document.querySelector('[data-hint=true]')!);
    rotate();
    expect(screen.getByText('Jade lamp unlocked')).toBeInTheDocument();
    fireEvent.click(button('Equip lamp'));
    expect(button(/Equipped/)).toBeDisabled();
    expect(readAssay(key)).toMatchObject({ solved: 1, lamp: 'Jade', tiles: null });
    fireEvent.click(button('Next seam'));
    fireEvent.click(button('Hint')); rotate();
    const part = readAssay(key);
    expect(part).toMatchObject({ solved: 1, turns: 1 });
    expect(part.tiles).toHaveLength(9);
    view.unmount();
    render(<Game />);
    expect(screen.getByText('1 turn')).toBeInTheDocument();
    fireEvent.click(button('Hint')); rotate();
    expect(readAssay(key).solved).toBe(2);
    expect(play.mock.calls.filter(([cue]) => cue === 'complete')).toHaveLength(2);
    expect(cash).not.toHaveBeenCalled();
  });

  it('cannot rotate the source and allows undo and reset before finishing', () => {
    render(<Game />);
    expect(button(/Row 1, column 1/)).toBeDisabled();
    fireEvent.click(button(/Row 1, column 2/));
    expect(readAssay(key).turns).toBe(1);
    fireEvent.click(button('Undo'));
    expect(readAssay(key).turns).toBe(0);
    fireEvent.click(button(/Row 1, column 2/));
    fireEvent.click(button('Reset'));
    expect(readAssay(key)).toEqual(EMPTY_ASSAY);
  });

  it('protects member, club, company and later-board boundaries across tabs and damaged storage', () => {
    const progress = { ...EMPTY_ASSAY, solved: 4, lamp: 'Jade' };
    storeAssay(key, progress);
    expect(storeAssay(key, EMPTY_ASSAY)).toEqual(progress);
    for (const property of Object.keys(scope)) {
      const other = assayKey({ ...scope, [property]: 'other' });
      localStorage.setItem(other, localStorage.getItem(key)!);
      expect(readAssay(other)).toEqual(EMPTY_ASSAY);
    }
    localStorage.setItem(key, JSON.stringify({ ...progress, key, tiles: [1] }));
    expect(readAssay(key)).toEqual(progress);
    localStorage.setItem(key, '{broken');
    expect(readAssay(key)).toEqual(EMPTY_ASSAY);
  });
});

describe('Company rank', () => {
  it('reflects lifetime work, ignores balances and local solves, and lists only unclaimed rewards', () => {
    const snapshot = phaseFourSnapshot();
    const base = companyRank(snapshot);
    snapshot.company!.cash = 80000;
    snapshot.world!.max_depth = 999;
    storeAssay(key, { ...EMPTY_ASSAY, solved: 90 });
    expect(companyRank(snapshot)).toEqual(base);
    snapshot.business!.stats.completed_mining_expeditions = 1;
    snapshot.business!.stats.max_completed_mining_depth = 1;
    const first = snapshot.business!.milestones.find(item => item.key === 'first_shift')!;
    first.progress = 1;
    const earned = companyRank(snapshot);
    expect(earned).toMatchObject({ xp: 12, level: 2, next: 35 });
    expect(earned.awards[0]).toMatchObject({ ready: true, key: first.key, reward: 10 });
    first.claimed_at = snapshot.server_now;
    expect(companyRank(snapshot).awards.some(item => item.key === first.key)).toBe(false);
    expect(companyRank(snapshot).xp).toBe(earned.xp);
    snapshot.business!.stats.completed_mining_expeditions = 500;
    const advanced = companyRank(snapshot);
    expect(advanced.next).toBeGreaterThan(advanced.xp);
    expect(advanced.level).toBeGreaterThan(11);
  });

  it('quietly baselines existing progress, then shows a rank up once, after a modal clears', () => {
    const data = phaseFourSnapshot();
    const flag = (visible: boolean) => <RankPromotion rank={companyRank(data)} scope={scope} visible={visible} play={play} />;
    const view = render(flag(true));
    expect(screen.queryByRole('status')).toBeNull();
    data.business!.stats.completed_mining_expeditions = 1;
    view.rerender(flag(false));
    expect(play).not.toHaveBeenCalled();
    view.rerender(flag(true));
    expect(screen.getByRole('status')).toHaveTextContent('Glacier lamp unlocked');
    view.unmount();
    render(flag(true));
    expect(screen.queryByRole('status')).toBeNull();
    expect(play).toHaveBeenCalledOnce();
  });
});

it('excludes both induction sites, restores released deposits, and skips occupied infrastructure sites', () => {
  const snapshot = phaseFourSnapshot();
  snapshot.world!.tiles = [
    { x: 48, y: 1, terrain: 'excavated', material: null, remaining: 0, initial_amount: 0 },
    ...[47, 49].map(x => ({ x, y: 1, terrain: 'stone' as const, material: 'coal' as const, remaining: 2, initial_amount: 2 })),
  ];
  const job = { id: 'shift', status: 'active', target: { x: 47, y: 1 }, tutorial: true } as DeepClaimExpedition;
  snapshot.expeditions = [job];
  expect(claimTargets(snapshot, 'extract')).toEqual([]);
  expect(siteCrew(snapshot, { x: 49, y: 1 })).toBe(job);
  job.status = 'collected';
  expect(claimTargets(snapshot, 'extract')).toHaveLength(2);
  snapshot.expeditions = [{ ...job, status: 'active', tutorial: false, target: { x: 48, y: 1 } }];
  expect(claimTargets(snapshot, 'survey')).toEqual([]);
  expect(claimTargets(snapshot, 'infrastructure')).toEqual([]);
});
