import { useState } from 'react';
import { ChevronLeft, ChevronRight, Focus, LampDesk, Pickaxe } from 'lucide-react';
import { RESOURCE_BY_ID, resourceTotal } from '@/lib/deepClaim/catalog';
import type { ShiftEvent, ShiftOrder, ShiftProps } from '@/lib/deepClaim/night';
import { DEEP_CLAIM_RESOURCE_IDS, type DeepClaimResources } from '@/lib/deepClaim/types';
import { ClaimButton, ClaimMeter } from './DeepClaimPrimitives';
import { DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { ShiftPortrait } from './renderer/ShiftPortrait';
import { explainHold, isRunning, orderClock, workerNames } from './shiftManagerPlan';

const states = {
  working: 'On shift', wrapping: 'Finishing paid work', complete: 'Order complete',
  stopped: 'Stopped', held: 'Needs attention', expired: 'Window closed',
};
const eventTitles = {
  sign: 'Order signed', start: 'Dispatched', store: 'Stored', return: 'Returned', hold: 'Held',
  stop: 'Stopped', complete: 'Order closed', hire: 'Office appointment', grant: 'Storage approved', revoke: 'Storage revoked',
};

export function RuthDesk({ level, order, hiring }: { level: number; order: ShiftOrder | null; hiring: boolean }) {
  const working = isRunning(order);
  const waiting = order?.status === 'held';
  const pose = working ? 'writing' : waiting || hiring ? 'handover' : 'listening';
  return <header className="dcs-desk" data-pose={pose}>
    <div className="dcs-diorama" aria-hidden="true">
      <ShiftPortrait name="Ruth Calder" decorative pose={pose} />
      <svg viewBox="0 0 68 36" shapeRendering="crispEdges">
        <path fill="#362a24" d="M0 22H68V36H0Z" />
        <path fill="#a87845" d="M0 22H68V25H0ZM3 27H65V35H3Z" />
        <path fill="#6a422d" d="M4 28H64V35H4Z" />
        <path fill="#ddaa66" d="M29 30H39V32H29Z" />
        <path fill="#44352a" d="M17 21V17H38V19H51V23H17Z" />
        <path fill="#ead8ac" d="M18 16H37V18H48V21H18Z" />
        <path fill="#9b8256" d="M21 17H30V18H21ZM21 19H35V20H21Z" />
        <path fill="#df9d39" d="M53 5H62V8H64V12H51V8H53ZM57 13H59V20H63V22H53V20H57Z" />
        <path fill={working ? '#ffe594' : '#a98250'} d="M53 12H62V14H53Z" />
        <path fill="#876442" d="M5 10H14V21H5ZM14 12H17V18H14Z" />
        <path fill="#debe81" d="M5 10H14V12H5ZM6 12H8V19H6Z" />
      </svg>
    </div>
    <div>
      <small>{level === 2 ? 'Senior shift manager' : 'Shift manager'}</small>
      <strong>Ruth Calder</strong>
      <b><LampDesk size={14} />{!level ? 'Available to hire' : order ? states[order.status] : 'At the office'}</b>
    </div>
  </header>;
}

export function HoldReason({ reason, open }: Pick<ShiftProps, 'open'> & { reason: string }) {
  const [text, destination, action] = explainHold(reason);
  return <div className="dcs-caution"><strong>{text}</strong>
    {destination && <ClaimButton onClick={() => open(destination)}>{action}</ClaimButton>}
  </div>;
}

function Goods({ resources }: { resources: DeepClaimResources }) {
  return <div className="dcs-goods">{DEEP_CLAIM_RESOURCE_IDS.map(id => {
    const quantity = resources[id];
    return quantity && quantity > 0 ? <span key={id}><DeepClaimResourceIcon resourceId={id} decorative />{quantity} {RESOURCE_BY_ID[id].name}</span> : null;
  })}</div>;
}

function Entry({ event, zone }: {event: ShiftEvent; zone: string}) {
  const { detail, kind } = event;
  const material = DEEP_CLAIM_RESOURCE_IDS.find(key => detail.material === key);
  const goods: DeepClaimResources = kind === 'store' && detail.goods && typeof detail.goods === 'object' ? detail.goods : {};
  return <li>
    <time dateTime={event.at}>{orderClock(event.at, zone)}</time>
    <strong>{typeof detail.crew === 'number' && detail.crew > 0 && `Crew ${detail.crew} · `}{eventTitles[kind]}</strong>
    {kind === 'start' && <span>{material && `${RESOURCE_BY_ID[material].name} · `}{Number(detail.minutes)} min · {Number(detail.wages)} cr wages · {Number(detail.fee)} cr fee</span>}
    {typeof detail.skipped === 'string' && detail.skipped && <span>{explainHold(detail.skipped)[0]}</span>}
    {kind === 'store' && <Goods resources={goods} />}
    {(kind === 'hold' || kind === 'complete') && typeof detail.reason === 'string' && <span>{explainHold(detail.reason)[0]}</span>}
    {kind === 'stop' && detail.revoke_storage === true && <span>Storage permission revoked</span>}
  </li>;
}

export function ManagerLedger({ snapshot, management }: Pick<ShiftProps,'snapshot'|'management'>) {
  const [page,setPage] = useState(0);
  const events = [...management.events].sort((a,b) => b.seq - a.seq);
  const total = Math.ceil(events.length / 6);
  const index = Math.max(0, Math.min(total - 1, page));
  const zone = snapshot.company!.timezone;
  return <>
    <div className="dcs-bar"><strong>Office log</strong><small>Synced {orderClock(snapshot.server_now, zone)}</small></div>
    {!events.length && <p>No orders recorded.</p>}
    <ol className="dcs-journal">{events.slice(index * 6,index * 6 + 6).map(event => <Entry key={event.seq} event={event} zone={zone} />)}</ol>
    {total > 1 && <div className="dcs-pager">
      <button type="button" aria-label="Newer entries" disabled={!index} onClick={() => setPage(index-1)}><ChevronLeft size={16} /></button>
      <span aria-live="polite">{index+1} / {total}</span>
      <button type="button" aria-label="Older entries" disabled={index+1 === total} onClick={() => setPage(index+1)}><ChevronRight size={16} /></button>
    </div>}
  </>;
}

export function ManagerStatus({ management, snapshot, open, onFollow, order }: Pick<ShiftProps,'snapshot'|'management'|'open'|'onFollow'> & {order:ShiftOrder}) {
  const zone = snapshot.company!.timezone;
  const { policy } = order;
  const events = management.events.filter(event => event.order_id === order.id);
  const starts = events.filter(event => event.kind === 'start');
  const departed = order.starts.reduce((total, count) => total + count, 0);
  const returned = events.filter(event => event.kind === 'return').length;
  const fee = starts.reduce((total, event) => total + Number(event.detail.fee), 0);
  const assigned = snapshot.expeditions.filter(job => starts.some(event => event.job_id === job.id));
  const staged = assigned.filter(job => job.status === 'ready').reduce((sum, job) => sum + resourceTotal(job.cargo ?? {}), 0);
  return <>
    <section className="dcs-ledger" aria-label="Order totals">
      <div className="dcs-bar"><strong>{states[order.status]}</strong><span>{order.spent} / {policy.max_spend} cr</span></div>
      <ClaimMeter label="Order spending" value={order.spent} max={policy.max_spend} />
      <div className="dcs-stats">
        <span><b>{departed}</b>Departed</span>
        {starts.length === departed && <span><b>{returned}</b>Returned</span>}
        <span><b>{resourceTotal(order.stored)}</b>Stored</span>
        <span><b>{staged}</b>Staged</span>
      </div>
      <Goods resources={order.stored} />
      {starts.length === departed && Number.isFinite(fee) && fee <= order.spent && <p>Wages {order.spent - fee} cr · Follow-ups {fee} cr · No sales</p>}
      {staged > 0 && <ClaimButton onClick={() => open('storage')}>Review staged cargo</ClaimButton>}
      <small>{orderClock(order.started_at, zone)} · Cutoff {orderClock(order.ends_at, zone)}</small>
      {isRunning(order) && <p>{order.store_enabled ? 'Approved loads go into Stores while space lasts.' : 'Collect the remaining loads yourself.'}</p>}
    </section>
    {policy.crews.map((crew,i) => {
      const job = assigned.find(job => job.status === 'active' && starts.some(event => event.job_id === job.id && event.detail.crew === i+1));
      const launch = starts.find(event => event.job_id === job?.id);
      const held = events.find(event => event.kind === 'hold' && event.detail.crew === i+1);
      const count = order.starts[i] ?? 0;
      return <section className="dcs-slab" key={crew.team_id} aria-label={`Managed crew ${i+1}`}>
        <div className="dcs-bar"><strong>Crew {i+1}</strong><span>{count} / {crew.starts} starts</span></div>
        <p>{workerNames(snapshot,crew.worker_ids)}</p>
        {job && <><p>{job.target.y} m · Paid {job.wages + Number(launch?.detail.fee ?? 0)} cr · Due {orderClock(job.completes_at, zone)}</p>
          <ClaimButton onClick={() => onFollow(job.id)}><Focus size={16} />Follow crew {i+1}</ClaimButton></>}
        {held && typeof held.detail.reason === 'string' && held.detail.reason !== order.reason && <HoldReason reason={held.detail.reason} open={open} />}
      </section>;
    })}
    {order.reason && <HoldReason reason={order.reason} open={open} />}
    <details>
      <summary><Pickaxe size={15} />Signed instructions</summary>
      <p>{policy.mode === 'available' ? 'Find available work' : 'Work this list'} · {policy.sites.length} approved seams</p>
      <p>{policy.min_margin === undefined ? 'Margin check off' : `Minimum margin · ${policy.min_margin} cr per shift`}</p>
      <p>Keep {policy.cash_floor} cr, {policy.storage_headroom} free spaces and {policy.energy_floor} energy per worker. Delay risk ≤ {policy.max_delay_risk_bps / 100}% · Gear ≥ {policy.gear_floor}.</p>
      {policy.crews.map((crew,i) => <p key={crew.team_id}>Crew {i+1} · {crew.minutes.join(' / ')} min</p>)}
      <p>{policy.sites.map(([x,y]) => `${x < 48 ? 'West' : 'East'} ${Math.abs(x-48)} · ${y} m`).join(' • ')}</p>
    </details>
  </>;
}
