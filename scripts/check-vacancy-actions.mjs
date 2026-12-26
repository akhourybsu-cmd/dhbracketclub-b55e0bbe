// node scripts/check-vacancy-actions.mjs [webkit]
// Recommendations are read-only. After the previews, test a real booking and
// a competing withdrawal against an isolated handler with a controlled clock.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';
import { handleVacancy } from '../supabase/functions/vacancy-state/handler.ts';

const root = new URL('../public/vacancy/', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
for (const [, part] of html.matchAll(/<script defer src="([a-z-]+)\.js"><\/script>/g)) {
  await import('../supabase/functions/_shared/vacancy-' + part + '.js');
  if (part === 'engine') break;
}
const engine = globalThis.ColonyEngine;
const clubId = '00000000-0000-4000-8000-000000000001';
const playerId = '00000000-0000-4000-8000-000000000002';
const dir = await mkdtemp(join(tmpdir(), 'vacancy-actions-'));
const safari = process.argv.includes('webkit');
const browser = await (safari ? webkit : chromium).launch({
  executablePath: !safari && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
});
console.log('Screens', dir);

async function host(page, errors) {
  const now = Date.UTC(2026, 11, 12, 9);
  let state = engine.create({ now, seed: 1550 });
  globalThis.ColonyCalendar.attach(state, 'UTC', now);
  const act = action => { state = engine.apply(state, { playerId, ...action }, state.syncedAt); };
  const advance = minute => { state = engine.sync(state, state.syncedAt + (minute - state.minute) * 60000); };
  act({ type: 'createSurvivor', name: 'Sal', background: 'cook', strength: 'Intelligence' });
  let expected = '', commits = 0;
  const services = {
    rules: { ...engine, sync: s => engine.sync(s, s.syncedAt),
      apply: (s, a) => engine.apply(s, a, s.syncedAt) },
    authenticate: async () => ({ playerId, timezone: 'UTC' }),
    snapshot: async () => ({ state: engine.sync(state, state.syncedAt), revision: state.minute + commits, priorAction: null }),
    commit: async (_, member, revision, next, id, action) => {
      assert.equal(member, playerId);
      assert.equal(revision, state.minute + commits);
      assert.ok(expected && expected !== 'stale' && id);
      assert.equal(action.type, expected);
      assert.equal(action.booking, engine.booking(state, playerId, 'ferry'));
      commits++;
      state = next;
      return 'saved';
    },
  };
  await page.exposeFunction('loadSnapshot', async ({ id, op, action }) => {
    if (op !== 'load' && !expected) errors.push('Preview attempted a write ' + JSON.stringify(action));
    const response = await handleVacancy(new Request('https://vacancy.test/state', {
      method: 'POST', headers: { authorization: 'Bearer fixture' },
      body: JSON.stringify({ op, id, action, clubId, memberId: playerId }),
    }), services);
    const payload = await response.json();
    if (expected === 'stale' && op === 'act') {
      assert.equal(response.status, 409);
      assert.equal(payload.code, 'action_unavailable');
    } else if (!response.ok) errors.push(payload.error);
    if (op === 'act') expected = '';
    return { source: 'vacancy-host', id, ...payload };
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://vacancy.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({
      contentType: 'text/html',
      body: '<meta name="viewport" content="width=device-width, initial-scale=1"><script>' +
        'addEventListener("message",async e=>{if(e.data.source==="vacancy-client")' +
        'e.source.postMessage(await loadSnapshot(e.data),e.origin)})</script>' +
        '<iframe style="position:fixed;inset:0;height:100%;width:100%;border:0" src="/vacancy/index.html?mode=club#room=' +
        clubId + '.' + playerId + '"></iframe>',
    });
    const path = new URL(url.pathname.slice('/vacancy/'.length), root);
    if (!url.pathname.startsWith('/vacancy/') || !path.href.startsWith(root.href)) return route.abort();
    return route.fulfill({ path: fileURLToPath(path) });
  });
  await page.goto('https://vacancy.test/');
  const refresh = () => page.frameLocator('iframe').locator('body').evaluate(() => window.dispatchEvent(new Event('online')));
  return {
    async returnWithWater() {
      // The reader already acknowledged the promotion on another device.
      state.survivors[0].xp = 5;
      act({ type: 'join', missionId: 'cistern' });
      advance(state.runs.cistern.endsAt);
      const me = state.survivors[0];
      assert.deepEqual([me.points, me.goods.water], [1, 1]);
      act({ type: 'dismissPromotion', reportId: me.promotion.reportId });
      Object.assign(state.colony, { supplies: 1, shelter: 1, shortageStreak: 1 });
      assert.equal(engine.night(state).short, 1);
      await refresh();
    },
    async openFerrySeat(sent) {
      const partner = '00000000-0000-4000-8000-000000000003';
      advance(engine.nextRefill(state.runs.garden.endsAt, state));
      Object.assign(state.colony, { supplies: 12, shortageStreak: 0 });
      if (sent) {
        Object.assign(state.colony, { supplies: 40, shelter: 4, ferryFilled: true });
        state.colony.freight.sent = sent;
      }
      act({ type: 'createSurvivor', playerId: partner, name: 'Kit', background: 'dispatcher', strength: 'Strength' });
      act({ type: 'join', playerId: partner, missionId: 'ferry', role: 'talk' });
      await refresh();
    },
    expectBooking(intent) {
      expected = intent;
      if (intent === 'stale') {
        act({type:'leave', playerId:state.runs.ferry.crew[0].playerId, missionId:'ferry'});
      }
    },
    verifyBooking(count, crew) {
      assert.equal(commits, count);
      assert.equal(state.runs.ferry?.crew.length || 0, crew);
    },
    async startGarden() {
      act({ type: 'hub', verb: 'give', target: 'water' });
      assert.equal(engine.night(state).short, 0);
      act({ type: 'join', missionId: 'garden' });
      advance(state.runs.garden.departsAt);
      assert.equal(state.runs.garden.phase, 'active');
      await refresh();
    },
  };
}

async function check(width, height, touch) {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: touch, isMobile: touch,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const game = page.frameLocator('iframe');
  const home = game.locator('.game-shell[data-view=map] [data-action=recommendations]');
  const drawer = game.locator('.drawer[data-panel=recommendations]');
  const items = drawer.locator('button.recommendation-item');
  const item = selector => drawer.locator('button.recommendation-item' + selector);
  const press = async locator => {
    if (touch) await locator.tap();
    else {
      await locator.focus();
      await expect(locator).toBeFocused();
      await locator.press('Enter');
    }
  };
  async function snap(name) {
    await page.screenshot({ path: join(dir, width + '-' + name + '.png'), animations: 'disabled' });
    const overflow = await game.locator('html,.main-view,.operations,.partner-invite,[data-action=recommendations],.drawer,.drawer-body,.recommendation-item,.cargo-ticket,.cargo-boxes,.cargo-order button')
      .evaluateAll(nodes => nodes.filter(el => el.scrollWidth > el.clientWidth + 1 ||
        (el.matches('button') && el.scrollHeight > el.clientHeight + 1)).map(el => el.className || el.tagName));
    assert.deepEqual(overflow, [], width + ' ' + name + ' clipped or overflowing controls');
    assert.deepEqual(errors, []);
  }
  const open = async () => {
    await press(home);
    await expect(drawer).toBeVisible();
    await expect(items.first()).toBeVisible();
    if (!touch) await expect(drawer.locator('#drawer-title')).toBeFocused();
  };
  const close = async source => {
    if (touch) await press(game.locator('.drawer-close'));
    else {
      await page.keyboard.press('Escape');
      await expect(drawer).toBeVisible();
      await expect(source).toBeFocused();
      await page.keyboard.press('Escape');
    }
    await expect(game.locator('.drawer')).toHaveCount(0);
    if (!touch) await expect(home).toBeFocused();
  };
  try {
    const club = await host(page, errors);
    await press(game.locator('[data-arrival=enter]'));
    await expect(home).toBeVisible();
    await snap('home');
    await press(game.locator('.nav-item[data-id=board]'));
    const shift = game.locator('.board-view .mission-row').first();
    await expect(shift).toHaveAttribute('data-id', 'cistern');
    if (height >= 568) await expect(shift).toBeInViewport({ ratio: 0.8 });
    if (!touch) {
      await game.locator('.board-view .mission-row[data-id=garden]').focus();
      await expect(game.locator('.board-peek')).toHaveAttribute('data-job', 'garden');
    }
    await snap('board');
    await press(game.locator('.nav-item[data-id=map]'));
    await open();
    const first = item('[data-action=mission][data-id=cistern]');
    await expect(first).toBeEnabled();
    await snap('first');
    // Exercise scrolling to the last option without accepting a shift.
    const extra = drawer.locator('.other-actions > summary');
    if (await extra.count()) await press(extra);
    await items.last().click({ trial: true });
    await press(first);
    await expect(game.locator('[data-panel=mission] [data-action=join][data-id=cistern]')).toBeEnabled();
    await close(first);

    await open();
    await club.returnWithWater();
    const training = item('[data-action=my-character][data-id=training]');
    await expect(training).toBeEnabled();
    await expect(first).toHaveCount(0);
    await snap('shortage');
    if (!await training.isVisible()) await press(drawer.locator('.action-tabs [data-id=survivor]'));
    await press(training);
    await expect(game.locator('.crew-section-skills [data-action=upgrade]').first()).toBeEnabled();
    await snap('training');
    await close(training);

    await open();
    const water = item('[data-action=hub-place][data-id=water]');
    await press(water);
    await expect(game.locator('[data-view=town] [data-id=give][data-target=water]')).toBeEnabled();
    await press(game.locator('.nav-item[data-id=map]'));
    await open();
    await club.startGarden();
    await expect(water).toHaveCount(0);
    const desk = item('[data-action=desk]');
    await expect(desk).toBeEnabled();
    await snap('on-shift');
    if (!await desk.isVisible()) await press(drawer.locator('.action-tabs [data-id=survivor]'));
    await press(desk);
    await expect(game.locator('[data-panel=desk] [data-action=desk-open]').first()).toBeEnabled();
    await close(desk);
    const freight = width === 320 || !touch;
    await club.openFerrySeat(freight ? (touch ? 10 : 46) : 0);
    await press(game.locator('.nav-item[data-id=board]'));
    const invite = game.locator('.partner-invite[data-id=ferry]');
    await expect(invite).toContainText('Kit');
    await expect(invite).toContainText('+1 scrap bonus on success');
    await invite.scrollIntoViewIfNeeded();
    await snap('partner');
    await press(invite);
    await expect(game.locator('[data-panel=mission]')).toContainText('includes 1 for teamwork');
    await expect(game.locator('[data-panel=mission] [data-action=join][data-id=ferry]')).toBeEnabled();
    await snap('teamwork');
    if (freight) {
      await expect(game.locator('.job-return')).toContainText('1 to the motel · 1–2 to county freight');
      await expect(game.locator('.job-return > div').first()).toBeInViewport({ratio:0.95});
      await press(game.locator('.drawer-close'));
      await press(game.locator('.nav-item[data-id=journal]'));
      await press(game.locator('.cargo-ticket'));
      const route = game.locator('[data-panel=freight]');
      await expect(route).toContainText(touch ? 'East Terminal' : 'Vale’s');
      await expect.poll(() => route.locator('.cargo-banner use').evaluate(el => el.getBBox().width)).toBeGreaterThan(0);
      await press(route.locator('.cargo-order summary'));
      await expect(route).toContainText('leaves 35 available');
      await route.locator('.cargo-order button').scrollIntoViewIfNeeded();
      await snap('freight');
    } else {
      const join = game.locator('[data-panel=mission] [data-action=join][data-id=ferry]');
      const leave = game.locator('[data-panel=mission] [data-action=leave][data-id=ferry]');
      if (width === 390) {
        club.expectBooking('stale');
        await press(join);
        await expect(game.locator('[data-panel=mission]')).toContainText('crew or trip changed');
        await expect(join).toContainText('Start a crew');
        club.verifyBooking(0, 0);
      } else {
        club.expectBooking('join');
        await press(join);
        await expect(leave).toBeEnabled();
        club.verifyBooking(1, 2);
        club.expectBooking('leave');
        await press(leave);
        await expect(join).toContainText('Join crew');
        club.verifyBooking(2, 1);
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS', width, height, touch ? 'touch' : 'keyboard');
  } catch (error) {
    await page.screenshot({ path: join(dir, width + '-error.png') });
    console.error(width, errors);
    throw error;
  } finally {
    await page.close();
  }
}

try {
  for (const [width, height, touch] of [[320, 568, true], [390, 844, true], [844, 390, true], [1280, 820, false]]) {
    await check(width, height, touch);
  }
} finally {
  await browser.close();
}
