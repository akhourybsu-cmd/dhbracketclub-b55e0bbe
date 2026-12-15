import { useMemo } from 'react';
import { RESOURCE_BY_ID } from '@/lib/deepClaim/catalog';
import type { ShiftPolicy } from '@/lib/deepClaim/night';
import { energyCost } from '@/lib/deepClaim/simulation';
import type { DeepClaimSnapshot } from '@/lib/deepClaim/types';
import { ClaimButton } from './DeepClaimPrimitives';
import { compareShiftLengths, managerSites, orderClock, withSites } from './shiftManagerPlan';

/** Use actual paid work, including parallel jobs. Never infer a route from hidden rock. */
export function RuthTrial({ snapshot }: { snapshot: DeepClaimSnapshot }) {
  const jobs = snapshot.expeditions.filter(job => !job.tutorial && job.mode === 'extract')
    .sort((a,b) => Date.parse(b.started_at)-Date.parse(a.started_at)).slice(0,2);
  if (jobs.length !== 2) return null;
  const [second,first] = jobs;
  const together = Date.parse(second.started_at) < Date.parse(first.completes_at);
  const same = first.worker_ids.length === second.worker_ids.length && first.worker_ids.every(id => second.worker_ids.includes(id));
  const wages = first.wages + second.wages;
  const cost = wages + 2;
  const issues = [
    together && 'These shifts overlapped. I’d need to run them one at a time.',
    !same && 'Different crews. I can only send one team until you promote me.',
    jobs.some(job => !managerSites(snapshot).some(tile => tile.x===job.target.x && tile.y===job.target.y)) &&
      'At least one seam is spent or reserved. We’d need another site.',
    snapshot.company && snapshot.company.cash - 240 - cost < 25 && 'Hiring me would leave too little for this plan with a 25 cr reserve.',
  ].filter(Boolean);
  return <details>
    <summary>Dry run · Your last two extractions</summary>
    <div className="dcs-slab">
      {[first,second].map(job => <div className="dcs-bar" key={job.id}>
        <span>{job.target.y} m · {job.duration_minutes} min</span><b>{job.wages} cr wages</b>
      </div>)}
      <strong>One crew, two starts · {cost} cr max</strong>
      <small>{wages} cr wages + 2 cr for the second start. The 240 cr hire is separate.</small>
      {issues.map(line => <p key={String(line)}>{line}</p>)}
      <small>Paper estimate only. No work ordered.</small>
    </div>
  </details>;
}

export function ShiftComparison({ snapshot, policy, onChange }: {
  snapshot: DeepClaimSnapshot; policy: ShiftPolicy; onChange:(draft: ShiftPolicy) => void;
}) {
  const result = useMemo(() => compareShiftLengths(snapshot,policy), [snapshot,policy]);
  if (!result) return null;
  const { quick, long, target, known } = result;
  function plan(minutes: 20|60|180, wage:number) {
    const draft = withSites(policy, [policy.sites[0]], known);
    onChange({ ...draft, mode:'list', crews:[{ ...policy.crews[0], starts:1, minutes:[minutes] }], max_spend:wage });
  }
  return <details>
    <summary>Compare shift lengths · {RESOURCE_BY_ID[target.material].name} at {target.y} m</summary>
    <div className="dcs-slab">
      <p>One trip to this seam. Choosing a preset replaces the list with this stop and sets the wage limit. Review before signing.</p>
      {[quick,long].filter(Boolean).map(item => <div key={item.minutes}>
        <div className="dcs-bar"><b>~{item.units} units · {item.wage} cr</b><span>{energyCost(item.minutes)} energy</span></div>
        <small>Back around {orderClock(new Date(Date.parse(snapshot.server_now)+item.minutes*60000).toISOString(),snapshot.company!.timezone)} before delays</small>
        <ClaimButton onClick={()=>plan(item.minutes,item.wage)}>{item.minutes===20?'Quick':'Long shift'} · {item.minutes} min</ClaimButton>
      </div>)}
      {!long && <p>{quick.units>=target.remaining ? 'A quick run could clear this seam.' : 'No longer trip improves the estimated return within these limits.'}</p>}
    </div>
  </details>;
}
