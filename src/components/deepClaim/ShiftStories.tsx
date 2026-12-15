import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Layers, ArrowLeft, ArrowRight, Award, BookOpen, Check, Flag, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import type { ShiftProps } from '@/lib/deepClaim/night';
import type { DeepClaimPoint, DeepClaimSnapshot } from '@/lib/deepClaim/types';
import {
  driftChanges, journalFacts, journalKey, landingHeat, markKey, readNotes, validLabel,
  type JournalNotes, type JournalTab, type ProspectPin,
} from '@/lib/deepClaim/shiftStories';
import { ClaimButton, ClaimDialog } from './DeepClaimPrimitives';
import { CLAIM_PROJECT_NAMES, CLAIM_PROJECT_BENEFITS } from './fieldLabels';
import { RESOURCE_ART } from './renderer/artManifest';
import { infrastructureSprite } from './renderer/fieldSprites';
import { DeepClaimEquipmentIcon, DeepClaimPortrait, DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { DeepClaimPortrait as Speaker } from './tutorial/DeepClaimPortrait';
import { DeepClaimWorksitePicker } from './DeepClaimWorksitePicker';
import { worksiteBranch } from './worksiteLabels';
import { claimTargets, siteCrew } from './display';
import './shiftStories.css';

const titles = { whistle: 'A second whistle', page: 'The missing page', landing: 'The last landing' };
const pages = Object.keys(titles) as (keyof typeof titles)[];
const patchLabels = { cleared: 'Drift opener', deep: 'Deep recovery', installed: 'Line builder' };
const position = (site: DeepClaimPoint) => worksiteBranch(site) + ' · ' + site.y + 'm deep';

function loadNotes(key: string) {
  try { return readNotes(key, key ? localStorage.getItem(key) : null); }
  catch { return readNotes('', null); }
}

/** Only cosmetic names and viewed pages are saved on this device. */
// eslint-disable-next-line react-refresh/only-export-components
export function useShiftStories(data?: DeepClaimSnapshot | null) {
  const key = journalKey(data);
  const facts = useMemo(() => journalFacts(data), [data]);
  const initial = useMemo(() => loadNotes(key), [key]);
  const [local, setLocal] = useState({ key, notes: initial, failed: false });
  const notes = local.key === key ? local.notes : initial;
  useEffect(() => {
    if (!key) return;
    function receive(event: StorageEvent) {
      if (event.key === key) setLocal({ key, notes: loadNotes(key), failed: false });
    }
    window.addEventListener('storage',receive);
    return () => window.removeEventListener('storage',receive);
  }, [key]);
  const update = useCallback((patch: Partial<JournalNotes>) => {
    if (!key) return;
    const updated = { ...notes, ...patch };
    let failed = false;
    try { localStorage.setItem(key, JSON.stringify({ key, ...updated })); }
    catch { failed=true; }
    setLocal({ key, notes: updated, failed });
  }, [key,notes]);
  const unread = (tab: JournalTab) => !!facts.stamps[tab] && facts.stamps[tab] !== notes.seen[tab];
  const prospectPins = useMemo(() => notes.pins.filter(pin => facts.tiles.has(markKey(pin))), [notes.pins,facts.tiles]);
  const branch = notes.branch;
  const world = data?.world;
  const namedBranch = useMemo(() => branch && branch.x !== 48 && world &&
    claimTargets({world},'survey').some(site => markKey(site) === markKey(branch)) ? branch : undefined, [branch,world]);
  return { ...facts, update, notes, unread, failed: local.key === key && local.failed,
    hasNews: pages.some(unread) || unread('patches'), namedBranch, prospectPins,
    shiftName: facts.overlap ? notes.shift : undefined };
}
type StoryState = ReturnType<typeof useShiftStories>;
type Props = ShiftProps & { stories: StoryState; locate: (point: DeepClaimPoint) => void; inspect: (id: string) => void };

function day(at: string, data: DeepClaimSnapshot) {
  return new Intl.DateTimeFormat('en-US', { month:'short', day:'numeric', year:'numeric', timeZone:data.company?.timezone }).format(new Date(at));
}

/** Original stamp plates for the tin cover, ledger and cage. */
function Stamp({ kind }: { kind: JournalTab }) {
  return <svg className="dcn-stamp" viewBox="0 0 40 40" shapeRendering="crispEdges" aria-hidden="true">
    <path d="M8 0H32V4H36V8H40V32H36V36H32V40H8V36H4V32H0V8H4V4H8Z" fill="#3a2a23" />
    <path d="M9 2H31V6H34V9H38V31H34V34H31V38H9V34H6V31H2V9H6V6H9Z" fill="#bc8448" />
    <path d="M11 4H29V7H33V11H36V29H33V33H29V36H11V33H7V29H4V11H7V7H11Z" fill="#224442" />
    <path d="M12 4H28V6H12ZM6 11H8V18H6Z" fill="#f8cb75" />
    {kind === 'whistle' ? <>
      <path fill="#a25f3c" d="M9 16H26V13H29V17H32V26H28V30H20V27H17V21H9Z" />
      <path fill="#f5bf64" d="M8 14H26V16H30V24H27V27H21V24H18V19H8ZM22 8H24V12H22ZM13 9H16V12H13ZM29 9H32V12H29Z" />
      <path fill="#67412d" d="M21 18H27V24H21ZM14 14H18V16H14Z" />
    </> : kind === 'page' ? <>
      <path fill="#955e3e" d="M12 10H30V32H12Z" /><path fill="#ffe4aa" d="M10 8H28V30H10Z" />
      <path fill="#657b68" d="M13 12H22V14H13ZM13 16H25V18H13ZM13 26V23H17V20H20V24H24V26Z" />
      <path fill="#d95f40" d="M23 6H27V10H23Z" />
    </> : kind === 'landing' ? <>
      <path fill="#b8c6af" d="M11 9H29V31H11ZM17 5H19V9H17ZM21 5H23V9H21Z" />
      <path fill="#182626" d="M14 12H26V27H14Z" /><path fill="#6d8f7c" d="M17 12H19V27H17ZM21 12H23V27H21Z" />
      <path fill="#ffd276" d="M9 9H31V12H9ZM9 27H31V29H9Z" />
    </> : <path fill="#ffe1a0" d="M18 8H22V13H25V16H32V20H27V23H25V31H22V28H18V31H15V23H13V20H8V16H15V13H18Z" />}
  </svg>;
}

function Whistle({ stories, snapshot }: Props) {
  const { shiftName, overlap, update } = stories;
  const [editing,setEditing] = useState(!shiftName);
  const [name,setName] = useState(shiftName ?? '');
  if (!overlap) return <p className="dcl-note">Send two paid crews at once to hang your first shift tag.</p>;
  return <>
    <div className="dcn-story-talk"><Speaker speaker="gus" expression="proud" /><div>
      <strong>Gus · {day(overlap,snapshot)}</strong>
      <p>{shiftName ? 'There we go. I’ll hang that one by the cage.' : 'Two crews down at once. Been a while since I heard that second whistle. What should I put on the tag?'}</p>
    </div></div>
    {editing ? <>
      <label>Shift name<input autoComplete="off" maxLength={24} placeholder="Name your shift" value={name} onChange={event => setName(event.target.value)} /></label>
      {name.trim() && !validLabel(name.trim()) && <NameHint />}
      <div className="dcn-story-choices">{['First Light','Two Bells','Night Shift'].map(title =>
        <button type="button" key={title} aria-pressed={name===title} onClick={() => setName(title)}>{title}</button>)}</div>
      <ClaimButton primary disabled={!validLabel(name.trim())} onClick={() => { update({ shift:name.trim() }); setEditing(false); }}>Stamp brass tag</ClaimButton>
    </> : <button type="button" className="dcn-story-tag" aria-label={'Rename ' + shiftName} onClick={() => setEditing(true)}>{shiftName}<Pencil size={14} aria-hidden="true" /></button>}
  </>;
}

function MissingPage({ stories: { journal }, snapshot, inspect }: Props) {
  if (!journal) return <p className="dcl-note">Look for a survey journal among your underground finds.</p>;
  const kept = journal.status === 'kept', pending = journal.status === 'pending';
  return <>
    <div className="dcn-story-talk"><Speaker speaker="ivo" expression={kept ? 'amused' : 'neutral'} /><div>
      <strong>Ivo · {day(journal.resolved_at ?? journal.at,snapshot)}</strong>
      <p>{pending ? 'See that smudge? Someone drew the ridge in coal. Can we keep the original?' : kept
        ? 'That ridge is right outside our window. I put the page up beside it.' : journal.status === 'sold'
        ? 'The buyer asked where we found it. I left the depth in the ledger.' : 'We saved the binding. I wrote down where the book turned up.'}</p>
    </div></div>
    {kept && <svg viewBox="0 0 144 44" shapeRendering="crispEdges" className="dcn-story-sketch" role="img" aria-label="Ivo’s charcoal sketch of the ridge, pinned in the office">
      <path fill="#ccad78" d="M0 2H144V42H0Z"/><path fill="#edd7aa" d="M2 3H141V40H2Z"/>
      <path fill="none" stroke="#6b5745" d="M5 33L33 13L42 21L54 17L61 23L84 8L111 24L123 19L137 34M15 31H132M27 20L32 21L34 17L39 19M70 18L80 14L84 17L91 13M42 22L31 31M78 20L64 31M96 17L79 31M100 19L86 31M18 35H56M87 34H127" />
      <path fill="#a44331" d="M69 0H75V6H69Z"/>
    </svg>}
    {pending ? <ClaimButton primary onClick={() => inspect(journal.id)}>Review the journal</ClaimButton> :
      <div className="dcn-story-tag">{kept ? 'Kept' : journal.status === 'sold' ? 'Sold' : 'Salvaged'} · {position(journal)}</div>}
  </>;
}

function Landing({ stories, snapshot, locate }: Props) {
  const { landing, lastLanding, bearer } = stories;
  if (!lastLanding || !landing) return <p className="dcl-note">Bring a crew home from 600m or deeper to earn a cage plaque.</p>;
  const heat = landingHeat(snapshot);
  return <>
    <div className="dcn-story-tag"><span>{landing.y}m · {day(landing.at,snapshot)}<br />{lastLanding.crew}</span></div>
    {bearer && <div className="dcn-story-fit"><DeepClaimPortrait worker={bearer} /><DeepClaimEquipmentIcon archetype="nickel_heatshield" decorative /><span>Heat shield fitted<br /><strong>{bearer.name}</strong></span></div>}
    {heat && <div className="dcn-story-heat"><strong>Same crew today · heat penalty</strong><span>Without cooling <b>{heat.base}%</b></span><span>With current gear &amp; vents <b>{heat.current}%</b></span></div>}
    {stories.tiles.has(markKey(landing)) && <ClaimButton primary onClick={() => locate({x:landing.x,y:landing.y})}>Visit the landing</ClaimButton>}
  </>;
}

function Patches({ stories, snapshot, locate }: Props) {
  if (!stories.patches.length) return <p className="dcl-note">Send a saved team to clear a seam, install an improvement or haul from the Ancient Deep.</p>;
  return <div className="dcn-story-patches">{stories.patches.map(patch => <button type="button" key={patch.kind + patch.id} onClick={() => locate({x:patch.x,y:patch.y})}>
    <Stamp kind="patches" />
    <span><strong>{patchLabels[patch.kind]} · {patch.y}m</strong><small>{day(patch.at,snapshot)}</small>
      <span>{stories.crewNames(patch.worker_ids)}</span></span>
    <MapPin size={18} aria-hidden="true" />
  </button>)}</div>;
}

function NameHint() {
  return <p role="status" className="dcl-note">Start with a letter or number. Spaces, dots, dashes, apostrophes and &amp; are welcome.</p>;
}

function PassageSigns({ choices, point, select }: { choices: DeepClaimPoint[]; point: DeepClaimPoint | null; select: (point: DeepClaimPoint) => void }) {
  const index = choices.findIndex(site => point && markKey(site)===markKey(point));
  return <>
    {choices.length > 8 && <label>Jump to depth<input type="search" inputMode="numeric" placeholder="Meters" onChange={event => {
      const depth = Number(event.target.value);
      if (Number.isInteger(depth) && depth > 0) select(choices.find(site => site.y >= depth) ?? choices[choices.length-1]);
    }} /></label>}
    <div className="dcn-story-steps">
      <ClaimButton disabled={index<=0} aria-label="Previous passage" onClick={() => select(choices[index-1])}><ArrowLeft size={17} aria-hidden="true" /></ClaimButton>
      <span aria-live="polite">{index<0 ? 'Select a passage' : position(choices[index])}<br />{index+1} / {choices.length}</span>
      <ClaimButton disabled={index>=choices.length-1} aria-label="Next passage" onClick={() => select(choices[index+1])}><ArrowRight size={17} aria-hidden="true" /></ClaimButton>
    </div>
  </>;
}

function MapNotes({ stories, snapshot, management, locate, onDispatch }: Props) {
  const { namedBranch, prospectPins, update, tiles } = stories;
  const [editing,setEdit] = useState<'branch'|'pin'|null>(null);
  const [point,select] = useState<DeepClaimPoint | null>(null);
  const [name,setName] = useState('');
  const [goal,setGoal] = useState('');
  const [teamId,setTeamId] = useState<string | null>(null);
  const passages = useMemo(() => claimTargets({ world:snapshot.world }, 'survey').filter(site => site.x !== 48), [snapshot.world]);
  const sites = useMemo(() => claimTargets(snapshot,'extract'), [snapshot]);
  const available = useMemo(() => sites.filter(site => !prospectPins.some(pin => markKey(pin) === markKey(site))), [sites,prospectPins]);
  const branch = editing === 'branch';
  const choices = branch ? passages : available;
  function begin(kind: 'branch'|'pin') {
    setName(kind === 'branch' ? namedBranch?.name ?? '' : '');
    select(kind === 'branch' ? namedBranch ?? passages[0] : available[0]);
    setTeamId(null); setGoal(''); setEdit(kind);
  }
  const canSave = point && choices.some(site => markKey(site) === markKey(point)) && validLabel(name.trim())
    && (branch || (prospectPins.length < 8 && (!goal.trim() || validLabel(goal.trim())) && (!teamId || management.teams.some(team => team.id === teamId))));
  function save() {
    if (!canSave || !point) return;
    const tag = { x:point.x, y:point.y, name:name.trim() };
    update(branch ? { branch:tag } : { pins:[...prospectPins,{ ...tag, goal:goal.trim(),teamId }] });
    setEdit(null);
  }
  if (editing) return <>
    <button type="button" className="dcn-story-back" onClick={() => setEdit(null)}><ArrowLeft size={16} aria-hidden="true" /> Back to pins</button>
    <label>{branch ? 'Branch name' : 'Prospect name'}<input maxLength={24} autoComplete="off" value={name} onChange={event => setName(event.target.value)} placeholder={branch ? 'West Drift' : 'Furnace Hill'} /></label>
    {!branch && <>
      <label>Goal · optional<input maxLength={24} autoComplete="off" value={goal} onChange={event => setGoal(event.target.value)} placeholder="Fuel for the smeltery" /></label>
      {!!management.teams.length && <div className="dcn-story-choices" role="group" aria-label="Preferred crew">
        <button type="button" aria-pressed={!teamId} onClick={() => setTeamId(null)}>Any crew</button>
        {management.teams.map(team => <button type="button" key={team.id} aria-pressed={team.id === teamId} onClick={() => setTeamId(team.id)}>{team.name}</button>)}
      </div>}
    </>}
    {((name.trim() && !validLabel(name.trim())) || (goal.trim() && !validLabel(goal.trim()))) && <NameHint />}
    {branch ? <PassageSigns choices={choices} point={point} select={select} /> : <DeepClaimWorksitePicker world={snapshot.world} sites={choices} mode="extract" selected={choices.find(site => point && markKey(point) === markKey(site)) ?? null} disabled={false} onSelect={select} />}
    <ClaimButton primary disabled={!canSave} onClick={save}><Check size={16} aria-hidden="true" />{branch ? 'Hang branch sign' : 'Save pin'}</ClaimButton>
  </>;
  function card(pin: ProspectPin) {
    const key = markKey(pin);
    const tile = tiles.get(key);
    const team = management.teams.find(team => team.id === pin.teamId);
    const point = { x:pin.x,y:pin.y };
    const why = !tile?.remaining ? 'Cleared' : siteCrew(snapshot,pin) ? 'Crew on site' :
      !sites.some(site => markKey(site) === key) ? 'Route blocked' : pin.teamId && !team ? 'Crew removed' : null;
    return <article className="dcn-story-pin" key={key}>
      <div>{tile?.material ? <DeepClaimResourceIcon resourceId={tile.material} /> : <Flag aria-hidden="true" />}
        <span><strong>{pin.name}</strong><small>{position(pin)}</small>{pin.goal && <small>{pin.goal}</small>}</span>
        <button aria-label={'Remove pin ' + pin.name} type="button" onClick={() => update({pins:prospectPins.filter(other => markKey(other) !== key)})}><Trash2 size={17} aria-hidden="true" /></button>
      </div>
      <div className="dcn-story-choices">
        <button type="button" onClick={() => locate(point)}>Locate</button>
        {why ? <small>{why}</small> : <button type="button" onClick={() => onDispatch(team?.worker_ids ?? [], 'extract', point)}>{team ? 'Plan with ' + team.name : 'Plan shift'}</button>}
      </div>
    </article>;
  }
  return <>
    {passages.length ? <div className="dcn-story-choices">
      {namedBranch && <button type="button" onClick={() => locate({ x:namedBranch.x, y:namedBranch.y })}><MapPin size={15} aria-hidden="true" />{namedBranch.name}</button>}
      <button type="button" onClick={() => begin('branch')}><Flag size={15} aria-hidden="true" />{namedBranch ? 'Edit sign' : 'Name a branch'}</button>
    </div> : <p className="dcl-note">Clear a side passage to hang a branch sign.</p>}
    <div className="dcn-story-counter">Prospect pins · {prospectPins.length}/8</div>
    {prospectPins.length < 8 && (available.length ?
      <ClaimButton primary onClick={() => begin('pin')}><Plus size={16} aria-hidden="true" />Mark a prospect</ClaimButton>
      : <p className="dcl-note">No other reachable deposits to mark.</p>)}
    {prospectPins.map(card)}
  </>;
}

type Change = ReturnType<typeof driftChanges>[number];

/** Cutaway of one surveyed cell. Its ore coverage represents remaining stock,
 * never adjacent undiscovered terrain or a forecast of the next load. */
const Cutaway = memo(function Cutaway({ site:{tile,project}, now }: { site: Change; now: boolean }) {
  const palette = !project && tile.material ? RESOURCE_ART[tile.material] : null;
  const units = now ? tile.remaining : tile.initial_amount;
  const coverage = palette ? Math.ceil(80 * units / tile.initial_amount) : 0;
  return <svg viewBox="0 0 112 54" shapeRendering="crispEdges" aria-hidden="true">
    <rect width="112" height="54" fill="#141c20"/>
    <path fill="#222d30" d="M4 5H108V42H4Z" />
    <path fill="#374342" d="M4 5H108V10H84V13H57V9H30V11H4ZM12 24H34V27H12ZM69 29H94V31H69ZM12 37H27V42H12Z"/>
    <path fill="#675345" d="M0 46H112V54H0ZM0 0H112V6H0ZM0 6H7V46H0ZM103 5H112V49H103Z"/>
    <path fill="#8d7050" d="M0 46H112V48H0ZM7 5H105V7H7ZM4 6H7V42H4ZM103 6H106V43H103Z"/>
    <path fill="#b28554" d="M9 7H13V45H9ZM99 7H102V45H99ZM8 7H26V10H8ZM84 7H102V10H84Z"/>
    <path fill="#3d3839" d="M0 50H28V54H0ZM46 48H91V52H46ZM25 1H59V4H25ZM70 0H100V4H70Z"/>
    <path fill="#e2ac61" d="M16 12H22V20H16Z"/><path fill="#ffec95" d="M17 13H20V18H17Z"/>
    {palette && coverage>0 && <g>
      <rect x={96-coverage} y={8} width={coverage} height={38} fill={palette.dark}/>
      {Array.from({length:5},(_,row) => <g key={row}>
        <rect x={96-coverage} y={9+row*7} width={coverage} height={6} fill={row%2 ? '#52514c' : '#474949'}/>
        {Array.from({length:10},(_,column) => {
          const offset = column*8 + (row*3)%5;
          return offset>=coverage ? null : <g key={column} transform={'translate('+(90-offset)+' '+(9+row*7)+')'}>
            <path fill={palette.mid} d="M0 1H6V5H0Z" /><path fill={palette.light} d="M0 1H4V2H0ZM0 2H1V4H0Z" />
          </g>;
        })}
      </g>)}
    </g>}
    {project && now && <g transform="translate(37 8) scale(2.4)">
      {infrastructureSprite(project.key,project.grade).blocks.map(([fill,x,y,width,height],index) => <rect key={index} {...{fill,x,y,width,height}}/>)}
    </g>}
  </svg>;
});

function DriftReview({snapshot,locate}:Props) {
  const changes = useMemo(() => driftChanges(snapshot),[snapshot]);
  const [selected,setSelected] = useState('');
  const [split,setSplit] = useState(50);
  const site = changes.find(entry => markKey(entry.tile)===selected) ?? changes[0];
  if (!site) return <p className="dcl-note">Mine a deposit or finish an improvement to compare its first survey with today.</p>;
  const {project,tile} = site;
  const before = project ? 'Open passage' : tile.initial_amount+' in seam';
  const after = project ? 'Grade '+project.grade : tile.remaining ? tile.remaining+' left' : 'Cleared';
  const title = (entry:Change) => entry.project ? CLAIM_PROJECT_NAMES[entry.project.key] : RESOURCE_ART[entry.tile.material!].label;
  return <>
    <strong>Review the drift</strong>
    <div className="dcn-story-choices" role="group" aria-label="Changed worksites">
      {changes.map(entry => <button type="button" key={markKey(entry.tile)} aria-label={title(entry)+' · '+position(entry.tile)}
        onClick={() => { setSelected(markKey(entry.tile)); setSplit(50); }} aria-pressed={entry===site}>{title(entry)} · {entry.tile.y}m</button>)}
    </div>
    <div className="dcn-drift-cutaway">
      <Cutaway site={site} now={false} />
      <div style={{clipPath:'inset(0 '+(100-split)+'% 0 0)'}}><Cutaway site={site} now /></div>
      <i style={{left:split+'%'}} aria-hidden="true" />
      <input type="range" min="0" max="100" aria-label="Compare the original site with today"
        aria-valuetext={split===0 ? 'Before' : split===100 ? 'Today' : split+'% of today’s view'} value={split} onChange={event => setSplit(Number(event.target.value))}/>
    </div>
    <div className="dcn-story-choices">
      <button type="button" aria-pressed={split===0} onClick={() => setSplit(0)}>Before · {before}</button>
      <button type="button" aria-pressed={split===100} onClick={() => setSplit(100)}>Today · {after}</button>
    </div>
    <p className="dcl-note">{project ? 'Installed '+day(project.installed_at!,snapshot)+' · '+CLAIM_PROJECT_BENEFITS[project.key] :
      (tile.initial_amount-tile.remaining)+' units mined since discovery'}</p>
    <ClaimButton primary onClick={() => locate({x:tile.x,y:tile.y})}><MapPin size={16} aria-hidden="true"/>{position(tile)}</ClaimButton>
  </>;
}

export function ShiftStories(props: Props) {
  const { stories, onClose } = props;
  const { stamps, unread, notes, update } = stories;
  const [tab, setTab] = useState<JournalTab|'pins'|'drift'>(() => pages.find(unread) ?? (unread('patches') ? 'patches' : 'whistle'));
  const viewing = tab !== 'patches' && tab !== 'pins' && tab !== 'drift';
  useEffect(() => {
    if (tab !== 'pins' && tab !== 'drift' && stamps[tab] && notes.seen[tab] !== stamps[tab]) update({ seen:{...notes.seen,[tab]:stamps[tab]} });
  }, [notes.seen,stamps,tab,update]);
  return <ClaimDialog open title="Office journal" className="dcn-stories" onClose={onClose}
    footer={<div className="dcl-dialog-actions"><ClaimButton onClick={onClose}>Close journal</ClaimButton></div>}>
    <div className="dcn-story-body">
      <div className="dcn-story-switch" role="group" aria-label="Office journal sections">
        <button type="button" aria-pressed={viewing} onClick={() => setTab(pages.find(unread) ?? 'whistle')}><BookOpen size={17} aria-hidden="true" />Stories</button>
        <button type="button" aria-pressed={tab==='pins'} onClick={() => setTab('pins')}><MapPin size={17} aria-hidden="true" />Pins</button>
        <button type="button" aria-pressed={tab==='drift'} onClick={() => setTab('drift')}><Layers size={17} aria-hidden="true" />Drift</button>
        <button type="button" aria-pressed={tab==='patches'} onClick={() => setTab('patches')}><Award size={17} aria-hidden="true" />Patches</button>
      </div>
      {viewing && <div className="dcn-story-shelf" role="group" aria-label="Story pages">
        {pages.map(kind => <button type="button" key={kind} data-earned={!!stamps[kind]} aria-pressed={tab===kind} onClick={() => setTab(kind)}>
          <Stamp kind={kind} />{titles[kind]}{unread(kind) && <b>New</b>}
        </button>)}
      </div>}
      <section className="dcn-story-sheet" key={tab} aria-label={tab==='drift' ? 'Review the drift' : tab==='pins' ? 'Map notes' : tab==='patches' ? 'Crew patches' : titles[tab]}>
        {tab==='whistle' ? <Whistle {...props} /> : tab==='page' ? <MissingPage {...props} /> : tab==='landing' ? <Landing {...props} /> :
          tab==='drift' ? <DriftReview {...props} /> : tab==='patches' ? <Patches {...props} /> : <MapNotes {...props} />}
      </section>
      <p className="dcl-note" role="status">{stories.failed ? 'Storage unavailable. These notes last until you leave.' : 'Names and pins stay on this device.'}</p>
    </div>
  </ClaimDialog>;
}
