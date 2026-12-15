import { useState } from 'react';
import { BUILDING_INFO, RESOURCE_CATALOG, buildingBenefits } from '@/lib/deepClaim/catalog';
import type { DeepClaimBuildingId, DeepClaimSnapshot } from '@/lib/deepClaim/types';
import { ClaimButton } from './DeepClaimPrimitives';
import { DeepClaimBuildingPortrait } from './renderer/DeepClaimBuildingPortrait';
import './shiftInvestments.css';

const bids = [
  { id: 'mine_office', label: 'Run two crews', next: 'smeltery' },
  { id: 'smeltery', label: 'Make copper bars', next: 'mine_office' },
  { id: 'warehouse', label: 'Carry more', next: 'mine_office' },
] as const;

/** Quote a small sale from the warehouse, keeping the first copper batch intact when possible. */
function funding(data: DeepClaimSnapshot, gap: number) {
  const preserve = data.recipes?.find(item => item.key === 'smelt_copper')?.inputs;
  const lots = [...RESOURCE_CATALOG].sort((a, b) => a.sell_price - b.sell_price);
  let remaining = gap;
  const sold = new Map<string, number>();
  const keep = { ...data.resources };
  for (const protect of [true, false]) {
    for (const item of lots) {
      const available = (keep[item.id] ?? 0) - (protect ? preserve?.[item.id] ?? 0 : 0);
      const amount = Math.min(available, Math.ceil(remaining / item.sell_price));
      if (amount <= 0) continue;
      keep[item.id] -= amount;
      sold.set(item.name, (sold.get(item.name) ?? 0) + amount);
      remaining -= amount * item.sell_price;
    }
  }
  return { covered: remaining <= 0, sale: Array.from(sold, ([name, n]) => n + ' ' + name.toLowerCase()).join(' + '),
    fuel: (keep.coal ?? 0) < (data.resources.coal ?? 0) ? keep.coal : null,
    copper: (keep.copper_ore ?? 0) < (data.resources.copper_ore ?? 0) ? keep.copper_ore : null };
}

export function ShiftInvestments({ snapshot, onBuild, onSell }: {
  snapshot: DeepClaimSnapshot; onBuild: (building: DeepClaimBuildingId) => void; onSell: () => void;
}) {
  const [index, select] = useState(0);
  const choices = bids.map(bid => ({ ...bid, site: snapshot.buildings.find(site => site.key === bid.id) }));
  const { id, site, next } = choices[index];
  if (!snapshot.company || !site || site.upgrade_cost == null || choices.some(choice => choice.site?.upgrade_cost == null)) return null;
  const after = snapshot.company.cash - site.upgrade_cost;
  const nextCost = choices.find(choice => choice.id === next)!.site!.upgrade_cost!;
  const short = after < 2;
  const gap = Math.max(0, 2 - after + (short ? 0 : nextCost));
  const sale = funding(snapshot, gap);
  const copper = snapshot.recipes?.find(item => item.key === 'smelt_copper');
  const benefit = id === 'mine_office' ? 'Two seams at once with your current staff.' :
    id === 'warehouse' ? snapshot.company.warehouse_capacity + ' → ' + buildingBenefits(id, site.level + 1).warehouse_capacity + ' units in Stores.' :
      copper ? copper.inputs.copper_ore + ' copper ore + ' + copper.inputs.coal + ' coal + ' + copper.cash_cost + ' cr → ' + copper.outputs.copper_bar + ' bars.' : 'Turn copper ore and coal into bars.';
  const target = short ? id : next;
  return <section className="dcn-investments" aria-label="First investment">
    <header><b>First investment</b><span>{snapshot.company.cash} cr</span></header>
    <div className="dcn-bids" role="group" aria-label="Compare buildings">
      {choices.map((choice, i) => <button key={choice.id} type="button" aria-pressed={index === i} onClick={() => select(i)}>
        <DeepClaimBuildingPortrait buildingId={choice.id} level={choice.site!.level + 1} decorative />
        <span>{choice.label}</span><b>{choice.site!.upgrade_cost} cr</b>
      </button>)}
    </div>
    <div className="dcn-bid-copy" aria-live="polite">
      <b>{benefit}</b>
      <span>{short ? 'Need ' + gap + ' more cr including reserve.' : after + ' cr left.'}{' '}
        {!gap ? 'Enough for the ' + BUILDING_INFO[next].name + ' too.' : sale.covered ?
          <>{short ? 'Sell' : 'Then sell'} {sale.sale} for the {BUILDING_INFO[target].name}.{sale.fuel != null && ' Leaves ' + sale.fuel + ' coal.'}{sale.copper != null && ' Leaves ' + sale.copper + ' copper ore.'}</> :
          short ? 'Another haul will help.' : 'Short ' + gap + ' cr for the ' + BUILDING_INFO[next].name + ' with reserve.'}
      </span>
    </div>
    <div className="dcl-dialog-actions">
      {gap > 0 && sale.covered && <ClaimButton onClick={onSell}>Review sale</ClaimButton>}
      <ClaimButton primary onClick={() => onBuild(id)}>Review {BUILDING_INFO[id].name}</ClaimButton>
    </div>
  </section>;
}
