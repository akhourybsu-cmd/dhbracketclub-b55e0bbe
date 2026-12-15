import { ArrowUp, Check, X } from 'lucide-react';
import { RESOURCE_BY_ID } from '@/lib/deepClaim/catalog';
import type { ShiftPolicy, ShiftProps, ShiftReview } from '@/lib/deepClaim/night';
import { energyCost } from '@/lib/deepClaim/simulation';
import { DEEP_CLAIM_RESOURCE_IDS } from '@/lib/deepClaim/types';
import { ClaimButton } from './DeepClaimPrimitives';
import { ShiftComparison } from './ShiftComparison';
import { ShiftPortrait } from './renderer/ShiftPortrait';
import { ApprovedGround, ManagerNumber } from './ShiftManagerSites';
import { crewIssue, explainHold, optionalLoads, orderClock, orderEnvelope, sameSite, swapRows, workerNames, type KnownSite, type OrderCrew } from './shiftManagerPlan';

type Edit = Pick<ShiftProps, 'snapshot' | 'management'> & { policy: ShiftPolicy; onChange: (policy: ShiftPolicy) => void };
const presets = [20,60,180] as const;

export function ManagerCrews({ snapshot, management, policy, onChange, open }: Edit & Pick<ShiftProps,'open'>) {
  const { crews } = policy;
  const limit = Math.min(management.manager_level, 2);
  function change(next: OrderCrew[]) {
    const previous = orderEnvelope(snapshot, crews).total;
    const ceiling = orderEnvelope(snapshot, next).total;
    onChange({ ...policy, crews:next, max_spend:policy.max_spend === previous ? ceiling : Math.min(ceiling,policy.max_spend) });
  }
  function replace(i: number, changes: Partial<OrderCrew>) {
    change(crews.map((crew, index) => i === index ? { ...crew, ...changes } : crew));
  }
  return <>
    <div className="dcs-bar"><strong>Choose saved crews</strong><b>{crews.length} / {limit}</b></div>
    {management.teams.filter(team => !crews.some(crew => crew.team_id === team.id)).map(team => {
      const crew: OrderCrew = {team_id:team.id, worker_ids:[...team.worker_ids], starts:3, minutes:[20]};
      const selected = snapshot.workers.filter(worker => team.worker_ids.includes(worker.id));
      const shared = crews.some(current => team.worker_ids.some(id => current.worker_ids.includes(id)));
      const issue = shared ? 'Shares a worker' : crewIssue(snapshot,management,crew);
      return <button key={team.id} type="button" className="dcs-team" disabled={!!issue || limit === crews.length} onClick={() => change([...crews, crew])}>
        {selected[0] && <ShiftPortrait {...selected[0]} decorative />}
        <span><b>{team.name}</b><small>{workerNames(snapshot,team.worker_ids)}</small></span>
        <small>{issue || `${Math.min(...selected.map(worker => worker.energy))} energy min`}</small>
      </button>;
    })}
    {!management.teams.length && <p>Save a crew first. Ruth uses the named workers you sign for.</p>}
    {crews.map((crew,i) => {
      const team = management.teams.find(item => item.id === crew.team_id);
      const issue = crewIssue(snapshot,management,crew);
      return <section key={crew.team_id} className="dcs-slab">
        <div className="dcs-bar">
          <strong>{i+1} · {team?.name ?? 'Crew unavailable'}</strong>
          {i > 0 && <button type="button" aria-label="Give crew first priority" onClick={() => change(swapRows(crews,i,-1))}><ArrowUp size={16} /></button>}
          <button type="button" aria-label={`Remove crew ${i+1}`} onClick={() => change(crews.filter(item => item !== crew))}><X size={16} /></button>
        </div>
        {issue && <p className="dcs-error">{issue}</p>}
        {crew.worker_ids.map(id => {
          const worker = snapshot.workers.find(entry => entry.id === id);
          return worker && <div className="dcs-worker" key={id}>
            <ShiftPortrait {...worker} decorative />
            <span>{worker.name}</span><small>{worker.energy}/6 energy · {worker.wage} cr per energy</small>
          </div>;
        })}
        <small>Maximum starts, including the first</small>
        <div className="dcs-switch" role="group" aria-label={`Crew ${i+1} maximum starts`}>
          {[1,2,3].map(n => <button key={n} type="button" aria-pressed={n === crew.starts} onClick={() => replace(i,{starts:n})}>{n}</button>)}
        </div>
        <small>Allowed lengths · choose one or more</small>
        <div className="dcs-switch" role="group" aria-label={`Crew ${i+1} shift lengths`}>
          {presets.map(n => {
            const selected = crew.minutes.includes(n);
            return <button key={n} type="button" aria-pressed={selected} disabled={selected && crew.minutes.length === 1}
              onClick={() => replace(i, {minutes: selected ? crew.minutes.filter(value => value !== n) : [...crew.minutes,n].sort((a,b) => a-b)})}>
              {n} min<small>{energyCost(n)} energy</small>
            </button>;
          })}
        </div>
      </section>;
    })}
    <ClaimButton onClick={() => open('teams')}>Manage saved crews</ClaimButton>
  </>;
}

export function ManagerLimits({ snapshot, management, policy, onChange }: Edit) {
  const company = snapshot.company!;
  const envelope = orderEnvelope(snapshot,policy.crews);
  const loads = optionalLoads(snapshot,management);
  return <>
    <div className="dcs-bar"><strong>Pay &amp; reserves</strong><b>{company.cash.toLocaleString()} cr on hand</b></div>
    <p>Up to {envelope.wages} cr in wages and {envelope.fees} cr in follow-ups. Only actual departures cost money.</p>
    <ShiftComparison snapshot={snapshot} policy={policy} onChange={onChange}/>
    <div className="dcs-grid">
      <ManagerNumber label="Spend up to" unit="credits" min={1} max={99999} value={policy.max_spend} onChange={max_spend => onChange({ ...policy, max_spend })} />
      <ManagerNumber label="Keep in cash" unit="credits" min={2} max={99999} value={policy.cash_floor} onChange={cash_floor => onChange({ ...policy, cash_floor })} />
      <ManagerNumber label="Keep energy" unit="per worker" max={5} value={policy.energy_floor} onChange={energy_floor => onChange({ ...policy, energy_floor })} />
      <ManagerNumber label="Keep space" unit="units before dispatch" max={company.warehouse_capacity} value={policy.storage_headroom} onChange={storage_headroom => onChange({ ...policy, storage_headroom })} />
      <ManagerNumber label="Max delay chance" unit="% per shift" max={100} value={policy.max_delay_risk_bps / 100} onChange={risk => onChange({ ...policy, max_delay_risk_bps: risk*100 })} />
      <ManagerNumber label="Gear after use" unit="durability points" max={1000} value={policy.gear_floor} onChange={gear_floor => onChange({ ...policy, gear_floor })} />
      <ManagerNumber label="Finish within" unit="minutes · 20–360" min={20} max={360} value={policy.max_elapsed_minutes} onChange={max_elapsed_minutes => onChange({ ...policy, max_elapsed_minutes })} />
    </div>
    <label className="dcs-check"><input type="checkbox" checked={policy.min_margin !== undefined}
      onChange={e => onChange({ ...policy, min_margin:e.target.checked ? 0 : undefined })} />
      <span>Require a margin<small>Low haul estimate less wages and fees. Switch off for supplies you need.</small></span>
    </label>
    {policy.min_margin !== undefined && <ManagerNumber label="Minimum margin" unit="credits per shift · 0 breaks even"
      max={99999} value={policy.min_margin} onChange={min_margin => onChange({ ...policy, min_margin })} />}
    <p>Ruth checks room before she sends a crew. A returning load can fill the last space. Extra ore stays staged.</p>
    <div className="dcs-bar"><strong>Storage permissions</strong><b>{company.warehouse_capacity-company.warehouse_used} free</b></div>
    <label className="dcs-check"><input type="checkbox" checked={policy.store_order_cargo}
      onChange={e => onChange({ ...policy, store_order_cargo:e.target.checked })} />Store order hauls automatically</label>
    {!!loads.length && <p>Checked loads stay approved until they arrive or you revoke permission.</p>}
    {loads.map(item => {
      const chosen = policy.store_extra_job_ids.includes(item.id);
      return <label className="dcs-check" key={item.id}>
        <input type="checkbox" checked={chosen} disabled={item.equipment}
          onChange={() => onChange({ ...policy, store_extra_job_ids: chosen ? policy.store_extra_job_ids.filter(id => id !== item.id) : [...policy.store_extra_job_ids, item.id] })} />
        <span>{item.name}<small>{orderClock(item.at, company.timezone)}{item.equipment && ' · Gear needs your review'}</small></span>
      </label>;
    })}
    {!!management.grants.length && <small>{management.grants.length} other storage permissions already granted.</small>}
    <p>Unchecked loads, finished gear and full Stores can halt the order. Ruth never sells or assigns equipment.</p>
  </>;
}

export function ManagerReview({ snapshot, management, policy, known, review }: Omit<Edit,'onChange'> & {known: KnownSite[]; review:ShiftReview}) {
  const company = snapshot.company!;
  const start = Date.parse(snapshot.server_now);
  const local = (seconds:number) => orderClock(new Date(start + seconds * 1000).toISOString(), company.timezone);
  const envelope = orderEnvelope(snapshot,policy.crews);
  const extras = optionalLoads(snapshot,management).filter(item => policy.store_extra_job_ids.includes(item.id));
  const max = Math.min(envelope.total, policy.max_spend);
  return <>
    <div className="dcs-bar"><strong>First departures</strong><b>{review.cost} cr now</b></div>
    {review.reasons.map((reason, index) => <p className="dcs-error" key={index}>{explainHold(reason)[0]}</p>)}
    {review.rows.map((row, i) => {
      const site = known.find(item => sameSite([row.x,row.y],item));
      const crew = policy.crews.find(crew => crew.team_id === row.team_id);
      if (!row.allowed || !site || !crew) return <p key={i} className="dcs-error">Crew {i+1} · {row.reason ? explainHold(row.reason)[0] : 'Review the site again.'}</p>;
      const lane = policy.crews.indexOf(crew);
      const lowValue = row.estimated_yield.min * RESOURCE_BY_ID[site.material].sell_price;
      const cost = row.wages + row.fee;
      return <section className="dcs-slab" key={crew.team_id}>
        <div className="dcs-bar"><strong>{lane+1} · {RESOURCE_BY_ID[site.material].name} · {site.y} m</strong><b>{row.wages} cr</b></div>
        <p>{workerNames(snapshot,row.worker_ids)}</p>
        <div className="dcs-stats">
          <span><b>{row.estimated_yield.min}–{row.estimated_yield.max}</b>Est. units</span>
          <span><b>{row.energy}</b>Energy each</span>
          <span><b>{row.risk_bps/100}%</b>Delay risk</span>
        </div>
        <small>Low estimate · {lowValue} cr of ore − {cost} cr costs = {lowValue - cost} cr margin</small>
        <small>{row.minutes} min · First return around {local(row.duration_seconds)}</small>
        <span>Up to {crew.starts} starts · {crew.minutes.join(' / ')} min · ≤ {envelope.people[lane].maximum} energy each</span>
      </section>;
    })}
    <strong>{policy.mode === 'list' ? 'Work this list' : 'Find available work'}</strong>
    {policy.mode === 'available' && <p>{policy.priority.map(key => {
      const id = DEEP_CLAIM_RESOURCE_IDS.find(id => id === key);
      return id && `${RESOURCE_BY_ID[id].name}${policy.quotas[id] ? ' × ' + policy.quotas[id] : ''}`;
    }).join(' → ')}</p>}
    <ApprovedGround policy={policy} known={known} />
    <section className="dcs-slab">
      <div className="dcs-bar"><strong>Order ceiling</strong><b>{max} cr</b></div>
      <p>Includes wages and up to {Math.min(Math.max(0,max-review.cost), envelope.fees)} cr in fees. Save those fees by dispatching manually. Nothing is set aside.</p>
      <p>{policy.min_margin === undefined ? 'Margin check off' : `Minimum margin · ${policy.min_margin} cr per shift`}</p>
      <p>Keep {policy.cash_floor} cr · {policy.energy_floor} energy per worker · {policy.storage_headroom} free spaces · Gear ≥ {policy.gear_floor} · Delay chance ≤ {policy.max_delay_risk_bps/100}%.</p>
      <p>Finish by {local(policy.max_elapsed_minutes*60)}. A delay can push a paid return later. No new starts after cutoff.</p>
    </section>
    <div className="dcs-bar"><strong>{policy.store_order_cargo ? 'Store order hauls automatically' : 'Manual collection only for order hauls'}</strong></div>
    {!!extras.length && <p>These loads can arrive after the final shift.</p>}
    {extras.map(item => <p key={item.id}><Check size={14} /> Also store {item.name} · {orderClock(item.at,company.timezone)}</p>)}
    <p>Opening loads need up to {review.space} spaces · {review.free} free. {review.free - review.space < policy.storage_headroom && 'Room is tight.'}</p>
    <p>Unapproved loads, gear, low reserves or a blocked seam can stop Ruth. No sales, new tunnels or worker swaps.</p>
  </>;
}
