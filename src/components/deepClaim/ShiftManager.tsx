import { useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, Pause } from 'lucide-react';
import type { ShiftPolicy, ShiftProps, ShiftReview } from '@/lib/deepClaim/night';
import { firstReturnReportAction, type ReturnReportData, type ReturnReportAction } from '@/lib/deepClaim/returnReport';
import type { DeepClaimPoint } from '@/lib/deepClaim/types';
import { ClaimButton, ClaimDialog, ClaimMeter } from './DeepClaimPrimitives';
import { ManagerLedger, ManagerStatus, RuthDesk } from './ShiftManagerDesk';
import { ManagerCrews, ManagerLimits, ManagerReview } from './ShiftManagerOrder';
import { RuthTrial } from './ShiftComparison';
import { ShiftManagerSites } from './ShiftManagerSites';
import { blankOrder, crewIssue, isRunning, managerSites, optionalLoads, sameSite, withSites } from './shiftManagerPlan';
import './shiftManager.css';

type ManagerProps = ShiftProps & { initialSite?: DeepClaimPoint | null; initialHistory?: boolean;
  returns?: ReturnReportData | null; onReturn?: (action:ReturnReportAction) => void; onAcknowledged?: () => void;
};
const steps = ['crews','seams','limits','review'] as const;
type View = 'desk' | 'hire' | 'stop' | 'history' | typeof steps[number];

export function ShiftManager(props: ManagerProps) {
  const { company } = props.snapshot;
  return company ? <ManagerSession key={company.id} {...props} /> : null;
}

function ManagerSession(props: ManagerProps) {
  const { snapshot, management, command, preview, disabled, busy, initialHistory, initialSite, onClose, open } = props;
  const returns = props.returns;
  const next = returns ? firstReturnReportAction(returns) : null;
  const { order, manager_level: level, manager_requirements: requirements } = management;
  const company = snapshot.company!;
  const running = isRunning(order);
  const known = useMemo(() => managerSites(snapshot), [snapshot]);
  const [view, setView] = useState<View>(initialHistory ? 'history' : initialSite && level && !running ? 'crews' : 'desk');
  const [draft, setDraft] = useState(() => blankOrder(known.find(site => initialSite && sameSite([site.x,site.y], initialSite))));
  const [review, setReview] = useState<ShiftReview | null>(null);
  const [stopping, setStopping] = useState<string>();
  const [purchase, setPurchase] = useState<{level: number; revision: number}>();
  const [revoke, setRevoke] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  const panel = useRef<HTMLFieldSetElement>(null);
  const pending = waiting || busy;
  const stale = snapshot.revision !== management.revision;
  const blocked = pending || disabled || stale;
  const canDraft = level > 0 && management.automation && !running;
  const cost = level === 0 ? 240 : 900;
  const purchasable = level < 2 && management.purchases && management.automation && !requirements.length && company.cash >= cost + 2;
  const through = Math.max(0, ...management.events.map(event => event.seq));
  const step = steps.findIndex(item => view === item);
  const grossIssue = draft.crews.map(crew => crewIssue(snapshot,management,crew)).find(Boolean);
  const lostSite = draft.sites.some(site => !known.some(item => sameSite(site,item)));
  const lostLoad = draft.store_extra_job_ids.some(id => !optionalLoads(snapshot,management).some(load => load.id === id && !load.equipment));
  const planIssue = !canDraft ? 'The office changed. Return to Ruth’s desk.' : grossIssue
    || (step > 0 && lostSite ? 'Remove unavailable seams and review again.' : '')
    || (step > 1 && lostLoad ? 'An incoming load changed. Review storage permissions again.' : '');
  const outdated = view === 'review' && review?.revision !== snapshot.revision;
  const changing = step >= 0;
  const waitingForRoom = snapshot.expeditions.some(job => job.status === 'ready');
  const readyOrders = snapshot.production_jobs?.some(job => job.status === 'ready');
  const eligible = !blocked && !planIssue;
  const hiring = view === 'hire';
  const quoteValid = review?.allowed && !!review.review_hash && review.rows.length === draft.crews.length
    && review.rows.every((row,i) => row.allowed && known.some(site => sameSite([row.x,row.y],site))
      && draft.crews[i].team_id === row.team_id && draft.crews[i].worker_ids.length === row.worker_ids.length
      && draft.crews[i].worker_ids.every(id => row.worker_ids.includes(id)) && draft.crews[i].minutes.includes(row.minutes)
      && draft.sites.some(site => sameSite(site,row)));
  function change(policy: ShiftPolicy) {
    setReview(null); setDraft(policy); setError('');
  }
  function go(next: View) {
    setNotice(''); setError(''); setView(next);
    const body = panel.current?.closest<HTMLElement>('.dcl-dialog-scroll-body');
    if (body) { body.scrollTop = 0; body.focus({ preventScroll:true }); }
  }
  async function run(action: () => Promise<void>) {
    if (blocked || lock.current) return;
    lock.current = true;
    setError(''); setWaiting(true);
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : 'The office could not sync. Try again.'); }
    finally { lock.current = false; setWaiting(false); }
  }
  function leave() {
    if (pending || lock.current) return;
    if (view !== 'history' || through <= management.cursor || disabled || stale) { onClose(); return; }
    void run(async () => {
      await command('ack_report', {through});
      props.onAcknowledged?.();
      onClose();
    });
  }
  function quote() {
    if (!eligible || draft.sites.length < draft.crews.length || !panel.current?.form?.reportValidity()) return;
    void run(async () => {
      const result = await preview('sign_order',{policy:draft});
      setReview(result);
      go('review');
    });
  }
  function sign() {
    if (!eligible || !review || !quoteValid || outdated) return;
    void run(async () => {
      try {
        await command('sign_order', { policy:draft, review_hash:review.review_hash });
        change(blankOrder()); go('desk');
      } catch (cause) { setReview(null); go('limits'); throw cause; }
    });
  }
  function copy() {
    if (!order || !canDraft) return;
    const original = order.policy;
    const sites = original.sites.filter(point => known.some(site => sameSite(point,site)));
    change(withSites({ ...original, store_extra_job_ids:[] }, sites, known));
    go('crews');
    setNotice('Review the crew and open seams. Extra storage permissions have been cleared.');
  }
  function finishStop() {
    if (!running || !order || stopping !== order.id) return;
    void run(async () => {
      await command('stop_order', {order_id:stopping, revoke_storage:revoke});
      go('desk'); setNotice('The office has updated the order. Paid shifts still finish normally.');
    });
  }
  function hire() {
    if (!purchasable || purchase?.revision !== snapshot.revision || purchase.level !== level + 1) return;
    void run(async () => {
      await command('hire_manager', {level:purchase.level});
      go('desk'); setNotice(level ? 'Ruth can now send two crews.' : 'Ruth is at her desk. Choose a crew to get started.');
    });
  }
  const tools = { policy:draft, snapshot, management, onChange:change };
  const caption = disabled ? 'Reconnect or resolve the pending action to make changes.'
    : stale ? 'Waiting for the latest office record.'
      : outdated || hiring && purchase?.revision !== snapshot.revision || view === 'stop' && stopping !== order?.id ? 'The office changed. Review again.'
        : changing ? planIssue : '';
  const footer = <div className="dcs-footer">
    {(caption || error) && <p className="dcs-error" role="alert">{error || caption}</p>}
    <div className="dcl-dialog-actions">
      {view === 'desk' && <>
        <ClaimButton disabled={pending} onClick={onClose}>Shift board</ClaimButton>
        {canDraft && <ClaimButton primary onClick={() => go('crews')}>{draft.crews.length ? 'Resume draft' : 'New order'}<ArrowRight size={15} /></ClaimButton>}
        {running && order && <ClaimButton danger disabled={blocked} onClick={() => { setStopping(order.id); setRevoke(order.status === 'wrapping' || !order.store_enabled && !order.policy.store_extra_job_ids.length); go('stop'); }}>
          <Pause size={14} />{order.status === 'wrapping' ? 'Review storage' : 'Stop order'}
        </ClaimButton>}
      </>}
      {view === 'history' && <><ClaimButton disabled={pending} onClick={() => go('desk')}>Ruth’s desk</ClaimButton>
        <ClaimButton disabled={pending} primary onClick={leave}>Close recap</ClaimButton></>}
      {(hiring || view === 'stop') && <>
        <ClaimButton disabled={pending} onClick={() => go('desk')}>Cancel</ClaimButton>
        {hiring
          ? <ClaimButton primary pending={waiting} disabled={!purchasable || blocked || purchase?.revision !== snapshot.revision} onClick={hire}>{level ? 'Promote' : 'Hire'} · {cost} cr</ClaimButton>
          : <ClaimButton danger pending={waiting} disabled={blocked || !running || order?.id !== stopping} onClick={finishStop}>Confirm stop</ClaimButton>}
      </>}
      {changing && <>
        <ClaimButton disabled={pending} onClick={() => go(step ? steps[step - 1] : 'desk')}>{step ? 'Back' : 'Ruth’s desk'}</ClaimButton>
        {view === 'crews' && <ClaimButton primary disabled={!draft.crews.length || !!planIssue || pending} onClick={() => go('seams')}>Choose seams</ClaimButton>}
        {view === 'seams' && <ClaimButton primary disabled={draft.sites.length < draft.crews.length || !!planIssue || pending}
          onClick={() => { if (panel.current?.form?.reportValidity()) go('limits'); }}>Set limits</ClaimButton>}
        {view === 'limits' && <ClaimButton primary pending={waiting} disabled={!eligible} onClick={quote}>Review order</ClaimButton>}
        {view === 'review' && <ClaimButton primary pending={waiting} disabled={!eligible || !quoteValid || outdated} onClick={sign}>Sign and dispatch</ClaimButton>}
      </>}
    </div>
  </div>;
  return <ClaimDialog open onClose={leave} busy={pending} title={view === 'history' ? 'Night shift recap' : 'Shift manager'} className="dcs-manager" footer={footer}
    footerNote={view === 'review' && quoteValid && review && !outdated ? <><span>First departures · {review.cost} cr</span><strong>Limit {draft.max_spend} cr</strong></> : undefined}>
    <form className="dcs-manager-form" onSubmit={event => event.preventDefault()}>
      <fieldset ref={panel} disabled={pending} data-dc-manager={view}>
        {notice && <p role="status">{notice}</p>}
        {changing ? <div className="dcs-steps" aria-label="Order progress">{steps.map((label,i) => <span key={label} aria-current={i === step ? 'step' : undefined}>
          {i < step && <Check size={12} />}{label}
        </span>)}</div> : <RuthDesk level={level} order={order} hiring={hiring} />}
        {(view === 'desk' || view === 'history' || view === 'stop') && order && <ManagerStatus {...props} order={order} />}
        {view === 'history' && returns && next && <section className="dcs-slab">
          <strong>Back at camp</strong>
          {returns.finds.map(find => <p key={find.id}>{find.name} · {find.quality}</p>)}
          {!!returns.hauls.length && <p>Loads at the lift · {returns.hauls.length}</p>}
          {returns.production.map(item => <p key={item.id}>{item.name} · ready</p>)}
          {returns.research.map(item => <p key={item.key}>{item.name} · complete</p>)}
          {returns.field.map(item => <p key={item.id}>{item.name} · {item.depth} m</p>)}
          <ClaimButton onClick={() => props.onReturn?.(next)}>Review returns</ClaimButton>
        </section>}
        {(hiring || view === 'desk' && !running) && level < 2 && <section className="dcs-slab">
          <div className="dcs-bar"><strong>{level ? 'Senior manager' : 'Hire Ruth'}</strong><b>{cost} cr once</b></div>
          <p>{level ? 'Send two crews under one order, up to three starts each.' : 'Ruth can run up to three shifts for one crew while you’re away. You choose the seams and the spending limit.'}</p>
          <p>Pay normal wages. Each crew’s first dispatch is included. Later starts cost 2 cr extra.</p>
          {!level && !hiring && <RuthTrial snapshot={snapshot}/>}
          {level === 1 && <><small>{management.qualifying_orders} / 3 qualifying orders</small>
            <ClaimMeter label="Senior manager experience" value={management.qualifying_orders} max={3} /></>}
          {requirements.map(item => <p key={item} className="dcs-required">{item}</p>)}
          {purchasable ? <span>Balance after hire · {company.cash - cost} cr</span>
            : company.cash < cost + 2 && <p>Need {cost + 2 - company.cash} more credits to keep 2 cr in reserve.</p>}
          {(!management.purchases || !management.automation) && <p>Office hiring is paused.</p>}
          {!hiring && <ClaimButton primary={level === 0} disabled={!purchasable || blocked} onClick={() => { setPurchase({level:level+1,revision:snapshot.revision}); go('hire'); }}>
            {level ? 'Promote Ruth' : 'Hire Ruth Calder'}
          </ClaimButton>}
        </section>}
        {view === 'desk' && <>
          {!management.automation && <p className="dcs-error">New managed starts are paused.</p>}
          {waitingForRoom && <ClaimButton onClick={() => open('storage')}>Review waiting loads</ClaimButton>}
          {readyOrders && <ClaimButton onClick={() => open('industry')}>Review finished orders</ClaimButton>}
          {canDraft && order && <ClaimButton onClick={copy}>Copy order to draft</ClaimButton>}
          {canDraft && !!draft.crews.length && <ClaimButton onClick={() => change(blankOrder())}>Discard draft</ClaimButton>}
          {!!management.events.length && <ClaimButton onClick={() => go('history')}><BookOpen size={16} />Shift history{through > management.cursor && ' · New'}</ClaimButton>}
        </>}
        {view === 'stop' && order && <section className="dcs-slab">
          <strong>Stop after this shift</strong>
          <p>Any departure already due may have left. Paid crews finish normally. No new starts after the office confirms.</p>
          <label className="dcs-check"><input type="checkbox" checked={revoke} disabled={order.status === 'wrapping'} onChange={event => setRevoke(event.target.checked)} />
            Stop all further automation</label>
          <p>{revoke ? 'Revoke this order’s remaining storage permissions too.' : 'Each approved load will still go to Stores when it’s ready.'}</p>
        </section>}
        {view === 'crews' && <ManagerCrews {...tools} open={open} />}
        {view === 'seams' && <ShiftManagerSites {...tools} known={known} onExplore={() => open('explore')} />}
        {view === 'limits' && <>
          {lostLoad && <ClaimButton onClick={() => change({...draft, store_extra_job_ids:[]})}>Clear extra permissions</ClaimButton>}
          <ManagerLimits {...tools} />
        </>}
        {view === 'review' && review && <ManagerReview {...tools} known={known} review={review} />}
        {view === 'history' && <ManagerLedger {...props} />}
      </fieldset>
    </form>
  </ClaimDialog>;
}
