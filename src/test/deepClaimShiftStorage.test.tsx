import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShiftStorage } from '@/components/deepClaim/ShiftStorage';
import type { ShiftManagement, ShiftProps, ShiftReview } from '@/lib/deepClaim/night';
import type { DeepClaimExpedition, DeepClaimProductionJob } from '@/lib/deepClaim/types';
import { phaseFourSnapshot } from './fixtures/deepClaimPhase4';

const due = '2026-11-01T12:30:00Z';
function haul(overrides: Partial<DeepClaimExpedition> = {}): DeepClaimExpedition {
  return { id: 'haul', mode: 'extract', status: 'ready', stage: 'ready', worker_ids: ['worker-a'], target: { x: 47, y: 3 },
    path: [], stages: [], started_at: '2026-11-01T12:10:00Z', completes_at: due, duration_minutes: 20, duration_seconds: 1200,
    tutorial: false, wages: 2, energy_per_worker: 1, config_version: 3, cargo: { coal: 10 }, ...overrides };
}
function production(overrides: Partial<DeepClaimProductionJob> = {}): DeepClaimProductionJob {
  return { id: 'workshop', station: 'smeltery', recipe_key: 'smelt_copper', recipe_version: 1, status: 'ready', batches: 1,
    started_at: '2026-11-01T12:26:00Z', completes_at: due, duration_seconds: 240, cash_cost: 8, inputs: { copper_ore: 10, coal: 2 },
    outputs: { copper_bar: 2 }, equipment_outputs: [], ...overrides };
}

function setup() {
  const snapshot = phaseFourSnapshot();
  snapshot.expeditions = [haul()];
  snapshot.resources = { stone: 116 };
  snapshot.company!.warehouse_used = 116;
  const management: ShiftManagement = {
    management_version: 1, revision: snapshot.revision, teams: [], unlocked: true, specialist: null, next_specialist: null, office4: false,
    purchases: true, automation: true, art: false, manager_level: 0, qualifying_orders: 0, manager_requirements: [], order: null, events: [], cursor: 0, grants: [],
  };
  const quote: ShiftReview = {
    allowed: true, reasons: [], rows: [], cost: 0, free: 4, space: 4, review_hash: 'server-quote', revision: snapshot.revision,
    transfers: [{ job_id: 'haul', goods: { coal: 4 } }],
  };
  return {
    snapshot, management, busy: false, disabled: false, onFollow: vi.fn(), onDispatch: vi.fn(), onClose: vi.fn(), open: vi.fn(),
    onJob: vi.fn(), command: vi.fn<ShiftProps['command']>().mockResolvedValue(snapshot), preview: vi.fn<ShiftProps['preview']>().mockResolvedValue(quote),
  };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
afterEach(cleanup);

describe('loading dock', () => {
  it('reviews exactly the chosen goods and sends the server hash once, leaving the overflow staged', async () => {
    const props = setup();
    props.snapshot.production_jobs = [production()];
    render(<ShiftStorage {...props} />);
    fireEvent.click(button(/Smelt Copper/));
    fireEvent.click(button('Review storage'));
    expect(props.preview).toHaveBeenCalledWith('store_ready', { job_ids: ['haul'] });
    expect(await screen.findByText(/4 to storage · 6 left at the dock/)).toBeInTheDocument();
    expect(props.command).not.toHaveBeenCalled();
    const confirm = button('Store 4 now');
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(props.command).toHaveBeenCalledOnce();
    expect(props.command).toHaveBeenCalledWith('store_ready', { job_ids: ['haul'], review_hash: 'server-quote' });
    expect(await screen.findByRole('status')).toHaveTextContent('Stored 4 units');
  });

  it('makes an outdated review unconfirmable and preserves access to the individual haul', async () => {
    const props = setup();
    const { rerender } = render(<ShiftStorage {...props} />);
    fireEvent.click(button('Review haul'));
    expect(props.onJob).toHaveBeenCalledWith('haul');
    fireEvent.click(button('Review storage'));
    await screen.findByRole('button', { name: 'Store 4 now' });
    const revision = props.snapshot.revision + 1;
    rerender(<ShiftStorage {...props} snapshot={{ ...props.snapshot, revision }} management={{ ...props.management, revision }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('camp changed');
    expect(button('Refresh review')).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Store 4 now' })).toBeNull();
    expect(props.command).not.toHaveBeenCalled();
  });

  it('keeps equipment under manual workshop review and finds independently reviewable', () => {
    const props = setup();
    props.snapshot.expeditions = [];
    props.snapshot.production_jobs = [production({ outputs: {}, equipment_outputs: ['copper_pickaxe'], recipe_key: 'craft_copper_pickaxe' })];
    props.snapshot.discovery_summary!.pending = 24;
    render(<ShiftStorage {...props} />);
    expect(screen.queryByRole('button', { name: 'Review storage' })).toBeNull();
    fireEvent.click(button('Open workshop'));
    expect(props.open).toHaveBeenCalledWith('industry');
    fireEvent.click(button(/Review 24 finds/));
    expect(props.open).toHaveBeenCalledWith('finds');
    expect(props.command).not.toHaveBeenCalled();
  });

  it('lets a player without Ruth authorize or revoke just one incoming manual haul', async () => {
    const props = setup();
    props.snapshot.expeditions = [haul({ status: 'active', stage: 'work', cargo: null, mode: 'explore' })];
    const { rerender } = render(<ShiftStorage {...props} />);
    fireEvent.click(button('Store on return'));
    await waitFor(() => expect(props.command).toHaveBeenCalledWith('store_haul', { job_id: 'haul', enabled: true }));
    rerender(<ShiftStorage {...props} management={{ ...props.management, grants: ['haul'], automation: false }} />);
    fireEvent.click(button('Cancel automatic storage'));
    await waitFor(() => expect(props.command).toHaveBeenCalledWith('store_haul', { job_id: 'haul', enabled: false }));
  });

  it('never offers single-haul instructions on a survey, induction, managed leg or workshop order', () => {
    const props = setup();
    const active = { status: 'active', stage: 'work', cargo: null } as const;
    props.snapshot.expeditions = [haul(active), haul({ ...active, id: 'survey', mode: 'survey' }), haul({ ...active, id: 'lesson', tutorial: true })];
    props.snapshot.production_jobs = [production({ status: 'active' })];
    props.management.events = [{ seq: 1, at: due, applied_at: due, kind: 'start', order_id: 'order', job_id: 'haul', detail: {} }];
    render(<ShiftStorage {...props} />);
    expect(screen.queryByRole('button', { name: 'Store on return' })).toBeNull();
    expect(screen.getByText(/Incoming · 3/)).toBeInTheDocument();
  });

  it('respects a separate order grant even when Ruth is not storing her own hauls', () => {
    const props = setup();
    props.snapshot.expeditions = [haul({ status: 'active', stage: 'work', cargo: null })];
    props.management.order = {
      id: 'order', status: 'working', started_at: due, ends_at: '2026-11-01T13:30:00Z', spent: 2,
      stored: {}, reason: null, starts: [1], store_enabled: false,
      policy: {
        version: 1, mode: 'available', crews: [{ team_id: 'team', worker_ids: ['worker-b'], starts: 2, minutes: [20] }],
        sites: [[49, 2]], priority: ['coal'], quotas: {}, max_elapsed_minutes: 60, max_spend: 20, cash_floor: 10,
        energy_floor: 0, gear_floor: 0, storage_headroom: 0, max_delay_risk_bps: 10000, allow_other_materials: true,
        store_order_cargo: false, store_extra_job_ids: ['haul'],
      },
    };
    const { rerender } = render(<ShiftStorage {...props} />);
    expect(screen.getByText(/Ruth will store/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Store on return' })).toBeNull();
    props.management.order.status = 'wrapping';
    props.management.events = [{ seq: 1, at: due, applied_at: due, kind: 'stop', order_id: 'order', job_id: null, detail: { revoke_storage: true } }];
    rerender(<ShiftStorage {...props} />);
    expect(button('Store on return')).toBeEnabled();
  });

  it('routes full storage to Stores and allows a retry after a failed quote', async () => {
    const props = setup();
    const { rerender } = render(<ShiftStorage {...props} snapshot={{ ...props.snapshot, company: { ...props.snapshot.company!, warehouse_used: 120 } }} />);
    fireEvent.click(button('Make room'));
    expect(props.open).toHaveBeenCalledWith('stores');
    rerender(<ShiftStorage {...props} />);
    props.preview.mockRejectedValueOnce(new Error('Connection interrupted'));
    fireEvent.click(button('Review storage'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection interrupted');
    fireEvent.click(button('Review storage'));
    expect(await screen.findByRole('button', { name: 'Store 4 now' })).toBeEnabled();
  });
});
