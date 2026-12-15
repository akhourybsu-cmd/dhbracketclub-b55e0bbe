import { describe, expect, it } from 'vitest';
import { buildingBenefits } from '@/lib/deepClaim/catalog';
import type { ShiftManagement, ShiftReview } from '@/lib/deepClaim/night';
import { parseShiftReview } from '@/lib/deepClaim/nightValidation';
import { validateDeepClaimSnapshot } from '@/lib/deepClaim/world';
import { phaseFourSnapshot } from './fixtures/deepClaimPhase4';
import { phaseSevenSnapshot } from './fixtures/deepClaimPhase7';

function managedSave() {
  const save = phaseSevenSnapshot();
  const workerIds = [save.workers[0].id];
  const management: ShiftManagement = {
    management_version:1, revision:save.revision, unlocked:true, office4:true, art:true,
    purchases:true, automation:true, qualifying_orders:1, manager_level:1, manager_requirements:[],
    teams:[{id:'tag', worker_ids:workerIds, version:1, name:'West crew', mode:'extract', badge:'pick'}],
    specialist:null, next_specialist:'miner', cursor:0, grants:[],
    stories:{ overlap_at:null, landing:null, journal:null, patches:[] },
    order:{
      id:'night', started_at:'2026-12-15T21:13:38.405+00:00', ends_at:'2026-12-15T22:13:38.405+00:00',
      starts:[1], spent:2, stored:{}, reason:null, store_enabled:true, status:'working',
      policy:{
        version:1, mode:'available', crews:[{ team_id:'tag', worker_ids:workerIds, starts:2, minutes:[20] }],
        sites:[[47,2],[49,2]], priority:['tin_ore','iron_ore'], quotas:{tin_ore:20}, allow_other_materials:false,
        max_elapsed_minutes:60, max_spend:200, cash_floor:2, energy_floor:0, storage_headroom:0,
        max_delay_risk_bps:10000, gear_floor:0, store_order_cargo:true, store_extra_job_ids:[],
      },
    },
    events:[{
      at:save.server_now, applied_at:save.server_now, kind:'store', order_id:'night', job_id:'load', seq:1,
      detail:{goods:{tin_ore:10}},
    }],
  };
  return {...save,management};
}

describe('Night Shift save projection', () => {
  it('retains existing saves and permits a commissioned office IV with four slots after rollout flags switch off', () => {
    expect(() => validateDeepClaimSnapshot(phaseSevenSnapshot())).not.toThrow();
    const save = managedSave();
    expect(() => validateDeepClaimSnapshot(save)).not.toThrow();
    save.management.office4 = false;
    const office = save.buildings.find(b => b.key === 'mine_office')!;
    Object.assign(office, { level:4, max_level:4, upgrade_cost:null });
    const grants = buildingBenefits('mine_office', 4);
    expect(grants).toEqual({crew_slots:4});
    Object.assign(save.company!, grants);
    expect(() => validateDeepClaimSnapshot(save)).not.toThrow();
    expect(() => validateDeepClaimSnapshot({...save, management:undefined})).toThrow();
    expect(() => validateDeepClaimSnapshot({...phaseFourSnapshot(), management:save.management})).toThrow();
    office.upgrade_cost = 3600;
    expect(() => validateDeepClaimSnapshot(save)).toThrow();
    office.upgrade_cost = null;
    save.company!.worker_capacity = 15;
    expect(() => validateDeepClaimSnapshot(save)).toThrow();
  });

  it('keeps old policies valid and bounds the optional minimum margin to whole credits', () => {
    const save = managedSave();
    expect(() => validateDeepClaimSnapshot(save)).not.toThrow();
    const policy = save.management.order!.policy;
    for (const value of [0, 99_999]) {
      policy.min_margin = value;
      expect(() => validateDeepClaimSnapshot(save)).not.toThrow();
    }
    for (const value of [-1, 0.5, 100_000]) {
      policy.min_margin = value;
      expect(() => validateDeepClaimSnapshot(save)).toThrow(/management/);
    }
  });

  it('rejects stale management, foreign workers, hidden fields, invalid grants and impossible orders', () => {
    const save = managedSave();
    const m = save.management;
    for (const invalid of [
      {...m,revision:m.revision-1},
      {...m,teams:[{...m.teams[0],worker_ids:['stranger']}]},
      {...m,teams:[m.teams[0],{...m.teams[0],id:'second',name:'WEST CREW'}]},
      {...m,grants:['no-such-job']},
      {...m,order:{...m.order,gear:[]}},
      {...m,order:{...m.order,starts:[3]}},
      {...m,order:{...m.order,spent:201}},
      {...m,events:[{...m.events[0],detail:{goods:{coal:2},seed:42}}]},
      {...m,stories:{...m.stories,hidden_sites:[]}},
    ]) expect(() => validateDeepClaimSnapshot({...save, management:invalid})).toThrow(/management/);
    save.management.teams = [];
    expect(() => validateDeepClaimSnapshot(save)).not.toThrow();
  });
});

const quote: ShiftReview = {
  allowed:true, reasons:[], cost:2, free:98, space:12, review_hash:'a'.repeat(64), revision:7, transfers:[],
  rows:[{x:47, y:2, fee:0, space:12, wages:2, energy:1, reason:null, allowed:true, minutes:20,
    team_id:'tag', risk_bps:0, worker_ids:['employee'], travel_seconds:40,
    estimated_yield:{min:9,max:12}, duration_seconds:1200}],
};
describe('Night Shift quote protocol', () => {
  it('accepts a complete quote and still allows blocked reviews to explain why', () => {
    expect(parseShiftReview(quote)).toEqual(quote);
    const blocked = {...quote, allowed:false, reasons:['No free office slot.'], rows:[], cost:0, space:0};
    expect(parseShiftReview(blocked)).toEqual(blocked);
    for (const invalid of [
      {...quote, review_hash:''}, {...quote, cost:3}, {...quote, space:11}, {...quote, reasons:['Busy']},
      {...quote, rows:[{...quote.rows[0],actual_yield:10}]},
      {...quote, rows:[{...quote.rows[0],energy:2}]},
      {...quote, rows:[{...quote.rows[0],estimated_yield:{min:16,max:12}}]},
      {...quote, cost:4, space:24, rows:[...quote.rows,...quote.rows]},
    ]) expect(() => parseShiftReview(invalid)).toThrow(/review/);
  });
  it('reconciles a partial transfer with free capacity and rejects unknown outputs or duplicate loads', () => {
    const transfers = [{job_id:'haul',goods:{coal:4}},{job_id:'workshop',goods:{}}];
    const storage = {...quote, rows:[], transfers, cost:0, space:4, free:4};
    expect(parseShiftReview(storage)).toEqual(storage);
    expect(() => parseShiftReview({...storage, free:3})).toThrow();
    expect(() => parseShiftReview({...storage, transfers:[{job_id:'haul',goods:{tool:4}}]})).toThrow();
    expect(() => parseShiftReview({...storage, transfers:[...transfers,transfers[1]]})).toThrow();
  });
});
