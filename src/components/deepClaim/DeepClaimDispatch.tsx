import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Coins, Clock3, GitFork, Lightbulb, ShieldCheck, Sparkles, TriangleAlert, Users, Zap } from 'lucide-react';
import { DURATION_OPTIONS, RESOURCE_BY_ID, SPECIALTY_INFO, STARTER_WORKERS, STAT_INFO } from '@/lib/deepClaim/catalog';
import type { DeepClaimDispatchInput, DeepClaimDuration, DeepClaimMode, DeepClaimPoint, DeepClaimPreview, DeepClaimSnapshot, DeepClaimWorker } from '@/lib/deepClaim/types';
import { DeepClaimInfrastructureIcon, DeepClaimPortrait, DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { ClaimBadge, ClaimButton, ClaimDialog, ClaimMeter } from './DeepClaimPrimitives';
import { claimIntroAvailable, claimTargets, siteCrew } from './display';
import { TutorialHelp, useDeepClaimTutorialEvents, useTutorialView } from './tutorial/events';
import { DeepClaimWorksitePicker } from './DeepClaimWorksitePicker';
import { worksiteBranch, worksiteName } from './worksiteLabels';
import { availableLanes, type SplitSeed } from '@/lib/deepClaim/split';
import type { DeepClaimDispatchDraft } from '@/lib/deepClaim/nextShiftPlan';
import { operationAdvice, preferredSurveySite } from '@/lib/deepClaim/operationAdvice';
import { DeepClaimOperationPicker } from './DeepClaimOperationPicker';
import { compareLoadouts, type LoadoutRequest } from '@/lib/deepClaim/loadout';
import './deepClaimOperationAdvice.css';
import './deepClaimLoadout.css';

import { CLAIM_OPERATION_NAMES, CLAIM_PROJECT_NAMES, CLAIM_PROJECT_BENEFITS } from './fieldLabels';
type InfrastructureKey = keyof typeof CLAIM_PROJECT_NAMES;

const focus = {
  extract: ['mining', 'logistics'], explore: ['geology', 'mining'],
  survey: ['geology', 'safety'], infrastructure: ['engineering', 'safety'],
} as const;

function WorkerCard({ worker, mode, selected, full, cost, frozen, onToggle }: {
  worker: DeepClaimWorker; mode: DeepClaimMode; selected: boolean; full: boolean;
  cost: number; frozen: boolean; onToggle: () => void;
}) {
  const reason = worker.assigned_job_id ? 'On a shift' : worker.energy < cost ? `Needs ${cost} energy` : '';
  const [primary, secondary] = focus[mode];
  const stats = `${STAT_INFO[primary].name} ${worker.stats[primary]} · ${STAT_INFO[secondary].name} ${worker.stats[secondary]}`;
  const description = useId();
  return <label className="dcl-worker-choice" data-selected={selected} data-unavailable={!!reason}>
    <input type="checkbox" aria-label={`Send ${worker.name}`} aria-describedby={description} checked={selected}
      disabled={frozen || !selected && (full || !!reason)} onChange={onToggle} />
    <DeepClaimPortrait worker={worker} />
    <span id={description}>
      <strong>{worker.name}</strong>
      <small>{SPECIALTY_INFO[worker.specialty].name}{worker.wage != null && ` · ${worker.wage * cost} cr`}</small>
      <small className="dcl-loadout-stats">{stats}</small>
      <small>{reason || `${worker.energy}/6 energy`}</small>
      <ClaimMeter value={worker.energy} max={6} label={`${worker.name} energy`} tone={reason ? 'red' : 'green'} />
    </span>
  </label>;
}

function CrewTactics({ snapshot, target, mode, minutes, project, tutorial, workers, frozen, onApply }: LoadoutRequest & {
  workers: string[]; frozen: boolean; onApply: (ids: string[], duration: DeepClaimDuration) => void;
}) {
  const compare = useMemo(() => compareLoadouts({ snapshot, target, mode, minutes, project, tutorial }),
    [snapshot, target, mode, minutes, project, tutorial]);
  const shorter = useMemo(() => {
    if (!target || mode !== 'extract' || minutes === 20 || tutorial) return;
    const remaining = snapshot.world?.tiles.find(tile => tile.x === target.x && tile.y === target.y)?.remaining;
    if (!remaining) return;
    const plan = compareLoadouts({ snapshot, target, mode, minutes: 20, project, tutorial });
    return plan?.best?.grade === remaining ? plan.best : undefined;
  }, [snapshot, target, mode, minutes, project, tutorial]);
  const current = compare?.current?.(workers);
  const quick = shorter && (!current || shorter.wage <= current.wage && shorter.energy <= current.energy) ? shorter : null;
  const full = compare?.best;
  const suggestion = quick ?? (current === full ? compare?.solo : full);
  const offer = suggestion && (quick || suggestion !== current) ? suggestion : undefined;
  const names = offer && snapshot.workers.filter(worker => offer.ids.includes(worker.id)).map(worker => worker.name).join(', ');
  const action = quick ? 'Use Quick' : offer?.ids.length === 1 ? 'Go solo' : 'Use crew';
  const reason = quick ? '20 min may clear the seam' : offer === compare?.solo && full !== offer ? 'Save crew energy' :
    tutorial ? 'Same starter haul' : { survey: 'Scout team', infrastructure: 'Build team', extract: 'Best haul', explore: 'Frontier team' }[mode];
  const id = useId();
  // The induction has a fixed haul. Choosing who earns XP is the meaningful trade-off.
  if (tutorial && compare) {
    const firstCrew = STARTER_WORKERS.flatMap(({name,specialty}) => {
      const worker = snapshot.workers.find(item => item.name === name && item.specialty === specialty && !item.assigned_job_id && item.energy >= 1);
      return worker ? [worker.id] : [];
    });
    const ivo = snapshot.workers.find(worker => worker.name === 'Ivo Vale' && firstCrew.includes(worker.id));
    const solo = ivo && compare.current?.([ivo.id]);
    const all = firstCrew.length === 3 && compare.current?.(firstCrew);
    if (solo && all) return <div className="dcl-crew-tactics" role="group" aria-label="First shift options">
      <div className="dcl-loadout-current">
        <strong>Same haul either way</strong>
        <span><DeepClaimResourceIcon resourceId="coal" decorative className="h-5 w-5" />10 coal</span>
        <span><DeepClaimResourceIcon resourceId="stone" decorative className="h-5 w-5" />12 stone</span>
      </div>
      <div className="dcl-loadout-current">
        {[solo, all].map(choice => {
          const active = workers.length === choice.ids.length && choice.ids.every(id => workers.includes(id));
          return <ClaimButton key={choice.ids.length} className="is-small flex-1" primary={active} aria-pressed={active}
            disabled={frozen || choice.wage > (snapshot.company?.cash ?? 0)}
            onClick={() => onApply(choice.ids, 20)}>{choice.ids.length === 1 ? 'Ivo solo' : 'Full crew'} · {choice.wage} cr</ClaimButton>;
        })}
      </div>
      <p>Each miner you send spends 1 energy and gains 12 XP. Those at camp keep their energy and miss this XP.</p>
    </div>;
  }
  if (!compare && !offer) return null;
  return <div className="dcl-crew-tactics">
    {current && <div className="dcl-loadout-current" aria-live="polite">
      <strong>{current.impact}</strong>
      <span><Coins size={13} aria-hidden="true" />{current.wage} cr wages</span>
      <span><Zap size={13} aria-hidden="true" />{current.energy} total<span className="sr-only"> energy</span></span>
    </div>}
    {offer ? <div className="dcl-loadout-suggestion">
      <div id={id}>
        <strong><Sparkles size={13} aria-hidden="true" />{reason}</strong>
        <span>{names}</span>
        <small>{offer.impact} · {offer.wage} cr · {offer.energy} energy</small>
      </div>
      <ClaimButton className="is-small" aria-describedby={id} disabled={frozen}
        onClick={() => onApply(offer.ids, quick ? 20 : minutes)}>{action}</ClaimButton>
    </div> : compare?.reason && <p>{compare.reason}</p>}
  </div>;
}

const stageLabels = { travel: 'Travel', setup: 'Setup', haul: 'Haul', return: 'Return' };
const workLabels = { extract: 'Mine', explore: 'Dig', infrastructure: 'Build', survey: 'Scout' };
function ShiftClock({ quote, mode }: { quote: DeepClaimPreview; mode: DeepClaimMode }) {
  if (!quote.allowed || !quote.stages.length) return null;
  const stageTime = (seconds: number) => seconds < 60 ? `${seconds}s` :
    `${Math.floor(seconds / 60)}m${seconds % 60 ? ` ${seconds % 60}s` : ''}`;
  const arrival = new Date(quote.projected_completion_at);
  return <div className="dcl-shift-clock" role="group" aria-label="Shift timeline">
    <div><strong>Estimated return</strong><time dateTime={quote.projected_completion_at}>
      {arrival.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: quote.duration_seconds < 60 ? '2-digit' : undefined })}
    </time></div>
    <div className="dcl-shift-track" aria-hidden="true">
      {quote.stages.map(stage => <i key={stage.key} data-stage={stage.key} style={{ flexGrow: stage.duration_seconds }} />)}
    </div>
    <ol>{quote.stages.map(({ key, duration_seconds }) => <li key={key} data-stage={key}>
      <span>{key === 'work' ? workLabels[mode] : stageLabels[key]}</span>
      <b aria-label={`${duration_seconds} seconds`}>{stageTime(duration_seconds)}</b>
    </li>)}</ol>
  </div>;
}

export function DeepClaimDispatch({ snapshot, initialTarget, initialMode, initialPlan, initialWorkers,
  initialProject, initialMinutes: requestedMinutes, onSplit, readOnly, busy, onClose, preview, dispatch }: {
  snapshot: DeepClaimSnapshot; initialTarget: DeepClaimPoint | null; initialMode: DeepClaimMode; readOnly: boolean; busy: boolean;
  initialPlan?: DeepClaimDispatchDraft;
  initialWorkers?: string[]; initialProject?: string; initialMinutes?: DeepClaimDuration;
  onSplit?: (plan: SplitSeed) => void;
  onClose: () => void; preview: (input: DeepClaimDispatchInput) => Promise<DeepClaimPreview>;
  dispatch: (input: DeepClaimDispatchInput, revision?: number) => Promise<DeepClaimSnapshot>;
}) {
  const tutorialEvents = useDeepClaimTutorialEvents();
  const field = snapshot.schema_version >= 3;
  const introAvailable = claimIntroAvailable(snapshot);
  const [mode, setMode] = useState(initialMode);
  const induction = !initialPlan?.ordinary && introAvailable && initialMode === 'extract'
    && initialTarget?.x === 47 && initialTarget?.y === 1 && (!requestedMinutes || requestedMinutes === 20);
  const initialMinutes = induction ? 20 : DURATION_OPTIONS.find(option => option.minutes === (requestedMinutes ?? initialPlan?.durationMinutes))?.minutes ?? 20;
  const [workers, setWorkers] = useState(() => {
    // A saved team is an explicit roster. Keep tired or busy members visible for
    // editing, and never quietly replace or partially launch a missing team.
    if (initialWorkers) {
      const unique = new Set(initialWorkers);
      return unique.size <= 3 && unique.size === initialWorkers.length &&
        initialWorkers.every(id => snapshot.workers.some(worker => worker.id === id)) ? [...initialWorkers] : [];
    }
    const energy = DURATION_OPTIONS.find(option => option.minutes === initialMinutes)!.energy;
    if (!initialPlan) return snapshot.workers.filter(worker => !worker.assigned_job_id && worker.energy >= energy).slice(0, 3).map(worker => worker.id);
    const eligible = new Set(snapshot.workers.filter(worker => !worker.assigned_job_id && worker.energy >= energy).map(worker => worker.id));
    return [...new Set(initialPlan.workerIds)].filter(id => eligible.has(id)).slice(0, 3);
  });
  const [target, setTarget] = useState<DeepClaimPoint | null>(() => {
    if (initialTarget) return initialTarget;
    const choices = claimTargets(snapshot, initialMode);
    return initialMode === 'survey'
      ? preferredSurveySite(choices, snapshot.world, snapshot.workers.filter(worker => workers.includes(worker.id)), initialMinutes)
      : choices[0] ?? null;
  });
  const [crewOpen, setCrewOpen] = useState(!field || !workers.length);
  const [crewPage, setCrewPage] = useState(0);
  const [minutes, setMinutes] = useState<DeepClaimDuration>(initialMinutes);
  const [project, setProject] = useState<InfrastructureKey>(() =>
    initialProject && Object.prototype.hasOwnProperty.call(CLAIM_PROJECT_NAMES, initialProject) ? initialProject as InfrastructureKey : 'supports');
  const [tutorial, setTutorial] = useState(induction);
  const [estimate, setEstimate] = useState<{ result: DeepClaimPreview; request: string } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const loadout = useRef<HTMLElement>(null);
  function jumpToCrew() {
    const panel = body.current, group = loadout.current;
    if (!panel || !group) return;
    panel.scrollTop += group.getBoundingClientRect().top - panel.getBoundingClientRect().top - 4;
    group.focus({ preventScroll: true });
  }
  const [openingRevision] = useState(snapshot.revision);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const actionInFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [conditionsOpen, setConditionsOpen] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (tutorial && !introAvailable) {
      setTutorial(false); setEstimate(null); setError(''); setConditionsOpen(false);
    }
  }, [tutorial, introAvailable]);
  const targets = useMemo(() => claimTargets({ world: snapshot.world, infrastructure: snapshot.infrastructure, expeditions: snapshot.expeditions }, mode), [snapshot.world, snapshot.infrastructure, snapshot.expeditions, mode]);
  const revealed = useMemo(() => new Map(snapshot.world?.tiles.map(tile => [`${tile.x}:${tile.y}`, tile]) ?? []), [snapshot.world]);
  const offList = target && !targets.some(point => point.x === target.x && point.y === target.y);
  const sites = useMemo(() => offList ? [target, ...targets] : targets, [offList, target, targets]);
  const frozen = readOnly || busy || checking || sending;
  const input: DeepClaimDispatchInput | null = target ? { worker_ids: [...workers].sort(), mode, target_x: target.x, target_y: target.y, duration_minutes: minutes, tutorial, ...(field ? { infrastructure_key: mode === 'infrastructure' ? project : null } : {}) } : null;
  // A refresh can revoke the introductory shift while the preview request is in flight.
  // Never associate its quote with an ordinary preset, even on the same seam.
  const request = JSON.stringify([snapshot.company?.id, input]);
  const quote = estimate?.request === request ? estimate.result : null;
  const lostTarget = !!offList && (openingRevision !== snapshot.revision || !!siteCrew(snapshot, target));
  const stale = !!quote && (quote.company_revision < snapshot.revision || lostTarget);
  const quoteReasons = [...new Set(quote?.reasons ?? [])];
  const reviewed = field && !!quote?.allowed && !stale;
  const auxiliary = mode === 'survey' || mode === 'infrastructure';
  const selected = useMemo(() => snapshot.workers.filter(worker => workers.includes(worker.id)), [snapshot.workers, workers]);
  const advice = useMemo(() => operationAdvice({ mode, target, world: snapshot.world, infrastructure: snapshot.infrastructure, quote: stale ? null : quote, project, minutes, workers: selected }), [mode, target, snapshot.world, snapshot.infrastructure, quote, stale, project, minutes, selected]);
  const energyNeeded = tutorial ? 1 : DURATION_OPTIONS.find(option => option.minutes === minutes)!.energy;
  const teams = snapshot.management?.unlocked && snapshot.management.revision === snapshot.revision
    ? snapshot.management.teams : [];
  const canSplit = !!onSplit && !tutorial && mode === 'extract' && !offList && targets.length >= 2
    && snapshot.management?.unlocked && snapshot.management.revision === snapshot.revision
    && availableLanes(snapshot) >= 2 && snapshot.workers.filter(worker => !worker.assigned_job_id && worker.energy > 0).length >= 2
    && !snapshot.expeditions.some(job => job.status === 'ready') && !snapshot.production_jobs?.some(job => job.status === 'ready')
    && (snapshot.discovery_summary?.pending ?? 0) < (snapshot.field_catalog?.caps.pending_dispatch ?? 24)
    && !!snapshot.company && snapshot.company.warehouse_used < snapshot.company.warehouse_capacity;
  const missingCrew = selected.length !== workers.length;
  const assignedWorker = selected.find(worker => worker.assigned_job_id);
  const tiredWorker = selected.find(worker => worker.energy < energyNeeded);
  const crewIssue = missingCrew ? 'A selected employee is no longer available.'
    : assignedWorker ? `${assignedWorker.name} is already on a shift.`
    : tiredWorker ? `${tiredWorker.name} needs ${energyNeeded} energy for this shift.` : '';
  useTutorialView('dispatch_opened', { mode }, `dispatch:${mode}`);
  useTutorialView('quote_reviewed', quote ? { mode, allowed: quote.allowed, company_revision: quote.company_revision } : null,
    `quote:${quote?.server_now}:${quote?.company_revision}:${quote?.allowed}`);
  useLayoutEffect(() => {
    if (!field || !body.current) return;
    if (error || (quote && (!quote.allowed || stale))) body.current.scrollTop = body.current.scrollHeight;
    else if (reviewed) body.current.scrollTop = 0;
  }, [field, reviewed, quote, stale, error]);
  const pages = Math.max(1, Math.ceil(snapshot.workers.length / 6));
  const currentPage = Math.min(crewPage, pages - 1);
  const change = (callback: () => void) => { callback(); setEstimate(null); setError(''); setConditionsOpen(false); };
  async function review() {
    if (!input || lostTarget || !workers.length || crewIssue || frozen || actionInFlight.current) return;
    actionInFlight.current = true;
    setChecking(true); setError('');
    try {
      const result = await preview(input);
      if (mounted.current) {
        setEstimate({ result, request });
        if (result.allowed) setCrewOpen(false);
      }
    }
    catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : 'Could not verify this shift. Try again.'); }
    finally { actionInFlight.current = false; if (mounted.current) setChecking(false); }
  }
  async function confirm() {
    if (!input || !quote?.allowed || stale || crewIssue || frozen || actionInFlight.current) return;
    actionInFlight.current = true;
    setSending(true); setError('');
    try { await dispatch(input, quote.company_revision); if (mounted.current) onClose(); }
    catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : 'Dispatch could not be confirmed. Check the saved action before trying again.'); }
    finally { actionInFlight.current = false; if (mounted.current) setSending(false); }
  }
  const title = CLAIM_OPERATION_NAMES[mode];
  return <ClaimDialog open onClose={onClose} busy={checking || sending || busy} title={title} description="" className={`dcl-dispatch-dialog ${field ? 'is-field-operation' : ''}`} headerActions={<TutorialHelp lessonId={mode === 'survey' ? 'field.survey' : mode === 'infrastructure' ? 'field.infrastructure' : 'beginner.plan'} label="Dispatch" />}>
    <div ref={body} className="dcl-dispatch-body" data-dc-tutorial="dispatch-plan">
      {!reviewed && <>
        <DeepClaimOperationPicker value={mode} includeSupport={field} disabled={frozen} onChange={value => { if (mode === value) return; change(() => { setMode(value); setTutorial(false); const choices = claimTargets(snapshot, value); setTarget(current => current && choices.some(site => site.x === current.x && site.y === current.y) ? current : value === 'survey' ? preferredSurveySite(choices, snapshot.world, selected, minutes) : choices[0] ?? null); }); }} />
        <DeepClaimWorksitePicker key={mode} world={snapshot.world} sites={sites} selected={target} mode={mode} disabled={frozen} surveyWorkers={selected} minutes={minutes} onSelect={point => change(() => { setTarget(point); tutorialEvents.emit('worksite_inspected', { mode, record_id: `${point.x}:${point.y}`, view: 'dispatch' }); if (point.x !== 47 || point.y !== 1) setTutorial(false); })} />
        {mode === 'infrastructure' && <section data-dc-tutorial="field-infrastructure" role="group" aria-label="Infrastructure project"><h3>Project</h3><div className="dcl-choice-grid">{Object.entries(CLAIM_PROJECT_NAMES).map(([key, name]) => <button type="button" className="dcl-choice" key={key} data-dc-project={key} aria-pressed={project === key} disabled={frozen} onClick={() => change(() => setProject(key as InfrastructureKey))}><span className="dcl-choice-art"><DeepClaimInfrastructureIcon infrastructureKey={key as InfrastructureKey} decorative /></span><span className="dcl-choice-copy"><strong>{name}</strong><small>{CLAIM_PROJECT_BENEFITS[key as InfrastructureKey]}</small></span></button>)}</div></section>}
        <div className="dcl-duration-picker" data-dc-tutorial="dispatch-duration" role="group" aria-label="Shift duration">{DURATION_OPTIONS.map((option, index) => <button type="button" key={option.minutes} data-dc-duration={option.minutes} aria-pressed={!tutorial && minutes === option.minutes} disabled={frozen} onClick={() => change(() => { setMinutes(option.minutes); setTutorial(false); })}><b>{mode === 'infrastructure' ? `Grade ${index + 1}` : mode === 'survey' ? ['Local', 'Wide', 'Thorough'][index] : option.label}</b><span>{option.minutes} min</span><small><Zap size={10} aria-hidden="true" />{option.energy} each</small></button>)}</div>
        {introAvailable && !initialPlan?.ordinary && !auxiliary && <label className="dcl-intro-shift" data-dc-tutorial="dispatch-induction"><input type="checkbox" checked={tutorial} disabled={frozen} onChange={event => change(() => { setTutorial(event.target.checked); if (event.target.checked) { setMinutes(20); setMode('extract'); setTarget({ x: 47, y: 1 }); } })} /><span><strong>First shift · 30 seconds</strong><small>1m starter seam · once per company · 1 energy each</small></span></label>}
        {field && <section className="dcl-loadout" ref={loadout} tabIndex={-1} aria-label="Crew plan" data-dc-tutorial="dispatch-crew">
          <div className="dcl-selected-crew" role="group" aria-label="Selected crew">
            <div>{selected.length ? selected.map(worker => <span key={worker.id} data-tired={worker.energy < energyNeeded || !!worker.assigned_job_id}>
              <DeepClaimPortrait worker={worker} /><b title={worker.name}>{worker.name}</b>
              <small><Zap size={10} aria-hidden="true" />{worker.assigned_job_id ? 'Busy' : `${worker.energy}/6`}</small>
            </span>) : <p>No crew selected</p>}</div>
            <ClaimButton className="is-small" disabled={frozen || !workers.length} onClick={() => {
              if (crewOpen && workers.length) tutorialEvents.emit('crew_selected', { mode, quantity: workers.length });
              setCrewOpen(value => !value);
            }} aria-expanded={crewOpen || !workers.length}>
              <Users size={14} aria-hidden="true" />{crewOpen || !workers.length ? 'Done' : 'Change crew'}
            </ClaimButton>
          </div>
          {canSplit && <div className="dcl-loadout-suggestion">
            <div><strong><GitFork size={14} aria-hidden="true" />Two seams at once</strong>
              <small>{availableLanes(snapshot)} open slots · Compare two crews</small>
            </div>
            <ClaimButton className="is-small" disabled={frozen} onClick={() => onSplit?.({
              target:target && { x:target.x, y:target.y }, workerIds:[...workers], durationMinutes:minutes,
            })}>Split crew</ClaimButton>
          </div>}
          {(crewOpen || !workers.length) && !!teams.length && <div className="dcl-loadout-current" role="group" aria-label="Saved crews">
            {teams.map(team => {
              const teamWorkers = team.worker_ids.map(id => snapshot.workers.find(item => item.id === id));
              const issue = teamWorkers.some(person => !person) ? 'Roster changed'
                : teamWorkers.some(person => person.assigned_job_id) ? 'On shift'
                  : teamWorkers.some(person => person.energy < energyNeeded) ? 'Low energy' : '';
              return <ClaimButton key={team.id} className="is-small" disabled={frozen || !!issue}
                aria-pressed={team.worker_ids.length === workers.length && team.worker_ids.every(id => workers.includes(id))}
                onClick={() => change(() => {
                  setWorkers([...team.worker_ids]); setCrewPage(0); setCrewOpen(false);
                  tutorialEvents.emit('crew_selected', { mode, quantity:team.worker_ids.length });
                })}>{team.name}{issue && ` · ${issue}`}</ClaimButton>;
            })}
          </div>}
          <CrewTactics snapshot={snapshot} mode={mode} target={lostTarget ? null : target} minutes={minutes} project={project}
            tutorial={tutorial} workers={workers} frozen={frozen} onApply={(ids, duration) => change(() => {
              setMinutes(duration);
              setWorkers(ids);
              setCrewPage(0);
              tutorialEvents.emit('crew_selected', { mode, quantity: ids.length });
            })} />
        </section>}
        {(crewOpen || !workers.length) && <fieldset className={`dcl-worker-picker ${field ? 'is-paged' : ''}`} data-dc-tutorial={field ? undefined : 'dispatch-crew'}>
          <legend>Your crew <small>{workers.length}/3 selected</small></legend>
          {snapshot.workers.slice(currentPage * 6, currentPage * 6 + 6).map(worker =>
            <WorkerCard key={worker.id} worker={worker} mode={mode} selected={workers.includes(worker.id)} full={workers.length >= 3}
              cost={energyNeeded} frozen={frozen} onToggle={() => change(() => {
                const next = workers.includes(worker.id) ? workers.filter(id => id !== worker.id) : [...workers, worker.id];
                setWorkers(next);
                if (!next.length) setCrewOpen(true);
                tutorialEvents.emit('crew_selected', { worker_id: worker.id, quantity: next.length, mode });
              })} />)}
          {pages > 1 && <div className="dcl-crew-pagination">
            <ClaimButton className="is-small" aria-label="Previous crew page" disabled={frozen || currentPage === 0} onClick={() => setCrewPage(currentPage - 1)}>
              <ArrowLeft size={15} aria-hidden="true" />
            </ClaimButton>
            <span aria-live="polite">Crew {currentPage + 1}/{pages}</span>
            <ClaimButton className="is-small" aria-label="Next crew page" disabled={frozen || currentPage === pages - 1} onClick={() => setCrewPage(currentPage + 1)}>
              <ArrowRight size={15} aria-hidden="true" />
            </ClaimButton>
          </div>}
        </fieldset>}
      </>}
      {lostTarget && <p className="dcl-note" role="alert">That site is no longer open. Choose another worksite.</p>}
      <section className="dcl-operation-advice" data-dc-operation-advice data-tone={advice.tone} role="status" aria-atomic="true">{advice.tone === 'caution' ? <TriangleAlert size={18} aria-hidden="true" /> : <Lightbulb size={18} aria-hidden="true" />}<div><strong>{advice.heading}</strong><p>{advice.detail}</p></div></section>
      {reviewed && <div className="dcl-reviewed-operation"><ClaimBadge>{target ? `${worksiteName(target, mode, revealed)} · ${target.y}m · ${worksiteBranch(target)}` : CLAIM_OPERATION_NAMES[mode]}</ClaimBadge><div>{selected.map(worker => <DeepClaimPortrait key={worker.id} worker={worker} />)}<span>{selected.length} crew · {tutorial ? 'Introduction' : `${minutes} min preset`}</span></div></div>}
      {quote && <section className="dcl-dispatch-quote" data-dc-tutorial="dispatch-quote" aria-label="Verified dispatch estimate"><header><ShieldCheck size={16} aria-hidden="true" /><strong>Shift estimate</strong><ClaimBadge tone={quote.risk_level === 'high' ? 'red' : quote.risk_level === 'moderate' ? 'brass' : 'green'}>{quote.risk_level} risk</ClaimBadge></header>
        <ShiftClock quote={quote} mode={mode} />
        <dl><div><dt><Coins size={12} aria-hidden="true" />Wages now</dt><dd>{quote.wages.toLocaleString()} cr</dd></div><div><dt><Zap size={12} aria-hidden="true" />Crew energy</dt><dd>{quote.energy_per_worker} each</dd></div><div><dt><Clock3 size={12} aria-hidden="true" />{field ? 'Base shift' : 'Shift length'}</dt><dd>{quote.duration_seconds < 60 ? `${quote.duration_seconds}s` : `${Math.round(quote.duration_seconds / 60)} min`}</dd></div>{!auxiliary && <><div><dt>Estimated haul</dt><dd>{quote.estimated_yield.min}–{quote.estimated_yield.max}</dd></div><div><dt>Cargo capacity</dt><dd>{quote.cargo_capacity} units</dd></div></>}<div><dt>Supported depth</dt><dd>{quote.accessible_depth}m</dd></div>{mode === 'infrastructure' && quote.operation_cost != null && <div><dt>Project fee now</dt><dd>{quote.operation_cost} cr</dd></div>}{quote.survey && <><div><dt>Survey radius</dt><dd>{quote.survey.radius} tiles</dd></div><div><dt>Reveal limit</dt><dd>Up to {quote.survey.tile_limit} tiles</dd></div></>}</dl>
        {quote.installation && <div className="dcl-installation-quote"><DeepClaimInfrastructureIcon infrastructureKey={quote.installation.key} grade={quote.installation.grade} decorative /><div><strong>{CLAIM_PROJECT_NAMES[quote.installation.key]} · grade {quote.installation.grade}</strong><p>{quote.installation.radius}-tile radius · {quote.installation.strength}{quote.installation.key === 'rail' ? '% on covered route' : ' percentage points protection'}</p></div></div>}
        {!!Object.keys(quote.materials_cost ?? {}).length && <div className="dcl-material-costs" aria-label="Project materials consumed now">{Object.entries(quote.materials_cost ?? {}).map(([key, count]) => <span key={key}><DeepClaimResourceIcon resourceId={key as keyof NonNullable<DeepClaimPreview['materials_cost']>} decorative /><b>{count}</b>{RESOURCE_BY_ID[key as keyof NonNullable<DeepClaimPreview['materials_cost']>].name}</span>)}</div>}
        {quote.expected_resources.length > 0 && !auxiliary && <div className="dcl-expected-resources">{quote.expected_resources.map(resource => <span key={resource}><DeepClaimResourceIcon resourceId={resource} decorative />{RESOURCE_BY_ID[resource].name}</span>)}</div>}
        {quote.deep_modifiers && <section className={quote.deep_modifiers.lift_discount_percent > 0 || quote.deep_modifiers.thermal_load_percent > 0 ? "dcl-deep-modifiers" : "dcl-compact-facts"} aria-label="Heat and lift modifiers">{quote.deep_modifiers.lift_discount_percent === 0 && quote.deep_modifiers.thermal_load_percent === 0 ? <><span><Clock3 size={14} aria-hidden="true" />Standard travel</span><span><ShieldCheck size={14} aria-hidden="true" />No heat penalty</span></> : <><div><span>Powered lift</span><strong>{quote.deep_modifiers.lift_discount_percent}% route saving</strong><small>Known, constructed shaft travel only.</small></div><div><span>Heat</span><strong>{quote.deep_modifiers.heat_penalty_percent}% work penalty</strong><small>Reduced output. No cargo or crew is lost.</small></div>{quote.deep_modifiers.thermal_load_percent > 0 && <p>Productive work: {quote.deep_modifiers.effective_work_seconds}s of {quote.deep_modifiers.raw_work_seconds}s. Same elapsed work stage.</p>}</>}</section>}
        {quote.conditions ? <><div className="dcl-condition-summary" data-dc-tutorial="dispatch-conditions"><strong>{quote.conditions.incident_chance_percent}% delay chance</strong><span>{quote.conditions.max_delay_seconds ? `Up to ${quote.conditions.max_delay_seconds}s extra` : 'No incident delay'}</span><button type="button" aria-expanded={conditionsOpen} onClick={() => { if (!conditionsOpen) tutorialEvents.emit('quote_reviewed', { mode, allowed: quote.allowed, view: 'conditions', company_revision: quote.company_revision }); setConditionsOpen(value => !value); }}>Conditions<ChevronDown size={13} aria-hidden="true" /></button></div>{conditionsOpen && <div className="dcl-condition-details"><dl><div><dt>Instability</dt><dd>{quote.conditions.instability}/3</dd></div><div><dt>Gas</dt><dd>{quote.conditions.gas}/3</dd></div><div><dt>Water</dt><dd>{quote.conditions.water}/3</dd></div><div><dt>Route transport bonus</dt><dd>{quote.conditions.transport_bonus_percent}% bonus</dd></div></dl>{quote.deep_modifiers && quote.deep_modifiers.thermal_load_percent > 0 && <><h4>Heat protection</h4><dl><div><dt>Heat load</dt><dd>{quote.deep_modifiers.thermal_load_percent}%</dd></div><div><dt>Crew Engineering</dt><dd>−{quote.deep_modifiers.engineering_mitigation_percent}%</dd></div><div><dt>Installed ventilation</dt><dd>−{quote.deep_modifiers.ventilation_mitigation_percent}%</dd></div><div><dt>Working heat shields</dt><dd>−{quote.deep_modifiers.gear_mitigation_percent}%</dd></div></dl><p>Protection is fixed at dispatch; only working gear on this crew counts. Survey and installation crews do not lose work to heat.</p></>}<p>Crew safety and installed protection included. Incidents delay setup; no workers, tunnels or resources are lost.</p><p>{quote.conditions.infrastructure_ids.length} installed {quote.conditions.infrastructure_ids.length === 1 ? 'project applies' : 'projects apply'}. Later changes affect future shifts.</p></div>}</> : <p>Yield varies. Estimate includes crew, safety and cargo capacity.</p>}
        {field && <p className="dcl-reserve-note">{mode === 'infrastructure' && quote.allowed
          ? <>Cash committed now: {quote.wages + (quote.operation_cost ?? 0)} cr. Listed materials are consumed. Keep 2 cr operating reserve.</>
          : <>{quote.allowed ? 'Due at dispatch' : 'Required'} · {quote.wages + (quote.operation_cost ?? 0)} cr{snapshot.company && quote.company_revision === snapshot.revision && quote.allowed && <> · {snapshot.company.cash - quote.wages - (quote.operation_cost ?? 0)} cr left</>}</>}</p>}
        {quoteReasons.length > 0 && <ul className="dcl-blocked-reasons">{quoteReasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
      </section>}
      {stale && <p className="dcl-note">Your camp changed. Review this shift again before confirming.</p>}
      {crewIssue && <div className="dcl-note" role="status" aria-label="Crew availability"><p>{crewIssue}</p>{missingCrew && <ClaimButton className="is-small" disabled={frozen} onClick={() => change(() => { setWorkers(selected.map(worker => worker.id)); setCrewOpen(true); })}>Remove unavailable crew</ClaimButton>}</div>}
      {readOnly && <p className="dcl-note">Reconnect or confirm the saved action before dispatching.</p>}
      {error && <p className="dcl-error" role="alert">{error}</p>}
    </div>
    <div className="dcl-dialog-actions dcl-dispatch-footer">
      {reviewed && <div className="dcl-commit-cost" role="group" aria-label="Confirmed shift cost">
        <span><Coins size={14} aria-hidden />{quote.wages + (quote.operation_cost ?? 0)} cr now</span>
        <span><Zap size={14} aria-hidden />{quote.energy_per_worker} energy each</span>
        {Object.entries(quote.materials_cost ?? {}).map(([key, amount]) => <span key={key}>{amount} {RESOURCE_BY_ID[key as keyof typeof RESOURCE_BY_ID].name}</span>)}
      </div>}
      <ClaimButton onClick={() => { if (reviewed) setEstimate(null); else onClose(); }} disabled={checking || sending || busy}>{reviewed ? 'Edit plan' : 'Back'}</ClaimButton>
      {field && !reviewed && <ClaimButton className="dcl-crew-jump" onClick={jumpToCrew} aria-label="Jump to crew plan">
        <Users size={15} aria-hidden />{crewIssue ? 'Fix crew' : 'Crew ' + workers.length}
      </ClaimButton>}
      {quote?.allowed && !stale ? <ClaimButton primary pending={sending} disabled={readOnly || busy || !!crewIssue} data-dc-tutorial="dispatch-confirm" onClick={() => void confirm()}>Dispatch crew<ArrowRight size={15} aria-hidden="true" /></ClaimButton> : <ClaimButton primary pending={checking} disabled={readOnly || busy || !input || lostTarget || !workers.length || !!crewIssue} data-dc-tutorial="dispatch-review" onClick={() => void review()}>Review dispatch</ClaimButton>}</div>
  </ClaimDialog>;
}
