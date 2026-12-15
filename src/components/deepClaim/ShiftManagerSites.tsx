import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { RESOURCE_BY_ID } from '@/lib/deepClaim/catalog';
import type { ShiftPolicy } from '@/lib/deepClaim/night';
import type { DeepClaimMineralId } from '@/lib/deepClaim/types';
import { ClaimButton } from './DeepClaimPrimitives';
import { DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { worksiteBranch } from './worksiteLabels';
import { sameSite, swapRows, withSites, type ApprovedSite, type KnownSite } from './shiftManagerPlan';

const pageSize = 6;
const bands = [[1, 49], [50, 149], [150, 299], [300, 599], [600, 999]];

export function ApprovedGround({ policy, known, onChange }: {
  policy: ShiftPolicy; known: KnownSite[]; onChange?: (policy: ShiftPolicy) => void;
}) {
  const adjust = (points: ApprovedSite[]) => onChange?.(withSites(policy, points, known));
  return <div className="dcs-rows" role="list" aria-label="Approved deposits">
    {policy.sites.map(([x,y], i) => {
      const tile = known.find(item => item.x === x && item.y === y);
      const label = tile ? RESOURCE_BY_ID[tile.material].name : 'Unavailable';
      const which = `${label} · ${worksiteBranch({x,y})} · ${y} m deep`;
      return <div key={`${x}:${y}`} className="dcs-approved" role="listitem">
        <b>{i + 1}</b>
        {tile && <DeepClaimResourceIcon resourceId={tile.material} decorative />}
        <span>{label}<small>{worksiteBranch({x,y})} · {y} m deep</small></span>
        {onChange && <>
          {policy.mode === 'list' && policy.sites.length > 1 && <>
            <button type="button" disabled={!i} aria-label={`Move ${which} earlier`} onClick={() => adjust(swapRows(policy.sites, i, -1))}><ArrowUp size={15} /></button>
            <button type="button" disabled={i === policy.sites.length - 1} aria-label={`Move ${which} later`} onClick={() => adjust(swapRows(policy.sites, i, 1))}><ArrowDown size={15} /></button>
          </>}
          <button type="button" aria-label={`Remove ${which}`} onClick={() => adjust(policy.sites.filter((_, index) => index !== i))}><X size={16} /></button>
        </>}
      </div>;
    })}
  </div>;
}

export function ManagerNumber({ label, value, min = 0, max, onChange, unit, placeholder }: {
  label: string; value: number; min?: number; max: number; onChange: (n: number) => void; unit?: string; placeholder?: string;
}) {
  return <label className="dcs-number">
    <span>{label}{unit && <small>{unit}</small>}</span>
    <input type="number" aria-label={label} value={Number.isFinite(value) && !(placeholder && value === 0) ? value : ''}
      required={!placeholder} inputMode="numeric" min={min} step={1} max={max} placeholder={placeholder}
      onChange={event => onChange(event.target.value === '' && placeholder ? 0 : event.target.valueAsNumber)}
      onFocus={event => event.target.select()} />
  </label>;
}

export function ShiftManagerSites({ policy, known, onChange, onExplore }: {
  policy: ShiftPolicy; known: KnownSite[]; onChange: (next: ShiftPolicy) => void; onExplore: () => void;
}) {
  const [branch, setBranch] = useState<'Any'|'West'|'East'>('Any');
  const [band, setBand] = useState<number | null>(null);
  const [material, setMaterial] = useState<DeepClaimMineralId | null>(null);
  const [page, setPage] = useState(0);
  const regions = bands.filter(([a,b]) => known.some(tile => tile.y >= a && tile.y <= b));
  const minerals = [...new Set(known.map(tile => tile.material))];
  const filtered = known.filter(tile => (branch === 'Any' || (branch === 'West' ? tile.x < 48 : tile.x > 48))
    && (band === null || bands.some(([a,b]) => band === a && tile.y >= a && tile.y <= b)) && (!material || material === tile.material));
  const pages = Math.ceil(filtered.length / pageSize);
  const index = Math.max(0, Math.min(page, pages - 1));
  function toggle(tile: KnownSite) {
    const selected = policy.sites.some(site => sameSite(site, tile));
    onChange(withSites(policy, selected ? policy.sites.filter(site => !sameSite(site, tile)) : [...policy.sites, [tile.x, tile.y]], known));
  }
  function selectMode(mode: ShiftPolicy['mode']) {
    if (policy.mode === mode) return;
    // Start general searches at break-even. Keep an explicit higher target in either mode.
    const min_margin = policy.min_margin || (mode === 'available' ? 0 : undefined);
    onChange({ ...policy, mode, min_margin, quotas:mode === 'list' ? {} : policy.quotas });
  }
  return <>
    <div className="dcs-switch" role="group" aria-label="Dispatch method">
      <button type="button" aria-pressed={policy.mode === 'available'} onClick={() => selectMode('available')}>Find available work</button>
      <button type="button" aria-pressed={policy.mode === 'list'} onClick={() => selectMode('list')}>Work this list</button>
    </div>
    <p>{policy.mode === 'available'
      ? 'Pick the seams Ruth can use. She can switch to the next approved material when a site is busy.'
      : 'Ruth follows your order. A busy seam holds the crew. Empty seams are skipped.'}</p>
    {!known.length ? <><p>No open deposits. Explore a tunnel to reach another seam.</p>
      <ClaimButton onClick={onExplore}>Explore nearby</ClaimButton></> : <>
      <div className="dcs-bar"><strong>Open seams</strong><b aria-live="polite">{policy.sites.length} / 12 approved</b></div>
      <div className="dcs-switch" role="group" aria-label="Branch">{(['West','Any','East'] as const).map(b =>
        <button type="button" key={b} aria-pressed={branch === b} onClick={() => { setBranch(b); setPage(0); }}>{b === 'Any' ? 'Both' : b}</button>)}</div>
      {(regions.length > 1 || minerals.length > 1) && <details className="dcs-filters">
        <summary>Filter seams · {filtered.length} shown</summary>
        {regions.length > 1 && <div className="dcs-switch" role="group" aria-label="Depth band">
          {regions.map(([min,max]) => <button type="button" key={min} aria-pressed={band === min}
            onClick={() => { setBand(band === min ? null : min); setPage(0); }}>{min}–{max} m</button>)}
        </div>}
        <div className="dcs-switch" role="group" aria-label="Mineral filter">
          {minerals.map(id => <button type="button" key={id} aria-pressed={material === id}
            onClick={() => { setMaterial(material === id ? null : id); setPage(0); }}>{RESOURCE_BY_ID[id].name}</button>)}
        </div>
        <p>Filters change this map only. Tap a seam to approve it.</p>
      </details>}
      {filtered.length ? <div className="dcs-shaft" role="group" aria-label="Connected deposits by depth">
        {filtered.slice(index * pageSize, (index + 1) * pageSize).map(tile => {
          const approved = policy.sites.findIndex(site => sameSite(site, tile));
          const name = RESOURCE_BY_ID[tile.material].name;
          return <button type="button" key={`${tile.x}:${tile.y}`} className={tile.x < 48 ? 'west' : 'east'}
            aria-label={`${name} · ${worksiteBranch(tile)} · ${tile.y} m deep · ${tile.remaining} left`} aria-pressed={approved >= 0}
            disabled={approved < 0 && policy.sites.length === 12} onClick={() => toggle(tile)}>
            <b>{tile.y} m</b>
            <span><DeepClaimResourceIcon resourceId={tile.material} decorative />
              <span>{name}<small>{worksiteBranch(tile)} · {tile.remaining} left</small></span>
              <i>{approved >= 0 ? approved + 1 : <Plus size={14} />}</i>
            </span>
          </button>;
        })}
      </div> : <ClaimButton onClick={() => { setMaterial(null); setBand(null); setBranch('Any'); setPage(0); }}>No matches · Clear filters</ClaimButton>}
      {pages > 1 && <div className="dcs-pager">
        <button type="button" aria-label="Shallower sites" disabled={!index} onClick={() => setPage(index - 1)}><ChevronLeft size={18} /></button>
        <span aria-live="polite">{index + 1} / {pages}</span>
        <button type="button" aria-label="Deeper sites" disabled={index + 1 === pages} onClick={() => setPage(index + 1)}><ChevronRight size={18} /></button>
      </div>}
    </>}
    {!!policy.sites.length && <>
      <div className="dcs-bar"><strong>{policy.mode === 'list' ? 'Work order' : 'Approved seams'}</strong>
        <button type="button" onClick={() => onChange(withSites(policy, [], known))}>Clear list</button>
      </div>
      <ApprovedGround policy={policy} known={known} onChange={onChange} />
      {policy.mode === 'available' && <>
        <strong>Material priority</strong>
        <p>Lower rows are fallbacks. Add a target to stop seeking that material once it’s stored. Ruth keeps the whole load.</p>
        {policy.priority.map((key, i) => {
          const id = key as DeepClaimMineralId;
          const name = RESOURCE_BY_ID[id].name;
          return <div className="dcs-material" key={key}>
            <ManagerNumber label={`${name} target`} max={9999} value={policy.quotas[id] ?? 0} placeholder="Any" onChange={n => {
              const quotas = { ...policy.quotas };
              if (n === 0) delete quotas[id]; else quotas[id] = n;
              onChange({ ...policy, quotas });
            }} />
            {policy.priority.length > 1 && <>
              <button type="button" aria-label={`Prioritize ${name}`} disabled={!i} onClick={() => onChange({ ...policy, priority: swapRows(policy.priority,i,-1) })}><ArrowUp size={16} /></button>
              <button type="button" aria-label={`Lower ${name} priority`} disabled={i === policy.priority.length - 1} onClick={() => onChange({ ...policy, priority: swapRows(policy.priority,i,1) })}><ArrowDown size={16} /></button>
            </>}
          </div>;
        })}
      </>}
    </>}
  </>;
}
