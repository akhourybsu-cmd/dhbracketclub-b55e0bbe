import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ShiftManagement, ShiftOrder, ShiftProps, ShiftReview, ShiftRow } from '@/lib/deepClaim/night';
import { ShiftComparison, RuthTrial } from '@/components/deepClaim/ShiftComparison';
import { ShiftManager } from '@/components/deepClaim/ShiftManager';
import { compareShiftLengths, blankOrder, managerSites, optionalLoads, orderClock, withSites } from '@/components/deepClaim/shiftManagerPlan';
import { phaseFourSnapshot } from './fixtures/deepClaimPhase4';

afterEach(cleanup);
const pick = (name: string | RegExp) => screen.getByRole('button', {name});
const click = (name: string | RegExp) => fireEvent.click(pick(name));
function setup(level = 1) {
  const snapshot = phaseFourSnapshot();
  snapshot.company!.cash = 1200;
  snapshot.workers[0].wage = 3;
  snapshot.world!.tiles.push(...[47,49,45].map(x => ({
    x, y:1, terrain:'stone' as const, material:x === 47 ? 'iron_ore' as const : 'clay' as const, remaining:10, initial_amount:10,
  })));
  const management: ShiftManagement = {
    management_version:1, revision:snapshot.revision, teams:['Flint','Lantern','Backup'].map((name,index) => ({
      id:name, name, worker_ids:[snapshot.workers[index % 2].id], badge:'pick', mode:'extract', version:1,
    })), unlocked:true, specialist:null, next_specialist:null, office4:false, purchases:true, automation:true, art:true,
    manager_level:level, qualifying_orders:0, manager_requirements:[], order:null, events:[], cursor:0, grants:[],
  };
  const rows: ShiftRow[] = management.teams.slice(0,level).map((team,i) => ({
    x:i ? 49 : 47, y:1, team_id:team.id, worker_ids:team.worker_ids, minutes:20, reason:null, allowed:true,
    wages:i ? 2 : 3, fee:0, risk_bps:500, duration_seconds:1200, energy:1, estimated_yield:{min:8,max:10}, space:10, travel_seconds:120,
  }));
  const result: ShiftReview = {
    allowed:true, reasons:[], rows, cost:level === 2 ? 5 : 3, space:level*10, free:112, revision:snapshot.revision, review_hash:'review-hash',
  };
  return {snapshot, management, busy:false, disabled:false, onClose:vi.fn(), open:vi.fn(), onFollow:vi.fn(), onDispatch:vi.fn(),
    preview:vi.fn<ShiftProps['preview']>().mockResolvedValue(result), command:vi.fn<ShiftProps['command']>().mockResolvedValue(snapshot)};
}

function running(): ShiftOrder {
  return { id:'night', status:'working', starts:[1], spent:3, stored:{}, reason:null, store_enabled:true,
    started_at:'2026-11-01T11:00:00Z', ends_at:'2026-11-01T17:00:00Z',
    policy:{ ...blankOrder(), crews:[{team_id:'Flint',worker_ids:['worker-a'],minutes:[20],starts:3}], sites:[[47,1]], priority:['iron_ore'], max_spend:13 },
  };
}

describe('Night Shift desk', () => {
  it('offers a longer single-trip draft only for a better estimated return, without charging or moving a crew', () => {
    const { snapshot } = setup();
    const tile = snapshot.world!.tiles.find(t => t.x===47)!;
    const policy = running().policy;
    policy.crews[0].worker_ids=[snapshot.workers[0].id];
    tile.remaining=1;
    expect(compareShiftLengths(snapshot,policy)?.long).toBeUndefined();
    tile.remaining=tile.initial_amount=100;
    const plan=compareShiftLengths(snapshot,policy);
    expect(plan?.long?.units).toBeGreaterThan(plan!.quick.units);
    const change=vi.fn();
    render(<ShiftComparison snapshot={snapshot} policy={policy} onChange={change}/>);
    fireEvent.click(screen.getByText(/Compare shift lengths/));
    click(/Long shift/);
    expect(change).toHaveBeenCalledWith(expect.objectContaining({mode:'list',max_spend:plan!.long!.wage,
      crews:[{ ...policy.crews[0], starts:1, minutes:[plan!.long!.minutes] }]}));
    expect(policy.crews[0].starts).toBe(3);
    expect(snapshot.company!.cash).toBe(1200);
    expect(compareShiftLengths(snapshot,{...policy,max_elapsed_minutes:20})?.long).toBeUndefined();
  });
  it('prices a pre-hire trial from paid shifts and calls out overlapping crews', () => {
    const {snapshot}=setup(0);
    const first={id:'a',mode:'extract',tutorial:false,worker_ids:['a'],target:{x:47,y:1},wages:3,duration_minutes:20,
      started_at:'2026-11-01T11:00:00Z',completes_at:'2026-11-01T11:20:00Z'};
    snapshot.expeditions=[first,{...first,id:'b',worker_ids:['b'],wages:2}] as typeof snapshot.expeditions;
    render(<RuthTrial snapshot={snapshot}/>);
    expect(screen.getByText(/7 cr max/)).toBeInTheDocument();
    expect(screen.getByText(/These shifts overlapped/)).toBeInTheDocument();
    expect(screen.getByText(/Different crews/)).toBeInTheDocument();
  });
  it('only shows connected deposits with stock, clears removed quotas and never uses frontier hints', () => {
    const {snapshot} = setup();
    const tiles = managerSites(snapshot);
    expect(tiles.map(item => item.x).sort()).toEqual([47,49]);
    const policy = withSites({ ...blankOrder(), quotas:{iron_ore:4} }, [[47,1],[49,1]], tiles);
    expect(policy.priority).toEqual(['iron_ore','clay']);
    expect(withSites(policy,[[49,1]],tiles)).toMatchObject({ priority:['clay'], quotas:{}, allow_other_materials:false });
    snapshot.world!.tiles.find(tile => tile.x === 47)!.remaining = 0;
    expect(managerSites(snapshot).map(item => item.x)).toEqual([49]);
  });
  it('gates hiring on the current requirements, funds and separate explicit purchase', async () => {
    const props = setup(0);
    props.management.manager_requirements = ['Collect your first haul'];
    const ui = render(<ShiftManager {...props} />);
    expect(pick('Hire Ruth Calder')).toBeDisabled();
    props.management.manager_requirements = [];
    props.snapshot.company!.cash = 241;
    ui.rerender(<ShiftManager {...props} />);
    expect(pick('Hire Ruth Calder')).toBeDisabled();
    props.snapshot.company!.cash = 242;
    ui.rerender(<ShiftManager {...props} />);
    click('Hire Ruth Calder');
    expect(props.command).not.toHaveBeenCalled();
    click('Hire · 240 cr');
    await waitFor(() => expect(props.command).toHaveBeenCalledWith('hire_manager',{level:1}));
  });
  it('previews an explicit two-crew policy, excludes shared workers and only signs the server-reviewed choice once', async () => {
    const props = setup(2);
    render(<ShiftManager {...props} />);
    click('New order'); click(/Flint/);
    expect(pick(/Backup/)).toBeDisabled();
    click(/Lantern/); click('Choose seams');
    click(/Iron ore · West/);
    expect(pick('Set limits')).toBeDisabled();
    click(/Clay · East/);
    fireEvent.change(screen.getByLabelText('Iron ore target'), {target:{value:'9'}});
    click('Set limits');
    expect(screen.getByLabelText('Spend up to')).toHaveValue(23);
    expect(screen.getByLabelText('Store order hauls automatically')).toBeChecked();
    click('Review order');
    const confirm = await screen.findByRole('button',{name:'Sign and dispatch'});
    expect(props.command).not.toHaveBeenCalled();
    const payload = props.preview.mock.calls[0][1];
    expect(payload).toMatchObject({policy:{
      mode:'available', sites:[[47,1],[49,1]], priority:['iron_ore','clay'], quotas:{iron_ore:9}, max_spend:23,
      crews:[{team_id:'Flint',worker_ids:['worker-a'],minutes:[20],starts:3},{team_id:'Lantern',worker_ids:['worker-b'],minutes:[20],starts:3}],
      max_delay_risk_bps:1000, allow_other_materials:false, store_extra_job_ids:[],
    }});
    fireEvent.click(confirm); fireEvent.click(confirm);
    await waitFor(() => expect(props.command).toHaveBeenCalledTimes(1));
    expect(props.command).toHaveBeenCalledWith('sign_order',{ ...payload, review_hash:'review-hash' });
  });
  it('checks break-even by default, previews a custom margin and permits an explicit override', async () => {
    const props = setup();
    render(<ShiftManager {...props} initialSite={{x:47,y:1}} />);
    click(/Flint/); click('Choose seams'); click('Set limits');
    const minimum = screen.getByLabelText('Minimum margin');
    expect(minimum).toHaveValue(0);
    fireEvent.change(minimum, {target:{value:'9'}});
    click('Review order');
    expect(await screen.findByText('Minimum margin · 9 cr per shift')).toBeInTheDocument();
    expect(screen.getByText(/112 cr of ore − 3 cr costs = 109 cr margin/)).toBeInTheDocument();
    expect(props.preview.mock.calls[0][1]).toMatchObject({policy:{min_margin:9}});
    click('Back');
    fireEvent.click(screen.getByRole('checkbox',{name:/Require a margin/}));
    expect(screen.queryByLabelText('Minimum margin')).toBeNull();
    click('Review order');
    expect(await screen.findByText('Margin check off')).toBeInTheDocument();
    expect(JSON.stringify(props.preview.mock.calls[1][1])).not.toContain('min_margin');
  });
  it('keeps the selected site, prevents an altered revision from signing and reports a failed refresh', async () => {
    const props = setup();
    const ui = render(<ShiftManager {...props} initialSite={{x:47,y:1}} />);
    click(/Flint/); click('Choose seams'); click('Work this list'); click('Set limits');
    expect(screen.queryByLabelText('Minimum margin')).toBeNull();
    click('Review order');
    const confirm = await screen.findByRole('button',{name:'Sign and dispatch'});
    expect(confirm).toBeEnabled();
    props.snapshot.revision++; props.management.revision++;
    ui.rerender(<ShiftManager {...props} />);
    expect(confirm).toBeDisabled();
    click('Back');
    props.preview.mockRejectedValueOnce(new Error('Refresh company'));
    click('Review order');
    expect(await screen.findByRole('alert')).toHaveTextContent('Refresh company');
    expect(props.command).not.toHaveBeenCalled();
  });
  it('retains the signatory’s ability to revoke storage separately from stopping starts', async () => {
    const props = setup();
    props.management.order = running();
    render(<ShiftManager {...props} />);
    expect(screen.queryByText('New order')).toBeNull();
    click('Stop order');
    expect(props.command).not.toHaveBeenCalled();
    const revoke = screen.getByLabelText('Stop all further automation');
    expect(revoke).not.toBeChecked();
    fireEvent.click(revoke); click('Confirm stop');
    await waitFor(() => expect(props.command).toHaveBeenCalledWith('stop_order',{order_id:'night', revoke_storage:true}));
  });
  it('summarizes actual stored goods and returned work, acknowledging the highest visible sequence only on close', async () => {
    const props = setup(), order = running();
    props.management.order = { ...order, status:'held', stored:{iron_ore:9},reason:'storage_full' };
    const base = {at:order.started_at, applied_at:order.ends_at,order_id:order.id,job_id:'job'};
    props.management.events = [
      {...base,seq:9,kind:'store',detail:{goods:{iron_ore:9}}},
      {...base,seq:8,kind:'return',detail:{crew:1}},
      {...base,seq:7,kind:'start',detail:{crew:1,wages:3,fee:0,minutes:20}},
    ];
    render(<ShiftManager {...props} initialHistory />);
    expect(screen.getByRole('region',{name:'Order totals'})).toHaveTextContent('9 Iron ore');
    expect(screen.getByRole('region',{name:'Order totals'})).toHaveTextContent('Wages 3 cr');
    expect(props.command).not.toHaveBeenCalled();
    click('Close recap');
    await waitFor(() => expect(props.command).toHaveBeenCalledWith('ack_report',{through:9}));
    expect(props.onClose).toHaveBeenCalledOnce();
  });
  it('marks equipment outputs as ineligible and uses club time across the repeated hour', () => {
    const props = setup();
    props.snapshot.production_jobs = [{
      id:'order',station:'tool_station',recipe_key:'pick',recipe_version:1,status:'active',batches:1,
      started_at:'2026-11-01T05:30:00Z',completes_at:'2026-11-01T06:30:00Z',duration_seconds:3600,cash_cost:1,
      inputs:{},outputs:{},equipment_outputs:['pick'],
    }];
    const [load] = optionalLoads(props.snapshot,props.management);
    expect(load.equipment).toBe(true);
    expect(orderClock(load.at, 'America/New_York')).not.toEqual(orderClock('2026-11-01T05:30:00Z', 'America/New_York'));
  });
});
