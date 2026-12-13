// Seeded playtests of a moving, glass-seeking keeper. No render calls or privileged upgrades.
// BELL_SEEDS=12 node scripts/check-bellwake-balance.mjs for a larger sample.
import assert from 'node:assert/strict';
import { BellwakeEngine as E } from '../supabase/functions/_shared/arcade/bellwake/engine.js';
import { advanceWatch, startPractice, takeUpgrade } from '../src/games/bellwake/keeper.js';

const priorities = {
  first: [],
  wick: ['wick', 'lens', 'chime', 'core', 'cord', 'stone', 'stitch', 'seal'],
  chime: ['chime', 'cord', 'wick', 'core', 'lens', 'stone', 'stitch', 'seal'],
  stitch: ['stitch', 'seal', 'chime', 'cord', 'wick', 'stone', 'core', 'lens'],
  stone: ['stone', 'core', 'wick', 'lens', 'chime', 'cord', 'stitch', 'seal'],
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const headings = Array.from({length: 8}, (_, i) => [Math.cos(Math.PI * i / 4), Math.sin(Math.PI * i / 4)]);

function steer(s, last) {
  const p = s.p, sec = s.tick / E.HZ;
  const nearby = s.foes.filter(f => distance(p, f) < 74);
  const aim = s.relics.find(c => distance(p, c) < 130)
    ?? E.POSTS.find((b, i) => !s.postUsed[i] && sec >= b.at && sec <= b.at + 18)
    ?? s.gems.reduce((best, g) => distance(p, g) < (best ? distance(p, best) : 96) ? g : best, null)
    ?? { x: 384 + 118 * Math.cos(sec * .34), y: 210 + 90 * Math.sin(sec * .34) };
  let best = -Infinity, input = [0, 0];
  for (const [dx, dy] of headings) {
    const next = { x: p.x + dx * 13, y: p.y + dy * 13 };
    if (!E.free(next.x, next.y)) continue;
    let score = distance(p, aim) - distance(next, aim) + (dx * last[0] + dy * last[1]) / 80;
    for (const f of nearby) score -= Math.max(0, f.r + 17 - distance(f, next)) * .5;
    if (score > best) { best = score; input = E.packed(dx, dy); }
  }
  return input;
}

function play(seed, build) {
  const s = E.newRun(seed);
  const run = { state: s, practice: startPractice(s, { sparks: 0, equipped: 'plain' }) };
  const order = [...priorities[build], 'mend', 'halo', 'sweep', 'hush', 'burst'];
  let input = [0, 0], hits = 0, firstHit, firstPick, bossDown, latePick;
  const minutes = [];
  while (s.mode === 'play' || s.mode === 'choice') {
    if (s.mode === 'choice') {
      firstPick ??= s.tick / E.HZ;
      if (s.level === 16) latePick ??= s.tick / E.HZ;
      const id = build === 'first' ? s.cards[0]
        : order.map(k => 'evolve-' + k).find(k => s.cards.includes(k)) ?? order.find(k => s.cards.includes(k));
      assert.ok(takeUpgrade(run, id));
      continue;
    }
    if (s.tick % 14 === 0) input = steer(s, input);
    const before = s.p.hp;
    advanceWatch(run, input);
    s.sound.length = 0;
    if (s.p.hp < before) { hits++; firstHit ??= s.tick / E.HZ; }
    if (s.bossDead) bossDown ??= s.tick / E.HZ;
    if (s.tick % E.HZ === 0) {
      const m = Math.floor((s.tick - 1) / (60 * E.HZ));
      const sample = minutes[m] ??= { peak: 0, sum: 0, n: 0 };
      const view = E.camera(s, 176, 279);
      const count = s.foes.filter(a => a.x >= view.x && a.y >= view.y && a.x < view.x + 176 && a.y < view.y + 279).length;
      sample.peak = Math.max(sample.peak, count);
      sample.sum += count;
      sample.n++;
    }
  }
  return { minutes, clear: s.mode === 'won', time: s.tick / E.HZ, kills: s.kills, level: s.level,
    firstHit, hits, firstPick, latePick, bossDown };
}

function median(list) {
  const a = list.filter(Number.isFinite).sort((a, b) => a - b);
  return a.length ? Math.round((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2) : '-';
}

const seeds = Number(process.env.BELL_SEEDS || 8);
assert.ok(Number.isInteger(seeds) && seeds > 0 && seeds <= 100);

for (const build of Object.keys(priorities)) {
  const runs = Array.from({length: seeds}, (_, i) => play(420017 + 90319 * i, build));
  const stat = key => median(runs.map(r => r[key]));
  const series = f => Array.from({length: 10}, (_, i) => median(runs.map(r => r.minutes[i] && f(r.minutes[i])))).join(' ');
  const wins = runs.filter(r => r.clear);
  if (seeds >= 8) {
    assert.ok(stat('firstPick') >= 10 && stat('firstPick') <= 28, 'Check opening XP for ' + build);
    assert.ok(runs.every(r => r.time >= 60), 'An active keeper fell in the first minute');
    assert.ok(wins.length, 'No clear for ' + build);
    assert.ok(stat('latePick') >= 330 && stat('latePick') <= 490, 'Check pacing for ' + build);
    assert.ok(median(wins.map(r => r.minutes[9].peak)) >= 30, 'Last swarm too sparse');
  }
  console.log(build, wins.length + '/' + seeds,
    ...['time','kills','level','firstHit','hits','firstPick','latePick','bossDown'].map(k => k + '=' + stat(k)));
  console.log('  visible mean', series(m => m.sum / m.n), ' peak', series(m => m.peak));
}
