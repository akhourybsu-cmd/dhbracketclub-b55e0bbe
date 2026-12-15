import { useRef, useState } from 'react';
import { ArrowRight, Check, Clock3, Hammer, PackageCheck, Pickaxe, Warehouse } from 'lucide-react';
import { RESOURCE_BY_ID, resourceTotal } from '@/lib/deepClaim/catalog';
import type { ShiftProps, ShiftReview } from '@/lib/deepClaim/night';
import { DEEP_CLAIM_RESOURCE_IDS, type DeepClaimResources, type DeepClaimSnapshot } from '@/lib/deepClaim/types';
import { ClaimBadge, ClaimButton, ClaimDialog, ClaimEmpty, ClaimMeter } from './DeepClaimPrimitives';
import { DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { orderClock } from './shiftManagerPlan';
import './shiftStorage.css';

interface Load {
  id: string;
  kind: 'ore' | 'goods' | 'gear';
  title: string;
  at: string;
  ready: boolean;
  goods: DeepClaimResources;
  gear?: string;
  tutorial?: boolean;
}

function loads(snapshot: DeepClaimSnapshot): Load[] {
  const items: Load[] = [];
  for (const job of snapshot.expeditions) {
    if (job.status === 'collected' || (job.mode !== 'extract' && job.mode !== 'explore')) continue;
    const crew = snapshot.workers.filter(w => job.worker_ids.includes(w.id)).map(w => w.name.split(' ')[0]).join(' + ');
    items.push({
      id: job.id, at: job.completes_at, ready: job.status === 'ready', kind: 'ore', tutorial: job.tutorial,
      title: `${crew || 'Mine crew'} · ${job.target.y} m`, goods: job.status === 'ready' ? job.cargo ?? {} : {},
    });
  }
  for (const job of snapshot.production_jobs ?? []) {
    if (job.status === 'collected') continue;
    const gear = job.equipment_outputs.length;
    items.push({
      id: job.id, at: job.completes_at, ready: job.status === 'ready', kind: gear ? 'gear' : 'goods',
      title: job.recipe_snapshot?.name ?? snapshot.recipes?.find(recipe => recipe.key === job.recipe_key)?.name ?? 'Workshop order',
      goods: job.outputs, gear: gear ? `${gear} ${gear === 1 ? 'item' : 'items'} · Review in workshop` : undefined,
    });
  }
  return items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id));
}

function Goods({ goods }: { goods: DeepClaimResources }) {
  return <span className="dcl-shift-goods">{DEEP_CLAIM_RESOURCE_IDS.map(id => (goods[id] ?? 0) > 0 &&
    <span key={id}><DeepClaimResourceIcon resourceId={id} decorative /><b>{goods[id]}</b> {RESOURCE_BY_ID[id].name}</span>)}</span>;
}

export function ShiftStorage({ snapshot, management, busy, disabled, onClose, preview, command, open, onJob }: ShiftProps & { onJob?: (id: string) => void }) {
  const [omitted, setOmitted] = useState<string[]>([]);
  const [review, setReview] = useState<{ quote: ShiftReview; ids: string[] } | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const flight = useRef(false);
  const company = snapshot.company!;
  const free = company.warehouse_capacity - company.warehouse_used;
  const entries = loads(snapshot);
  const ready = entries.filter(job => job.ready);
  const incoming = entries.filter(job => !job.ready);
  const materials = ready.filter(job => job.kind !== 'gear');
  const selected = materials.filter(job => !omitted.includes(job.id));
  const selectedUnits = selected.reduce((sum, job) => sum + resourceTotal(job.goods), 0);
  const missing = Math.max(0, materials.reduce((sum, job) => sum + resourceTotal(job.goods), 0) - free);
  const pendingFinds = snapshot.discovery_summary?.pending ?? 0;
  const blockedFinds = pendingFinds >= (snapshot.field_catalog?.caps.pending_dispatch ?? 24);
  const locked = busy || !!pending;
  const readOnly = disabled || locked || management.revision !== snapshot.revision;
  const quote = review?.quote;
  const stale = quote && (quote.revision !== snapshot.revision || management.revision !== snapshot.revision);
  const moved = quote?.transfers?.reduce((sum, item) => sum + resourceTotal(item.goods), 0) ?? 0;
  const canStore = !!review && !stale && quote?.allowed && !!quote.review_hash && moved > 0;
  const order = management.order;
  // A signed order can cover an extra load without covering its own hauls.
  // On stop, already-paid work may still be authorized to store on return.
  const acceptsExtras = order && ['working', 'wrapping'].includes(order.status) &&
    !management.events.some(e => e.order_id === order.id && e.kind === 'stop' && e.detail.revoke_storage === true);

  async function send(key: string, fn: () => Promise<void>) {
    if (flight.current || readOnly) return;
    flight.current = true;
    setPending(key); setError(''); setNotice('');
    try { await fn(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the warehouse and try again.'); }
    finally { flight.current = false; setPending(''); }
  }
  function check() {
    void send('preview', async () => {
      const ids = selected.map(item => item.id);
      const result = await preview('store_ready', { job_ids: ids });
      setReview({ ids, quote: result });
    });
  }
  function store() {
    if (!review || !canStore) return;
    void send('store', async () => {
      await command('store_ready', { job_ids: review.ids, review_hash: review.quote.review_hash });
      setNotice(`Stored ${moved} ${moved === 1 ? 'unit' : 'units'}.`);
      setOmitted([]); setReview(null);
    });
  }
  function authorize(item: Load, enabled: boolean) {
    void send(item.id, async () => {
      await command('store_haul', { job_id: item.id, enabled });
      setNotice(enabled ? `${item.title} · One transfer on return.` : 'Automatic storage cancelled.');
    });
  }

  return <ClaimDialog open title="Loading dock" onClose={onClose} busy={locked} className="dcl-shift-storage"
    footerNote={error ? <p role="alert">{error}</p> : notice ? <p role="status">{notice}</p> : undefined}
    footer={<div className="dcl-dialog-actions">
      <ClaimButton disabled={locked} onClick={() => { if (review) { setReview(null); setError(''); } else onClose(); }}>{review ? 'Edit loads' : 'Back'}</ClaimButton>
      {review && !stale && quote?.allowed ? <ClaimButton primary pending={pending === 'store'} disabled={readOnly || !canStore} onClick={store}>Store {moved} now</ClaimButton>
        : selected.length && free > 0 ? <ClaimButton primary pending={pending === 'preview'} disabled={readOnly} onClick={check}>{review ? 'Refresh review' : 'Review storage'}</ClaimButton>
          : <ClaimButton primary disabled={locked} onClick={() => open('stores')}>{free ? 'Warehouse' : 'Make room'}</ClaimButton>}
    </div>}>
    <div className="dcl-dock">
      <header>
        <Warehouse size={28} aria-hidden="true" />
        <div><strong>{free} spaces free</strong><small>{company.warehouse_used} / {company.warehouse_capacity} used</small>
          <ClaimMeter value={company.warehouse_used} max={company.warehouse_capacity} label="Warehouse occupancy" tone={missing || !free ? 'red' : 'green'} /></div>
      </header>
      {stale ? <p role="alert">The camp changed. Refresh the review before storing.</p> : review && quote ? <>
        {quote.allowed ? <div className="dcl-dock-review">
          <h3><PackageCheck aria-hidden="true" size={18} />{moved} to storage · {selectedUnits - moved} left at the dock</h3>
          {quote.transfers?.map(({ job_id: id, goods }) => {
            const item = selected.find(load => load.id === id);
            if (!item) return null;
            const left = resourceTotal(item.goods) - resourceTotal(goods);
            return <article key={id}><strong>{item.title}</strong><Goods goods={goods} />{left > 0 && <small>{left} {left === 1 ? 'stays' : 'stay'} at the dock</small>}</article>;
          })}
          <p>Oldest loads first. Anything that won’t fit stays here.</p>
        </div> : <p role="alert">{quote.reasons.join(' ') || 'Check the selected loads and warehouse space.'}</p>}
      </> : <>
        {blockedFinds && <ClaimButton disabled={locked} onClick={() => open('finds')}>Review {pendingFinds} finds to dispatch again <ArrowRight size={16} /></ClaimButton>}
        {missing > 0 && <ClaimButton disabled={locked} onClick={() => open('stores')}>Make room for {missing} more <ArrowRight size={16} /></ClaimButton>}
        {!!ready.length && <section>
          <h3><PackageCheck size={18} aria-hidden="true" />Ready · {ready.length}</h3>
          <p>Clear all ready loads to dispatch again.</p>
          {ready.map(item => <article key={item.id}>
            {item.kind === 'gear' ? <><strong>{item.title}</strong><small>{item.gear}</small></> :
              <button className="dcl-dock-choice" type="button" aria-pressed={!omitted.includes(item.id)} disabled={locked}
                onClick={() => setOmitted(old => old.includes(item.id) ? old.filter(id => id !== item.id) : [...old, item.id])}>
                <span className="dcl-dock-check">{!omitted.includes(item.id) && <Check size={16} aria-hidden="true" />}</span>
                <strong>{item.title}</strong><Goods goods={item.goods} />
              </button>}
            {item.kind === 'ore' ? onJob && <ClaimButton disabled={locked} onClick={() => onJob(item.id)}>Review haul <ArrowRight size={15} /></ClaimButton>
              : <ClaimButton disabled={locked} onClick={() => open('industry')}><Hammer size={16} />Open workshop</ClaimButton>}
          </article>)}
        </section>}
        {!!incoming.length && <section>
          <h3><Clock3 size={18} aria-hidden="true" />Incoming · {incoming.length}</h3>
          {incoming.map(item => {
            const granted = management.grants.includes(item.id);
            const managed = management.events.find(event => event.kind === 'start' && event.job_id === item.id && event.order_id != null);
            const covered = acceptsExtras && (order.policy.store_extra_job_ids.includes(item.id) ||
              (order.store_enabled && managed?.order_id === order.id));
            const manual = item.kind === 'ore' && !item.tutorial && !managed && !covered;
            return <article key={item.id}>
              <strong>{item.title}</strong><small>{orderClock(item.at, company.timezone)}</small>
              {item.gear && <small>{item.gear}</small>}
              {item.kind === 'goods' && <Goods goods={item.goods} />}
              {covered && <ClaimBadge tone="green">Ruth will store what fits</ClaimBadge>}
              {manual && (granted || management.automation) && <>
                <small>{granted ? 'Store what fits once. Any overflow waits here.' : management.grants.length ? 'Cancel the other transfer to switch hauls.' : 'One free transfer on return. Overflow stays here.'}</small>
                <ClaimButton disabled={readOnly || (!granted && !!management.grants.length)} pending={pending === item.id} onClick={() => authorize(item, !granted)}>
                  {granted ? 'Cancel automatic storage' : 'Store on return'}
                </ClaimButton>
              </>}
              {item.kind !== 'ore' && <ClaimButton disabled={locked} onClick={() => open('industry')}>Open workshop <ArrowRight size={15} /></ClaimButton>}
            </article>;
          })}
        </section>}
        {!entries.length && <ClaimEmpty title="Dock clear" icon={<Pickaxe size={28} />}>Send a crew or start a workshop order.</ClaimEmpty>}
      </>}
    </div>
  </ClaimDialog>;
}
