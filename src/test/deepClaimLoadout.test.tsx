import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeepClaimDispatch } from '@/components/deepClaim/DeepClaimDispatch';
import { compareLoadouts, type LoadoutRequest } from '@/lib/deepClaim/loadout';
import type { DeepClaimPreview, DeepClaimSnapshot } from '@/lib/deepClaim/types';
import { phaseThreeSnapshot } from './fixtures/deepClaimPhase3';

const target = { x: 47, y: 1 };
function mine(remaining = 4) {
  const data = phaseThreeSnapshot();
  data.world!.tiles.push(
    { ...target, material: 'coal', remaining, initial_amount: Math.max(remaining, 10), terrain: 'stone' },
    { x: 49, y: 1, material: 'stone', remaining: 12, initial_amount: 12, terrain: 'stone' },
  );
  data.workers[0].wage = 3;
  data.workers[1].stats.geology = 100;
  data.workers[2].stats.engineering = 100;
  return data;
}
function request(snapshot: DeepClaimSnapshot, changes: Partial<LoadoutRequest> = {}) {
  return compareLoadouts({ snapshot, mode: 'extract', minutes: 20, target, tutorial: false, project: 'supports', ...changes });
}
function quote(minutes = 20): DeepClaimPreview {
  return {
    allowed: true, company_revision: 3, server_now: '2026-11-01T12:00:00Z', wages: 2,
    energy_per_worker: 1, duration_seconds: minutes * 60, estimated_yield: { min: 3, max: 4 },
    cargo_capacity: 50, expected_resources: ['coal'], risk_level: 'low', accessible_depth: 49,
    projected_completion_at: '2026-11-01T12:20:00Z', route: [target], reasons: [],
    stages: [{ key: 'travel', duration_seconds: 20 }, { key: 'work', duration_seconds: 1080 }],
  };
}

afterEach(cleanup);

describe('Dispatch worker combinations', () => {
  it('prefers a single rested worker when they can finish the deposit, counting wages and energy once', () => {
    const data = mine();
    const copy = structuredClone(data);
    const plan = request(data);
    expect(plan?.best).toMatchObject({ grade: 4, wage: 2, energy: 1 });
    expect(plan?.current?.(data.workers.map(worker => worker.id).reverse())).toMatchObject({ grade: 4, wage: 7, energy: 3 });
    expect(data).toEqual(copy);
  });
  it('finds replacements across crew pages and never offers unavailable workers or spends past wages', () => {
    const data = mine(300);
    data.workers = Array.from({ length: 12 }, (_, index) => ({
      ...data.workers[0], id: String(index), assigned_job_id: index < 5 ? 'busy' : null,
      energy: index < 10 ? 1 : 6, wage: index === 10 ? 1 : 4,
    }));
    data.company!.cash = 6;
    expect(request(data, { minutes: 180 })?.best).toMatchObject({ ids: ['10'], energy: 3, wage: 3 });
    data.company!.cash = 2;
    expect(request(data, { minutes: 180 })?.best).toBeUndefined();
  });
  it('uses geology for surveying, engineering for construction, and spends no energy on incompatible sites', () => {
    const data = mine();
    data.resources = { stone: 100, clay: 100 };
    const site = { x: 48, y: 1 };
    expect(request(data, { target: site, mode: 'survey' })?.best?.ids).toEqual(['worker-b']);
    expect(request(data, { target: site, mode: 'infrastructure' })?.best?.ids).toEqual(['worker-c']);
    expect(request(data, { target: site })).toBeNull();
    expect(request(data, { target: { x: 46, y: 1 }, mode: 'explore' })).toBeNull();
  });
  it('checks route and shift length before recommending a distant crew', () => {
    const data = mine();
    data.world!.max_depth = 299;
    for (let y = 2; y <= 200; y++) data.world!.tiles.push({ ...data.world!.tiles[0], y });
    const site = { x: 48, y: 200 };
    expect(request(data, { mode: 'survey', target: site })?.reason).toMatch(/longer shift/);
    expect(request(data, { mode: 'survey', target: site, minutes: 180 })?.best).toBeDefined();
  });
});

describe('Editable dispatch suggestions', () => {
  it('changes an ordinary next shift only on demand and dispatches exactly the quoted plan', async () => {
    const data = mine();
    const preview = vi.fn().mockResolvedValue(quote()), dispatch = vi.fn().mockResolvedValue(data);
    render(<DeepClaimDispatch snapshot={data} initialMode="extract" initialTarget={target}
      initialPlan={{ ordinary: true, workerIds: data.workers.map(worker => worker.id), durationMinutes: 180 }}
      busy={false} readOnly={false} preview={preview} dispatch={dispatch} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: /^Deep/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Jump to crew plan' }));
    expect(screen.getByRole('region', { name: 'Crew plan' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Use Quick' }));
    expect(screen.getByRole('button', { name: /^Quick/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('2 cr wages')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change crew' }));
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(1);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Send Worker a' }));
    expect(preview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Review dispatch' }));
    expect(await screen.findByRole('group', { name: 'Shift timeline' })).toHaveTextContent('Mine18m');
    expect(screen.getByRole('group', { name: 'Confirmed shift cost' })).toHaveTextContent('2 cr now1 energy each');
    expect(dispatch).not.toHaveBeenCalled();
    expect(preview).toHaveBeenCalledWith(expect.objectContaining({ worker_ids: ['worker-a', 'worker-b'], tutorial: false, duration_minutes: 20 }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Dispatch crew' })); });
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(preview.mock.calls[0][0], 3);
  });
  it('blocks the second starter seam while induction occupies it and keeps other sites usable', () => {
    const data = mine(10);
    data.expeditions = [{ id: 'induction', target, status: 'active', tutorial: true }] as DeepClaimSnapshot['expeditions'];
    data.world!.tiles.push({ ...data.world!.tiles[1], y: 2 });
    data.world!.tiles.push({ ...data.world!.tiles[0], y: 2 });
    render(<DeepClaimDispatch snapshot={data} initialMode="extract" initialTarget={{ x: 49, y: 1 }}
      busy={false} readOnly={false} preview={vi.fn()} dispatch={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Review dispatch' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose another worksite');
    const sites = within(screen.getByRole('group', { name: 'Expedition worksite' }));
    fireEvent.click(sites.getByRole('button', { pressed: false }));
    expect(screen.getByRole('button', { name: 'Review dispatch' })).toBeEnabled();
  });
  it('never authorizes a normal dispatch from a delayed induction preview', async () => {
    const data = mine(10);
    let resolve!: (result: DeepClaimPreview) => void;
    const preview = () => new Promise<DeepClaimPreview>(done => { resolve = done; });
    const ui = (snapshot: DeepClaimSnapshot) => <DeepClaimDispatch snapshot={snapshot} initialMode="extract" initialTarget={target}
      busy={false} readOnly={false} preview={preview} dispatch={vi.fn()} onClose={vi.fn()} />;
    const view = render(ui(data));
    fireEvent.click(screen.getByRole('button', { name: 'Review dispatch' }));
    view.rerender(ui({ ...data, revision: 4, company: { ...data.company!, tutorial_used: true } }));
    await act(async () => resolve({ ...quote(), duration_seconds: 30, company_revision: 4 }));
    expect(screen.queryByRole('button', { name: 'Dispatch crew' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review dispatch' })).toBeEnabled();
  });
});
