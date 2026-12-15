import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { ShiftStories, useShiftStories } from '@/components/deepClaim/ShiftStories';
import { driftChanges, journalFacts, journalKey, landingHeat, readNotes, validLabel } from '@/lib/deepClaim/shiftStories';
import type { ShiftProps, ShiftManagement } from '@/lib/deepClaim/night';
import { phaseFourSnapshot } from './fixtures/deepClaimPhase4';

type Evidence = NonNullable<ShiftManagement['stories']>;
const at = '2026-11-12T03:00:00Z';
const event = { id:'receipt-1', at, x:49, y:725 };
const team = { id:'saved-team', worker_ids:['worker-b'], name:'Finches', badge:'lamp', mode:'extract', version:1 } as const;
function setup(evidence:Partial<Evidence> = {}) {
  const data = phaseFourSnapshot();
  data.world!.tiles.push({x:47,y:1,terrain:'stone',material:'coal',remaining:7,initial_amount:7},
    {x:49,y:1,terrain:'excavated',material:null,remaining:0,initial_amount:0});
  data.management = {
    management_version:1, revision:1, unlocked:true, specialist:null, next_specialist:null, office4:false,
    purchases:false, automation:false, art:true, manager_level:0, qualifying_orders:0, manager_requirements:[],
    order:null, events:[], cursor:0, grants:[], teams:[{...team,worker_ids:[...team.worker_ids]}],
    stories:{overlap_at:null,journal:null,landing:null,...evidence},
  };
  const actions = {
    inspect:vi.fn(),locate:vi.fn(),onClose:vi.fn(),onDispatch:vi.fn(),onFollow:vi.fn(),
    command:vi.fn(),preview:vi.fn(),open:vi.fn(),
  };
  const props:ShiftProps = {snapshot:data,management:data.management,busy:false,disabled:false,...actions};
  function Journal() {
    const stories = useShiftStories(data);
    return <ShiftStories {...props} stories={stories} inspect={actions.inspect} locate={actions.locate} />;
  }
  return { data,actions,Journal };
}
function click(name:string | RegExp){ fireEvent.click(screen.getByRole('button',{ name })); }
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Office journal evidence and map notes', () => {
  it('never invents earned stories from cached names or accepts unknown and unconnected points', () => {
    const {data} = setup();
    data.world!.tiles.push({x:72,y:14,terrain:'excavated',material:null,remaining:0,initial_amount:0});
    const key = journalKey(data);
    localStorage.setItem(key,JSON.stringify({key,shift:'Two Bells',branch:{name:'Orphan',x:72,y:14},pins:[{name:'Stray',x:7,y:32}]}));
    const {result} = renderHook(() => useShiftStories(data));
    expect(result.current).toMatchObject({hasNews:false,shiftName:undefined,namedBranch:undefined,prospectPins:[],lastLanding:undefined});
    expect(validLabel('Ébène & Co.')).toBe(true);
    expect(validLabel('!')).toBe(false);
    expect(readNotes(key,'{')).toEqual({pins:[],seen:{}});
  });

  it('marks a confirmed first overlap once, restores its tag and respects all scope changes', () => {
    const {data,Journal,actions} = setup({overlap_at:at});
    expect(journalFacts(data).stamps.whistle).toBe(at);
    const mounted = render(<Journal />);
    expect(screen.getByRole('button',{name:'Stamp brass tag'})).toBeDisabled();
    click('Two Bells'); click('Stamp brass tag');
    expect(screen.getByRole('button',{name:'Rename Two Bells'})).toBeVisible();
    mounted.unmount();
    const {result,rerender} = renderHook((snapshot) => useShiftStories(snapshot), { initialProps:data });
    expect(result.current).toMatchObject({shiftName:'Two Bells',hasNews:false});
    for (const prop of ['club_id','user_id','id']) {
      rerender({...data,company:{...data.company!,[prop]:'other'}});
      expect(result.current).toMatchObject({shiftName:undefined,hasNews:true});
    }
    expect(actions.command).not.toHaveBeenCalled();
  });

  it('routes a pending journal to the existing confirmation flow and only hangs the kept page', () => {
    const {actions,Journal} = setup({journal:{...event,status:'pending',resolved_at:null}});
    const mounted = render(<Journal />);
    click('Review the journal');
    expect(actions.inspect).toHaveBeenCalledWith(event.id);
    expect(actions.command).not.toHaveBeenCalled();
    mounted.unmount();
    for (const status of ['kept','sold','salvaged'] as const) {
      const {Journal:Past} = setup({journal:{...event,status,resolved_at:at}});
      const past = render(<Past />);
      expect(!!screen.queryByRole('img',{name:/charcoal sketch/})).toBe(status==='kept');
      expect(screen.queryByRole('button',{ name:'Review the journal' })).toBeNull();
      past.unmount();
    }
  });

  it('shows a real landing and compares actual protective gear only on the recorded crew', () => {
    const {data,Journal,actions} = setup({landing:{...event,worker_ids:['worker-a']}});
    data.world!.tiles.push({x:event.x,y:event.y,terrain:'excavated',material:null,remaining:0,initial_amount:0});
    const shield = {id:'head',definition_key:'nickel_heatshield',worker_id:'worker-a',max_durability:180,durability:0,repair_cost:1,repair_materials:{}};
    data.equipment = [shield];
    expect(journalFacts(data).bearer).toBeUndefined();
    shield.durability=180;
    expect(landingHeat(data)!.current).toBeLessThan(landingHeat(data)!.base);
    shield.worker_id='worker-b';
    expect(landingHeat(data)!.current).toEqual(landingHeat(data)!.base);
    data.equipment=[{...shield,worker_id:null}];
    expect(journalFacts(data).bearer).toBeUndefined();
    data.equipment=[{...shield,worker_id:'worker-a'}];
    expect(journalFacts(data).lastLanding).toEqual({depth:725,crew:'Worker a'});
    render(<Journal />);
    expect(screen.getByText('Heat shield fitted')).toBeVisible();
    click('Visit the landing');
    expect(actions.locate).toHaveBeenCalledWith({x:event.x,y:event.y});
  });

  it('keeps the names of the actual workers after a saved crew changes', () => {
    const {Journal,actions} = setup({patches:[{...event,kind:'deep',team_id:team.id,worker_ids:['worker-a','worker-c']}]});
    render(<Journal />);
    expect(screen.getByText('Worker a · Worker c')).toBeVisible();
    expect(screen.queryByText('Worker b')).toBeNull();
    click(/Deep recovery/);
    expect(actions.locate).toHaveBeenCalledWith({x:event.x,y:event.y});
  });

  it('scrubs only disclosed changes, labels all-time balances and ignores planned installations', () => {
    const {data,Journal,actions} = setup();
    const job = {x:49,y:1,key:'rail',grade:2,radius:2,strength:5,job_id:'gear',id:'installed'} as const;
    data.infrastructure=[{...job,status:'building',installed_at:null}];
    expect(driftChanges(data)).toHaveLength(0);
    data.infrastructure=[{...job,status:'installed',installed_at:at}];
    data.world!.tiles[1].remaining=2;
    data.world!.tiles.push({x:46,y:1,terrain:'excavated',material:'clay',remaining:0,initial_amount:3});
    expect(driftChanges(data)).toHaveLength(3);
    render(<Journal />);
    click('Drift');
    expect(screen.getByText('Today · Grade 2')).toBeVisible();
    click(/Coal · West/);
    expect(screen.getByText('5 units mined since discovery')).toBeVisible();
    const slider = screen.getByRole('slider',{name:/Compare/});
    fireEvent.change(slider,{target:{value:'78'}});
    expect(slider).toHaveAttribute('aria-valuetext','78% of today’s view');
    click('Before · 7 in seam');
    expect(slider).toHaveAttribute('aria-valuetext','Before');
    click('West 1m · 1m deep');
    expect(actions.locate).toHaveBeenCalledWith({x:47,y:1});
    expect(actions.command).not.toHaveBeenCalled();
  });

  it('saves reachable pins, labels cleared passages and opens a plan without dispatching', () => {
    const {data,actions,Journal} = setup();
    const view = render(<Journal />);
    click('Pins'); click('Name a branch');
    fireEvent.change(screen.getByLabelText('Branch name'),{target:{value:'Cedar'}}); click('Hang branch sign');
    click('Cedar');
    expect(actions.locate).toHaveBeenCalledWith({x:49,y:1});
    click('Mark a prospect'); click('Finches');
    fireEvent.change(screen.getByLabelText('Prospect name'),{target:{value:'Fuel'}});
    click('Save pin'); click('Plan with Finches');
    expect(actions.onDispatch).toHaveBeenCalledWith(['worker-b'],'extract',{x:47,y:1});
    expect(actions.command).not.toHaveBeenCalled();
    view.unmount();
    const exhausted = setup();
    exhausted.data.world!.tiles[1].remaining=0;
    render(<exhausted.Journal />);
    click('Pins');
    expect(screen.queryByRole('button',{name:'Plan with Finches'})).toBeNull();
    expect(screen.getByText('Cleared')).toBeVisible();
    click('Remove pin Fuel');
    expect(readNotes(journalKey(data),localStorage.getItem(journalKey(data)))).toMatchObject({pins:[],branch:{x:49,y:1,name:'Cedar'}});
  });
});
