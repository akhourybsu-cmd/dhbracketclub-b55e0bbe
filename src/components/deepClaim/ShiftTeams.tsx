import { useMemo, useRef, useState } from 'react';
import { Award, BedDouble, Check, ChevronRight, Coins, Gem, Lamp, Pickaxe, Plus, Settings, TrainFront, TramFront, UserPlus, Zap } from 'lucide-react';
import { RESOURCE_BY_ID, SPECIALTY_INFO, STAT_INFO, TRAIT_INFO } from '@/lib/deepClaim/catalog';
import { availableLanes, compareApplicant, hireSummary, siteKey, splitSites } from '@/lib/deepClaim/split';
import type { ShiftBadge, ShiftProps, ShiftTeam } from '@/lib/deepClaim/night';
import { DEEP_CLAIM_STAT_IDS, type DeepClaimCandidate, type DeepClaimMode, type DeepClaimSnapshot, type DeepClaimSpecialty } from '@/lib/deepClaim/types';
import { ShiftPortrait } from './renderer/ShiftPortrait';
import { ClaimButton, ClaimDialog } from './DeepClaimPrimitives';
import { CLAIM_OPERATION_NAMES } from './fieldLabels';
import { DeepClaimWorksitePicker } from './DeepClaimWorksitePicker';
import { orderClock } from './shiftManagerPlan';
import { worksiteBranch } from './worksiteLabels';
import './shiftCrews.css';

const badges = { pick: Pickaxe, lamp: Lamp, cart: TramFront, gear: Settings, crystal: Gem, rail: TrainFront };
const badgeIds = Object.keys(badges) as ShiftBadge[];
type TeamCard = { id?: string; version?: number; name: string; badge: ShiftBadge; mode: DeepClaimMode | null };
type View = 'teams' | 'edit' | 'hire' | 'review' | 'delete';
const empty = (): TeamCard => ({ name: '', badge: 'pick', mode: null });

function CrewIdentity({ card, change }: { card: TeamCard; change: (card: TeamCard) => void }) {
  return <section className="dcn-identity">
    <label>Crew name<input value={card.name} onChange={event => change({ ...card, name: event.target.value })}
      maxLength={24} autoComplete="off" placeholder="Lantern" /></label>
    <div className="dcn-group dcn-badges" role="group" aria-label="Crew badge">
      {badgeIds.map(badge => {
        const Icon = badges[badge];
        return <button type="button" key={badge} aria-label={badge + ' badge'} aria-pressed={card.badge === badge}
          onClick={() => change({ ...card, badge })}><Icon size={19} aria-hidden="true" /></button>;
      })}
    </div>
    <details><summary>{card.mode ? CLAIM_OPERATION_NAMES[card.mode] : 'Preferred job · Any'}</summary>
      <div className="dcn-group" role="group" aria-label="Preferred job">
        {[null, ...Object.keys(CLAIM_OPERATION_NAMES) as DeepClaimMode[]].map(mode =>
          <button key={mode ?? 'any'} type="button" aria-pressed={card.mode === mode} onClick={() => change({ ...card, mode })}>
            {mode ? CLAIM_OPERATION_NAMES[mode] : 'Any'}
          </button>)}
      </div>
    </details>
  </section>;
}

function Tryout({ snapshot, chosen }: { snapshot: DeepClaimSnapshot; chosen: DeepClaimCandidate[] }) {
  const sites = useMemo(() => splitSites(snapshot), [snapshot]);
  const [target, setTarget] = useState('');
  const site = sites.find(item => siteKey(item) === target) ?? sites[0];
  const [view, setView] = useState(false);
  const trials = useMemo(() => !site || !view ? [] : chosen.map(person =>
    ({ name: person.name, quote: compareApplicant(snapshot, site, person) })), [snapshot, view, chosen, site]);
  if (!site?.material || !chosen.length) return null;
  return <section className="dcn-trial">
    <ClaimButton aria-expanded={view} onClick={() => setView(!view)}>{view ? 'Close comparison' : 'Compare at a seam'}</ClaimButton>
    {view && <>
      <DeepClaimWorksitePicker mode="extract" world={snapshot.world} sites={sites} selected={site} disabled={false} onSelect={point => setTarget(siteKey(point))} />
      <h3>Solo Quick · {RESOURCE_BY_ID[site.material].name}</h3>
      {trials.map(({ name, quote }) => <p key={name}><b>{name}</b> · {quote ? `~${quote.units} units` : 'Needs a longer shift'}</p>)}
      {trials[0]?.quote?.other && <p>On staff · {trials[0].quote.other.name} · ~{trials[0].quote.other.units} units</p>}
      <small>Estimates only. No wages or energy spent.</small>
    </>}
  </section>;
}

function Applicants({ props, selected, change, review }: {
  props: ShiftProps; selected: DeepClaimCandidate[]; change: (people: DeepClaimCandidate[]) => void; review: boolean;
}) {
  const { snapshot, management, open } = props;
  const offers = [...(snapshot.candidates ?? []), ...(management.specialist ? [management.specialist] : [])];
  const totals = hireSummary(snapshot, selected);
  const next = SPECIALTY_INFO[management.next_specialist as DeepClaimSpecialty]?.name;
  const free = availableLanes(snapshot);
  const rested = snapshot.workers.filter(person => !person.assigned_job_id && person.energy > 0).length;
  const office = snapshot.buildings.find(item => item.key === 'mine_office');
  return <>
    {!review && <div className="dcn-people">{offers.map(person => {
      const checked = selected.some(worker => worker.id === person.id);
      const special = management.specialist?.id === person.id;
      return <button type="button" key={person.id} aria-pressed={checked} disabled={!checked && (person.hired || selected.length === 3)}
        onClick={() => change(checked ? selected.filter(candidate => candidate.id !== person.id) : [...selected, person])}>
        <ShiftPortrait {...person} decorative /><span>
          <b>{person.name}</b><small>{SPECIALTY_INFO[person.specialty].name}{special && ' · Specialist'}</small>
          <small>{person.hired ? 'Hired' : `${person.hire_cost} cr · ${person.wage}/energy`}</small>
        </span>{checked && <Check size={13} aria-hidden="true" />}
      </button>;
    })}</div>}
    {!review && (management.specialist ? <>
      {next && <small>Tomorrow’s specialist · {next}</small>}
      <details><summary>Weekly specialist rotation</summary><p>Mon Miner · Tue Hauler · Wed Surveyor · Thu Engineer · Fri Miner · Sat Hauler · Sun Surveyor</p></details>
    </> : <ClaimButton disabled={props.busy} onClick={() => open('quarters')}>Quarters II · Add a specialist offer</ClaimButton>)}
    {selected.map(person => <details key={person.id} className="dcn-candidate">
      <summary><ShiftPortrait {...person} decorative /><b>{person.name}</b> · {person.hire_cost} cr</summary>
      <p>{SPECIALTY_INFO[person.specialty].name} · {person.wage} cr per energy</p>
      <dl>{DEEP_CLAIM_STAT_IDS.map(stat => <div key={stat}><dt>{STAT_INFO[stat].name}</dt><dd>{person.stats[stat]}</dd></div>)}</dl>
      {person.traits.map(trait => <p key={trait}><b>{TRAIT_INFO[trait]?.name ?? trait}</b> · {TRAIT_INFO[trait]?.description}</p>)}
    </details>)}
    {!!selected.length && <>
      <div className="dcn-total"><span>Hire now</span><b>{totals.fees} cr</b>
        <span>Cash on hand</span><b>{snapshot.company?.cash} cr</b>
        <span>Daily energy added</span><b>+{6 * selected.length}</b>
        <span>Bed space</span><b>{totals.shortage ? `Need ${totals.shortage} more ${totals.shortage === 1 ? 'bed' : 'beds'}` : `${totals.occupied}/${totals.beds} after hire`}</b>
        <span>Quick wages</span><b>{totals.wage} cr</b>
        <span>Standard wages</span><b>{2 * totals.wage} cr</b>
        <span>Deep wages</span><b>{3 * totals.wage} cr</b>
      </div>
      {totals.shortage > 0 ? <>
        {totals.withHousing != null && <p>{totals.housing} cr housing + {totals.fees} cr hiring + 2 cr reserve · {totals.withHousing} cr</p>}
        <ClaimButton disabled={props.busy} onClick={() => open('quarters')}>{totals.housing ? 'Upgrade quarters' : 'View quarters'}</ClaimButton>
      </> : totals.missing > 0 ? <p className="dcn-warning">Need {totals.missing} more cr to keep 2 cr in reserve.</p> :
        <p>Hiring and the first Quick shift cost {totals.fees + totals.wage} cr. Wages are paid at dispatch.</p>}
      {free <= rested ? <p>New hires can rotate in. {free ? 'Your rested workers already cover every open slot.' : 'Every Office slot is busy.'}</p> :
        <p>You have {free - rested} more open slots than rested workers.</p>}
      {office?.upgrade_cost && free <= rested && <ClaimButton disabled={props.busy} onClick={() => open('office')}>Add an Office slot · {office.upgrade_cost} cr</ClaimButton>}
    </>}
    {!review && <Tryout snapshot={snapshot} chosen={selected} />}
  </>;
}

export function ShiftTeams(props: ShiftProps & { onWorker?: (id: string) => void }) {
  const { snapshot, management, busy, disabled, command, onClose, open, onDispatch, onWorker, onFollow } = props;
  const { workers, company } = snapshot;
  const { teams, specialist, unlocked } = management;
  const [view, setView] = useState<View>('teams');
  const [card, setCard] = useState<TeamCard>(empty);
  const [members, setMembers] = useState<string[]>([]);
  const [applicants, setApplicants] = useState<DeepClaimCandidate[]>([]);
  const [revision, setRevision] = useState(snapshot.revision);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');
  const [pending, setPending] = useState(false);
  const flight = useRef(false);
  const frozen = busy || pending;
  const offers = [...(snapshot.candidates ?? []), ...(specialist ? [specialist] : [])];
  const expired = applicants.some(candidate => !offers.some(offer => offer.id === candidate.id && !offer.hired &&
    candidate.operating_day === offer.operating_day && candidate.hire_cost === offer.hire_cost && candidate.wage === offer.wage));
  const solo = applicants.length === 1 && applicants[0].id === specialist?.id;
  const capacity = !card.id && teams.length >= 6;
  const validName = /^[A-Za-z0-9][A-Za-z0-9 .'-]{0,23}$/.test(card.name.trim()) && !teams.some(team => team.id !== card.id && team.name.toLowerCase() === card.name.trim().toLowerCase());
  const stale = (view === 'review' || view === 'delete') && revision !== snapshot.revision;
  const old = card.id && !teams.some(team => team.id === card.id && team.version === card.version);
  const totals = hireSummary(snapshot, applicants);
  const canHire = unlocked && management.purchases && !expired && !totals.shortage && !totals.missing &&
    (solo || applicants.length >= 2 && !capacity && validName);
  const canSave = unlocked && !!members.length && !old && !capacity && validName && members.every(id => workers.some(person => person.id === id));
  const writable = !disabled && !frozen && !stale && management.revision === snapshot.revision;
  const active = snapshot.expeditions.filter(job => job.status === 'active');
  const slots = availableLanes(snapshot);
  const beds = company?.worker_capacity ?? 3;
  const title = { teams: 'Teams', edit: card.id ? 'Edit crew' : 'New crew', hire: 'Hire a crew', review: 'Review hire', delete: 'Remove crew' }[view];
  function change(next: View) {
    setView(next); setError(''); setReceipt(''); setRevision(snapshot.revision);
  }
  function begin(next: 'hire' | 'edit', team?: ShiftTeam) {
    change(next); setMembers(team?.worker_ids ?? []); setApplicants([]);
    setCard(team ? { id: team.id, version: team.version, badge: team.badge, name: team.name, mode: team.mode } : empty());
  }
  function back() {
    if (view === 'teams') onClose();
    else change(view === 'review' ? 'hire' : view === 'delete' ? 'edit' : 'teams');
  }
  async function submit() {
    if (!writable || flight.current || (view === 'review' ? !canHire : view === 'edit' ? !canSave : view !== 'delete' || old)) return;
    flight.current = true; setPending(true); setError('');
    const identity = { ...card, name: card.name.trim() };
    try {
      if (view === 'delete') await command('delete_team', { id: card.id, version: card.version });
      else if (view === 'review') await command('hire_team', { ...(solo ? {} : identity), candidate_ids: applicants.map(person => person.id) });
      else await command('save_team', { ...identity, worker_ids: members });
      change('teams');
      setReceipt(view === 'review' ? `${applicants.map(person => person.name).join(' & ')} joined · ${totals.fees} cr paid` :
        view === 'edit' ? `${identity.name} saved` : `${identity.name} removed`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The Office could not confirm the change. Try again.');
    } finally { setPending(false); flight.current = false; }
  }
  return <ClaimDialog key={view} open onClose={back} title={title} busy={frozen} className="dcn-crews"
    footerNote={error ? <p role="alert">{error}</p> : stale || old ? <p role="alert">Camp changed. Go back and check again.</p> :
      view === 'hire' && applicants.length > 0 ? <div className="dcn-costs">
        <span><Coins size={14} />{totals.fees} cr</span><span><BedDouble size={15} />{totals.shortage ? `Need ${totals.shortage} more ${totals.shortage === 1 ? 'bed' : 'beds'}` : `${totals.occupied}/${beds} beds`}</span>
      </div> : undefined}
    footer={<div className="dcl-dialog-actions">
      <ClaimButton disabled={frozen} onClick={back}>{view === 'teams' ? 'Close' : 'Back'}</ClaimButton>
      {view === 'teams' ? <ClaimButton primary disabled={frozen || !unlocked} onClick={() => open('split')}>Split crew</ClaimButton>
        : view === 'hire' ? <ClaimButton primary disabled={!writable || !canHire} onClick={() => change('review')}>Review hire</ClaimButton>
        : view === 'edit' ? <ClaimButton primary disabled={!writable || !canSave} pending={pending} onClick={() => void submit()}>Save crew</ClaimButton>
        : <ClaimButton primary={view === 'review'} danger={view === 'delete'} disabled={!writable || (view === 'review' && !canHire)} pending={pending}
          onClick={() => void submit()}>{view === 'review' ? `Hire · ${totals.fees} cr` : 'Remove crew'}</ClaimButton>}
    </div>}>
    {view === 'teams' && <>
      {receipt && <p className="dcn-success" role="status">{receipt}</p>}
      <div className="dcn-costs">
        <span><BedDouble size={15} />{workers.length}/{beds} beds</span>
        <span><Zap size={14} />{workers.reduce((sum, worker) => sum + worker.energy, 0)} energy</span>
        <span>{active.length}/{company?.crew_slots} slots out</span>
      </div>
      <div className="dcl-dialog-actions">
        <ClaimButton onClick={() => open('staff')}>Staff</ClaimButton>
        <ClaimButton onClick={() => open('hire')}>Hire one</ClaimButton>
      </div>
      {!unlocked && <p>Store your first haul to save and split crews.</p>}
      {active.map(job => {
        const tile = snapshot.world?.tiles.find(item => siteKey(item) === siteKey(job.target));
        return <ClaimButton className="dcn-follow" key={job.id} onClick={() => onFollow(job.id)}>
          <span>{workers.filter(person => job.worker_ids.includes(person.id)).map(person => person.name).join(', ')}
            <small>{job.mode === 'extract' && tile?.material ? RESOURCE_BY_ID[tile.material].name : CLAIM_OPERATION_NAMES[job.mode]} · {worksiteBranch(job.target)} · {job.target.y}m</small>
            <small>Back {orderClock(job.completes_at, company?.timezone ?? 'America/New_York')}</small>
          </span><ChevronRight size={15} />
        </ClaimButton>;
      })}
      {!slots && <ClaimButton onClick={() => open('office')}>Office full · Review slots</ClaimButton>}
      {workers.length >= beds && <ClaimButton onClick={() => open('quarters')}>A new worker needs a bed · Quarters</ClaimButton>}
      <div className="dcl-dialog-actions">
        <ClaimButton onClick={() => begin('edit')} disabled={frozen || !unlocked || teams.length >= 6}><Plus size={16} /> New crew</ClaimButton>
        <ClaimButton onClick={() => begin('hire')} disabled={frozen || !unlocked || !management.purchases}><UserPlus size={16} /> Hire a crew</ClaimButton>
      </div>
      <h3>Saved crews · {teams.length}/6</h3>
      {!teams.length && <p>Save one to three workers under a brass tag. You can put a worker on several rosters.</p>}
      {!!teams.length && !management.stories?.patches?.length && <small>Clear a seam, install an improvement or bring back a deep haul to earn a patch.</small>}
      {teams.map(team => {
        const Icon = badges[team.badge];
        const patches = management.stories?.patches?.filter(patch => patch.team_id === team.id) ?? [];
        const crew = team.worker_ids.map(id => workers.find(worker => worker.id === id)).filter(Boolean);
        return <article key={team.id} className="dcn-tag">
          <header><Icon size={20} /><b>{team.name}</b><small>{team.mode ? CLAIM_OPERATION_NAMES[team.mode] : 'Any job'}</small></header>
          <div className="dcn-members">{crew.map(worker =>
            <button type="button" key={worker.id} onClick={() => onWorker ? onWorker(worker.id) : open('staff')}>
              <ShiftPortrait {...worker} decorative /><span>{worker.name}</span>
              <small>{worker.assigned_job_id ? 'On shift' : `${worker.energy} energy`}</small>
            </button>)}</div>
          {patches.map(patch => <details key={patch.kind}>
            <summary><Award size={16} aria-hidden="true"/>{patch.kind === 'deep' ? 'Deep recovery' : patch.kind === 'installed' ? 'Line builder' : 'Drift opener'}</summary>
            <p>{worksiteBranch(patch)} · {patch.y}m · {new Date(patch.at).toLocaleDateString(undefined, { timeZone: company?.timezone })}</p>
            <small>{patch.worker_ids.map(id => workers.find(worker => worker.id === id)?.name).filter(Boolean).join(', ')}</small>
          </details>)}
          <div className="dcl-dialog-actions">
            <ClaimButton disabled={frozen} aria-label={`Edit ${team.name}`} onClick={() => begin('edit', team)}>Edit</ClaimButton>
            <ClaimButton primary disabled={frozen} aria-label={`Plan shift for ${team.name}`} onClick={() => onDispatch(team.worker_ids, team.mode ?? 'extract')}>Plan shift</ClaimButton>
          </div>
        </article>;
      })}
    </>}
    {view === 'delete' && <p>Remove {card.name} from your saved crews? Your workers stay on payroll and signed shifts keep their original crew.</p>}
    {view === 'edit' && <>
      <CrewIdentity card={card} change={setCard} />
      <h3>Workers · {members.length}/3</h3>
      <div className="dcn-people">{workers.map(worker => {
        const picked = members.includes(worker.id);
        return <button key={worker.id} type="button" aria-pressed={picked} disabled={frozen || !picked && members.length === 3}
          onClick={() => setMembers(picked ? members.filter(id => id !== worker.id) : [...members, worker.id])}>
          <ShiftPortrait {...worker} decorative />
          <span><b>{worker.name}</b><small>{SPECIALTY_INFO[worker.specialty].name}</small>
            <small>{worker.assigned_job_id ? 'On shift' : `${worker.energy} energy`}</small></span>
        </button>;
      })}</div>
      {card.id && <ClaimButton danger disabled={frozen || !!old} onClick={() => change('delete')}>Remove crew</ClaimButton>}
    </>}
    {(view === 'hire' || view === 'review') && <>
      {view === 'hire' && <p>Pick two or three applicants. A visiting specialist can also join alone.</p>}
      {expired && <p role="alert" className="dcn-warning">These offers changed. Check today’s names and prices before hiring.</p>}
      {expired && view === 'hire' && <ClaimButton onClick={() => setApplicants([])}>Clear old offers</ClaimButton>}
      <Applicants props={props} selected={applicants} change={setApplicants} review={view === 'review'} />
      {view === 'hire' && !solo && applicants.length >= 2 && <CrewIdentity card={card} change={setCard} />}
      {view === 'review' && !solo && <p>Save as <b>{card.name.trim()}</b> · {card.mode ? CLAIM_OPERATION_NAMES[card.mode] : 'Any job'}</p>}
      {view === 'hire' && capacity && !solo && <p>Six crews saved. Remove a tag before saving another team.</p>}
    </>}
    {(view === 'edit' || view === 'hire' && applicants.length >= 2) && !validName &&
      <small>{card.name.trim() ? 'Start with a letter or number. Use a unique name with spaces, periods, hyphens or apostrophes.' : 'Give your crew a name.'}</small>}
  </ClaimDialog>;
}
