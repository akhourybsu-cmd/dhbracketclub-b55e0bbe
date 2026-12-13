import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';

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
  if (!item) return card;
  const rank = s.gear[key] || 0;
  const weapon = item.pair ? key : weapons.find(id => E.BOOK[id].pair === key);
  const partner = item.pair || weapon;
  const weaponRank = (s.gear[weapon] || 0) + Number(weapon === key);
  const paired = !!s.gear[partner];
  const max = item.pair ? 4 : 2;
  const tag = (item.pair ? 'Weapon' : 'Charm') + (rank ? ' · Rank ' + (rank + 1) : ' · New');
  let link = '';
  if (!s.evolved[weapon]) {
    const full = Object.keys(s.gear).filter(k => E.BOOK[k].kind === E.BOOK[partner].kind).length >= (item.pair ? 2 : 3);
    if (!paired) link = full ? (item.pair ? 'No free charm slot' : 'No free weapon slot') : 'Pair with ' + E.BOOK[partner].name;
    else if (weaponRank === 4) link = 'Ready for a reliquary';
    else link = E.BOOK[weapon].name + ' IV + chest';
  }
  return { name: card.name, tag, text: (s.revision === 2 ? tideEffects : effects)[key][rank], link, rank, max, paired };
}

export function loadout(s) {
  const ids = Object.keys(s.gear);
  const used = ids.filter(key => E.BOOK[key].kind === 'weapon').length;
  return used + '/3 weapons · ' + (ids.length - used) + '/2 charms';
}

export function nextGoal(s) {
  if (s.relics.length) return weapons.some(k => readyToEvolve(s, k))
    ? 'Open a reliquary to evolve' : 'Find the chest for an upgrade';
  const sec = Math.floor(s.tick / E.HZ);
  const active = E.POSTS.find((post, i) => !s.postUsed[i] && sec >= post.at);
  if (active) return 'Ring ' + active.name;
  if (sec >= 510) return s.bossDead ? 'Survive until 10:00' : 'Dodge the Bell Eater’s lanes';
  const post = E.POSTS.find(p => p.at > sec);
  if (post) return post.name + ' lights at ' + Math.floor(post.at / 60) + ':' + String(post.at % 60).padStart(2, '0');
  return 'Bell Eater at 8:30';
}
