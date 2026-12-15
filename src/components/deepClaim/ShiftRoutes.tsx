import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Pin, PinOff } from 'lucide-react';
import type { ShiftProps } from '@/lib/deepClaim/night';
import type { DeepClaimDuration, DeepClaimPoint, DeepClaimPreview, DeepClaimResourceId } from '@/lib/deepClaim/types';
import { RESOURCE_BY_ID } from '@/lib/deepClaim/catalog';
import { previewDeepClaim } from '@/lib/deepClaim/service';
import { compareHaulRoute, sameSite, type HaulPlan, type RouteComparison, type RouteProject } from '@/lib/deepClaim/shiftRoute';
import { DeepClaimWorksitePicker } from './DeepClaimWorksitePicker';
import { ClaimButton, ClaimDialog, ClaimEmpty } from './DeepClaimPrimitives';
import { DeepClaimInfrastructureIcon, DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { worksiteBranch } from './worksiteLabels';
import { claimTargets, siteCrew } from './display';
import { ShiftPortrait } from './renderer/ShiftPortrait';
import { CLAIM_PROJECT_NAMES } from './fieldLabels';
import './shiftRoutes.css';

interface RouteProps extends ShiftProps {
  initialTarget?: DeepClaimPoint;
  onBuild?: (point: DeepClaimPoint, project: RouteProject, workerId: string, minutes: DeepClaimDuration) => void;
}
const minutesOptions: DeepClaimDuration[] = [20, 60, 180];
const coordinates = (p: DeepClaimPoint) => `${p.y}m · ${worksiteBranch(p)}`;
function readPin(key: string): HaulPlan | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    const point = (value: DeepClaimPoint) => value && Number.isSafeInteger(value.x) && Number.isSafeInteger(value.y);
    return point(data?.site) && point(data?.target) && typeof data.workerId === 'string'
      && minutesOptions.includes(data.minutes) && ['rail','ventilation'].includes(data.project) ? data : null;
  } catch { return null; }
}

/** Scale each axis to the actual disclosed geography. Preserve bends, start and
 * finish on long vertical paths. Never spread a single cell across several hits. */
function RouteChart({ result, sites, site, choose }: { result: RouteComparison; sites: DeepClaimPoint[]; site: DeepClaimPoint; choose: (site: DeepClaimPoint) => void }) {
  const { route, coverage } = result;
  const { x, y, terrain, targets } = useMemo(() => {
    let left = 48, right = 48, deepest = 1;
    for (const group of [sites, route]) for (const point of group) {
      left = Math.min(left, point.x); right = Math.max(right, point.x); deepest = Math.max(deepest, point.y);
    }
    const dx = Math.min(42, 252 / (right - left || 1)), dy = Math.min(44, 104 / deepest);
    const x = (point: DeepClaimPoint) => 150 + (point.x - (right + left) / 2) * dx;
    const y = (point: DeepClaimPoint) => 14 + point.y * dy;
    // Coalesce overlapping points at screen scale. The full list stays available.
    const pixels = new Map<string, DeepClaimPoint>();
    for (const p of sites) pixels.set(`M${Math.round(x(p))} ${Math.round(y(p))}h2`, p);
    return { x, y, terrain: [...pixels.keys()].join(' '), targets: [...pixels.values()] };
  }, [route, sites]);
  const [drag, setDrag] = useState<DeepClaimPoint | null>(null);
  const snap = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) * 300 / rect.width, py = (event.clientY - rect.top) * 132 / rect.height;
    let nearest = site, distance = (x(site) - px) ** 2 + (y(site) - py) ** 2;
    for (const p of targets) {
      const d = (x(p) - px) ** 2 + (y(p) - py) ** 2;
      if (d < distance) { nearest = p; distance = d; }
    }
    return nearest;
  };
  const pin = drag ?? site;
  const tracks = useMemo(() => {
    const tracks = { gained: '', existing: '', bare: '' };
    for (let i = 0; i < route.length; i++) {
      const point = route[i], prev = route[i - 1] ?? point, next = route[i + 1] ?? point;
      const from = `${(x(prev) + x(point)) / 2} ${(y(prev) + y(point)) / 2}`;
      const to = `${(x(next) + x(point)) / 2} ${(y(next) + y(point)) / 2}`;
      tracks[coverage[i]] += `M${from}L${x(point)} ${y(point)}L${to}`;
    }
    return tracks;
  }, [coverage, route, x, y]);
  const offset = route.at(-1)!;
  return <div className="dcl-route-chart">
    <svg role="img" aria-label="Proposed coverage on the known route from the cage to the deposit" viewBox="0 0 300 132" preserveAspectRatio="none"
      onPointerDown={e => { if (e.isPrimary && e.button === 0) { e.currentTarget.setPointerCapture?.(e.pointerId); setDrag(snap(e)); } }}
      onPointerMove={e => { if (e.currentTarget.hasPointerCapture?.(e.pointerId)) setDrag(snap(e)); }}
      onPointerUp={e => { if (drag && e.isPrimary) { choose(snap(e)); setDrag(null); } }}
      onLostPointerCapture={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
      <path d={terrain} stroke="#76837c" strokeWidth="3" />
      <path d={tracks.bare} stroke="#f2d396" strokeWidth="4" fill="none" />
      <path d={tracks.existing} stroke="#8dc3da" strokeWidth="6" fill="none" />
      <path d={tracks.gained} stroke="#8ee7a9" strokeWidth="7" fill="none" />
      <path d={tracks.gained} stroke="#28533c" strokeWidth="2" strokeDasharray="2 4" fill="none" />
      <rect x={x(route[0]) - 6} y={8} width={12} height={12} fill="#1c292a" stroke="#ffe7a5" strokeWidth="2" />
      <path transform={`translate(${x(offset)} ${y(offset)})`} d="M0 -7L7 0L0 7L-7 0Z" stroke="#2d2921" fill="#ffcc74" strokeWidth="2" />
      <circle cx={x(pin)} cy={y(pin)} r={10} stroke="#fff9dc" strokeWidth="2" fill="#2037304d" />
      <circle cx={x(pin)} cy={y(pin)} r={3} fill="#fff9dc" />
    </svg>
    <small>{drag ? coordinates(drag) : 'Slide the ring to a passage'}</small>
    <div><span>Route</span><span>Existing</span><span>Added</span></div>
  </div>;
}

export function ShiftRoutes(props: RouteProps) {
  return <RouteDesk key={props.snapshot.company?.id} {...props} />;
}
function RouteDesk({ snapshot, busy, disabled, open, onClose, onBuild, initialTarget }: RouteProps) {
  const company = snapshot.company!;
  const pinKey = `dc:route:v1:${company.club_id}:${company.user_id}:${company.id}`;
  const [pinned, setPinned] = useState(() => readPin(pinKey));
  const [target, setTarget] = useState(initialTarget ?? pinned?.target);
  const [site, setSite] = useState(pinned?.site);
  const [workerId, setWorkerId] = useState(pinned?.workerId);
  const [minutes, setMinutes] = useState<DeepClaimDuration>(pinned?.minutes ?? 20);
  const [project, setProject] = useState<RouteProject>(pinned?.project ?? 'rail');
  const [picker, setPicker] = useState<'extract'|'infrastructure'|null>(null);
  const [pinError, setPinError] = useState(false);
  const [request, setRequest] = useState<{ key: string; quote?: DeepClaimPreview; error?: string }>();
  const seq = useRef(0);
  const deposits = useMemo(() => claimTargets({ world: snapshot.world }, 'extract'), [snapshot.world]);
  const sites = useMemo(() => claimTargets(snapshot, 'infrastructure'), [snapshot]);
  const destination = deposits.find(p => sameSite(p, target)) ?? deposits[0];
  const selected = sites.find(p => sameSite(p, site)) ?? sites[0];
  const crew = snapshot.workers;
  const worker = crew.find(person => person.id === workerId) ?? crew.find(person => !person.assigned_job_id && person.energy >= 1) ?? crew[0];
  const options = useMemo(() => worker && destination && selected ? { workerId: worker.id, target: destination, site: selected, project, minutes } : null,
    [worker, destination, selected, project, minutes]);
  const result = useMemo(() => options && compareHaulRoute(snapshot, options), [snapshot, options]);
  const suggestion = JSON.stringify(options);
  const isPinned = pinned != null && JSON.stringify(pinned) === suggestion;
  const key = suggestion + ':' + snapshot.revision;
  useEffect(() => {
    seq.current++;
    setRequest(undefined);
  }, [key]);
  const response = request?.key === key ? request : null;
  const stalePin = pinned && (!sites.some(p => sameSite(p, pinned.site)) || !deposits.some(p => sameSite(p, pinned.target))
    || !crew.some(person => person.id === pinned.workerId));
  const pending = !!response && !response.quote && !response.error;
  function togglePin() {
    try {
      if (isPinned) localStorage.removeItem(pinKey);
      else localStorage.setItem(pinKey, suggestion);
      setPinned(isPinned ? null : options); setPinError(false);
    } catch { setPinError(true); }
  }
  async function quoteBuild() {
    if (!options || busy || disabled || pending) return;
    const attempt = ++seq.current;
    setRequest({ key });
    try {
      const quote = await previewDeepClaim({ mode: 'infrastructure', infrastructure_key: project, duration_minutes: minutes,
        worker_ids: [worker.id], target_x: selected.x, target_y: selected.y }, snapshot.schema_version);
      if (attempt === seq.current) setRequest({ key, quote });
    } catch (error) {
      if (attempt === seq.current) setRequest({ key, error: error instanceof Error ? error.message : 'Could not check this site. Try again.' });
    }
  }
  if (!result || !options) return <ClaimDialog open title="Plan a haul route" onClose={onClose}>
    <ClaimEmpty title={!deposits.length ? 'Find a deposit first' : 'No open building sites'}>Expand from a connected tunnel or wait for a crew to return.</ClaimEmpty>
    <ClaimButton onClick={() => open('explore')}>Expand tunnels</ClaimButton>
  </ClaimDialog>;
  const resetChoice = (point: DeepClaimPoint) => {
    if (picker === 'extract') setTarget(point);
    else setSite(point);
    setPicker(null);
  };
  const material = snapshot.world!.tiles.find(p => sameSite(p, destination))!.material!;
  const step = (direction: number) => setSite(sites[(sites.indexOf(selected) + sites.length + direction) % sites.length]);
  const { current, improved, unchanged, workDelta, cap, build } = result;
  const quote = response?.quote;
  const cost = quote?.operation_cost ?? build.cash_cost;
  const range = (plan: typeof current) => plan.feasible ? `${plan.range.min}–${plan.range.max}` : 'Too far';
  const issues = quote && quote.company_revision !== snapshot.revision ? 'The mine has changed. Refresh the claim before building.' : quote?.reasons.join(' ');
  const footer = picker ? <ClaimButton onClick={() => setPicker(null)}>Back to comparison</ClaimButton>
    : <div className="dcl-route-actions">
      <ClaimButton aria-label={isPinned ? 'Unpin route' : 'Pin route on this device'} aria-pressed={isPinned} onClick={togglePin}>{isPinned ? <PinOff size={16} /> : <Pin size={16} />}{isPinned ? 'Pinned' : 'Pin'}</ClaimButton>
      {quote?.allowed && !issues && onBuild
        ? <ClaimButton primary disabled={busy || disabled} onClick={() => onBuild(selected, project, worker.id, minutes)}>Set up build <ArrowRight size={16}/></ClaimButton>
        : <ClaimButton primary pending={pending} disabled={busy || disabled} onClick={() => void quoteBuild()}>{response?.error || issues ? 'Check again' : 'Check build'}</ClaimButton>}
    </div>;
  return <ClaimDialog open title="Plan a haul route" className="dcl-route-dialog" onClose={onClose} footer={footer}
    footerNote={picker ? null : <div className="dcl-route-note" role="status">
      <strong>{cost} cr + {quote?.wages ?? (worker.wage ?? 0) * (minutesOptions.indexOf(minutes) + 1)} cr wages</strong>
      <span>{Object.entries(quote?.materials_cost ?? build.materials).map(([item, units]) => `${units} ${RESOURCE_BY_ID[item as DeepClaimResourceId].name.toLowerCase()}`).join(' · ')}</span>
      {pinError ? <span>Device storage unavailable</span> : isPinned && <span>Plan saved on this device</span>}
      {(response?.error || issues) && <span>{response?.error || issues}</span>}
      {quote?.allowed && !issues && <span>Build available. Review before paying.</span>}
    </div>}>
    {picker ? <DeepClaimWorksitePicker mode={picker} world={snapshot.world} sites={picker === 'extract' ? deposits : sites}
      selected={picker === 'extract' ? destination : selected} disabled={false} onSelect={resetChoice} />
    : <div className="dcl-route-body">
      {stalePin && <small role="status">Your saved route is unavailable. Review the new plan before pinning.</small>}
      <div className="dcl-route-project">{(['rail','ventilation'] as const).map(type => <button type="button" key={type} aria-pressed={project === type} onClick={() => setProject(type)}>
        <DeepClaimInfrastructureIcon infrastructureKey={type} decorative />{CLAIM_PROJECT_NAMES[type]}
      </button>)}</div>
      <button type="button" className="dcl-route-target" onClick={() => setPicker('extract')}><DeepClaimResourceIcon resourceId={material} decorative />
        <span>{RESOURCE_BY_ID[material].name} · {coordinates(destination)}</span><ChevronRight size={17}/></button>
      <RouteChart result={result} sites={sites} site={selected} choose={setSite}/>
      <div className="dcl-route-step"><button type="button" aria-label="Previous passage" onClick={() => step(-1)} disabled={sites.length === 1}><ChevronLeft size={17} /></button>
        <button type="button" aria-label={'Choose building site, ' + coordinates(selected)} onClick={() => setPicker('infrastructure')}>{coordinates(selected)}</button>
        <button type="button" aria-label="Next passage" onClick={() => step(1)} disabled={sites.length === 1}><ChevronRight size={17}/></button></div>
      <small>{project === 'rail' ? `${result.covered} of ${result.route.length} route cells covered · ${result.gained} improved` : result.gained ? 'Better airflow reaches the deposit' : 'No extra airflow at this deposit'}</small>
      <strong aria-live="polite">{!improved.feasible ? 'Too far. Try a longer shift.' : !current.feasible ? 'Opens this route' : workDelta > 0 ? `+${workDelta}s of useful work` : 'No extra work time'}{unchanged && improved.feasible ? ' · Same expected load' : ''}</strong>
      <table aria-label="Future solo shift comparison"><thead><tr><th>Haul</th><th>Now</th><th>Built</th></tr></thead>
      <tbody>{[
        ['Round trip', current.travel + 's', improved.travel + 's'],
        ['Useful work', current.useful + 's', improved.useful + 's'],
        ['Cargo', range(current), range(improved)],
        ['Delay risk', current.risk + '%', improved.risk + '%'],
        ...(destination.y >= 600 ? [['Heat loss', current.heat + '%', improved.heat + '%']] : []),
      ].map(([name, before, after]) => <tr key={name}><th scope="row">{name}</th><td>{before}</td><td>{after}</td></tr>)}</tbody></table>
      {improved.feasible && unchanged && workDelta === 0 && current.risk === improved.risk &&
        <small>No gain on this haul. Check another passage or deposit before spending.</small>}
      {cap && <small>{cap} · {improved.quantity} units</small>}
      <div className="dcl-route-project">{minutesOptions.map(value => <button type="button" key={value} aria-pressed={minutes === value} onClick={() => setMinutes(value)}>{value} min</button>)}</div>
      <button type="button" className="dcl-route-target" aria-label="Cycle solo worker" onClick={() => setWorkerId(crew[(crew.indexOf(worker) + 1) % crew.length].id)} disabled={crew.length < 2}>
        <ShiftPortrait name={worker.name} specialty={worker.specialty} id={worker.id} decorative/><span>{worker.name} · {worker.assigned_job_id ? 'On shift' : worker.energy + ' energy'}</span><ChevronRight size={17}/></button>
      <small>One worker builds, then mines on a separate {minutes} min shift. Strongest local coverage wins.{siteCrew(snapshot, destination) && ' A crew is here now. Their route stays fixed.'}</small>
    </div>}
  </ClaimDialog>;
}
