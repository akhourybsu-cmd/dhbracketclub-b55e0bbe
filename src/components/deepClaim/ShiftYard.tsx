import { useMemo, useState } from 'react';
import { ArrowRight, Clock3, Coins, Factory } from 'lucide-react';
import type { ShiftProps } from '@/lib/deepClaim/night';
import { BUILDING_INFO, RESOURCE_BY_ID } from '@/lib/deepClaim/catalog';
import { readCompanyPlan } from '@/lib/deepClaim/companyPlan';
import { evaluateCompanyGoal } from '@/lib/deepClaim/companyGoals';
import { yardPlan } from '@/lib/deepClaim/yard';
import { DEEP_CLAIM_RESOURCE_IDS, type DeepClaimRecipe } from '@/lib/deepClaim/types';
import { ClaimButton, ClaimDialog } from './DeepClaimPrimitives';
import { DeepClaimResourceIcon } from './renderer/DeepClaimIcons';
import { orderClock } from './shiftManagerPlan';
import './shiftCrews.css';

function ItemArt({ recipe }: { recipe: DeepClaimRecipe }) {
  const item = DEEP_CLAIM_RESOURCE_IDS.find(id => recipe.outputs[id] > 0);
  return item ? <DeepClaimResourceIcon resourceId={item} decorative /> : <Factory size={24} aria-hidden="true" />;
}

export function ShiftYard({ snapshot, disabled, busy, onProduction, onClose, open }: ShiftProps & {
  onProduction: (recipeKey: string, batches: number) => void;
}) {
  const company = snapshot.company!;
  const goal = useMemo(() => {
    const ref = readCompanyPlan({ clubId: company.club_id, userId: company.user_id, companyId: company.id }, snapshot);
    const current = ref && evaluateCompanyGoal(snapshot, ref);
    return current?.requirements.some(req => req.resourceId && req.target > req.current) ? current : null;
  }, [company, snapshot]);
  const [choice, setChoice] = useState(goal ? 'goal' : 'volume');
  const forecast = useMemo(() => yardPlan(snapshot, choice === 'goal' ? goal ?? 'volume' : choice), [snapshot, goal, choice]);
  const clock = (time: number) => orderClock(new Date(time).toISOString(), company.timezone);
  const returns = snapshot.expeditions.filter(job => job.status === 'active');
  const first = forecast.orders[0];
  const ready = snapshot.production_jobs?.filter(job => job.status === 'ready').length ?? 0;
  return <ClaimDialog open onClose={onClose} busy={busy} title="Yard plan" className="dcn-crews"
    footerNote={<div className="dcn-costs"><span><Coins size={14}/>{forecast.cost} cr</span><span>{forecast.count} batches</span>
      <span>{forecast.slots} slots free</span></div>}
    footer={<div className="dcl-dialog-actions"><ClaimButton disabled={busy} onClick={onClose}>Close</ClaimButton>
      {first ? <ClaimButton primary disabled={disabled || busy} onClick={() => onProduction(first.recipe.key, first.batches)}>Review first order</ClaimButton> :
        <ClaimButton primary disabled={busy} onClick={() => open('industry')}>Open workshop</ClaimButton>}
    </div>}>
    <div className="dcn-group" role="group" aria-label="Production objective">
      <button type="button" onClick={() => setChoice('volume')} aria-pressed={choice === 'volume'}>Most batches</button>
      {goal && <button type="button" onClick={() => setChoice('goal')} aria-pressed={choice === 'goal'}>{goal.name}</button>}
    </div>
    {forecast.eligible.length > 0 && <details><summary>{forecast.eligible.find(recipe => recipe.key === choice)?.name ?? 'Choose a specific product'}</summary>
      <div className="dcn-people">{forecast.eligible.map(recipe => <button key={recipe.key} type="button" aria-pressed={choice === recipe.key} onClick={() => setChoice(recipe.key)}>
        <ItemArt recipe={recipe}/><span>{recipe.name}<small>{BUILDING_INFO[recipe.station].name}</small></span>
      </button>)}</div>
    </details>}
    {ready > 0 && <ClaimButton disabled={busy} onClick={() => open('storage')}>{ready} ready to collect <ArrowRight size={14}/></ClaimButton>}
    {first && <div className="dcn-total">
      <span>Last batch due</span><b>{clock(forecast.due)}</b>
      {returns.map(job => <span key={job.id} className="contents">
        <span>{snapshot.workers.filter(worker => job.worker_ids.includes(worker.id)).map(worker => worker.name.split(' ')[0]).join(' + ')} back</span>
        <b>{orderClock(job.completes_at, company.timezone)}</b>
      </span>)}
    </div>}
    {forecast.orders.map(({ recipe, batches, due, fee, inputs }, i) => <article className="dcn-tag" key={i}>
      <header><strong>{i + 1}</strong><b>{recipe.name} × {batches}</b>{fee} cr</header>
      <div className="dcn-site"><ItemArt recipe={recipe}/><span>{BUILDING_INFO[recipe.station].name}
        <small>{DEEP_CLAIM_RESOURCE_IDS.filter(key => inputs[key]).map(key => inputs[key] + ' ' + RESOURCE_BY_ID[key].name).join(' · ')}</small>
      </span></div>
      <small><Clock3 size={12} className="inline"/> {clock(due)}</small>
    </article>)}
    {first ? <p>Uses stored goods only. Review one order at a time, then reopen the Yard for the next. Times assume you start now.</p> :
      <p>{!forecast.slots ? 'Three orders are already in the yard. Collect a finished order to free a slot.' :
        choice === 'goal' ? 'No more batches for this goal can start from current stock.' :
          'Visit the workshop to check inputs, station levels and the 2 cr reserve.'}</p>}
  </ClaimDialog>;
}
