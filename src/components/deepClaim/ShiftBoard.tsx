import { useState } from 'react';
import { BookOpen, ChevronRight, ClipboardList, Hammer, MapPinned, PackageOpen, Pickaxe, Plus, Split, Users } from 'lucide-react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { activeShifts } from '@/lib/deepClaim/crewPresentation';
import type { ShiftProps } from '@/lib/deepClaim/night';
import type { DeepClaimBuildingId, DeepClaimSnapshot } from '@/lib/deepClaim/types';
import { ClaimButton, ClaimDialog } from './DeepClaimPrimitives';
import { DeepClaimPortrait as Gus } from './tutorial/DeepClaimPortrait';
import { ShiftPortrait } from './renderer/ShiftPortrait';
import { DeepClaimExpeditionCard } from './DeepClaimExpeditionCard';
import { ShiftInvestments } from './ShiftInvestments';
import { claimTimeLeft } from './display';
import { operationCardModel } from './operationCard';
import './shiftBoard.css';

export type BoardView = 'board' | 'teams' | 'split' | 'manager' | 'storage' | 'stories' | 'routes' | 'yard' | 'recap';
interface ActiveProps {
  snapshot: DeepClaimSnapshot;
  now: number;
  followed: string | null;
  onFollow: (jobId: string) => void;
  onJob: (id: string) => void;
  onRefresh: () => void;
}

export function ShiftRail({ snapshot, now, followed, onFollow, onJob, onRefresh, board, dispatch, assay, go }: ActiveProps & {
  go: (page: BoardView) => void; board: () => void; dispatch: () => void; assay?: () => void;
}) {
  const wide = useMediaQuery('(min-width: 960px) and (min-height: 560px)');
  const crews = activeShifts(snapshot.expeditions);
  const ready = snapshot.expeditions.filter(job => job.status === 'ready');
  const finished = snapshot.production_jobs?.find(job => job.status === 'ready');
  const job = crews.find(item => item.id === followed) ?? crews[0] ?? ready[0];
  if (!job) return null;
  const card = operationCardModel(snapshot, job, now);
  const focus = (delta: number) => onFollow(crews[(crews.indexOf(job) + delta + crews.length) % crews.length].id);
  const free = (snapshot.company?.crew_slots ?? 1) - crews.length;
  const name = card.crew.map(worker => worker.name.split(' ')[0]).join(' + ');
  const next = ready[0] ?? finished;
  const resting = wide ? snapshot.workers.filter(worker => !worker.assigned_job_id) : [];
  const manager = snapshot.management?.order;
  return <div className="dcn-rail">
    <div className="dcn-keys" role="group" aria-label={crews.length + ' crews working'} onKeyDown={e => {
      if (!crews.length || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      focus(e.key === 'ArrowRight' ? 1 : -1);
    }}>
      {crews.map((item,i) => {
        const lead = snapshot.workers.find(w => w.id === item.worker_ids[0]);
        return <button key={item.id} type="button" aria-pressed={job.id === item.id}
          aria-label={'Follow crew ' + (i+1) + ' · ' + (lead?.name ?? '') + ' · ' + item.target.y + ' m'}
          onClick={() => onFollow(item.id)}>{lead && <ShiftPortrait {...lead} decorative />}C{i+1}</button>;
      })}
      {!next && free > 0 && <button type="button" className="dcn-empty" onClick={dispatch} aria-label="Dispatch another crew"><Plus size={15} />{free} open</button>}
      {assay && <button className="dcn-assay" type="button" onClick={assay} aria-label="Play Assay Bench">Assay</button>}
    </div>
    {wide && <div className="dcn-desk">
      <DeepClaimExpeditionCard snapshot={snapshot} job={job} now={now} onRefresh={onRefresh}
        onFollow={item => onFollow(item.id)} followed={job.id === followed} onCollect={() => onJob(job.id)}/>
      {!!resting.length && <>
        <h3>At camp · {resting.length}</h3>
        <div className="dcn-home">{resting.map(worker => <button type="button" key={worker.id}
          onClick={() => go('teams')} aria-label={worker.name + ', ' + worker.energy + ' energy · Teams'}>
          <ShiftPortrait {...worker} decorative/><span>{worker.name.split(' ')[0]}<small>{worker.energy} EN</small></span>
        </button>)}</div>
      </>}
      <h3>Shift desk</h3>
      <div className="dcn-tasks">
        <button type="button" onClick={() => go('storage')}><PackageOpen/><span>Dock<small>{snapshot.company?.warehouse_used} stored</small></span></button>
        <button type="button" onClick={() => go('manager')}><ShiftPortrait name="Ruth Calder" pose={manager?.status==='working'?'writing':'listening'} decorative/>
          <span>Ruth<small>{manager?.status==='working'?'On duty':manager?.status==='held'?'On hold':'Orders'}</small></span></button>
        <button type="button" onClick={() => go('routes')}><MapPinned/><span>Haul routes</span></button>
        <button type="button" onClick={() => go('stories')}><BookOpen/><span>Journal</span></button>
      </div>
    </div>}
    <div className="dcn-rail-info">
      {!wide && <button type="button" onClick={board} aria-label={'Shift details · ' + name}>
        <b>{name || card.title}</b>
        <span>{card.status} · {job.target.y} m{job.status === 'active' && !card.canCheckReturn && ' · ' + claimTimeLeft(job.completes_at,now)}</span>
        <i style={{width:card.fraction + '%'}} />
      </button>}
      {next && (!wide || job.id!==next.id) ? <ClaimButton primary onClick={() => onJob(next.id)}>{ready.length ? 'Open haul' : 'Collect goods'}</ClaimButton> :
        <ClaimButton onClick={card.canCheckReturn ? onRefresh : board}>{card.canCheckReturn ? 'Sync' : wide ? 'Open shift board' : 'Details'}<ChevronRight size={14} /></ClaimButton>}
    </div>
  </div>;
}

export function ShiftBoard({ snapshot, management, now, followed, onJob, onRefresh, onFollow, open, onClose, disabled, busy, command,
  go, build, news, recap, goal }: ShiftProps & ActiveProps & {
    go: (page: BoardView) => void; build: (key: DeepClaimBuildingId) => void;
    news: boolean; recap: boolean; goal: () => void;
  }) {
  const [confirm, setConfirm] = useState(false);
  const [failure, setFailure] = useState('');
  const company = snapshot.company!;
  const active = activeShifts(snapshot.expeditions);
  const ready = snapshot.expeditions.filter(job => job.status === 'ready');
  const production = snapshot.production_jobs?.filter(job => job.status === 'ready') ?? [];
  const waiting = ready.length + production.length;
  const home = snapshot.workers.filter(person => !person.assigned_job_id && person.energy > 0);
  const free = company.crew_slots - active.length;
  const level = (key: DeepClaimBuildingId) => snapshot.buildings.find(b => b.key === key)?.level ?? 0;
  const first = management.unlocked && company.crew_slots === 1 && !level('smeltery') && level('warehouse') === 1;
  const canSplit = free > 1 && home.length > 1 && management.unlocked;
  const manager = management.order;
  const occupied = manager?.status === 'working' || manager?.status === 'wrapping';
  const message = waiting ? 'Let’s clear the landing. Check the loads before we send anyone back down.' :
    !management.unlocked ? 'Bring that first load home. Then we can start putting crews together.' :
    !free ? 'The cages are out. You’ve got time to plan a shorter haul.' :
    !home.length ? 'Everyone’s either working or out of steam. Check the crew book before you hire.' :
    canSplit ? 'Two seams, two crews. Give each a different face and we’ll keep both lifts moving.' :
    !active.length && company.crew_slots === 1 ? 'Give me a bigger office and I’ll put a second crew on the board.' :
    'We’ve got a spot on the board. Who’s going down?';
  const summary = active.length + '/' + company.crew_slots + ' crews out · ' + home.length + ' ready · ' + company.cash.toLocaleString() + ' cr';
  const move = (id: string) => onFollow(id);
  return <ClaimDialog open title="Shift board" description={summary} busy={busy} onClose={onClose} className="dcn-shift-board"
    footer={<div className="dcl-dialog-actions"><ClaimButton onClick={goal}>Company plan</ClaimButton>
      {waiting ? <ClaimButton primary onClick={() => onJob((ready[0] ?? production[0]).id)}>Collect · {waiting}</ClaimButton> :
        canSplit ? <ClaimButton primary onClick={() => go('split')}><Split size={16}/>Split crew</ClaimButton> :
        free && home.length ? <ClaimButton primary onClick={() => open('mine')}><Pickaxe size={16}/>Plan shift</ClaimButton> :
        <ClaimButton primary onClick={() => go('routes')}>Plan route</ClaimButton>}
    </div>}>
    <div className="dcn-gus"><Gus speaker="gus" decorative/><span><b>Gus</b>{message}</span></div>
    {recap && <ClaimButton primary onClick={() => go('recap')}><BookOpen size={16}/>Read Ruth’s shift report</ClaimButton>}
    {first && <ShiftInvestments snapshot={snapshot} onBuild={build} onSell={() => open('stores')} />}
    {!!home.length && <div className="dcn-home" aria-label="Available workers">{home.map(worker =>
      <button key={worker.id} type="button" onClick={() => open('staff')} aria-label={worker.name + ', ' + worker.energy + ' energy'}>
        <ShiftPortrait {...worker} decorative/><span>{worker.name.split(' ')[0]}<small>{worker.energy} EN</small></span>
      </button>)}</div>}
    <div className="dcn-tasks">
      <button type="button" onClick={() => go('teams')}><Users/><span>Teams<small>{management.teams.length} saved · Hire</small></span></button>
      <button type="button" onClick={() => go('manager')}><ShiftPortrait name="Ruth Calder" pose={occupied ? 'writing':'listening'} decorative/>
        <span>Ruth Calder<small>{occupied ? 'On duty · Review' : manager?.status === 'held' ? 'Order held' : management.manager_level ? 'Shift orders' : 'Shift manager'}</small></span></button>
      <button type="button" onClick={() => go('storage')}><PackageOpen/><span>Loading dock<small>{waiting ? waiting + ' to check' : 'Store on return'}</small></span></button>
      <button type="button" onClick={() => go('yard')}><Hammer/><span>The Yard<small>Plan production</small></span></button>
      <button type="button" onClick={() => go('routes')}><MapPinned/><span>Haul routes<small>Compare travel</small></span></button>
      <button type="button" onClick={() => go('stories')}><BookOpen/><span>Journal<small>{news ? 'New entry' : 'Pins & patches'}</small></span></button>
      {management.unlocked && !canSplit && <button type="button" onClick={() => go('split')}><Split/><span>Split crew<small>{free} slots open</small></span></button>}
      {management.events.length > 0 && <button type="button" onClick={() => go('recap')}><ClipboardList/><span>Reports<small>Ruth’s ledger</small></span></button>}
    </div>
    {management.office4 && management.purchases && company.crew_slots === 3 && <div className="dcl-note">
      <p>Office IV · Four crews. Requires Quarters III, Long Shift Training and 2 cr left over.</p>
      <ClaimButton disabled={busy || disabled} onClick={async () => {
        if (!confirm) { setConfirm(true); return; }
        try { await command('upgrade_office', {}); }
        catch (error) { setConfirm(false); setFailure(error instanceof Error ? error.message : 'Recheck the office.'); }
      }}>{confirm ? 'Confirm · 3,600 cr' : 'Review Office IV'}</ClaimButton>
      {failure && <p role="alert">{failure}</p>}
    </div>}
    <div className="dcn-jobs">{[...ready,...active].map(job => <DeepClaimExpeditionCard key={job.id} job={job} snapshot={snapshot} now={now}
      followed={followed === job.id} onFollow={item => move(item.id)} onRefresh={onRefresh} onCollect={() => onJob(job.id)} />)}</div>
    {!!production.length && <ClaimButton onClick={() => onJob(production[0].id)}>Review workshop · {production.length}</ClaimButton>}
  </ClaimDialog>;
}
