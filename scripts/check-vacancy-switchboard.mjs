// node scripts/check-vacancy-switchboard.mjs [webkit]
// Exercise the club-only iframe. The isolated host uses the real server rules.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';

for (const part of [
  'calendar',
  'county',
  'world',
  'pace',
  'loot',
  'shop',
  'raid-puzzles',
  'raids',
  'calls',
  'line',
  'requests',
  'patch',
  'desk-puzzles',
  'desk',
  'engine',
]) {
  await import('../supabase/functions/_shared/vacancy-' + part + '.js');
}
const server = globalThis.ColonyEngine;
const now = Date.UTC(2026, 11, 12, 14);
const assets = new URL('../public/vacancy/', import.meta.url);
const dir = await mkdtemp(join(tmpdir(), 'vacancy-boards-'));
const mobile = process.argv[2] === 'webkit';
const browser = await (mobile ? webkit : chromium).launch({
  executablePath: !mobile && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
});
console.log('Screens:', dir);
try {
  for (const [width, height, serial] of mobile
    ? [
        [320, 568, 0],
        [390, 844, 3],
        [844, 390, 8],
        [568, 320, 8],
      ]
    : [
        [1366, 800, 0],
        [375, 667, 3],
        [1024, 720, 8],
      ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const playerId = 'member';
    let state = server.apply(
      server.create({ now, seed: 1550 }),
      { type: 'createSurvivor', playerId, name: 'Sal', background: 'guide', strength: 'Intelligence' },
      now,
    );
    state.survivors[0].patch = { solved: serial };
    let revision = 1;
    await page.exposeFunction('sendToClub', ({ id, op, action }) => {
      if (op === 'act') {
        assert.equal(action.type, 'patch');
        assert.equal(action.playerId, playerId);
        state = server.apply(state, action, now);
        revision++;
      }
      return { source: 'vacancy-host', id, state, revision, playerId };
    });
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://vacancy.test') return route.abort();
      if (url.pathname === '/')
        return route.fulfill({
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
    const game = page.frameLocator('iframe');
    const button = (name, id) =>
      game.locator('[data-action="' + name + '"]' + (id == null ? '' : '[data-id="' + id + '"]')).first();
    const press = async (el) => {
      if (mobile) await el.tap();
      else {
        await el.focus();
        await el.press('Enter');
      }
    };
    const tile = button('patch-turn', 0);
    const save = button('patch-submit');
    const hint = button('patch-hint');
    const grid = game.locator('.patch-grid');
    const snap = (name) =>
      page.screenshot({ path: join(dir, width + '-' + name + '.png'), animations: 'disabled' });
    async function enter() {
      await press(game.locator('[data-arrival=enter]'));
      await press(button('nav', 'board'));
      await press(game.locator('.fold-desk > summary'));
      await press(game.locator('.line-desk [data-action=line]').first());
      await press(game.locator('.line-dial [data-id="2"]'));
      await press(button('patch'));
      await expect(grid.locator('button')).toHaveCount(serial === 0 ? 9 : serial === 3 ? 16 : 25);
      await expect(game.locator('.patch-heading')).toContainText('Board ' + (serial + 1));
      await expect(save).toBeDisabled();
    }
    await page.goto('https://vacancy.test/');
    await enter();
    await snap('initial');
    const layout = await grid.evaluate((g) => {
      const panel = g.closest('.drawer');
      const elements = [...g.children, ...panel.querySelectorAll('.patch-tools button,.drawer-foot button')];
      return elements
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width < 43 ||
            r.height < 43 ||
            r.left < -1 ||
            r.top < -1 ||
            r.right > innerWidth + 1 ||
            r.bottom > innerHeight + 1 ||
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          );
        })
        .map((el) => el.dataset.action + ' ' + (el.dataset.id || ''));
    });
    assert.deepEqual(layout, [], 'Unreachable controls at ' + width + 'px: ' + layout);
    const label = () => tile.getAttribute('aria-label');
    const initial = await label();
    await press(tile);
    const once = await label();
    assert.notEqual(once, initial);
    for (let i = 0; i < 4; i++) await press(tile);
    assert.equal(await label(), once);
    const count = await game.locator('.patch-counter').textContent();
    await page.reload();
    await enter();
    assert.equal(await label(), once);
    expect(await game.locator('.patch-counter').textContent()).toBe(count);
    await press(button('patch-reset'));
    assert.equal(await label(), initial);
    await expect(hint).toHaveAccessibleName('Fix one tile automatically for free');
    await press(hint);
    await expect(grid.locator('.traced em')).toBeVisible();
    await expect(game.locator('.patch-guide')).toContainText(/Row .* fixed/);
    await snap('assist');
    await press(button('patch-reset'));
    await expect(grid.locator('.traced')).toHaveCount(0);
    if (!serial) {
      // Manual wiring, including a full extra turn on a corner and the supply.
      for (const [i, n] of [5, 3, 2, 2, 4, 3, 1, 1, 2].entries()) {
        for (let t = 0; t < n; t++) await press(button('patch-turn', i));
      }
    } else {
      for (let i = 0; i < 9; i++) await press(tile);
      for (let i = 0; i < 25 && (await save.isDisabled()); i++) await press(hint);
    }
    await expect(save).toBeEnabled();
    await expect(game.locator('.patch-guide')).toContainText('Press Connect');
    await expect(hint).toBeDisabled();
    await expect(game.locator('.patch-tile:not(.lit)')).toHaveCount(0);
    assert.equal(revision, 1);
    await snap('lit');
    await press(save);
    await expect(game.locator('.patch-heading')).toContainText('Board ' + (serial + 2));
    assert.equal(revision, 2);
    assert.equal(state.survivors[0].patch.solved, serial + 1);
    assert.equal(state.survivors[0].salvage, 1);
    await press(game.locator('.drawer-foot [data-action=line]'));
    await expect(game.locator('.line-dial [aria-pressed=true]')).toContainText('After dark');
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width + '×' + height + ' board ' + (serial + 1) + ' passed');
  }
} finally {
  await browser.close();
}
