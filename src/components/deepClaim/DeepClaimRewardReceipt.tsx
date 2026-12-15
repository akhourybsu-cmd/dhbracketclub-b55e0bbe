import type { CSSProperties } from 'react';
import { ArrowRight, Check, Coins, Package, Pickaxe, Unlock, Warehouse } from 'lucide-react';
import { RESOURCE_CATALOG, resourceQuantity } from '@/lib/deepClaim/catalog';
import type { DeepClaimBuildingId, DeepClaimResources, DeepClaimSnapshot } from '@/lib/deepClaim/types';
import { ClaimBadge, ClaimButton, ClaimDialog } from './DeepClaimPrimitives';
import { DeepClaimMark } from './DeepClaimMark';
import { DeepClaimBuildingPortrait } from './renderer/DeepClaimBuildingPortrait';
import { DeepClaimEquipmentIcon, DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { DeepClaimPayoff } from './DeepClaimPayoff';
import { DeepClaimPayoffCrew } from './DeepClaimPayoffCrew';
import './deepClaimRewardReceipt.css';

export interface RewardReceiptData {
  title: string;
  description: string;
  resources?: DeepClaimResources;
  remaining?: number;
  nextShiftId?: string;
  cash?: number;
  equipment?: { id: string; key: string; name: string; tier: 1 | 2 | 3 }[];
  buildingChange?: { key: DeepClaimBuildingId; fromLevel: number; toLevel: number; effect: string };
}

function LedgerSeal() {
  return <svg className="dcl-receipt-ledger" viewBox="0 0 80 64" aria-hidden="true" focusable="false" shapeRendering="crispEdges">
    <path fill="#1b2521" d="M15 8H62V57H15Z" />
    <path fill="#a78e60" d="M18 5H59V54H18Z" />
    <path fill="#e3d6ad" d="M23 9H55V49H23Z" />
    <path fill="#795539" d="M18 5H23V54H18Z" />
    <path fill="#8a927b" d="M28 16H48V19H28ZM28 24H48V27H28ZM28 32H40V35H28Z" />
    <path fill="#725332" d="M46 37H63V41H67V54H63V58H46V54H42V41H46Z" />
    <path fill="#c49d50" d="M48 39H61V43H65V52H61V56H48V52H44V43H48Z" />
    <path fill="#f0d38b" d="M49 41H59V44H49ZM47 44H50V50H47Z" />
    <path fill="#725332" d="M54 45H58V49H54Z" />
  </svg>;
}

function BuildingChange({ change, snapshot }: { change: NonNullable<RewardReceiptData['buildingChange']>; snapshot?: DeepClaimSnapshot }) {
  const station = snapshot?.buildings.find(building => building.key === change.key && building.level === change.toLevel);
  const unlocks = station ? snapshot?.recipes?.filter(recipe => recipe.station === change.key
    && recipe.required_station_level > change.fromLevel && recipe.required_station_level <= change.toLevel
    && !recipe.locked && (recipe.required_research ?? []).every(key =>
      snapshot.business?.research.some(order => order.key === key && order.status === 'completed'))) ?? [] : [];
  return <section className="dcl-receipt-building" aria-label="Confirmed building change" data-dc-building-change={change.key} data-from-level={change.fromLevel} data-to-level={change.toLevel}>
    <div className="dcl-receipt-building-track">
      <figure className="dcl-receipt-building-before"><DeepClaimBuildingPortrait buildingId={change.key} level={change.fromLevel} /><figcaption>Before <b>{change.fromLevel === 0 ? 'Unbuilt' : `Level ${change.fromLevel}`}</b></figcaption></figure>
      <span className="dcl-receipt-building-arrow" aria-hidden="true"><ArrowRight size={22} /></span>
      <figure className="dcl-receipt-building-after"><DeepClaimBuildingPortrait buildingId={change.key} level={change.toLevel} /><figcaption>Now <b>Level {change.toLevel}</b></figcaption><span className="dcl-receipt-building-seal" aria-hidden="true"><Check size={14} /></span></figure>
    </div>
    <p className="dcl-receipt-building-effect">
      {station && <b>{station.max_level === change.toLevel ? 'Max level' : `Level ${change.toLevel} of ${station.max_level}`}</b>}
      {change.effect}
    </p>
    {!!unlocks.length && <div className="dcl-receipt-unlocks" role="group" aria-label="New recipes">
      <strong><Unlock size={14} aria-hidden="true" />Recipes unlocked</strong>
      {unlocks.map(recipe => {
        const output = RESOURCE_CATALOG.find(resource => recipe.outputs[resource.id]);
        return <span key={recipe.key}>
          {recipe.equipment_output ? <DeepClaimEquipmentIcon archetype={recipe.equipment_output} decorative />
            : output ? <DeepClaimResourceIcon resourceId={output.id} decorative /> : null}
          {recipe.name}
        </span>;
      })}
    </div>}
  </section>;
}

/** A ceremony for returned facts. Rendering, closing and planning never award anything. */
export function DeepClaimRewardReceipt({ reward, snapshot, onClose, onStores, onNextShift, nextShiftDisabled = false, reducedMotion = false }: {
  reward: RewardReceiptData; snapshot?: DeepClaimSnapshot | null; onClose: () => void; onStores?: () => void; onNextShift?: () => void; nextShiftDisabled?: boolean; reducedMotion?: boolean;
}) {
  const resources = reward.resources ?? {};
  const stock = RESOURCE_CATALOG.filter(resource => resourceQuantity(resources, resource.id) > 0)
    .sort((a, b) => b.sell_price - a.sell_price);
  const staged = reward.remaining != null && reward.remaining > 0;
  const reviewStores = onStores && (staged || stock.length > 0) ? onStores : undefined;
  const plan = staged ? undefined : onNextShift;
  const gear = reward.equipment ?? [];
  const building = reward.buildingChange && Number.isSafeInteger(reward.buildingChange.fromLevel) && Number.isSafeInteger(reward.buildingChange.toLevel)
    && reward.buildingChange.fromLevel >= 0 && reward.buildingChange.toLevel > reward.buildingChange.fromLevel ? reward.buildingChange : null;
  const kind = building ? 'building' : gear.length ? 'equipment' : stock.length ? 'cargo' : reward.cash != null ? 'credits' : 'confirmation';
  return <ClaimDialog open onClose={onClose} title={reward.title} description={reward.description}
    className={`dcl-reward-receipt${reducedMotion ? ' is-reduced' : ''}`} footer={<div className="dcl-dialog-actions">
      <ClaimButton primary={!reviewStores && (!plan || nextShiftDisabled)} onClick={onClose}>Back to the claim</ClaimButton>
      {plan ? <ClaimButton primary disabled={nextShiftDisabled} onClick={plan}><Pickaxe size={15} aria-hidden="true" />Plan next shift</ClaimButton>
        : reviewStores && <ClaimButton primary onClick={reviewStores}><Warehouse size={15} aria-hidden="true" />Open Stores</ClaimButton>}
    </div>}>
    <div className="dcl-receipt-body" data-dc-reward-receipt data-dc-reward-kind={kind}>
      {building ? <BuildingChange change={building} snapshot={snapshot ?? undefined} />
        : stock.length ? <DeepClaimPayoff resources={resources} stored />
          : !gear.length && !staged && <div className={`dcl-receipt-stage is-${kind}`} aria-hidden="true">
            <span className="dcl-receipt-stage-line" />
            {reward.cash != null ? <LedgerSeal /> : <DeepClaimMark decorative className="dcl-receipt-confirmed-mark" />}
            <span className="dcl-receipt-stage-check"><Check size={15} /></span>
          </div>}
      {staged && <div className="dcl-receipt-staged" role="status"><Package size={18} aria-hidden="true" /><p>
        <strong>{reward.remaining?.toLocaleString()} {reward.remaining === 1 ? 'unit remains' : 'units remain'} staged.</strong>
        <span>Sell stock or add storage space before collecting the rest.</span>
      </p></div>}
      {!!stock.length && <div className="dcl-resource-receipt dcl-receipt-materials" role="list" aria-label="Materials added to storage">
        {stock.map((resource, index) => <span role="listitem" key={resource.id} data-dc-receipt-resource={resource.id} data-dc-reward-resource={resource.id} style={{ '--dcl-receipt-order': Math.min(index, 6) } as CSSProperties}>
          <DeepClaimResourceIcon resourceId={resource.id} decorative /><strong>{resourceQuantity(resources, resource.id).toLocaleString()}</strong><small>{resource.name}</small>
        </span>)}
      </div>}
      {!!gear.length && <section className="dcl-receipt-equipment-section" aria-label="Equipment added to company">
        <ClaimBadge tone="green">Owned equipment</ClaimBadge>
        <div className="dcl-equipment-receipt dcl-receipt-equipment">{gear.map((item, index) => <span key={item.id} data-dc-receipt-equipment={item.id} style={{ '--dcl-receipt-order': Math.min(index, 6) } as CSSProperties}>
          <span className="dcl-receipt-equipment-art"><DeepClaimEquipmentIcon archetype={item.key} tier={item.tier} decorative /></span>
          <strong>{item.name}</strong><small>Tier {item.tier}</small>
        </span>)}</div>
      </section>}
      {reward.cash != null && <section className="dcl-receipt-balance" aria-label="Company balance"><span><Coins size={16} aria-hidden="true" />Company balance</span><strong className="dcl-reward-cash">{reward.cash.toLocaleString()} company credits</strong></section>}
      {!staged && !!stock.length && snapshot && reward.nextShiftId && <DeepClaimPayoffCrew snapshot={snapshot} jobId={reward.nextShiftId} />}
      {plan && reviewStores && <ClaimButton className="dcl-receipt-stores is-small" onClick={reviewStores}>
        <Warehouse size={15} aria-hidden="true" />Open Stores<ArrowRight size={14} aria-hidden="true" />
      </ClaimButton>}
    </div>
  </ClaimDialog>;
}
