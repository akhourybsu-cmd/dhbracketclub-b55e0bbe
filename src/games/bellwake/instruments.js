import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { lights } from './keeper.js';
import { equippedGear, clock, pickupSeconds } from './ledger.js';
import { ledgerIcon } from './menuIcons.js';
import { parishChart } from './chart.js';

export const el = (tag, cl, txt) => {
  const n = document.createElement(tag);
  if (cl) n.className = cl;
  if (txt !== undefined) n.textContent = txt;
  return n;
};

function stamp(key, text, cl) {
  const line = el('span', cl);
  line.append(ledgerIcon(key), text);
  return line;
}

export function rankPips(rank, max, gain = false) {
  const pips = el('span', 'bw-pips');
  pips.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < max; i++) pips.append(el('i', i < rank ? 'on' : gain && i === rank ? 'gain' : ''));
  return pips;
}

// Shared across the live HUD, level-up draft and pause menu. Only rebuild on scene changes.
export function gearStrip(s) {
  const rack = el('span', 'bw-gear');
  const summary = [];
  equippedGear(s).forEach((equipment, i) => {
    const group = el('span', 'bw-band');
    group.dataset.kind = i ? 'charm' : 'weapon';
    for (let j = 0; j < (i ? 2 : 3); j++) {
      const entry = equipment[j];
      const socket = el('span', 'bw-socket');
      if (entry) {
        const { key, name, rank, max, evolved, ready } = entry;
        socket.title = name + (evolved ? ' · Evolved' : ' · Rank ' + rank + (ready ? ' · Ready to evolve' : ''));
        summary.push(socket.title);
        socket.dataset.stage = evolved ? 'evolved' : ready ? 'ready' : 'base';
        socket.append(ledgerIcon(key), rankPips(rank, max));
        if (evolved || ready) socket.append(el('b', '', evolved ? '✦' : '↑'));
      }
      group.append(socket);
    }
    rack.append(group);
  });
  rack.setAttribute('aria-hidden', 'true');
  rack.title = summary.join(', ');
  return rack;
}

export function loadoutPanel(run) {
  const s = run.state;
  const sheet = el('div', 'bw-equipment');
  const sections = equippedGear(s).map((entries, i) => {
    const section = el('section');
    section.append(el('h3', '', (i ? 'Charms' : 'Weapons') + ' · ' + entries.length + (i ? '/2' : '/3')));
    if (!entries.length) section.append(el('p', 'bw-unfilled', 'Choose charms as you level up. They boost your weapons and unlock evolutions.'));
    for (const item of entries) {
      const row = el('article', 'bw-item');
      const glyph = el('span', 'bw-tile');
      glyph.append(ledgerIcon(item.key), rankPips(item.rank, item.max));
      const detail = el('div');
      const name = el('strong', '', item.name);
      name.append(el('small', '', item.evolved ? '✦ Evolved' : 'Rank ' + item.rank));
      detail.append(name, el('p', '', item.effect));
      if (item.path) detail.append(el('p', 'bw-recipe', item.path));
      row.append(glyph, detail);
      section.append(row);
    }
    return section;
  });
  const light = (!run.ticket && lights.find(l => l.id === run.practice?.light)) || lights[0];
  const status = el('section', 'bw-effects');
  status.append(el('h3', '', 'Lantern & boosts'));
  const bonus = light.id === 'harbor' ? 'Shield at the start' : light.effect;
  status.append(stamp(light.icon, light.name + ' · ' + bonus, 'bw-light'));
  const seconds = pickupSeconds(s);
  if (s.p.guard) status.append(stamp('halo', 'Shield · Blocks one hit'));
  if (seconds) status.append(stamp('sweep', 'Double glass reach · ' + seconds + 's'));
  sheet.append(...sections, status);
  return sheet;
}

export function chartPanel(s) {
  const block = el('div', 'bw-survey');
  const legend = el('div', 'bw-key');
  legend.append(el('b', 'bw-you', '◆ You'));
  E.POSTS.forEach((post, i) => {
    const ready = post.at * E.HZ <= s.tick;
    const used = s.postUsed[i];
    const line = stamp('bell', post.name);
    line.dataset.post = used ? 'rung' : ready ? 'ready' : 'later';
    line.append(el('b', '', used ? '✓' : ready ? 'Lit' : clock(post.at * E.HZ)));
    legend.append(line);
  });
  if (s.relics.length) legend.append(stamp('chest', 'Chest × ' + s.relics.length, 'bw-drops'));
  block.append(parishChart(s), legend);
  return block;
}

export function upgradeReceipt(s, key, card, healthBefore) {
  const gain = s.p.hp - healthBefore;
  const hearts = gain > 0 ? ' · +' + gain + (gain === 1 ? ' heart' : ' hearts') : '';
  const result = {
    mend: '', halo: ' · Shield ready', sweep: ' · ' + pickupSeconds(s) + 's',
    burst: ' · Spirits repelled', hush: ' · Spirits stunned',
  };
  const suffix = key.startsWith('evolve-') ? ' · Evolved' : card.max ? ' · Rank ' + s.gear[key] : result[key];
  return card.name + suffix + hearts;
}
