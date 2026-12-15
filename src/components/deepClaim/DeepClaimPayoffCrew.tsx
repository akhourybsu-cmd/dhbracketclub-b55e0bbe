import { ChevronsUp } from 'lucide-react';
import { workerLevel } from '@/lib/deepClaim/simulation';
import type { DeepClaimExpedition, DeepClaimSnapshot } from '@/lib/deepClaim/types';
import { ClaimMeter } from './DeepClaimPrimitives';
import { DeepClaimPortrait } from './renderer/DeepClaimIcons';
import './deepClaimPayoff.css';

// Public settlement rules for configurations 1, 2, 3 and 7. XP is already in the
// returned workforce when a shift finishes. Collection itself never grants XP.
const shiftXp = (job: DeepClaimExpedition) => job.energy_per_worker * 12;
const levelStep = 60;

/** Only collected jobs are eligible. The snapshot retains the latest collected
 * jobs and all staged jobs, so a retained job also has every more recent shift.
 * Back out later work to avoid crediting an old load for a later promotion. */
export function DeepClaimPayoffCrew({ snapshot, jobId }: { snapshot: DeepClaimSnapshot; jobId: string }) {
  const job = snapshot.expeditions.find(item => item.id === jobId && item.status === 'collected');
  if (!job) return null;
  const gain = shiftXp(job);
  const rows = snapshot.workers.flatMap(worker => {
    if (!job.worker_ids.includes(worker.id) || workerLevel(worker.xp) !== worker.level) return [];
    const since = snapshot.expeditions.reduce((total, later) =>
      later.id !== job.id && later.status !== 'active' && later.worker_ids.includes(worker.id)
        && Date.parse(later.started_at) >= Date.parse(job.completes_at) ? total + shiftXp(later) : total, 0);
    const xp = worker.xp - since;
    if (xp < gain) return [];
    const level = workerLevel(xp), previous = workerLevel(xp - gain);
    const capped = workerLevel(xp + levelStep) === level;
    return [{ worker, level, previous, capped, progress: capped ? levelStep : xp % levelStep }];
  });
  if (!rows.length) return null;
  const promoted = rows.some(row => row.previous < row.level);
  return <section className="dcl-payoff-crew" aria-label="Crew progress at shift end">
    <header><strong>Shift XP</strong><span>+{gain} XP each</span></header>
    {rows.map(({ worker, level, previous, capped, progress }) => {
      const levelUp = previous < level;
      const remaining = capped ? 'Max level' : `${levelStep - progress} XP to Lv. ${level + 1}`;
      return <div className="dcl-payoff-worker" key={worker.id} data-dc-crew-promotion={levelUp || undefined}>
        <DeepClaimPortrait worker={worker} />
        <strong>{worker.name}</strong>
        <b>{levelUp && <><ChevronsUp size={15} aria-hidden="true" />Level up · </>}Lv. {level}</b>
        <ClaimMeter tone={levelUp ? 'brass' : 'green'} label={`${worker.name} experience`} value={progress} max={levelStep} valueText={remaining} />
        <small>{remaining}</small>
      </div>;
    })}
    {promoted && <p>Each level adds 1 to every skill, up to 100.</p>}
  </section>;
}
