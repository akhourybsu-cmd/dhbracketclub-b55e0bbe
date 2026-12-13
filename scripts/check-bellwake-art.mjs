// Capture the native Pocket display with a disposable Practice save for a late-game art check.
// BELLWAKE_OUTPUT selects the screenshot directory; BELLWAKE_BROWSER accepts chromium or webkit.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { BellwakeEngine as E } from '../supabase/functions/_shared/arcade/bellwake/engine.js';
import { installHomeFixture } from './dh-home-fixture.mjs';

const output = process.env.BELLWAKE_OUTPUT || join(tmpdir(), 'bellwake-art');
const engine = process.env.BELLWAKE_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const savedSource = process.env.BELLWAKE_SOURCE;
const server = await createServer({
  server: { host: '127.0.0.1', port: 0 }, logLevel: 'error',
  plugins: savedSource ? [{
    name: 'bellwake-art-comparison', enforce: 'pre',
    async load(id) {
      const path = relative(process.cwd(), id.split('?')[0]);
      if (path.startsWith('src/games/bellwake/')) return readFile(join(savedSource, path), 'utf8');
    },
  }] : [],
});

const userId = '11111111-1111-4111-8111-111111111111';
const clubId = '22222222-2222-4222-8222-222222222222';
const saveKey = `dh:bellwake:v1:${clubId}:${userId}:slot`;
function stagedWatch() {
  const s = E.newRun(329626);
  s.tick = 510 * E.HZ - 1;
  s.timers.formation = s.tick + 60 * E.HZ;
  s.timers.spawn = s.tick + 2 * E.HZ;
  E.step(s, [0, 0]); // Real encounter scheduler creates the Bell Eater.
  const boss = s.foes.find(a => a.kind === 'boss');
  assert.ok(boss);
  Object.assign(boss, { x: s.p.x + 44, y: s.p.y - 16, phase: 'tell', timer: s.tick + 70, ax: -.94, ay: .342 });
  s.foes.filter(a => a.kind === 'drifter').forEach((a, i) => { a.x = s.p.x - 28 + i * 17; a.y = s.p.y + 20 + i * 8; });
  s.level = 8;
  s.kills = 96;
  s.gear = { wick: 4, chime: 3, stone: 2, lens: 1, cord: 1 };
  s.evolved = { wick: true };
  s.gems.push({ x: s.p.x + 16, y: s.p.y + 20, n: 3, magnet: false, swept: false });
  s.relics.push({ x: s.p.x - 19, y: s.p.y - 18 });
  return { v: 1, seed: s.seed, state: s, ticket: null, queue: [], open: [], openTicks: 0, sequence: 0, rankStatus: 'Practice' };
}

// Populate the engine's actual caps with deterministic cases for visual stress tests.
function crowdedWatch() {
  const watch = stagedWatch();
  const s = watch.state;
  const kinds = ['drifter', 'moth', 'drifter', 'skimmer', 'choir', 'bearer'];
  const model = s.foes.find(a => a.kind === 'drifter');
  for (let i = 0; s.foes.length < 115; i++) {
    const angle = i * 2.399963;
    const radius = 26 + (i % 31) * 3.1;
    const x = s.p.x + radius * Math.cos(angle);
    const y = s.p.y + radius * Math.sin(angle) * .8;
    if (!E.free(x, y, 8)) continue;
    const kind = s.foes.length === 24 || s.foes.length === 81 ? 'elite' : kinds[i % kinds.length];
    s.foes.push({ ...model, id: s.nextId++, x, y, kind, hp: 16, max: 16, timer: s.tick + 90 });
  }
  while (s.gems.length < 100) {
    const i = s.gems.length;
    const angle = i * 2.399963;
    const radius = 26 + (i % 13) * 6;
    s.gems.push({ x: s.p.x + Math.cos(angle) * radius, y: s.p.y + Math.sin(angle) * radius,
      n: i % 7 === 0 ? 6 : 1, magnet: false, swept: false });
  }
  return watch;
}

function upgradeWatch() {
  const watch = stagedWatch();
  watch.state.xp = watch.state.needed;
  E.step(watch.state, [0, 0]);
  assert.equal(watch.state.mode, 'choice');
  assert.equal(watch.state.cards.length, 3);
  return watch;
}

// Let the real last flight enter from beyond the edges of the LCD.
function finalSwarm() {
  const s = E.newRun(31, 2);
  Object.assign(s, {
    tick: 578 * E.HZ - 1, level: 19, needed: 259, bossDead: true, postUsed: [true, true, true],
    gear: { wick: 4, lens: 2, stitch: 4, chime: 4, seal: 2 }, evolved: { wick: true, stitch: true }, foes: [],
  });
  for (let i = 0; i < 5 * E.HZ; i++) {
    E.step(s, E.packed(Math.cos(i * .013), Math.sin(i * .013)));
    s.sound = [];
  }
  assert.ok(s.foes.length > 55 && s.mode === 'play');
  return { v: 1, seed: s.seed, state: s, watchId: 'surge', practice: { version: 2, light: 'plain' }, ticket: null };
}

// Playwright clocks are context-wide, so real CPU timings need a separate context as well as a fresh module graph.
async function profileArt(browser, base, snapshot, width, height, reduced) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route('**/bellwake-art-bench', route => route.fulfill({ contentType: 'text/html', body: '<title>Art timings</title>' }));
  try {
    await page.goto(base + '/bellwake-art-bench');
    return await page.evaluate(async ({ snapshot, width, height, reduced }) => {
      const { createBellwakeArt } = await import('/src/games/bellwake/art.js');
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const g = canvas.getContext('2d');
      const original = JSON.stringify(snapshot);
      const start = performance.now();
      const art = createBellwakeArt();
      art.arena(g, snapshot, reduced);
      const coldMs = performance.now() - start;
      const first = canvas.toDataURL();
      art.arena(g, snapshot, reduced);
      const repeatable = canvas.toDataURL() === first;
      const samples = [];
      const tick = snapshot.tick;
      for (let i = 0; i < 60; i++) {
        snapshot.tick = tick + i;
        const at = performance.now();
        art.arena(g, snapshot, reduced);
        samples.push(performance.now() - at);
      }
      snapshot.tick = tick;
      samples.sort((a, b) => a - b);
      return { foes: snapshot.foes.length, gems: snapshot.gems.length, repeatable,
        immutable: original === JSON.stringify(snapshot), coldMs, medianMs: samples[29], p95Ms: samples[56] };
    }, { snapshot, width, height, reduced });
  } finally { await context.close(); }
}

async function capture(browser, base, viewport, motion) {
  const mobile = viewport.width < 1000;
  const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile,
    reducedMotion: motion, serviceWorkers: 'block' });
  const page = await context.newPage();
  const prefix = `${engine}-${viewport.width}x${viewport.height}-${motion}`;
  const path = scene => join(output, `${prefix}-${scene}.png`);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await installHomeFixture(page, { mesomon: true, pocket: { userId, clubId, installedSlugs: ['bellwake'] } });
  await page.route('**/src/hooks/useOnboardingStatus.ts*', route => route.fulfill({
    contentType: 'text/javascript', body: "export const useOnboardingStatus=()=>({state:'approved',loading:false});",
  }));
  try {
    const lcd = page.getByRole('main', { name: 'Bellwake game screen' });
    const scene = name => expect(lcd).toHaveAttribute('data-scene', name);
    const menuFits = async name => {
      const overflow = await lcd.locator('.bw-menu').evaluate(el =>
        Math.max(el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight));
      assert.ok(overflow <= 1, `${prefix} ${name} overflowed by ${overflow}px`);
    };
    const option = name => lcd.getByRole('button', { name, exact: true });
    const hudFits = async () => {
      const overflow = await lcd.locator('.bw-hud').evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const visible = [...el.querySelectorAll('.bw-health,.bw-time,.bw-level,.bw-gear,.bw-boost,.bw-target,.bw-objective')]
          .map(n => n.getBoundingClientRect()).filter(r => r.width);
        return visible.some((r, i) => r.left < bounds.left || r.right > bounds.right ||
          visible.slice(i + 1).some(b => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top));
      });
      assert.ok(!overflow, prefix + ' HUD collision');
    };
    await page.goto(`${base}/dh-pocket?game=bellwake`, { timeout: 90_000 });
    // The first load includes Vite's lazy cartridge transform and the Pocket boot sequence.
    await expect(lcd).toHaveAttribute('data-scene', 'title', { timeout: 20_000 });
    await page.screenshot({ path: path('title') });
    // Control only elapsed wall time. Button presses, layout, HUD, render calls and save loading remain real.
    const clockStart = new Date('2026-11-30T12:00:00Z');
    await page.clock.install({ time: clockStart });
    await page.clock.pauseAt(new Date(clockStart.getTime() + 1000));
    await page.getByRole('button', { name: /^Practice\b/ }).click({ force: true });
    await scene('playing');
    await page.clock.runFor(240);
    await page.screenshot({ path: path('playing') });
    if (!savedSource) await hudFits();
    const canvas = lcd.locator('canvas');
    const viewportOK = async () => {
      for (const loc of [canvas, page.getByRole('group', { name: 'Movement joystick' }), page.getByRole('button', { name: /Back or pause/ })]) {
        const b = await loc.boundingBox();
        assert.ok(b && b.x >= -1 && b.y >= -1 && b.width > 0 && b.height > 0 &&
          b.x + b.width <= viewport.width + 1 && b.y + b.height <= viewport.height + 1, `${prefix} ${JSON.stringify(b)}`);
      }
    };
    await viewportOK();
    await page.keyboard.press('Escape');
    await scene('pause');
    await page.screenshot({ path: path('pause') });
    if (!savedSource) {
      await menuFits('pause');
      await expect(lcd.getByRole('img', { name: /Parish map/ })).toBeVisible();
      await option('Field notes').click({force: true});
      await page.screenshot({ path: path('guide') });
      await menuFits('guide');
      await page.keyboard.press('Escape');
      await scene('pause');
    }
    async function openFixture(watch, next) {
      await page.getByRole('button', { name: 'Save & eject' }).click({ force: true });
      const cart = page.getByRole('button', { name: 'Play Bellwake' });
      await expect(cart).toBeVisible();
      await page.evaluate(([key, watch]) => localStorage.setItem(key, JSON.stringify(watch)), [saveKey, watch]);
      await cart.click({ force: true });
      await page.clock.runFor(1800);
      await scene('title');
      await page.getByRole('button', { name: 'Continue watch' }).click({ force: true });
      await scene(next);
      await page.clock.runFor(80);
      await viewportOK();
    }
    const full = stagedWatch();
    full.state.p.lureUntil = full.state.tick + E.HZ * 20;
    full.state.p.guard = 1;
    full.state.p.max = 8;
    full.state.p.hp = 7;
    await openFixture(full, 'playing');
    await page.screenshot({ path: path('boss') });
    if (!savedSource) {
      await hudFits();
      await expect(lcd.locator('.bw-hud .bw-socket:not(:empty)')).toHaveCount(5);
      await expect(option('View loadout')).toHaveAttribute('aria-description', /Forklight.*Evolved/);
      if (mobile) await option('View loadout').tap({force: true});
      else {
        await option('View loadout').focus();
        await page.keyboard.press('Enter');
      }
      await scene('loadout');
      await page.clock.runFor(2800);
      await page.screenshot({ path: path('loadout') });
      await menuFits('loadout');
      await expect(lcd.locator('.bw-equipment')).toContainText('Forklight');
      if (await option('Charms & boosts').count()) {
        await option('Charms & boosts').click({ force: true });
        await page.screenshot({ path: path('boosts') });
        await menuFits('boosts');
      }
      await expect(lcd.locator('.bw-effects')).toBeVisible();
      await expect(lcd.locator('.bw-equipment')).toContainText('Shield');
      await expect(lcd.locator('.bw-equipment')).toContainText('20s');
      await page.keyboard.press('Escape');
      await scene('playing');
      await page.clock.runFor(80);
      await expect(lcd.locator('.bw-boost')).toContainText('20s');
    }
    await page.keyboard.press('Escape');
    await scene('pause');
    if (!savedSource) {
      await page.screenshot({ path: path('map') });
      await menuFits('map');
      await option('Loadout').click({ force: true });
      await scene('loadout');
      await page.keyboard.press('Escape');
      await scene('pause');
    }
    const crowd = crowdedWatch();
    await openFixture(crowd, 'playing');
    await page.screenshot({ path: path('crowd') });
    if (!savedSource) await hudFits();
    const dimensions = await canvas.evaluate(el => ({ width: el.width, height: el.height }));
    await page.keyboard.press('Escape');
    await scene('pause');
    const upgrade = upgradeWatch();
    await openFixture(upgrade, 'choice');
    const cards = lcd.locator('.bw-upgrades').getByRole('button');
    await expect(cards).toHaveCount(3);
    for (const key of upgrade.state.cards) {
      assert.ok((await cards.allTextContents()).some(text => text.includes(E.choice(upgrade.state, key).name)));
    }
    await page.screenshot({ path: path('upgrade') });
    if (!savedSource) {
      await menuFits('upgrade');
      await option('Loadout').click({ force: true });
      await scene('loadout');
      await option('Back to upgrades').click({ force: true });
      await scene('choice');
      await expect(cards).toHaveCount(3);
      await expect(cards.first()).toHaveAccessibleName(E.choice(upgrade.state, upgrade.state.cards[0]).name);
    }
    await cards.first().click({ force: true });
    await scene('playing');
    await page.clock.runFor(40);
    if (!savedSource) {
      await page.keyboard.press('Escape');
      await scene('pause');
      const late = stagedWatch();
      late.watchId = 'dawn';
      late.startSparks = 9;
      late.practice = { version: 1, light: 'plain' };
      late.state.tick = E.END - E.HZ;
      late.state.bossDead = true;
      late.state.foes = [];
      late.state.postUsed = [true, true, true];
      await openFixture(late, 'playing');
      await page.clock.runFor(1100);
      await scene('result');
      await page.screenshot({ path: path('result') });
      await menuFits('result');
      await option('Tide light unlocked').click({ force: true });
      await scene('lights');
      await option('Harbor light').click({ force: true });
      await expect(option('Harbor light')).toHaveAttribute('aria-pressed', 'true');
      await page.screenshot({ path: path('lights') });
      await menuFits('lights');
      await page.keyboard.press('Escape');
      await scene('result');
      await option('Play again').click({ force: true });
      await scene('playing');
      await page.clock.runFor(100);
      const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
      assert.equal(saved.practice.light, 'harbor');
      assert.equal(saved.state.p.guard, 1);
      await expect(lcd.getByRole('img', { name: /shielded/ })).toBeVisible();
      await viewportOK();
      await page.keyboard.press('Escape');
      await scene('pause');
      const detour = stagedWatch();
      const s = detour.state;
      s.tick = 4 * 60 * E.HZ;
      s.foes = [];
      s.postUsed = [false, false, false];
      s.relics = [];
      s.p.lureUntil = s.tick + 20 * E.HZ;
      s.level = 13;
      s.xp = 100;
      s.needed = 160;
      await openFixture(detour, 'playing');
      await hudFits();
      await expect(lcd.locator('.bw-objective')).toContainText('Ring Ferry Steps');
      await page.screenshot({ path: path('bearing') });
      await page.keyboard.press('Escape');
      await scene('pause');
      await openFixture(finalSwarm(), 'playing');
      await page.screenshot({ path: path('surge') });
    }
    const stats = await profileArt(browser, base, crowd.state, dimensions.width, dimensions.height, motion === 'reduce');
    assert.ok(stats.coldMs > 0, 'The benchmark must use a running browser clock');
    assert.equal(stats.foes, 115);
    assert.equal(stats.gems, 100);
    assert.ok(stats.immutable && stats.repeatable, 'Rendering the full encounter is deterministic and leaves replay state unchanged.');
    assert.deepEqual(errors, []);
    console.log(`PASS ${prefix} · title, HUD, chart, notes, loadout, boss, crowd, upgrade, controls fit, repeatable render, immutable state`);
    console.log(`  ${dimensions.width}×${dimensions.height} · 115 foes, 100 drops · first create + draw ${stats.coldMs.toFixed(1)} ms · warm median ${stats.medianMs.toFixed(1)} ms, p95 ${stats.p95Ms.toFixed(1)} ms`);
  } finally { await context.close(); }
}

try {
  await mkdir(output, { recursive: true });
  await server.listen();
  const base = server.resolvedUrls.local[0].replace(/\/$/, '');
  const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.BELLWAKE_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--no-sandbox'],
  });
  try {
    for (const [width, height, motion] of [[393, 852, 'no-preference'], [852, 393, 'reduce'], [320, 568, 'reduce'], [667, 375, 'reduce'], [1280, 800, 'no-preference']]) {
      await capture(browser, base, { width, height }, motion);
    }
  } finally { await browser.close(); }
} finally { await server.close(); }
