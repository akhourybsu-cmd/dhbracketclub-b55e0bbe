import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';

// Sparks are a local collection, never part of a ranked score or replay.
// Each light changes one aspect of a new Practice watch. They don't stack.
export const lights = [
  { id: 'plain', at: 0, name: 'Keeper’s light', effect: 'The original lantern. No bonus.', icon: 'lantern' },
  { id: 'harbor', at: 5, name: 'Harbor light', effect: 'Start with a shield against one hit.', icon: 'halo' },
  { id: 'tide', at: 22, name: 'Tide light', effect: 'Double pickup reach for 6s after each level.', icon: 'glass' },
  { id: 'chapel', at: 60, name: 'Chapel light', effect: 'Recover a heart at each bell you ring.', icon: 'bell' },
  { id: 'dawn', at: 135, name: 'Dawn light', effect: 'Your first evolution grants two extra hearts.', icon: 'heart' },
];

export function lightFor(log) {
  return lights.find(l => l.id === log.equipped && l.at <= log.sparks) || lights[0];
}

export function earnedSparks(s) {
  return s.level - 1 + 2 * s.postUsed.filter(Boolean).length + 2 * Object.keys(s.evolved).length
    + (s.bossDead ? 3 : 0) + (s.mode === 'won' ? 4 : 0);
}

export function bankSparks(log, id, total) {
  // The same watch may save on a draft, pause, pagehide and delayed network ACK.
  // Pay only its high-water delta. Keep the receipts compact across long careers.
  const previous = log.receipts.find(r => r.id === id)?.paid ?? 0;
  if (total <= previous) return log;
  const receipts = [...log.receipts.filter(r => r.id !== id).slice(-15), { id, paid: total }];
  return { ...log, sparks: log.sparks + total - previous, receipts };
}

export function startPractice(s, log) {
  const light = lightFor(log);
  if (light.id === 'harbor') s.p.guard = 1;
  s.revision = 2;
  return { version: 2, light: light.id };
}

// Keep the opening eight shards and spread later choices across the watch.
// A moving keeper who has missed glass for several seconds gets a wider pull.
const legacyPractice = {
  movingReach: 19,
  cost: (level, base) => Math.round(base * (1 + Math.min(0.52, Math.max(0, level - 6) * 0.065))),
};
const searching = { ...legacyPractice, movingReach: 33 };
const practiceLight = run => !run.ticket && (run.practice?.version === 1 || run.practice?.version === 2) ? run.practice.light : null;

export function advanceWatch(run, input) {
  const s = run.state;
  if (s.mode !== 'play') return;
  const light = practiceLight(run);
  const { xp, level } = s;
  const bells = light === 'chapel' && s.postUsed.filter(Boolean).length;
  const missed = s.tick - (run.lastGlassTick ?? 0) >= 7 * E.HZ;
  E.step(s, input, light && s.revision !== 2 ? (missed ? searching : legacyPractice) : undefined);
  if (level !== s.level || xp !== s.xp) run.lastGlassTick = s.tick;
  if (light === 'tide' && s.level !== level) {
    s.p.lureUntil = Math.max(s.p.lureUntil, s.tick + 6 * E.HZ);
  }
  if (light === 'chapel' && s.postUsed.filter(Boolean).length > bells && s.p.hp > 0) {
    s.p.hp = Math.min(s.p.max, s.p.hp + 1);
  }
}

export function takeUpgrade(run, id) {
  const s = run.state;
  const fromChest = s.choiceType === 'relic';
  const firstEvolution = id.startsWith('evolve-') && !Object.keys(s.evolved).length;
  if (!E.select(s, id)) return false;
  if (practiceLight(run) && s.revision !== 2 && fromChest) s.p.hp = Math.min(s.p.max, s.p.hp + 1);
  if (practiceLight(run) === 'dawn' && firstEvolution) {
    s.p.max += 2;
    s.p.hp += 2;
  }
  return true;
}
