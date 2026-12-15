import { useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Check, ChevronRight, Clock3, Coins, MapPin, Plus, ShieldCheck, Zap } from 'lucide-react';
import { BUILDING_INFO, DURATION_OPTIONS, RESOURCE_BY_ID, SPECIALTY_INFO } from '@/lib/deepClaim/catalog';
import { evaluateCompanyGoal } from '@/lib/deepClaim/companyGoals';
import { readCompanyPlan } from '@/lib/deepClaim/companyPlan';
import { energyCost } from '@/lib/deepClaim/simulation';
import type { BatchRow, ShiftProps, ShiftReview } from '@/lib/deepClaim/night';
import type { DeepClaimTile } from '@/lib/deepClaim/types';
import {
  availableLanes, readSplitDraft, saveSplitDraft, siteKey, splitChoices, splitCosts, splitDraftKey, splitIssues, splitSites, type SplitSeed,
} from '@/lib/deepClaim/split';
import { ClaimButton, ClaimDialog } from './DeepClaimPrimitives';
import { DeepClaimWorksitePicker } from './DeepClaimWorksitePicker';
import { DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { ShiftPortrait } from './renderer/ShiftPortrait';
import { orderClock } from './shiftManagerPlan';
import { worksiteBranch } from './worksiteLabels';
import './shiftCrews.css';

function blankRow(sites: DeepClaimTile[], rows: BatchRow[], props: ShiftProps): BatchRow {
  const site = sites.find(tile => !rows.some(other => siteKey(tile) === siteKey(other)));
  const worker = props.snapshot.workers.find(person => person.energy && !person.assigned_job_id &&
    !rows.some(other => other.worker_ids.includes(person.id)));
  return { x: site?.x ?? 48, y: site?.y ?? 1, worker_ids: worker ? [worker.id] : [], minutes: 20 };
}

export function ShiftSplit(props: ShiftProps & { initialPlan?: SplitSeed }) {
  const { snapshot, management, busy, disabled, open, onClose, initialPlan, command, preview } = props;
  const { company } = snapshot;
  const { teams } = management;
  const key = splitDraftKey(snapshot);
  const sites = useMemo(() => splitSites(snapshot), [snapshot]);
  const choices = useMemo(() => {
    const goal = company && readCompanyPlan({ companyId: company.id, userId: company.user_id, clubId: company.club_id }, snapshot);
    return splitChoices(snapshot, sites, goal && evaluateCompanyGoal(snapshot, goal), initialPlan);
  }, [snapshot, company, sites, initialPlan]);
  const [rows, setRows] = useState<BatchRow[]>(() => {
    const saved = initialPlan ? null : readSplitDraft(key);
    if (saved) return saved;
    if (choices.length) return choices[0].rows;
    const first = blankRow(sites, [], props);
    return [first, blankRow(sites, [first], props)];
  });
  const [editing, setEditing] = useState<number | null>(null);
  const [review, setReview] = useState<ShiftReview | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const flight = useRef(false);
  const frozen = pending || busy;
  const slots = availableLanes(snapshot);
  const costs = splitCosts(snapshot, rows);
  const issues = splitIssues(snapshot, rows, sites, teams);
  const stale = !!review && (review.revision !== snapshot.revision || management.revision !== snapshot.revision);
  const blockedRows = rows.filter((_, index) => issues[index].length || review?.rows[index]?.allowed === false);
  const validRows = rows.filter(row => !blockedRows.includes(row));
  const editor = rows[editing ?? -1];
  const title = editor ? `Crew ${editing! + 1}` : review ? 'Shift estimate' : 'Split crew';
  const canReview = !disabled && !frozen && management.unlocked && rows.length >= 2 &&
    !issues.some(reasons => reasons.length) && management.revision === snapshot.revision;
  const canStart = canReview && review?.allowed && !stale && !blockedRows.length && review.rows.length === rows.length;
  const candidateSites = editor ? sites.filter(tile => !rows.some((row, i) => i !== editing && siteKey(row) === siteKey(tile))) : [];
  const availableSite = candidateSites.find(tile => siteKey(tile) === siteKey(editor));
  const away = snapshot.expeditions.filter(job => job.status === 'active');
  const hauls = snapshot.expeditions.filter(job => job.status === 'ready');
  const batches = snapshot.production_jobs?.filter(job => job.status === 'ready') ?? [];
  const waiting = hauls.length + batches.length;
  const toggleEditor = (index: number | null) => { setEditing(index); setReview(null); setError(''); };
  function apply(next: BatchRow[]) {
    setRows(next);
    setReview(null);
    setError('');
    saveSplitDraft(key, next);
  }
  function update(change: Partial<BatchRow>) {
    apply(rows.map((row, index) => editing === index ? { ...row, ...change } : row));
  }
  async function run(start: boolean) {
    if (flight.current || (start ? !canStart : !canReview)) return;
    flight.current = true;
    setError(''); setPending(true);
    try {
      if (start) {
        await command('dispatch_batch', { rows, review_hash: review!.review_hash });
        saveSplitDraft(key, null);
        onClose();
      } else {
        const result = await preview('dispatch_batch', { rows });
        if (result.rows.length !== rows.length || result.rows.some((quote, i) => {
          const sent = rows[i];
          return siteKey(quote) !== siteKey(sent) || quote.minutes !== sent.minutes ||
            quote.worker_ids.join() !== sent.worker_ids.join() || (quote.team_id ?? null) !== (sent.team_id ?? null);
        })) throw new Error('The estimate covers a different crew or worksite. Review this plan again.');
        setReview(result);
      }
    } catch (failure) {
      setReview(null);
      setError(failure instanceof Error ? failure.message : 'Unable to confirm the crews. Check the shift board before retrying.');
    } finally { setPending(false); flight.current = false; }
  }
  const back = () => { if (review || editor) toggleEditor(null); else onClose(); };
  const member = (id: string) => snapshot.workers.find(worker => worker.id === id);
  const tile = (row: BatchRow) => sites.find(site => siteKey(site) === siteKey(row));
  return <ClaimDialog key={title} open onClose={back} title={title} className="dcn-crews" busy={frozen}
    footerNote={error ? <p role="alert">{error}</p> : !editor ? <div className="dcn-costs">
      <span><Coins size={14} aria-hidden="true" />{review && !stale ? review.cost : costs.wages} cr</span>
      <span><Zap size={14} aria-hidden="true" />{costs.energy} energy</span>
      <span><Clock3 size={14} aria-hidden="true" />{Math.max(...rows.map(row => row.minutes))} min</span>
    </div> : undefined}
    footer={<div className="dcl-dialog-actions">
      <ClaimButton disabled={frozen} onClick={back}>{editor ? 'Back' : review ? 'Edit plan' : 'Close'}</ClaimButton>
      {editor ? <ClaimButton primary disabled={frozen || !!issues[editing!].length} onClick={back}>Done</ClaimButton>
        : review?.allowed && !stale ? <ClaimButton primary pending={pending} disabled={!canStart} onClick={() => void run(true)}>Send {rows.length} crews</ClaimButton>
        : <ClaimButton primary pending={pending} disabled={!canReview} onClick={() => void run(false)}>{review ? 'Review again' : 'Review split'}</ClaimButton>}
    </div>}>
    {editor ? <>
      <div className="dcn-group" role="group" aria-label="Shift length">
        {DURATION_OPTIONS.map(duration => <button key={duration.minutes} type="button" aria-pressed={editor.minutes === duration.minutes}
          onClick={() => update({ minutes: duration.minutes })}>
          <b>{duration.label}</b><small>{duration.minutes} min · {duration.energy} energy</small>
        </button>)}
      </div>
      <DeepClaimWorksitePicker world={snapshot.world} sites={candidateSites} selected={availableSite ?? null} mode="extract" disabled={frozen}
        onSelect={site => update({ x: site.x, y: site.y })} />
      {availableSite && <div className="dcn-group" role="group" aria-label="Exchange worksites">
        {rows.map((row, index) => {
          const other = tile(row);
          if (index === editing || !other?.material || siteKey(row) === siteKey(editor)) return null;
          return <button key={index} type="button" disabled={frozen}
            onClick={() => apply(rows.map((current, i) => i === editing ? { ...current, x: row.x, y: row.y } :
              i === index ? { ...current, x: editor.x, y: editor.y } : current))}>
            <b><ArrowLeftRight size={14} className="inline" aria-hidden="true"/> Swap sites with crew {index + 1}</b>
            <small>{RESOURCE_BY_ID[other.material].name} · {worksiteBranch(other)}</small>
          </button>;
        })}
      </div>}
      {!!teams.length && <div className="dcn-group" role="group" aria-label="Saved crews">
        {teams.map(team => <button key={team.id} type="button" aria-pressed={editor.team_id === team.id}
          onClick={() => update({ worker_ids: [...team.worker_ids], team_id: team.id })}>{team.name}</button>)}
      </div>}
      <h3>Workers · {editor.worker_ids.length}/3</h3>
      <div className="dcn-people">{snapshot.workers.map(worker => {
        const chosen = editor.worker_ids.includes(worker.id);
        const other = rows.findIndex((row, index) => index !== editing && row.worker_ids.includes(worker.id));
        const reason = worker.assigned_job_id ? 'Out on shift' : worker.energy < energyCost(editor.minutes) ? 'Low energy' : other >= 0 ? `Crew ${other + 1}` : '';
        return <button type="button" key={worker.id} aria-pressed={chosen} disabled={frozen || !chosen && (!!reason || editor.worker_ids.length >= 3)}
          onClick={() => update({ team_id: null, worker_ids: chosen ? editor.worker_ids.filter(id => id !== worker.id) : [...editor.worker_ids, worker.id] })}>
          <ShiftPortrait {...worker} decorative /><span><b>{worker.name}</b>
            <small>{reason || SPECIALTY_INFO[worker.specialty].name}</small>
            <small>{worker.energy} energy · {(worker.wage ?? 0) * energyCost(editor.minutes)} cr</small>
          </span>
        </button>;
      })}</div>
      <ClaimButton onClick={() => update({ worker_ids: [], team_id: null })}>Clear workers</ClaimButton>
      {issues[editing!].map(reason => <p className="dcn-warning" key={reason}>{reason}</p>)}
    </> : <>
      {stale && <p role="alert" className="dcn-warning">Your camp changed. Review both the crews and sites again.</p>}
      {!management.unlocked && <p className="dcn-warning">Store a mining haul to unlock split shifts.</p>}
      {slots < rows.length && <ClaimButton disabled={frozen} onClick={() => open('office')}>{slots} open slots · Mine Office <ChevronRight size={14} /></ClaimButton>}
      {sites.length < 2 && <ClaimButton disabled={frozen} onClick={() => open('explore')}>Need two open seams · Expand tunnels</ClaimButton>}
      {(snapshot.discovery_summary?.pending ?? 0) >= (snapshot.field_catalog?.caps.pending_dispatch ?? 24) && <ClaimButton disabled={frozen} onClick={() => open('finds')}>Review {snapshot.discovery_summary!.pending} finds</ClaimButton>}
      {!!waiting && <ClaimButton disabled={frozen} onClick={() => open('storage')}>
        {hauls.length > 0 ? `${hauls.length} returned haul${hauls.length === 1 ? '' : 's'}` : `Collect at ${BUILDING_INFO[batches[0].station].name}`}
        {hauls.length > 0 && batches.length > 0 && ` · ${batches.length} ready orders`} <ArrowRight size={15} />
      </ClaimButton>}
      {!!review?.reasons.length && <div className="dcn-warning" role="alert">{[...new Set(review.reasons)].map(reason => <p key={reason}>{reason}</p>)}</div>}
      {!review && choices.length > 0 && <div className="dcn-group" role="group" aria-label="Suggested splits">
        {choices.map((choice, index) => <button type="button" key={index} disabled={frozen} onClick={() => apply(choice.rows)}
          aria-pressed={JSON.stringify(choice.rows) === JSON.stringify(rows)}>
          <b>{choice.label}</b><small>{choice.rows.map(row => RESOURCE_BY_ID[tile(row)!.material!].name).join(' + ')}</small>
        </button>)}
      </div>}
      <div className="dcn-lines">{rows.map((row, index) => {
        const team = teams.find(person => person.id === row.team_id);
        const site = tile(row);
        const quote = stale ? null : review?.rows[index];
        const crew = row.worker_ids.map(member).filter(Boolean);
        const reasons = [...new Set([...issues[index], ...(quote?.reason ? [quote.reason] : [])])];
        return <article key={index} className="dcn-tag" data-blocked={!!reasons.length}>
          <header><strong>{index + 1}</strong><b>{team?.name ?? `Crew ${index + 1}`}</b>{quote?.allowed && <ShieldCheck size={16} aria-label="Checked" />}</header>
          <div className="dcn-faces">{crew.map(worker => <ShiftPortrait key={worker.id} {...worker} decorative />)}</div>
          <b>{crew.map(worker => worker.name).join(', ') || 'Pick workers'}</b>
          {site?.material ? <div className="dcn-site">
            <DeepClaimResourceIcon resourceId={site.material} decorative />
            <span>{RESOURCE_BY_ID[site.material].name}<small>{worksiteBranch(site)} · {site.y}m deep</small></span>
          </div> : <span><MapPin size={13} /> Site unavailable</span>}
          <small>{row.minutes} min · {quote?.wages ?? costs.entries[index].wage} cr · {costs.entries[index].energy} energy</small>
          {quote?.allowed && <div className="dcn-projection">
            <b>{quote.estimated_yield.min}–{quote.estimated_yield.max} units</b>
            <small>{quote.travel_seconds}s travel · {quote.risk_bps / 100}% delay risk</small>
            {company && <small>Back around {orderClock(new Date(Date.parse(snapshot.server_now) + quote.duration_seconds * 1000).toISOString(), company.timezone)}</small>}
          </div>}
          {reasons.map(reason => <small key={reason} className="dcn-warning">{reason}</small>)}
          {!review?.allowed && <ClaimButton disabled={frozen} aria-label={`Edit crew ${index + 1}`} onClick={() => toggleEditor(index)}>Edit</ClaimButton>}
          {!review && rows.length > 2 && <ClaimButton disabled={frozen} aria-label={`Remove crew ${index + 1}`} onClick={() => apply(rows.filter(item => item !== row))}>Remove</ClaimButton>}
        </article>;
      })}</div>
      {!review && rows.length < Math.min(slots, 4) && <ClaimButton disabled={frozen} onClick={() => {
        apply([...rows, blankRow(sites, rows, props)]);
        toggleEditor(rows.length);
      }}><Plus size={16} /> Add crew</ClaimButton>}
      {!!costs.reserve.length && <p>At camp · {costs.reserve.map(worker => worker.name).join(', ')}</p>}
      {review && !stale && <>
        <div className="dcn-total">
          <span>Storage</span><b>{review.space} needed · {review.free} free</b>
          {review.space > review.free && <ClaimButton onClick={() => open('stores')}>Make room for {review.space - review.free}</ClaimButton>}
        </div>
        {review.allowed && <p><Check size={14} aria-hidden="true" /> All crews depart together. Collect each haul when it returns.</p>}
      </>}
      {!!blockedRows.length && validRows.length >= 2 && <ClaimButton disabled={frozen} onClick={() => apply(validRows)}>Remove blocked rows and review again</ClaimButton>}
      {!!blockedRows.length && validRows.length === 1 && <ClaimButton disabled={frozen} onClick={() => props.onDispatch(validRows[0].worker_ids, 'extract', { x: validRows[0].x, y: validRows[0].y })}>Plan one crew</ClaimButton>}
      {!!away.length && !slots && <ClaimButton disabled={frozen} onClick={() => props.onFollow(away[0].id)}>Follow crew underground</ClaimButton>}
    </>}
  </ClaimDialog>;
}
