// node scripts/check-vacancy-desk.mjs [webkit]
// Exercise the club frame and real shared rules without contacting a member's colony.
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
const { ColonyEngine: server, VacancyDesk: desk, VacancyDeskPuzzles: puzzles } = globalThis;
const playerId = 'member';
const assets = new URL('../public/vacancy/', import.meta.url);
const dir = await mkdtemp(join(tmpdir(), 'vacancy-desk-'));
const mobile = process.argv[2] === 'webkit';
const browser = await (mobile ? webkit : chromium).launch({
  executablePath: !mobile && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
});
console.log('Screens:', dir);

async function host(page) {
  let now = Date.UTC(2026, 11, 12, 14);
  let state = server.create({ now, seed: 1550 });
  state = server.apply(state, { type: 'createSurvivor', playerId, name: 'Sal', background: 'cook', strength: 'Intelligence' }, now);
  state = server.apply(state, { type: 'join', playerId, missionId: 'ferry' }, now);
  now += (state.runs.ferry.departsAt - state.minute + 3) * 60_000;
  state = server.sync(state, now);
  assert.equal(state.runs.ferry.phase, 'active');
  let writes = 0;
  await page.exposeFunction('sendToClub', ({ id, op, action }) => {
    if (op === 'act') {
      assert.equal(action.type, 'desk');
      assert.equal(action.playerId, playerId);
      state = server.apply(state, action, now);
      writes++;
    } else {
      assert.equal(op, 'load');
      state = server.sync(state, now);
    }
    const view = { ...state };
    for (const key of ['rng', 'lootSeed', 'shopSeed', 'seed']) delete view[key];
    return { source: 'vacancy-host', id, state: view, revision: state.minute + writes, playerId };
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
  await page.goto('https://vacancy.test/');
  return {
    state: () => state,
    writes: () => writes,
    async returnCrew() {
      now += (state.runs.ferry.endsAt - state.minute) * 60_000;
      await page.frameLocator('iframe').locator('body').evaluate(() => window.dispatchEvent(new Event('online')));
    },
  };
}

async function exercise(width, height) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
  });
  const game = page.frameLocator('iframe');
  const drawer = game.locator('.drawer');
  const button = (name, id) => drawer.locator('[data-action="desk-' + name + '"]' + (id == null ? '' : '[data-id="' + id + '"]'));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(9000);

  async function press(el) {
    await expect(el).toBeEnabled();
    if (mobile) await el.tap();
    else {
      await el.focus();
      await el.press('Enter');
    }
  }
  async function open() {
    await press(game.locator('[data-arrival=enter]'));
    await press(game.locator('.operations [data-action=desk]'));
    await expect(drawer).toHaveAttribute('data-panel', 'desk');
    await expect(button('open')).toHaveCount(3);
  }
  async function snap(name) {
    await page.screenshot({ path: join(dir, width + '-' + name + '.png'), animations: 'disabled' });
    const overflow = await game.locator('html, .main-view, .drawer, .drawer-body, .vd-board')
      .evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1)
        .map(el => [el.className || el.tagName, el.scrollWidth - el.clientWidth]));
    assert.deepEqual(overflow, [], width + ' ' + name + ' overflow ' + JSON.stringify(overflow));
    const clipped = await drawer.locator('.vd-surface, .fd-tools, [data-action=desk-submit]').evaluateAll(els =>
      els.filter(el => {
        const { top, bottom } = el.getBoundingClientRect();
        const body = el.closest('.drawer-body')?.getBoundingClientRect();
        return top < (body?.top ?? 0) - 1 || bottom > (body?.bottom ?? innerHeight) + 1;
      }).map(el => el.className));
    assert.deepEqual(clipped, [], width + ' ' + name + ' hidden controls ' + JSON.stringify(clipped));
  }
  try {
    const club = await host(page);
    const { endsAt, departsAt } = club.state().runs.ferry;
    const { energy, salvage } = club.state().survivors[0];
    const { supplies } = club.state().colony;
    const frozenMinute = club.state().minute;
    await open();
    await snap('desk');
    const submit = button('submit');
    const play = digit => press(button('play', parseInt(digit, 16)));
    const kinds = ['route', 'keys', 'water'];
    for (const [index, kind] of kinds.entries()) {
      const state = club.state();
      const moves = puzzles.solve(desk.board(state, state.survivors[0], kind));
      const start = state.runs.ferry.endsAt;
      await press(button('open', kind));
      await expect(drawer).toHaveAttribute('data-panel', 'desk-task');
      await expect(submit).toBeDisabled();
      await snap(kind);
      await press(button('hint'));
      await expect(drawer.locator('[data-action=desk-play].vd-hint')).toBeEnabled();
      await play(moves[0]);
      await press(button('undo'));
      await expect(button('undo')).toBeDisabled();
      await play(moves[0]);
      await press(button('reset'));
      await expect(button('undo')).toBeDisabled();
      await play(moves[0]);
      if (!index) {
        // The tab can reload mid-route. Neither a hint nor an edit spends energy.
        await page.reload();
        await open();
        await press(button('open', kind));
        await expect(button('undo')).toBeEnabled();
      }
      for (const digit of moves.slice(1)) await play(digit);
      await expect(submit).toBeEnabled();
      assert.equal(club.writes(), index);
      await snap(kind + '-solved');
      await press(submit);
      await expect(drawer).toHaveAttribute('data-panel', 'desk-receipt');
      const current = club.state();
      const survivor = current.survivors[0];
      assert.equal(club.writes(), index + 1);
      assert.equal(survivor.desk.counts[kind], 1);
      assert.equal(survivor.energy, energy);
      const completed = Number(index === kinds.length - 1);
      assert.equal(survivor.salvage, salvage + completed);
      assert.equal(survivor.desk.cards, completed);
      assert.equal(current.colony.supplies, supplies + completed);
      assert.equal(current.minute, frozenMinute);
      assert.ok(current.runs.ferry.endsAt < start);
      assert.equal(current.runs.ferry.departsAt, departsAt);
      assert.ok(endsAt - current.runs.ferry.endsAt <= (endsAt - departsAt) / 4);
      await snap(kind + '-receipt');
      await press(drawer.locator('[data-action=desk]'));
      await expect(drawer).toHaveAttribute('data-panel', 'desk');
    }
    await press(drawer.locator('.drawer-close'));
    const due = club.state().runs.ferry.endsAt;
    await club.returnCrew();
    await expect.poll(() => club.state().runs.ferry).toBeUndefined();
    const reports = club.state().reports.filter(r => r.missionId === 'ferry');
    assert.equal(reports.length, 1);
    assert.equal(reports[0].minute, due);
    await expect(game.locator('.operations .dispatch-link[data-action=report]')).toBeVisible();
    assert.deepEqual(errors, []);
    console.log(width + '×' + height, 'all boards, reload, stamp card and return', endsAt - due, 'minutes early passed');
  } catch (error) {
    console.error(width, errors);
    await page.screenshot({ path: join(dir, width + '-error.png') });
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
