// node scripts/check-vacancy-crew.mjs [webkit] [--painted]
// Exercise the real club frame with a read-only, in-memory host and the server clock.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';

for (const part of 'calendar county world pace loot shop raid-puzzles raids calls line requests patch desk-puzzles desk engine'.split(' ')) {
  await import('../supabase/functions/_shared/vacancy-' + part + '.js');
}
const server = globalThis.ColonyEngine;
const assets = new URL('../public/vacancy/', import.meta.url);
const dir = await mkdtemp(join(tmpdir(), 'vacancy-crew-'));
const mobile = process.argv[2] === 'webkit';
const browser = await (mobile ? webkit : chromium).launch({
  executablePath: !mobile && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
});
console.log('Screens:', dir);

async function startHost(page) {
  let now = Date.UTC(2026, 11, 12, 14);
  let state = server.create({ now, seed: 1550 });
  const act = (action) => { state = server.apply(state, action, now); };
  for (const [playerId, name, background, strength] of [
    ['member', 'Sal', 'cook', 'Intelligence'],
    ['mina', 'Mina Flores', 'mechanic', 'Charisma'],
    ['sol', 'Sol', 'dispatcher', 'Strength'],
    ['lina', 'Lina', 'medic', 'Dexterity'],
    ['dani', 'DaniTheUnreasonablyLongCallsign', 'guide', 'Intelligence'],
  ]) act({ type: 'createSurvivor', playerId, name, background, strength });
  state.survivors.find(p => p.id === 'dani').energy = 0;
  // Four energy remain after the garden, enough to preview both station rolls.
  Object.assign(state.survivors.find(p => p.id === 'member'), {level: 5, maxEnergy: 5, energy: 5});
  act({ type: 'join', playerId: 'member', missionId: 'garden' });
  now += 3 * 60_000;
  act({ type: 'join', playerId: 'mina', missionId: 'depot' });
  act({ type: 'assist', playerId: 'sol', missionId: 'depot' });
  assert.equal(state.runs.garden.phase, 'active');
  assert.equal(state.runs.depot.phase, 'recruiting');
  await page.exposeFunction('sendToClub', ({ id, op }) => {
    assert.equal(op, 'load');
    const view = server.sync(state, now);
    for (const key of ['rng', 'lootSeed', 'shopSeed', 'seed']) delete view[key];
    return { source: 'vacancy-host', id, state: view, revision: view.minute, playerId: 'member' };
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://vacancy.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({
      contentType: 'text/html',
      body:
        '<meta name="viewport" content="width=device-width, initial-scale=1"><script>' +
        'addEventListener("message",async e=>{if(e.data.source==="vacancy-client")' +
        'e.source.postMessage(await sendToClub(e.data),e.origin)});</script>' +
        '<iframe style="border:none;position:fixed;inset:0;width:100%;height:100%" src="/vacancy/index.html?mode=club#room=club.member"></iframe>',
    });
    if (!url.pathname.startsWith('/vacancy/')) return route.abort();
    const file = new URL(url.pathname.slice('/vacancy/'.length), assets);
    if (!file.href.startsWith(assets.href)) return route.abort();
    return route.fulfill({ path: fileURLToPath(file) });
  });
  await page.goto('https://vacancy.test/');
  return async () => {
    now += (state.runs.garden.endsAt - state.minute) * 60_000;
    await page.frameLocator('iframe').locator('body').evaluate(() => window.dispatchEvent(new Event('online')));
  };
}

async function exercise(width, height) {
  const touch = mobile || width <= 800;
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: touch, hasTouch: touch,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  if(process.argv.includes('--painted'))await page.addInitScript(()=>localStorage.setItem('vacancy.painted','1'));
  page.setDefaultTimeout(30000);
  const game = page.frameLocator('iframe');
  async function press(selector) {
    const el = game.locator(selector);
    if (touch) await el.tap();
    else {
      await el.focus();
      await el.press('Enter');
    }
  }
  async function snap(name) {
    await page.screenshot({ path: join(dir, width + '-' + name + '.png'), animations: 'disabled' });
    const overflow = await game.locator('html, .main-view, .crew-pass, .drawer, .drawer-body, .guide-tabs, .guide-tabs button, .carry-list')
      .evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1)
        .map(el => [el.className || el.tagName, el.scrollWidth - el.clientWidth]));
    assert.deepEqual(overflow, [], width + ' ' + name + ' overflow ' + JSON.stringify(overflow));
  }
  try {
    const finishGarden = await startHost(page);
    await expect(game.locator('.arrival-exit')).toBeInViewport();
    await expect(game.locator('[data-arrival=enter]')).toBeVisible();
    await snap('title');
    await press('[data-arrival=enter]');
    await expect(game.locator('.lodge-menu')).toBeInViewport();
    await press('.lodge-menu');
    await expect(game.locator('.drawer [data-vacancy-exit]')).toBeInViewport();
    await snap('menu');
    await press('[data-action=title]');
    await expect(game.locator('#app')).toBeHidden();
    await press('[data-arrival=enter]');
    await press('.nav-item[data-id=survivors]');
    const cards = game.locator('.crew-pass');
    await expect(cards).toHaveCount(5);
    await expect(game.locator('.crew-pass[data-id=member]')).toContainText('Courtyard');
    await snap('crew');
    await press('[data-action=crew-layout]');
    await expect(game.locator('.duty-row')).toHaveCount(5);
    await snap('list');
    await press('[data-action=crew-layout]');
    await press('[data-action=crew-filter][data-id=busy]');
    await expect(cards).toHaveCount(3);
    await press('.crew-pass[data-id=member]');
    await expect(game.locator('.crew-id')).toBeVisible();
    await snap('profile');
    await press('.drawer [data-action=mission][data-id=garden]');
    await expect(game.locator('.drawer[data-panel=mission]')).toBeVisible();
    await snap('mission');
    await press('.drawer-close');
    await press('.lodge-clock');
    await expect(game.locator('.clock-shift')).toHaveCount(2);
    await snap('clock');
    await press('.clock-shift [data-action=mission][data-id=depot]');
    await expect(game.locator('.drawer')).toContainText('Mina Flores');
    await expect(game.locator('.drawer')).toContainText('Sol');
    await snap('depot');
    await press('.drawer-close');
    await finishGarden();
    await expect(cards).toHaveCount(2);
    await expect(game.locator('.crew-pass[data-id=member]')).toHaveCount(0);
    await press('[data-action=crew-filter][data-id=all]');
    await expect(cards).toHaveCount(5);
    await press('.nav-item[data-id=board]');
    await expect(game.locator('.board-view')).toBeVisible();
    await snap('board');
    await press('[data-action=board-tier][data-id="2"]');
    await expect(game.locator('.board-view .mission-row[data-id=depot]')).toBeVisible();
    await snap('scouting');
    await press('.board-view .mission-row[data-id=ferry]');
    await expect(game.locator('.job-return')).toContainText('Your pack');
    await press('[data-action=role][data-id=load]');
    await expect(game.locator('[data-action=role][data-id=load]')).toHaveAttribute('aria-pressed','true');
    await snap('ferry');
    await press('.drawer-close');
    await press('[data-action=board-tier][data-id="3"]');
    await press('.board-view .mission-row[data-id=pump]');
    await expect(game.locator('.shift-risk')).toContainText('24 hours');
    await expect(game.locator('.forecast-check')).toHaveCount(2);
    await snap('crossing');
    await press('.drawer-close');
    await press('.nav-item[data-id=journal]');
    await press('[data-action=guide]');
    await snap('guide');
    await press('.guide-tabs [data-id=items]');
    await expect(game.locator('.guide-tabs [aria-pressed=true]')).toHaveText('Items');
    await snap('items');
    await press('[data-section=items-job] summary');
    await expect(game.locator('[data-section=items-job] .carry-list')).toContainText('Test meter');
    await press('[data-section=items-job] [data-action=my-character]');
    await expect(game.locator('.pack-tabs [aria-pressed=true]')).toContainText('Pack');
    await snap('inventory');
    await press('.drawer [data-action=guide][data-id=items]');
    await press('.guide-tabs [data-id=road]');
    await expect(game.locator('.guide-tabs [aria-pressed=true]')).toHaveText('County');
    await press('.guide-chapter[open] [data-action=line]');
    await expect(game.locator('[data-panel=line]')).toBeVisible();
    await snap('night-line');
    assert.deepEqual(errors, []);
    console.log(width + '×' + height, 'roster, schedule, profile, live return and board passed');
  } catch (error) {
    console.error(width, errors);
    await page.screenshot({ path: join(dir, width + '-error.png') }).catch(e => console.error(e.message));
    throw error;
  } finally {
    await page.close();
  }
}

try {
  for (const [width, height] of mobile ? [[320, 568], [390, 844], [568, 320]] : [[1366, 800], [375, 667]]) {
    await exercise(width, height);
  }
} finally {
  await browser.close();
}
