import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeepClaimGoalPlanner } from '@/components/deepClaim/DeepClaimCompanyGoals';
import { companyGoals, evaluateCompanyGoal, type CompanyGoalRef } from '@/lib/deepClaim/companyGoals';
import { goalSupplyRoutes } from '@/lib/deepClaim/supplyRoute';
import type { DeepClaimExpedition, DeepClaimProductionJob, DeepClaimSnapshot, DeepClaimTile } from '@/lib/deepClaim/types';
import { phaseFourSnapshot } from './fixtures/deepClaimPhase4';

afterEach(cleanup);

const contract = (key: string): CompanyGoalRef => ({ kind: 'contract', key });
const milestone = (key: string): CompanyGoalRef => ({ kind: 'milestone', key });
const deposit = (x: number, y: number, material: DeepClaimTile['material'], amount: number): DeepClaimTile => ({
  x, y, material, initial_amount: amount, remaining: amount, terrain: amount ? 'stone' : 'excavated',
});
const routes = (data: DeepClaimSnapshot, ref: CompanyGoalRef) => goalSupplyRoutes(data, evaluateCompanyGoal(data, ref)!);
const dispatch = (x: number, y: number) => ({ kind: 'dispatch', mode: 'extract', target: { x, y } });
const shaft = { kind: 'goal', ref: { kind: 'building', key: 'mine_shaft', level: 2 } };
const yard = contract('yard_foundations');
const order: DeepClaimProductionJob = {
  id: 'batch', recipe_key: 'smelt_copper', recipe_version: 1, batches: 1, station: 'smeltery', status: 'active',
  started_at: '2026-11-01T11:55:00Z', completes_at: '2026-11-01T12:10:00Z', duration_seconds: 900,
  cash_cost: 2, inputs: { copper_ore: 10, coal: 2 }, outputs: { copper_bar: 2 }, equipment_outputs: [],
};
const haul: DeepClaimExpedition = {
  id: 'shift', mode: 'extract', status: 'ready', stage: 'ready', target: { x: 49, y: 1 }, worker_ids: ['worker-a'], path: [],
  started_at: '2026-11-01T10:00:00Z', completes_at: '2026-11-01T11:00:00Z', duration_minutes: 60, duration_seconds: 3600,
  tutorial: false, wages: 4, energy_per_worker: 2, config_version: 3, stages: [], cargo: { stone: 12 },
};

describe('Deep Claim goal routes', () => {
  it('uses the induction instead of consuming either starter deposit on an ordinary shift', () => {
    const data = phaseFourSnapshot();
    data.world!.tiles.push(deposit(47, 1, 'coal', 10), deposit(49, 1, 'stone', 12));
    const step = routes(data, yard).get('resource:stone')!;
    expect(step.action).toEqual(dispatch(47, 1));
    expect(step.label).toContain('30s');
  });

  it('clears the wall in front of a visible seam and uses the actual seam once connected', () => {
    const data = phaseFourSnapshot();
    const barrier = deposit(49, 1, 'stone', 12);
    data.world!.tiles.push(barrier, deposit(50, 1, 'copper_ore', 18));
    const route = () => routes(data, contract('copper_assay')).get('resource:copper_ore');
    expect(route()).toMatchObject({ action: dispatch(49, 1), label: expect.stringContaining('Clear stone') });
    barrier.remaining = 0;
    barrier.terrain = 'excavated';
    expect(route()).toMatchObject({ action: dispatch(50, 1), label: expect.stringContaining('Mine copper ore') });
    data.resources.copper_ore = 10;
    expect(route()).toBeUndefined();
  });

  it('compares the shortfall against real vein sizes, never chooses a disconnected site or duplicates a staged job', () => {
    const data = phaseFourSnapshot();
    data.world!.tiles.push(deposit(47, 1, 'stone', 3), deposit(49, 1, 'stone', 12), deposit(4, 4, 'stone', 21));
    const route = () => routes(data, yard).get('resource:stone')!.action;
    expect(route()).toEqual(dispatch(49, 1));
    data.resources.stone = 18;
    expect(route()).toEqual(dispatch(47, 1));
    data.expeditions = [haul];
    expect(route()).toEqual({ kind: 'haul', id: haul.id });
    data.company!.warehouse_used = data.company!.warehouse_capacity;
    expect(route()).toEqual({ kind: 'stores' });
  });

  it('skips active crew sites even when the occupied deposit is richer', () => {
    const data = phaseFourSnapshot();
    data.company!.tutorial_used = true;
    data.company!.crew_slots = 2;
    data.world!.tiles.push(deposit(47, 1, 'stone', 3), deposit(49, 1, 'stone', 12));
    data.expeditions = [{ ...haul, stage: 'work', status: 'active', cargo: null }];
    expect(routes(data, yard).get('resource:stone')!.action).toEqual(dispatch(47, 1));
  });

  it('follows all stages of a multi-step alloy using one batch at a time and actual output state', () => {
    const data = phaseFourSnapshot();
    data.world!.tiles.push(deposit(47, 1, 'copper_ore', 11));
    const route = () => routes(data, contract('alloy_stock')).get('resource:bronze_bar')!;
    expect(route().action).toEqual({ kind: 'goal', ref: { kind: 'building', key: 'smeltery', level: 1 } });
    data.buildings.find(item => item.key === 'smeltery')!.level = 1;
    expect(route().action).toEqual({ kind: 'goal', ref: { kind: 'research', key: 'processing_1' } });
    data.business!.research.push({ key: 'processing_1', status: 'completed', started_at: data.server_now, completes_at: data.server_now, completed_at: data.server_now });
    data.recipes!.find(item => item.outputs.bronze_bar)!.locked = false;
    data.resources = { tin_bar: 1, coal: 4 };
    expect(route().action).toEqual(dispatch(47, 1));
    data.resources.copper_ore = 10;
    expect(route()).toMatchObject({ action: { kind: 'workshop', station: 'smeltery' }, label: expect.stringContaining('Smelt Copper') });
    data.production_jobs = [order];
    expect(route().label).toContain('View queue');
    data.production_jobs = [{ ...order, status: 'ready' }];
    expect(route().label).toContain('Collect');
    data.resources = { copper_bar: 2, tin_bar: 1, coal: 2 };
    data.production_jobs = [];
    expect(route().label).toContain('Smelt Bronze');
  });

  it('does not direct prospectors to shallow exploration for deep ores', () => {
    const data = phaseFourSnapshot();
    data.buildings.find(item => item.key === 'smeltery')!.level = 2;
    data.business!.research.push({ key: 'processing_2', status: 'completed', started_at: data.server_now, completes_at: data.server_now, completed_at: data.server_now });
    data.recipes!.find(item => item.outputs.gold_bar)!.locked = false;
    data.resources.coal = 3;
    expect(routes(data, contract('gold_commission')).get('resource:gold_bar')!.action).toEqual(shaft);
    expect(routes(data, milestone('depth_100')).get('metric:max_completed_mining_depth')!.action).toEqual(shaft);
    data.world!.max_depth = 299;
    data.world!.tiles.push(...Array.from({ length: 170 }, (_, n) => deposit(48, n + 2, null, 0)));
    expect(routes(data, contract('gold_commission')).get('resource:gold_bar')!.action)
      .toMatchObject({ kind: 'dispatch', mode: 'explore', target: { y: 160 } });
  });

  it('routes a fuel shortage through affordable shaft access, then a possible seam, then verified coal', () => {
    const data = phaseFourSnapshot();
    data.company!.tutorial_used = true;
    const mine = data.buildings.find(building => building.key === 'mine_shaft')!;
    const plan = () => routes(data, contract('boiler_fuel')).get('resource:coal')!;
    data.company!.cash = mine.upgrade_cost! + 2;
    expect(plan().action).toMatchObject({ kind: 'dispatch', mode: 'explore' });
    data.company!.cash += 2;
    expect(plan().action).toEqual(shaft);
    mine.level = 2;
    data.world!.tiles.push(...Array.from({ length: 8 }, (_, n) => deposit(48, n + 2, null, 0)));
    expect(plan()).toMatchObject({ label: expect.stringContaining('Look for coal'),
      action: { kind: 'dispatch', mode: 'explore', target: { x: 47, y: 8 } } });
    data.expeditions = [{ ...haul, target: { x: 47, y: 8 }, stage: 'work', status: 'active', cargo: null }];
    expect(plan().action).toMatchObject({ target: { x: 49, y: 8 } });
    data.world!.tiles.push(deposit(49, 1, 'coal', 20));
    expect(plan().action).toEqual(dispatch(49, 1));
    data.expeditions = [{ ...haul, cargo: { coal: 10 } }];
    expect(plan().action).toEqual({ kind: 'haul', id: haul.id });
  });

  it('prefers earned milestone credit to selling stock and removes that route after collection', () => {
    const data = phaseFourSnapshot();
    data.company!.cash = 2;
    const gap = () => routes(data, { kind: 'building', key: 'warehouse', level: 2 }).get('cash')!.action;
    expect(gap()).toEqual({ kind: 'stores' });
    data.business!.milestones[0].progress = 1;
    expect(gap()).toEqual({ kind: 'goal', ref: milestone('first_shift') });
    data.business!.milestones[0].claimed_at = data.server_now;
    expect(gap()).toEqual({ kind: 'stores' });
  });

  it('provides reachable steps across the opening catalog without editing the snapshot', () => {
    const data = phaseFourSnapshot(), original = structuredClone(data);
    for (const goal of companyGoals(data)) {
      const steps = goalSupplyRoutes(data, goal);
      expect(steps.size, goal.name).toEqual(goal.requirements.filter(req => req.current < req.target).length);
      for (const step of steps.values()) {
        if (step.action.kind === 'goal') expect(evaluateCompanyGoal(data, step.action.ref)?.id).not.toBe(goal.id);
      }
    }
    expect(data).toEqual(original);
  });

  it('supports backtracking from a prerequisite and passing only navigation intent to camp', () => {
    const data = phaseFourSnapshot(), onPin = vi.fn(), onReview = vi.fn(), onRoute = vi.fn();
    data.world!.tiles.push(deposit(49, 1, 'stone', 12));
    const renderPlanner = (snapshot: DeepClaimSnapshot) => <DeepClaimGoalPlanner snapshot={snapshot} selected={yard}
      onClose={vi.fn()} onPin={onPin} onReview={onReview} onRoute={onRoute} />;
    const ui = render(renderPlanner(data));
    const gaps = () => within(screen.getByRole('list', { name: 'Goal requirements' }));
    fireEvent.click(gaps().getByRole('button', { name: /Build Trading Post/ }));
    expect(screen.getByRole('heading', { name: 'Trading Post · Lv 1' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Previous goal' }));
    expect(screen.getByRole('heading', { name: 'Yard Foundations' })).toHaveFocus();
    fireEvent.click(gaps().getByRole('button', { name: /Mine stone/ }));
    expect(onRoute).toHaveBeenCalledExactlyOnceWith(dispatch(49, 1));
    ui.rerender(renderPlanner({ ...data, resources: { stone: 20 } }));
    expect(gaps().queryByRole('button', { name: /Mine stone/ })).not.toBeInTheDocument();
    expect(onPin).not.toHaveBeenCalled();
    expect(onReview).not.toHaveBeenCalled();
  });
});
