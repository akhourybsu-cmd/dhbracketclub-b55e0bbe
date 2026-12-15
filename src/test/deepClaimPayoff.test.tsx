import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeepClaimRewardReceipt } from '@/components/deepClaim/DeepClaimRewardReceipt';
import { DeepClaimReturnReport } from '@/components/deepClaim/DeepClaimReturnReport';
import { currentReturnReport } from '@/lib/deepClaim/returnReport';
import type { DeepClaimExpedition } from '@/lib/deepClaim/types';
import { phaseFourSnapshot } from './fixtures/deepClaimPhase4';

afterEach(cleanup);
const scope = { userId: 'user-a', clubId: 'club-a', companyId: 'company-a' };
const receipt = { title: 'Haul secured.', description: '', resources: { stone: 12, coal: 10 }, nextShiftId: 'haul-a' };
function shift(overrides: Partial<DeepClaimExpedition> = {}): DeepClaimExpedition {
  return {
    id: 'haul-a', status: 'collected', stage: 'collected', mode: 'extract', worker_ids: ['worker-a'],
    duration_minutes: 20, duration_seconds: 1200, energy_per_worker: 1, tutorial: false, wages: 2,
    stages: [], path: [], target: { x: 44, y: 4 }, cargo: receipt.resources, config_version: 3,
    started_at: '2026-11-01T10:00:00Z', completes_at: '2026-11-01T10:20:00Z', ...overrides,
  };
}

describe('Deep Claim payoff', () => {
  it('shows the most valuable unit and the sell value separately from money received', () => {
    render(<DeepClaimRewardReceipt reward={receipt} onClose={vi.fn()} />);
    expect(document.querySelector('[data-dc-featured-resource="coal"]')).toBeInTheDocument();
    expect(screen.getByText('52 cr')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Company balance' })).toBeNull();
  });

  it('shows earned XP only for that crew and marks the level crossing and cap', () => {
    const data = phaseFourSnapshot();
    data.expeditions = [shift({ worker_ids: ['worker-a', 'worker-b'] })];
    Object.assign(data.workers[0], { xp: 60, level: 2 });
    Object.assign(data.workers[1], { xp: 552, level: 10 });
    const original = structuredClone(data);
    render(<DeepClaimRewardReceipt snapshot={data} reward={receipt} onClose={vi.fn()} />);
    const crew = within(screen.getByRole('region', { name: 'Crew progress at shift end' }));
    expect(crew.getByText('+12 XP each')).toBeInTheDocument();
    expect(crew.getByText(/Level up/)).toHaveTextContent('Lv. 2');
    expect(crew.getByRole('progressbar', { name: 'Worker a experience' })).toHaveAttribute('aria-valuetext', '60 XP to Lv. 3');
    expect(crew.getByRole('progressbar', { name: 'Worker b experience' })).toHaveAttribute('aria-valuetext', 'Max level');
    expect(crew.queryByText('Worker c')).toBeNull();
    expect(data).toEqual(original);
  });

  it('does not attribute a later promotion to an older haul or subtract active work', () => {
    const data = phaseFourSnapshot();
    const later = shift({ id: 'haul-b', started_at: '2026-11-01T10:30:00Z', completes_at: '2026-11-01T10:50:00Z', status: 'ready' });
    data.expeditions = [shift(), later, { ...later, id: 'haul-c', status: 'active' }];
    Object.assign(data.workers[0], { xp: 60, level: 2 });
    render(<DeepClaimRewardReceipt snapshot={data} reward={receipt} onClose={vi.fn()} />);
    expect(screen.queryByText(/Level up/)).toBeNull();
    expect(screen.getByText('12 XP to Lv. 2')).toBeInTheDocument();
  });

  it('keeps staged transfers separate and routes a full warehouse to Stores', () => {
    const data = phaseFourSnapshot(), onStores = vi.fn();
    data.expeditions = [shift()];
    Object.assign(data.workers[0], { xp: 60, level: 2 });
    render(<DeepClaimRewardReceipt snapshot={data} reward={{ ...receipt, remaining: 1 }} onClose={vi.fn()} onNextShift={vi.fn()} onStores={onStores} />);
    expect(screen.queryByText(/Level up/)).toBeNull();
    expect(screen.queryByText('Plan next shift')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('1 unit remains staged.');
    fireEvent.click(screen.getByRole('button', { name: 'Open Stores' }));
    expect(onStores).toHaveBeenCalledOnce();
  });

  it('lists only genuinely available recipes on the upgraded station', () => {
    const data = phaseFourSnapshot();
    data.buildings.find(item => item.key === 'smeltery')!.level = 1;
    data.recipes!.find(item => item.key === 'smelt_tin')!.locked = true;
    render(<DeepClaimRewardReceipt snapshot={data} reward={{ title: 'Built', description: '', buildingChange: { key: 'smeltery', fromLevel: 0, toLevel: 1, effect: 'One production lane' } }} onClose={vi.fn()} />);
    const recipes = screen.getByRole('group', { name: 'New recipes' });
    expect(recipes).toHaveTextContent('Smelt Copper');
    expect(recipes).not.toHaveTextContent('Smelt Tin');
    expect(recipes).not.toHaveTextContent('Polish Quartz');
  });

  it('routes the selected haul, shows its own storage limits, and falls back when it leaves the report', () => {
    const data = phaseFourSnapshot(), onAction = vi.fn();
    data.company!.warehouse_used = 116;
    data.expeditions = [shift({ status: 'ready' }), shift({ status: 'ready', id: 'haul-b', cargo: { silver_ore: 2 } })];
    const report = currentReturnReport(data, scope)!;
    const renderReport = () => <DeepClaimReturnReport report={report} snapshot={data} onAction={onAction} onClose={vi.fn()} reducedMotion />;
    const ui = render(renderReport());
    expect(screen.getByRole('dialog')).toHaveClass('is-reduced');
    expect(screen.getByText(/Room for 4/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next haul' }));
    expect(screen.queryByText(/Room for 4/)).toBeNull();
    expect(screen.getByLabelText('2 Silver ore')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review returns' }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: 'haul', id: 'haul-b' });
    report.hauls.pop();
    ui.rerender(renderReport());
    fireEvent.click(screen.getByRole('button', { name: 'Review cargo' }));
    expect(onAction).toHaveBeenLastCalledWith({ kind: 'haul', id: 'haul-a' });
  });
});
