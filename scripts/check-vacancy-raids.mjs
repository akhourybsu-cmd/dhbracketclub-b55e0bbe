// node scripts/check-vacancy-raids.mjs [webkit]
// The real Vacancy frame and engine use a local in-memory club and a controlled clock.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';

for (const part of 'calendar county world pace loot shop raid-puzzles raids calls line requests patch desk-puzzles desk engine'.split(
  ' ',
)) {
  await import('../supabase/functions/_shared/vacancy-' + part + '.js');
}
const server = globalThis.ColonyEngine;
const assets = new URL('../public/vacancy/', import.meta.url);
const dir = await mkdtemp(join(tmpdir(), 'vacancy-raids-'));
const mobile = process.argv[2] === 'webkit';
const browser = await (mobile ? webkit : chromium).launch({
  executablePath: !mobile && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
});
console.log('Screens:', dir);

async function startHost(page, defending, shared) {
  let now = Date.UTC(2026, 11, 12, 14);
  const playerId = 'member';
  let state = server.apply(
    server.create({ now, seed: 1550 }),
    { type: 'createSurvivor', playerId, name: 'Sal', background: 'guide', strength: 'Intelligence' },
    now,
  );
  if (defending) state.colony.awareness = 4;
  if (shared) {
    state = server.apply(state, { type:'createSurvivor', playerId:'other', name:'Kit',
      background:'guide', strength:'Intelligence' }, now);
    for (const p of state.survivors) {
      p.raidWins = [state.minute-180, state.minute-60];
      p.stats.Intelligence = 4;
    }
    state = server.apply(state, { type:'createSurvivor', playerId:'guest', name:'Val',
      background:'guide', strength:'Intelligence' }, now);
    state.colony.supplies = 90;
    state.colony.freight.sent = 11;
    state = server.apply(state, { type:'raid', playerId:'other', verb:'launch', target:'bandit-0' }, now);
    state = server.apply(state, { type:'raid', playerId:'guest', verb:'pledge',
      target:state.colony.town.raid.id, stat:'Intelligence' }, now);
  }
  let revision = 1;
  const writes = [];
  await page.exposeFunction('sendToClub', ({ id, op, action }) => {
    if (op === 'act') {
      if(action.type==='readReceipt')assert.equal(action.reportId,state.reports[0].id);
      else assert.equal(action.type, 'raid');
      assert.equal(action.playerId, playerId);
      if (action.verb === 'launch' || action.verb === 'pledge') {
        assert.equal(typeof action.booking, 'string');
        assert.ok(action.booking.length > 0);
      }
      // A casual volunteer leaves on another phone between the preview and
      // the first pledge. Let the real server rules reject the stale terms.
      if (shared && action.verb === 'pledge' && state.colony.town.raid.crew.some(row => row.playerId === 'guest')) {
        state = server.apply(state, { type:'raid', playerId:'guest', verb:'withdraw', target:action.target }, now);
        revision++;
        try {
          server.apply(state, action, now);
        } catch (error) {
          return { source:'vacancy-host', id, code:'action_unavailable', error:error.message };
        }
        assert.fail('A stale pledge was accepted after the crew changed');
      }
      state = server.apply(state, action, now);
      writes.push(action.verb);
      revision++;
    } else {
      state = server.sync(state, now);
    }
    const view = structuredClone(state);
    for (const key of ['rng', 'lootSeed', 'shopSeed', 'seed']) delete view[key];
    return { source: 'vacancy-host', id, state: view, revision, playerId };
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
  await page.goto('https://vacancy.test/');
  const event = () => state.colony.town[defending ? 'defense' : 'raid'];
  return {
    writes,
    event,
    state: () => state,
    finish: async () => {
      now += (event().endsAt - state.minute) * 60_000;
      revision++;
      await page
        .frameLocator('iframe')
        .locator('body')
        .evaluate(() => window.dispatchEvent(new Event('online')));
    },
  };
}

async function exercise(width, height, site, path, choice) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const defending = site === 'defense';
  const shared = site === 'freight';
  const club = await startHost(page, defending, shared);
  const game = page.frameLocator('iframe');
  const button = (name, id) =>
    game.locator('[data-action="' + name + '"]' + (id == null ? '' : '[data-id="' + id + '"]')).first();
  async function press(el) {
    if (mobile) await el.tap();
    else {
      await el.focus();
      await el.press('Enter');
    }
  }
  async function snap(name) {
    if (!['puzzle', 'solved'].includes(name)) {
      const scenes = game.locator('.drawer .raid-landscape use');
      const count = name === 'directory' ? 3 : 1;
      await expect(scenes).toHaveCount(count);
      await expect.poll(() => scenes.evaluateAll(els => els.filter(el => el.getBBox().width > 0).length)).toBe(count);
    }
    await page.screenshot({ path: join(dir, width + '-' + name + '.png'), animations: 'disabled' });
    if (height < 480 && (name === 'puzzle' || name === 'solved')) {
      for (const selector of ['.rp-log, .rp-grid', '.rp-tools', '[data-action=raid-submit]']) {
        await expect(game.locator(selector).first()).toBeInViewport({ ratio: 1 });
      }
    }
    const overflow = await game.locator('.drawer').evaluate((el) => {
      const body = el.querySelector('.drawer-body');
      return Math.max(el.scrollWidth - el.clientWidth, body.scrollWidth - body.clientWidth);
    });
    assert.ok(overflow <= 1, width + ' ' + name + ' overflows by ' + overflow + 'px');
  }
  const enter = () => press(game.locator('[data-arrival=enter]'));
  const ticket = game.locator(defending ? '.watch-ticket.alarm' : '.watch-ticket.outbound').first();
  try {
    await enter();
    if (shared) {
      await press(ticket);
      const quote = game.locator('.raid-quote summary');
      await expect(game.locator('.raid-risk')).toContainText('Win 4 shared supplies');
      await expect(quote).toHaveCount(0);
      await press(button('raid-pledge'));
      const alert = game.locator('.drawer-foot [role="alert"]');
      await expect(alert).toContainText(/review the odds and rewards/i);
      await expect(quote).toContainText('2 to motel · 2 to county freight');
      assert.deepEqual(club.writes, []);
      assert.deepEqual(club.event().crew.map(row => row.playerId), ['other']);
      assert.equal(club.state().colony.supplies, 89);
      assert.equal(club.state().colony.freight.sent, 11);
      await press(quote);
      await expect(game.locator('.raid-quote[open]')).toContainText('2 group raid wins');
      await snap('quote');
      await press(button('raid-pledge'));
      await expect(quote).toContainText('this crew');
      await expect(alert).toHaveCount(0);
      assert.deepEqual(club.writes, ['pledge']);
      await page.reload();
      await enter();
      await press(ticket);
      await expect(quote).toContainText('2 to motel · 2 to county freight');
      await club.finish();
      const receipt = game.locator('.drawer .cargo-ticket');
      await expect(receipt).toContainText('earned 1 favor');
      await expect(receipt).toContainText('2 to motel · 2 to county freight');
      await receipt.scrollIntoViewIfNeeded();
      await snap('delivery');
      await press(receipt);
      await expect(game.locator('.cargo-note[open]')).toContainText('East Terminal');
      assert.equal(club.state().colony.supplies, 91);
      assert.equal(club.state().colony.freight.sent, 13);
      assert.equal(club.state().colony.town.favors, 1);
      assert.deepEqual(errors, []);
      console.log(width + '×' + height, 'stale pledge, refresh, crew freight, reload, receipt and letter passed');
      return;
    }
    if (defending) {
      await press(ticket);
      await snap('watch');
      await press(button('raid-pledge'));
    } else {
      await press(game.locator('.watch-ticket').first());
      await expect(game.locator('.raid-site')).toHaveCount(3);
      await snap('directory');
      await press(game.locator('.raid-site[data-id="' + site + '"]'));
      await snap('launch');
      await press(button('raid-start'));
    }
    await expect(game.locator('.trail-ticket')).toBeVisible();
    assert.equal(club.state().colony.supplies, defending ? 7 : 6);
    await snap('crew');
    await press(game.locator('.trail-ticket'));
    await snap('route');
    await press(button('raid-explore', path));
    await expect(game.locator('[data-action=raid-choice]')).toHaveCount(2);
    await snap('decision');
    await press(button('raid-choice', choice));
    const submit = button('raid-submit');
    const picks = () =>
      game.locator('.rp-key').evaluateAll((els) => els.map((el) => el.getAttribute('aria-pressed')));
    const move = async () => {
      await press(button('raid-puzzle', 'hint'));
      await press(game.locator('.rp-suggest'));
    };
    await expect(submit).toBeDisabled();
    await snap('puzzle');
    const initial = await picks();
    await move();
    const started = await picks();
    assert.notDeepEqual(started, initial);
    await page.reload();
    await enter();
    await press(ticket);
    await press(game.locator('.trail-ticket'));
    await press(button('raid-choice', choice));
    assert.deepEqual(await picks(), started);
    for (let turn = 0; turn < 10 && (await submit.isDisabled()); turn++) await move();
    await expect(game.locator('.rp-done')).toBeVisible();
    await expect(submit).toBeEnabled();
    await snap('solved');
    await press(submit);
    await expect(game.locator('.trail-finish')).toBeVisible();
    assert.deepEqual(club.writes, [defending ? 'pledge' : 'launch', 'explore', 'solve']);
    const trail = club.event().trails[0];
    assert.equal(trail.choice, choice);
    await snap('finished');
    await press(button('raid-back'));
    const forecast = globalThis.VacancyRaids.forecast(club.event());
    await expect(game.locator('.raid-forecast')).toContainText(Math.round(forecast.odds * 100) + '%');
    await club.finish();
    await expect(game.locator('.trail-tally')).toBeVisible();
    const result = club.state().reports[0];
    assert.equal(result.raidResult.points, forecast.points);
    await expect(game.locator('.trail-dice .pip')).toHaveCount(result.raidResult.roll);
    await snap('result');
    await press(game.locator('.drawer-foot [data-id=journal]'));
    await press(button('report', result.id));
    await expect(game.locator('.trail-receipt')).toContainText('Sal');
    await expect(game.locator('.report-seal')).toContainText(result.outcome);
    assert.deepEqual(errors, []);
    console.log(
      width + '×' + height,
      site,
      globalThis.VacancyRaids.challenge(trail, choice).kind,
      result.outcome,
    );
  } catch (error) {
    console.error(width, errors);
    await page.screenshot({ path: join(dir, width + '-error.png') });
    throw error;
  } finally {
    await page.close();
  }
}

try {
  const scenarios = mobile
    ? [
        [320, 568, 'bandit-0', 0, 0],
        [390, 844, 'bandit-2', 1, 1],
        [568, 320, 'defense', 2, 0],
        [844, 390, 'regime-0', 0, 1],
      ]
    : [
        [1366, 800, 'bandit-0', 0, 0],
        [1024, 720, 'defense', 2, 0],
        [375, 667, 'bandit-2', 1, 1],
      ];
  await exercise(...(mobile ? [320, 568] : [1280, 820]), 'freight');
  for (const scenario of scenarios) await exercise(...scenario);
} finally {
  await browser.close();
}
