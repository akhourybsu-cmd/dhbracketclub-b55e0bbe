import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { nearestBell } from './bells.js';

const weapons = Object.keys(E.BOOK).filter(key => E.BOOK[key].kind === 'weapon');

// Each entry describes the rank being offered, rather than the entire upgrade path.
const effects = {
  wick: ['Targets the nearest spirit.', 'Stronger sparks · 4 → 5', 'Strikes two spirits at once.', 'Strikes three spirits at once.'],
  chime: ['A chime circles you.', 'Adds a second chime.', 'Faster spin · 4 → 5 damage', 'Adds a third chime.'],
  stitch: ['Leave hot embers as you move.', 'Wider trail · 2 → 3 damage', 'Longer burn · 3 → 4 damage', 'Wider trail · 4 → 5 damage'],
  stone: ['Fire a wave where you face.', 'Longer wave · 5 → 7 damage', 'Wider wave · 7 → 9 damage', 'Longer wave · 9 → 11 damage'],
  lens: ['Wicklight reach +22%', 'Wicklight reach +44% total'],
  cord: ['Wider areas +16%', 'Wider areas +32% total'],
  seal: ['Embers last 40% longer.', 'Embers last 80% longer.'],
  core: ['Attack cooldowns −10%', 'Attack cooldowns −20% total'],
};

const tideEffects = {
  ...effects,
  lens: ['Wicklight reach +16%', 'Wicklight reach +32% total'],
  stitch: ['Lay a trail of burning cinders.', 'Wider trail · 3 → 4 damage', 'Longer burn · 4 → 5 damage', 'Wider trail · 5 → 6 damage'],
};

export function readyToEvolve(s, key) {
  return !s.evolved[key] && s.gear[key] === 4 && !!s.gear[E.BOOK[key].pair];
}

export function upgradeDetail(s, key) {
  const card = E.choice(s, key);
  const item = E.BOOK[key];
  if (key.startsWith('evolve-')) {
    return { ...card, tag: 'Evolve ' + E.BOOK[key.slice(7)].name };
  }
  if (!item) {
    const boosts = {
      mend: ['Instant', 'Recover up to 2 hearts.'],
      halo: ['Shield', 'Block the next hit.'],
      burst: ['Instant', 'Repel and stun nearby spirits.'],
      hush: ['Instant', 'Stun nearby spirits for 2.7s.'],
      sweep: ['Timed · +20s', 'Double your glass pickup reach.'],
    };
    const [tag, text] = boosts[key];
    return { ...card, tag, text };
  }
  const rank = s.gear[key] || 0;
  const weapon = item.pair ? key : weapons.find(id => E.BOOK[id].pair === key);
  const partner = item.pair || weapon;
  const weaponRank = (s.gear[weapon] || 0) + Number(weapon === key);
  const paired = !!s.gear[partner];
  const max = item.pair ? 4 : 2;
  const tag = (item.pair ? 'Weapon' : 'Charm') + (rank ? ' · ' + rank + ' → ' + (rank + 1) : ' · New');
  let link = '';
  if (s.evolved[weapon]) link = 'Paired with ' + E.BOOK[weapon].evolution;
  else {
    const full = Object.keys(s.gear).filter(k => E.BOOK[k].kind === E.BOOK[partner].kind).length >= (item.pair ? 2 : 3);
    if (!paired) link = full ? (item.pair ? 'Charms full · No evolution' : 'Weapons full · No evolution') : 'Pair with ' + E.BOOK[partner].name;
    else if (weaponRank === 4) link = 'Open a chest to evolve';
    else link = E.BOOK[weapon].name + ' rank 4 → chest';
  }
  return { name: card.name, tag, text: (s.revision === 2 ? tideEffects : effects)[key][rank], link, rank, max, paired };
}

export function loadout(s) {
  const ids = Object.keys(s.gear);
  const used = ids.filter(key => E.BOOK[key].kind === 'weapon').length;
  return used + '/3 weapons · ' + (ids.length - used) + '/2 charms';
}

// Current effects describe the equipment in hand, independent of the next offer.
function effect(s, key) {
  const rank = s.gear[key];
  if (s.evolved[key]) {
    return {
      wick: 'Each spark jumps to ' + (s.revision === 2 ? 2 : 3) + ' more spirits.',
      chime: 'Two rings of chimes spin in opposite directions.',
      stitch: s.revision === 2 ? 'Your ember trail flares after 0.6s.' : 'Your embers flare as they fade.',
      stone: 'Forward waves hit again on return.',
    }[key];
  }
  const count = rank >= 4 ? 3 : rank >= 2 ? 2 : 1;
  switch (key) {
    case 'wick': return 'Nearest ' + (rank > 2 ? (rank - 1) + ' spirits' : 'spirit') + ' · ' + (3 + rank) + ' damage';
    case 'chime': return count + ' orbiting ' + (count === 1 ? 'chime' : 'chimes') + ' · ' + (2 + rank) + ' damage';
    case 'stitch': return 'Moving leaves embers · ' + ((s.revision === 2 ? 2 : 1) + rank) + ' damage';
    case 'stone': return 'Wave in your last direction · ' + (3 + rank * 2) + ' damage';
    default: {
      const text = (s.revision === 2 ? tideEffects : effects)[key][rank - 1];
      return s.evolved.wick ? text.replace('Wicklight', E.BOOK.wick.evolution) : text;
    }
  }
}

export function equippedGear(s) {
  // Preserve acquisition order within each band so a new charm won't move a weapon.
  const ids = Object.keys(s.gear);
  const full = ids.filter(id => E.BOOK[id].kind === 'charm').length === 2;
  return ['weapon', 'charm'].map(kind => ids.filter(id => E.BOOK[id].kind === kind).map(key => {
    const { name, evolution, pair } = E.BOOK[key];
    const rank = s.gear[key];
    const evolved = !!s.evolved[key];
    const ready = !!pair && readyToEvolve(s, key);
    let path = '';
    if (pair && !evolved) {
      if (!s.gear[pair]) path = full ? 'No slot for ' + E.BOOK[pair].name : 'Pair with ' + E.BOOK[pair].name;
      else if (ready) path = 'Chest → ' + evolution;
      else path = 'Paired · Rank 4 → chest';
    }
    return { key, name: evolved ? evolution : name, rank, kind, max: pair ? 4 : 2, evolved, ready, path, effect: effect(s, key) };
  }));
}

export function pickupSeconds(s) {
  return Math.max(0, Math.ceil((s.p.lureUntil - s.tick) / E.HZ));
}

export const clock = ticks => {
  const seconds = Math.floor(ticks / E.HZ);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};

// Only one short instruction on the LCD. The pause chart can explain the detour.
export function watchObjective(s) {
  const sec = Math.floor(s.tick / E.HZ);
  const left = (E.END / E.HZ) - sec;
  if (left <= 15) return { icon: 'dawn', label: 'Dawn in ' + left + 's', note: 'Keep moving until dawn at 10:00.' };
  if (sec >= 510 && !s.bossDead && s.foes.some(f => f.kind === 'boss')) {
    return { icon: 'spirit', label: 'Bell Eater', note: 'Dodge the lanes. Outlast the Bell Eater.' };
  }
  if (s.relics.length) return weapons.some(k => readyToEvolve(s, k))
    ? { icon: 'chest', label: 'Chest · Evolve', note: 'Walk over a chest to evolve your weapon.' }
    : { icon: 'chest', label: 'Chest · Upgrade', note: 'Walk over a chest for a free upgrade.' };
  if (sec >= 510) return { icon: 'dawn', label: 'Dawn in ' + clock(E.END - sec * E.HZ), note: 'Hold out until dawn at 10:00.' };
  const post = nearestBell(E.POSTS, s);
  if (post && post.at <= sec) return { icon: 'bell', label: 'Ring ' + post.name, note: 'Cross ' + post.name + ' to stun spirits and pull in glass.' };
  const next = post || E.POSTS.find(p => p.at > sec);
  if (next && next.at - sec <= 20) return { icon: 'bell', label: next.name + ' · ' + (next.at - sec) + 's', note: next.name + ' lights at ' + clock(next.at * E.HZ) + '.' };
  if (s.foes.some(f => f.kind === 'elite')) return { icon: 'spirit', label: 'Elite → Chest', note: 'Defeat the elite for a chest.' };
  if (s.level === 1) return { icon: 'glass', label: 'Gather glass', note: 'Collect green glass to level up.' };
  if (next) return { icon: 'bell', label: 'Next bell ' + clock(next.at * E.HZ), note: next.name + ' lights at ' + clock(next.at * E.HZ) + '.' };
  return { icon: 'spirit', label: 'Boss at 8:30', note: 'The Bell Eater arrives at 8:30. Watch for red lanes.' };
}

export function nextGoal(s) {
  return watchObjective(s).note;
}
