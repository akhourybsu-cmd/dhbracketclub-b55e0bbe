import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeepClaimIndustry } from '@/components/deepClaim/DeepClaimIndustry';
import { ShiftSplit } from '@/components/deepClaim/ShiftSplit';
import { ShiftTeams } from '@/components/deepClaim/ShiftTeams';
import { ShiftYard } from '@/components/deepClaim/ShiftYard';
import { STARTER_WORKERS } from '@/lib/deepClaim/catalog';
import type { BatchRow, ShiftManagement, ShiftProps, ShiftReview } from '@/lib/deepClaim/night';
import { hireSummary, readSplitDraft, saveSplitDraft, splitChoices, splitCosts, splitDraftKey, splitIssues, splitSites } from '@/lib/deepClaim/split';
import { yardPlan } from '@/lib/deepClaim/yard';
import { phaseSevenSnapshot } from './fixtures/deepClaimPhase7';

const first: BatchRow = { x: 50, y: 1, minutes: 20, worker_ids: ['worker-a'] };
const second: BatchRow = { x: 47, y: 2, minutes: 20, worker_ids: ['worker-b'] };

function setup() {
  const snapshot = phaseSevenSnapshot();
  snapshot.company = { ...snapshot.company!, crew_slots: 2, worker_capacity: 6, cash: 300, tutorial_used: true };
  snapshot.buildings.forEach(site => { site.level = site.key === 'mine_office' ? 2 : 1; });
  snapshot.workers = snapshot.workers.map((person, i) => {
    const starter = STARTER_WORKERS[i];
    return { ...person, ...starter, wage: starter.base_wage, traits: [...starter.traits], stats: { ...starter.stats } };
  });
  snapshot.candidates = snapshot.workers.slice(0, 2).map((person, i) => ({
    ...person, name: ['Julio Gray', 'Bea Porter'][i], id: 'hire-' + i, wage: 2 + i,
    hire_cost: 80 + i * 15, operating_day: snapshot.company!.energy_day, hired: false,
  }));
  const tile = snapshot.world!.tiles[0];
  snapshot.world!.tiles.push({ ...tile, x: 49 }, { ...tile, y: 2 }, { ...tile, y: 3 },
    { x: 50, y: 1, material: 'copper_ore', initial_amount: 18, remaining: 18, terrain: 'stone' },
    { x: 47, y: 2, material: 'tin_ore', initial_amount: 12, remaining: 12, terrain: 'stone' },
    { x: 47, y: 3, material: 'quartz', initial_amount: 16, remaining: 16, terrain: 'stone' });
  snapshot.resources = { copper_ore: 10, tin_ore: 10, coal: 4, quartz: 6 };
  const management: ShiftManagement = {
    management_version: 1, revision: snapshot.revision, teams: [], unlocked: true, specialist: null, next_specialist: null, office4: false,
    purchases: true, automation: true, art: false, manager_level: 0, qualifying_orders: 0, manager_requirements: [], order: null, events: [], cursor: 0, grants: [],
  };
  const preview = vi.fn(async (_op: string, payload: Record<string, unknown>): Promise<ShiftReview> => ({
    allowed: true, reasons: [], review_hash: 'server-seal', revision: snapshot.revision, cost: 5, space: 30, free: 96,
    rows: (payload.rows as BatchRow[]).map(row => ({ ...row, allowed: true, reason: null, wages: 2, fee: 0,
      risk_bps: 150, duration_seconds: 1200, energy: 1, estimated_yield: { min: 12, max: 18 }, space: 18, travel_seconds: 30 })),
  }));
  const command = vi.fn().mockResolvedValue(snapshot);
  return { snapshot, management, preview, command, open: vi.fn(), onClose: vi.fn(), onDispatch: vi.fn(),
    onFollow: vi.fn(), busy: false, disabled: false } satisfies ShiftProps;
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const nameCrew = (value: string) => fireEvent.change(screen.getByLabelText('Crew name'), { target: { value } });
afterEach(() => { cleanup(); sessionStorage.clear(); });

describe('Shift crew planning', () => {
  it('recommends the opening copper and tin split and keeps Tessa at camp', () => {
    const { snapshot } = setup();
    const sites = splitSites(snapshot);
    const choice = splitChoices(snapshot, sites)[0];
    expect(choice.rows).toEqual([first, second]);
    expect(splitCosts(snapshot, choice.rows)).toMatchObject({ wages: 5, energy: 2, reserve: [{ name: 'Tessa Pike' }] });
    expect(splitChoices(snapshot, sites, null, { target: second, workerIds: ['worker-c'], durationMinutes: 60 })[0].rows[0])
      .toEqual({ ...second, worker_ids: ['worker-c'], minutes: 60 });
    snapshot.workers[0].energy = 0;
    expect(splitChoices(snapshot, sites).flatMap(plan => plan.rows.flatMap(row => row.worker_ids))).not.toContain('worker-a');
  });
  it('flags stale teams, duplicate routes, spent energy, wages and office space before a review', () => {
    const { snapshot } = setup();
    snapshot.company!.crew_slots = 1;
    snapshot.company!.cash = 3;
    snapshot.workers[0].energy = 1;
    const reasons = splitIssues(snapshot, [first, { ...first, team_id: 'retired', minutes: 60 }], splitSites(snapshot), []);
    expect(reasons[0]).toEqual([]);
    expect(reasons[1].join(' ')).toMatch(/Office.*roster changed.*Another crew.*another row.*Short 6 cr/);
    expect(splitIssues(snapshot, [{ ...first, minutes: 60 }], splitSites(snapshot), [])[0][0]).toContain('needs 2 energy');
  });
  it('persists editable rows per company and discards extraneous or invalid draft data', () => {
    const { snapshot } = setup();
    const key = splitDraftKey(snapshot);
    sessionStorage.setItem(key, JSON.stringify([{ ...first, review_hash: 'forged' }, second]));
    expect(readSplitDraft(key)).toEqual([first, second]);
    snapshot.company!.club_id = 'other-club';
    expect(readSplitDraft(splitDraftKey(snapshot))).toBeNull();
    sessionStorage.setItem(key, JSON.stringify([first, { ...second, minutes: -1 }]));
    expect(readSplitDraft(key)).toBeNull();
    saveSplitDraft(key, null);
    expect(sessionStorage.getItem(key)).toBeNull();
  });
  it('only sends reviewed rows after explicit approval and clears the draft after success', async () => {
    const props = setup();
    render(<ShiftSplit {...props}/>);
    click('Edit crew 1');
    expect(button(/Ivo Vale/)).toBeDisabled();
    click('Done');
    click('Review split');
    const send = await screen.findByRole('button', { name: 'Send 2 crews' });
    expect(props.preview).toHaveBeenCalledWith('dispatch_batch', { rows: [first, second] });
    expect(props.command).not.toHaveBeenCalled();
    expect(screen.getAllByText(/12–18 units/)).toHaveLength(2);
    fireEvent.click(send);
    fireEvent.click(send);
    await waitFor(() => expect(props.onClose).toHaveBeenCalledOnce());
    expect(props.command).toHaveBeenCalledOnce();
    expect(props.command).toHaveBeenCalledWith('dispatch_batch', { rows: [first, second], review_hash: 'server-seal' });
    expect(readSplitDraft(splitDraftKey(props.snapshot))).toBeNull();
  });
  it('allows two crews to exchange their only two worksites without losing people or spending anything', () => {
    const props = setup();
    props.snapshot.world!.tiles.pop();
    render(<ShiftSplit {...props}/>);
    click('Edit crew 1'); click(/Swap sites with crew 2/); click('Done');
    expect(readSplitDraft(splitDraftKey(props.snapshot))).toEqual([
      { ...second, worker_ids: first.worker_ids }, { ...first, worker_ids: second.worker_ids },
    ]);
    expect(button('Review split')).toBeEnabled();
    expect(props.command).not.toHaveBeenCalled();
  });
  it('does not present another draft’s estimate as the inspected rows', async () => {
    const props = setup();
    props.preview.mockResolvedValueOnce(await props.preview('dispatch_batch', { rows: [second, first] }));
    render(<ShiftSplit {...props}/>);
    click('Review split');
    expect(await screen.findByRole('alert')).toHaveTextContent('different crew or worksite');
    expect(screen.queryByRole('button', { name: 'Send 2 crews' })).toBeNull();
    expect(props.command).not.toHaveBeenCalled();
  });
  it('only offers to remove failed rows and never sends an unreviewed subset', async () => {
    const props = setup();
    props.snapshot.company!.crew_slots = 3;
    const third: BatchRow = { x: 47, y: 3, minutes: 20, worker_ids: ['worker-c'] };
    const quote = await props.preview('dispatch_batch', { rows: [first, second, third] });
    quote.allowed = false;
    quote.rows[2].allowed = false;
    quote.rows[2].reason = 'Route blocked';
    quote.reasons = ['Crew 3 · Route blocked'];
    props.preview.mockResolvedValueOnce(quote);
    saveSplitDraft(splitDraftKey(props.snapshot), [first, second, third]);
    render(<ShiftSplit {...props}/>);
    click('Review split');
    fireEvent.click(await screen.findByRole('button', { name: 'Remove blocked rows and review again' }));
    expect(readSplitDraft(splitDraftKey(props.snapshot))).toEqual([first, second]);
    expect(button('Review split')).toBeEnabled();
    expect(props.command).not.toHaveBeenCalled();
  });
  it('refuses an old quote when another device changes the camp', async () => {
    const props = setup();
    const view = render(<ShiftSplit {...props}/>);
    click('Review split');
    await screen.findByRole('button', { name: 'Send 2 crews' });
    view.rerender(<ShiftSplit {...props} snapshot={{ ...props.snapshot, revision: 8 }} management={{ ...props.management, revision: 8 }}/>);
    expect(screen.queryByRole('button', { name: 'Send 2 crews' })).toBeNull();
    expect(button('Review again')).toBeEnabled();
    expect(props.command).not.toHaveBeenCalled();
  });
});

describe('Brass tags and the hiring office', () => {
  it('requires a valid name and a real worker and saves only a crew tag', async () => {
    const props = setup();
    render(<ShiftTeams {...props}/>);
    click('New crew'); click(/Mara Flint/); click('cart badge');
    nameCrew('-');
    expect(button('Save crew')).toBeDisabled();
    nameCrew('  Copper Run  ');
    click('Save crew');
    await screen.findByText('Copper Run saved');
    expect(props.command).toHaveBeenCalledWith('save_team', { name: 'Copper Run', badge: 'cart', mode: null, worker_ids: ['worker-a'] });
    expect(props.onDispatch).not.toHaveBeenCalled();
  });
  it('links current workers, the plan and a versioned deletion without firing anyone', async () => {
    const props = setup();
    const onWorker = vi.fn();
    props.management.teams = [{ id: 'brass', version: 3, badge: 'cart', name: 'Mine', mode: 'explore', worker_ids: ['worker-a'] }];
    render(<ShiftTeams {...props} onWorker={onWorker}/>);
    click(/Mara Flint/); click('Plan shift for Mine'); click('Edit Mine'); click('Remove crew');
    expect(onWorker).toHaveBeenCalledWith('worker-a');
    expect(props.onDispatch).toHaveBeenCalledWith(['worker-a'], 'explore');
    expect(props.command).not.toHaveBeenCalled();
    click('Remove crew');
    await screen.findByText('Mine removed');
    expect(props.command).toHaveBeenCalledWith('delete_team', { id: 'brass', version: 3 });
  });
  it('credits an earned patch to its original participants after the roster changes', () => {
    const props = setup();
    props.management.teams = [{ id: 'brass', version: 3, badge: 'cart', name: 'Mine', mode: 'explore', worker_ids: ['worker-a'] }];
    props.management.stories = { journal: null, overlap_at: null, landing: null, patches: [
      { id: 'past', team_id: 'brass', worker_ids: ['worker-b'], kind: 'cleared', at: props.snapshot.server_now, x: 47, y: 2 },
    ] };
    render(<ShiftTeams {...props}/>);
    fireEvent.click(screen.getByText('Drift opener'));
    expect(screen.getByText('Ivo Vale')).toBeVisible();
    expect(button(/Mara Flint/)).toBeVisible();
  });
  it('explains bed shortages and previews a real seam before an atomic hire', async () => {
    const props = setup();
    props.snapshot.company!.worker_capacity = 4;
    const view = render(<ShiftTeams {...props}/>);
    click('Hire a crew'); click(/Julio Gray/); click(/Bea Porter/); nameCrew('Tin North');
    expect(hireSummary(props.snapshot, props.snapshot.candidates!)).toMatchObject({ shortage: 1, fees: 175, wage: 5 });
    expect(button('Review hire')).toBeDisabled();
    expect(screen.getAllByText('Need 1 more bed').length).toBeGreaterThan(0);
    click('Compare at a seam');
    expect(screen.getByText(/On staff/)).toBeInTheDocument();
    view.rerender(<ShiftTeams {...props} snapshot={{ ...props.snapshot, company: { ...props.snapshot.company!, worker_capacity: 5 } }}/>);
    click('Review hire');
    expect(props.command).not.toHaveBeenCalled();
    click('Hire · 175 cr');
    await screen.findByText(/175 cr paid/);
    expect(props.command).toHaveBeenCalledWith('hire_team', { name: 'Tin North', badge: 'pick', mode: null, candidate_ids: ['hire-0', 'hire-1'] });
  });
  it('keeps a visiting specialist available alone and invalidates expired offers', () => {
    const props = setup();
    props.management.specialist = { ...props.snapshot.candidates![0], name: 'Ara Low', id: 'visit' };
    const view = render(<ShiftTeams {...props}/>);
    click('Hire a crew'); click(/Ara Low/); click('Review hire');
    expect(button('Hire · 80 cr')).toBeEnabled();
    view.rerender(<ShiftTeams {...props} management={{ ...props.management, specialist: null }}/>);
    expect(button('Hire · 80 cr')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('offers changed');
  });
});

describe('Yard production planning', () => {
  it('shares resources across orders and serializes each station independently', () => {
    const { snapshot } = setup();
    const plan = yardPlan(snapshot, 'volume');
    expect(plan).toMatchObject({ count: 3, cost: 24, slots: 3 });
    expect(plan.orders.map(order => order.due - Date.parse(snapshot.server_now))).toEqual([180000, 420000, 180000]);
    expect(plan.due).toBe(Date.parse(snapshot.server_now) + 420000);
    snapshot.resources.coal = 2;
    expect(yardPlan(snapshot, 'volume')).toMatchObject({ count: 2, cost: 14 });
    snapshot.company!.cash = 9;
    expect(yardPlan(snapshot, 'smelt_copper').orders).toEqual([]);
    expect(yardPlan(snapshot, 'volume')).toMatchObject({ count: 1, cost: 6 });
  });
  it('does not consume queued output or duplicate a pinned order already on the way', () => {
    const { snapshot } = setup();
    snapshot.production_jobs = [{
      id: 'active', station: 'smeltery', recipe_key: 'smelt_copper', recipe_version: 1, status: 'active', batches: 1,
      started_at: snapshot.server_now, completes_at: '2026-11-01T12:03:00Z', duration_seconds: 180, cash_cost: 8,
      inputs: { copper_ore: 10, coal: 2 }, outputs: { copper_bar: 2 }, equipment_outputs: [],
    }];
    expect(yardPlan(snapshot, 'smelt_copper').orders[0].due).toBe(Date.parse('2026-11-01T12:06:00Z'));
    expect(yardPlan(snapshot, { name: 'Order', id: 'order', detail: '', state: 'saving', progress: 0,
      blockers: [], ref: { kind: 'contract', key: 'order' },
      requirements: [{ key: 'bars', label: 'Bars', resourceId: 'copper_bar', kind: 'resource', target: 2, current: 0 }],
    })).toMatchObject({ count: 0, slots: 2 });
  });
  it('sends only the first proposed order through standard review', async () => {
    const props = setup();
    props.snapshot.resources = { copper_ore: 20, coal: 4 };
    const onProduction = vi.fn();
    const view = render(<ShiftYard {...props} onProduction={onProduction}/>);
    click('Review first order');
    expect(onProduction).toHaveBeenCalledWith('smelt_copper', 2);
    expect(props.command).not.toHaveBeenCalled();
    view.unmount();
    const startProduction = vi.fn().mockResolvedValue(props.snapshot);
    render(<DeepClaimIndustry snapshot={props.snapshot} initialRecipe={{ key: 'smelt_copper', batches: 2 }} view="workshop"
      station="smeltery" onView={vi.fn()} onStation={vi.fn()} busy={false} readOnly={false} now={Date.parse(props.snapshot.server_now)}
      onRefresh={vi.fn()} onBuild={vi.fn()} onSell={vi.fn()} onOpenHaul={vi.fn()} startProduction={startProduction}
      collectProduction={vi.fn()} onConfirmed={vi.fn()}/>);
    expect(screen.getByRole('spinbutton')).toHaveValue(2);
    click('Review batch');
    expect(startProduction).not.toHaveBeenCalled();
    click('Start production');
    await waitFor(() => expect(startProduction).toHaveBeenCalledWith('smelt_copper', 2));
  });
});
