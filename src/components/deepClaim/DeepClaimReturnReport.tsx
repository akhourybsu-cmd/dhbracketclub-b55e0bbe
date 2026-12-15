import { useState } from 'react';
import { ArrowRight, BookOpenCheck, Boxes, ChevronLeft, ChevronRight, Map, Pickaxe, Sparkles } from 'lucide-react';
import { BUILDING_INFO, RESOURCE_CATALOG, resourceQuantity, resourceTotal } from '@/lib/deepClaim/catalog';
import { DEEP_CLAIM_DISCOVERY_QUALITIES, type DeepClaimResources, type DeepClaimSnapshot } from '@/lib/deepClaim/types';
import { firstReturnReportAction, returnReportKey, type ReturnReportAction, type ReturnReportData } from '@/lib/deepClaim/returnReport';
import { DeepClaimBusinessIcon, DeepClaimDiscoveryIcon, DeepClaimEquipmentIcon, DeepClaimInfrastructureIcon, DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { ClaimBadge, ClaimButton, ClaimDialog } from './DeepClaimPrimitives';
import { DeepClaimPayoff } from './DeepClaimPayoff';
import { DeepClaimPayoffCrew } from './DeepClaimPayoffCrew';
import './deepClaimReturnReport.css';

function Materials({ values }: { values: DeepClaimResources }) {
  const items = RESOURCE_CATALOG.filter(resource => resourceQuantity(values, resource.id) > 0)
    .sort((a, b) => b.sell_price - a.sell_price);
  return <div className="dcl-return-materials" aria-label="Uncollected materials">
    {items.map(({ id, name }) => {
      const count = resourceQuantity(values, id).toLocaleString();
      return <span key={id} aria-label={`${count} ${name}`}><DeepClaimResourceIcon resourceId={id} decorative /><b>{count}</b><small>{name}</small></span>;
    })}
  </div>;
}

function Pages({ ids, active, onChange, label }: { ids: string[]; active: string; onChange: (id: string) => void; label: string }) {
  if (ids.length < 2) return null;
  const index = ids.indexOf(active);
  return <div className="dcl-return-pages">
    <ClaimButton aria-label={`Previous ${label}`} onClick={() => onChange(ids[(index + ids.length - 1) % ids.length])}><ChevronLeft size={16} aria-hidden="true" /></ClaimButton>
    <span aria-live="polite">{label} {index + 1} / {ids.length}</span>
    <ClaimButton aria-label={`Next ${label}`} onClick={() => onChange(ids[(index + 1) % ids.length])}><ChevronRight size={16} aria-hidden="true" /></ClaimButton>
  </div>;
}

export function DeepClaimReturnReport({ report, onClose, onAction, snapshot, reducedMotion = false }: {
  report: ReturnReportData; onClose: () => void; onAction: (action: ReturnReportAction) => void;
  snapshot?: DeepClaimSnapshot | null; reducedMotion?: boolean;
}) {
  const [selection, setSelection] = useState<Partial<Record<'haul' | 'order' | 'project' | 'field', string>>>({});
  const company = snapshot?.company;
  const current = company && returnReportKey({ userId: company.user_id, clubId: company.club_id, companyId: company.id }) === report.scopeKey
    ? snapshot : undefined;
  const haul = report.hauls.find(item => item.id === selection.haul) ?? report.hauls[0];
  const order = report.production.find(item => item.id === selection.order) ?? report.production[0];
  const project = report.research.find(item => item.key === selection.project) ?? report.research[0];
  const field = report.field.find(item => item.id === selection.field) ?? report.field[0];
  const projectInfo = current?.business_catalog?.research.find(item => item.key === project?.key);
  const structure = current?.infrastructure?.find(item => item.job_id === field?.jobId && item.status === 'installed');
  const expedition = current?.expeditions.find(item => item.id === haul?.id && item.status === 'ready');
  const specimen = [...report.finds].sort((a, b) => DEEP_CLAIM_DISCOVERY_QUALITIES.indexOf(b.quality) - DEEP_CLAIM_DISCOVERY_QUALITIES.indexOf(a.quality))[0];
  const first = firstReturnReportAction(report);
  const haulAction = haul && { kind: 'haul' as const, id: haul.id };
  const orderAction = order && { kind: 'production' as const, station: order.station };
  const researchAction = project && { kind: 'research' as const, key: project.key };
  const shortcut = first?.kind === 'haul' ? haulAction : first?.kind === 'production' ? orderAction : first?.kind === 'research' ? researchAction : first;
  const counts = [report.hauls, report.production, report.finds, report.research, report.field].map(items => items.length);
  const updates = counts.reduce((total, count) => total + count, 0);
  const units = order && resourceTotal(order.resources);
  const equipment = order?.equipmentOutputs ?? [];
  const free = current?.company && Math.max(0, current.company.warehouse_capacity - current.company.warehouse_used);
  return <ClaimDialog open onClose={onClose} title="Shift report" description=""
    className={`dcl-return-dialog${reducedMotion ? ' is-reduced' : ''}${counts.filter(Boolean).length > 1 ? ' has-sections' : ''}`}
    footer={<div className="dcl-dialog-actions">
      <ClaimButton onClick={onClose}>Back to camp</ClaimButton>
      {shortcut && <ClaimButton primary onClick={() => onAction(shortcut)}>Review returns<ArrowRight size={15} aria-hidden="true" /></ClaimButton>}
    </div>}>
    <div className="dcl-return-summary" data-dc-return-report>
      <header className="dcl-return-heading">
        <DeepClaimBusinessIcon kind="office" decorative />
        <strong>Camp ledger</strong>
        <ClaimBadge tone="green">{updates} {updates === 1 ? 'update' : 'updates'}</ClaimBadge>
      </header>
      {haul && <section className="dcl-return-card" data-dc-return-kind="hauls" aria-label="Returned cargo">
        <header><Pickaxe size={18} aria-hidden="true" /><h3>Cargo returned</h3><span>{haul.depth} m</span></header>
        <Pages ids={report.hauls.map(item => item.id)} active={haul.id} label="haul" onChange={id => setSelection({ ...selection, haul: id })} />
        <DeepClaimPayoff key={haul.id} resources={haul.resources} stored={false} />
        <Materials values={haul.resources} />
        {expedition && <small>{expedition.mode === 'extract' ? 'Extraction' : 'Exploration'} · {expedition.worker_ids.length} {expedition.worker_ids.length === 1 ? 'worker' : 'workers'}</small>}
        {free != null && free < resourceTotal(haul.resources) && <p className="dcl-return-space">{free === 0
          ? 'Stores full. Sell stock to make room.'
          : `Room for ${free} now. The rest stays staged.`}</p>}
        <ClaimButton className="is-small" onClick={() => onAction(haulAction)}>Review cargo<ArrowRight size={14} aria-hidden="true" /></ClaimButton>
      </section>}
      {order && <section className="dcl-return-card" data-dc-return-kind="production" aria-label="Ready production">
        <header><Boxes size={18} aria-hidden="true" /><h3>Workshop finished</h3><span>{BUILDING_INFO[order.station].name}</span></header>
        <Pages ids={report.production.map(item => item.id)} active={order.id} label="order" onChange={id => setSelection({ ...selection, order: id })} />
        <div className="dcl-return-feature">
          {!!equipment.length && <DeepClaimEquipmentIcon archetype={equipment[0]} decorative />}
          <div><strong>{order.name}</strong>
            {!!equipment.length && <small>{equipment.length} equipment {equipment.length === 1 ? 'item' : 'items'}</small>}
            <small>Awaiting collection</small>
          </div>
        </div>
        {units > 0 && <Materials values={order.resources} />}
        {free != null && units > free && <p className="dcl-return-space">Make room in Stores for {units - free} more.</p>}
        <ClaimButton className="is-small" onClick={() => onAction(orderAction)}>Open workshop<ArrowRight size={14} aria-hidden="true" /></ClaimButton>
      </section>}
      {specimen && <section className="dcl-return-card" data-dc-return-kind="finds" aria-label="Pending finds">
        <header><Sparkles size={18} aria-hidden="true" /><h3>Finds recovered</h3><span>{report.finds.length} pending</span></header>
        <div className="dcl-return-feature"><DeepClaimDiscoveryIcon kind={specimen.kind} quality={specimen.quality} decorative />
          <div><strong>{specimen.name}</strong><small className="dcl-return-quality">{specimen.quality}</small></div>
        </div>
        <ClaimButton className="is-small" onClick={() => onAction({ kind: 'finds' })}>Inspect finds<ArrowRight size={14} aria-hidden="true" /></ClaimButton>
      </section>}
      {project && <section className="dcl-return-card" data-dc-return-kind="research" aria-label="Completed research">
        <header><BookOpenCheck size={18} aria-hidden="true" /><h3>Research complete</h3></header>
        <Pages ids={report.research.map(item => item.key)} active={project.key} label="project" onChange={id => setSelection({ ...selection, project: id })} />
        <div className="dcl-return-feature"><DeepClaimBusinessIcon kind="research" decorative />
          <div><strong>{project.name}</strong>{projectInfo && <small>{projectInfo.description}</small>}</div>
        </div>
        <ClaimButton className="is-small" onClick={() => onAction(researchAction)}>Review research<ArrowRight size={14} aria-hidden="true" /></ClaimButton>
      </section>}
      {field && <section className="dcl-return-card" data-dc-return-kind="field" aria-label="Field work">
        <header><Map size={18} aria-hidden="true" /><h3>Field work complete</h3><span>{field.depth} m</span></header>
        <Pages ids={report.field.map(item => item.id)} active={field.id} label="report" onChange={id => setSelection({ ...selection, field: id })} />
        <div className="dcl-return-feature">
          {structure && <DeepClaimInfrastructureIcon infrastructureKey={structure.key} grade={structure.grade} decorative />}
          <div><strong>{field.name}</strong><small>{field.kind === 'survey'
            ? field.tilesRevealed ? `${field.tilesRevealed} new ${field.tilesRevealed === 1 ? 'tile' : 'tiles'} mapped` : 'No new ground mapped'
            : structure ? `Installed · ${structure.radius} m reach` : 'Installation complete'}</small></div>
        </div>
        {current && <DeepClaimPayoffCrew snapshot={current} jobId={field.jobId} />}
        <ClaimButton className="is-small" onClick={() => onAction({ kind: 'field' })}>Review field reports<ArrowRight size={14} aria-hidden="true" /></ClaimButton>
      </section>}
      {!updates && <p className="dcl-note">No new work to review.</p>}
    </div>
  </ClaimDialog>;
}
