// node scripts/check-vacancy-moments.mjs [webkit]
// Use the real colony engine with an isolated club host. No member data leaves this process.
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
const playerId = 'member';
const assets = new URL('../public/vacancy/', import.meta.url);
const dir = await mkdtemp(join(tmpdir(), 'vacancy-moments-'));
const mobile = process.argv[2] === 'webkit';
const browser = await (mobile ? webkit : chromium).launch({
  executablePath: !mobile && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
});
console.log('Screens:', dir);

async function host(page) {
  let now = Date.UTC(2026, 11, 12, 14);
  let state = server.create({ now, seed: 1550 });
  state = server.apply(state, { type: 'createSurvivor', playerId, name: 'Sal', background: 'cook', strength: 'Intelligence' }, now);
  state.survivors[0].xp = 5;
  state = server.apply(state, { type: 'join', playerId, missionId: 'garden' }, now);
  const writes = [];
  const end = state.runs.garden.endsAt;
  const finish = () => {
    now += (end - state.minute) * 60_000;
    state = server.sync(state, now);
    const p = state.survivors[0];
    assert.deepEqual([p.level, p.points, p.energy, p.xp], [2, 1, 4, 0]);
    assert.equal(p.promotion.reportId, state.reports.find(r => r.missionId === 'garden').id);
  };
  await page.exposeFunction('sendToClub', ({ id, op, action }) => {
    if (op === 'act') {
      assert.ok(['dismissPromotion', 'upgrade', 'readReports'].includes(action.type));
      assert.equal(action.playerId, playerId);
      state = server.apply(state, action, now);
      writes.push(action);
    } else {
      assert.equal(op, 'load');
      state = server.sync(state, now);
    }
    const view = { ...state };
    for (const key of ['rng', 'lootSeed', 'shopSeed', 'seed']) delete view[key];
    return { source: 'vacancy-host', id, state: view, revision: state.minute + writes.length, playerId };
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
        '<body style="margin:0;background:#101e1c;color:#f5edda"><nav style="height:45px;line-height:45px;padding-left:12px">&larr; DH Games</nav>' +
        '<iframe style="border:none;display:block;width:100%;height:calc(100dvh - 45px)" src="/vacancy/index.html?mode=club#room=club.member"></iframe>',
    });
    if (!url.pathname.startsWith('/vacancy/')) return route.abort();
    const file = new URL(url.pathname.slice('/vacancy/'.length), assets);
    if (!file.href.startsWith(assets.href)) return route.abort();
    return route.fulfill({ path: fileURLToPath(file) });
  });
  return { finish, writes, survivor: () => state.survivors[0] };
}

async function exercise(width, height, upgrade) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const game = page.frameLocator('iframe');
  const promotion = game.locator('#reward-stage [role=dialog][data-moment=promotion]');
  const receipt = game.locator('#reward-stage [data-moment=upgrade]');
  const drawer = game.locator('.drawer[data-panel=character]');
  const shot = name => page.screenshot({ path: join(dir, width + '-' + name + '.png'), animations: 'disabled' });
  const press = async el => {
    await expect(el).toBeEnabled();
    if (mobile) await el.tap();
    else {
      await el.focus();
      await el.press('Enter');
    }
  };
  const enter = async () => {
    await expect(game.locator('[data-arrival=enter]')).toBeVisible();
    await expect(promotion).toBeHidden();
    await press(game.locator('[data-arrival=enter]'));
    await expect(game.locator('.game-shell')).toBeVisible();
  };
  try {
    const club = await host(page);
    // Exercise both a return while the app is closed and the live poll path.
    if (!upgrade) club.finish();
    await page.goto('https://vacancy.test/');
    await enter();
    if (upgrade) {
      await expect(promotion).toBeHidden();
      club.finish();
      await game.locator('body').evaluate(() => window.dispatchEvent(new Event('online')));
    }
    const reportId = club.survivor().promotion.reportId;
    await expect(promotion).toBeVisible();
    await expect(promotion.locator('[data-reward=upgrade]')).toBeEnabled();
    await expect(promotion.locator('[data-reward=dismiss]').first()).toBeVisible();
    await shot(upgrade ? 'live' : 'return');
    const clipped = await promotion.evaluate(panel =>
      [panel, ...panel.querySelectorAll('button')].filter(el => {
        const { top, bottom, left, right, width, height } = el.getBoundingClientRect();
        if (!width || !height) return false;
        return top < -1 || bottom > innerHeight + 1 || left < -1 || right > innerWidth + 1 ||
          el.scrollWidth > el.clientWidth + 1;
      }).map(el => el.dataset.reward || el.className));
    assert.deepEqual(clipped, [], width + 'px clipped controls: ' + JSON.stringify(clipped));
    assert.equal(club.writes.length, 0);
    if (upgrade) await press(promotion.locator('[data-reward=upgrade]'));
    else if (mobile) await press(promotion.locator('[data-reward=dismiss]').first());
    else await page.keyboard.press('Escape');
    await expect(promotion).toBeHidden();
    await expect.poll(() => club.writes.length).toBe(1);
    assert.deepEqual(club.writes[0], { type: 'dismissPromotion', playerId, reportId });
    assert.ok(!club.survivor().promotion);
    assert.equal(club.survivor().points, 1);
    if (upgrade) {
      await expect(drawer).toBeVisible();
      await press(drawer.locator('[data-action=upgrade][data-id=Energy]'));
      await expect(receipt).toBeVisible();
      await shot('upgrade');
      assert.deepEqual(club.writes[1], { type: 'upgrade', playerId, stat: 'Energy' });
      await press(drawer.locator('.drawer-close'));
      await expect(drawer).toBeHidden();
    }
    // Reload from the server after clearing the browser's own read markers.
    await game.locator('body').evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.reload();
    await enter();
    await expect(promotion).toBeHidden();
    await expect(receipt).toBeHidden();
    const p = club.survivor();
    const energy = upgrade ? 4.25 : 4;
    assert.deepEqual([p.points, p.energy, p.maxEnergy], [upgrade ? 0 : 1, energy, energy]);
    assert.equal(club.writes.length, upgrade ? 2 : 1);
    // A level ticket isn't an acknowledgement of the shift itself.
    await page.reload();
    const catchUp=game.locator('[data-arrival=dispatches]');
    await press(catchUp);
    await expect(game.locator('.return-lead')).toContainText('pool garden');
    const handover=game.locator('.drawer[data-panel=dispatches]');
    const overflow=await handover.evaluate(el=>el.scrollWidth-el.clientWidth);
    assert.ok(overflow<=1,'The return summary must fit the drawer');
    await shot('catch-up');
    await press(handover.locator('[data-action=read-reports]'));
    await expect(handover).toBeHidden();
    assert.deepEqual(club.writes.at(-1),{type:'readReports',playerId,reportId});
    await page.reload();
    await expect(game.locator('[data-arrival=enter]')).toBeVisible();
    await expect(catchUp).toHaveCount(0);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(width, errors);
    await shot(upgrade ? 'upgrade-error' : 'return-error');
    throw error;
  } finally {
    await page.close();
  }
}

try {
  for (const [width, height] of mobile ? [[320, 568], [390, 844], [568, 320]] : [[1366, 800]]) {
    await exercise(width, height, false);
    await exercise(width, height, true);
    console.log(width + '×' + height, 'promotion, dismissal, upgrade, catch-up and clean reload passed');
  }
} finally {
  await browser.close();
}
