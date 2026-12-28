// node scripts/check-dh-score-coverage.mjs
// Real board and pin RPCs, isolated PostgreSQL. Source-evaluation tests live
// in the corresponding test-dh-*-feats-db scripts. No production requests.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { createFeatsFixture } from './dh-feats-fixture.mjs';

const output = await mkdtemp(join(tmpdir(), 'dh-score-coverage-'));
console.log('Screenshots:', output);
const backend = await createFeatsFixture();
const server = await createServer({
  mode: 'test', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  optimizeDeps: { entries: ['scripts/fixtures/dh-feats.html'] }, logLevel: 'error',
});
let browser;
try {
  const path = 'src/lib/feats/';
  const catalogs = (await readdir(path)).filter(file => file.endsWith('Catalog.json'));
  const extensions = (await Promise.all(catalogs.map(async file =>
    JSON.parse(await readFile(path + file, 'utf8'))
  ))).flat();
  await backend.ownerQuery(
    'insert into public.dh_feat_catalog select * from jsonb_populate_recordset(null::public.dh_feat_catalog,$1::jsonb)',
    [JSON.stringify(extensions)],
  );
  const board = async () => {
    const { data, error } = await backend.rpc('dh_feats_board', { p_club_id: backend.id(10) });
    assert.equal(error, null);
    return data;
  };
  const initial = await board();
  await backend.rpc('dh_feats_seen', { p_through: initial.as_of });
  console.log(initial.catalog.length, 'families in the isolated board');

  const destinations = {
    vacancy_lamp_row: '/vacancy-colony',
    riftwatch_score: '/dh-pocket?game=riftwatch',
    bellwake_dawns: '/dh-pocket?game=bellwake',
    showdown_prism_solved: '/showdown?game=prism_break',
    showdown_afterimage_placed: '/showdown?game=afterimage',
    everlist_titles: '/media-lists',
    draft_lineups: '/drafts/lineup',
    draft_live_podiums: '/drafts/live',
    call_sheet_games: '/call-sheet',
    chain_rattle_baskets: '/dh-pocket?game=chain-rattle',
    vaultbound_daily: '/vaultbound?mode=daily',
    chat_days: '/chat',
    landfall_builds: '/landfall',
  };
  await server.listen();
  const url = new URL('scripts/fixtures/dh-feats.html', server.resolvedUrls.local[0]).href;
  browser = await chromium.launch({
    executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  });
  for (const [width, height] of [[390, 844], [1440, 900], [320, 568], [844, 390]]) {
    const phone = width < 1024;
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await backend.install(page);
    page.setDefaultTimeout(15000);
    // This board fixture predates the new assets. Enable the full library here
    // only, with the same disabled-asset switch for a second-session check.
    await page.route('**/src/hooks/useClubAssets.ts*', route => route.fulfill({
      contentType: 'text/javascript',
      body: 'export const useClubAssets=()=>({isInstalled:slug=>!(window.disabledFeatAssets||[]).includes(slug)});',
    }));
    const button = name => page.getByRole('button', { name, exact: true });
    const press = async el => {
      await expect(el).toBeEnabled();
      if (phone) await el.tap();
      else await el.click();
    };
    const load = async () => {
      await page.goto(url, { timeout: 60000 });
      await expect(button('Feats')).toBeVisible({ timeout: 30000 });
    };
    const snapshot = name => page.screenshot({ path: join(output, width + '-' + name + '.png') });
    const fit = async (el, name) => {
      await expect(el).toBeInViewport({ ratio: 0.99 });
      const box = await el.boundingBox();
      assert.ok(box.width >= 43 && box.height >= 43, name + ' touch target ' + JSON.stringify(box));
    };
    const layout = async () => {
      const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        const space = document.querySelector('.dh-feats-workspace');
        return [root.scrollWidth-innerWidth, space.scrollWidth-space.clientWidth, space.scrollHeight-space.clientHeight];
      });
      assert.ok(overflow.every(px => px <= 1), 'Board overflow ' + JSON.stringify(overflow));
    };
    const select = page.getByRole('combobox', { name: 'Feat feature' });
    const link = page.getByRole('link', { name: 'Jump in' });
    const lamp = initial.catalog.find(f => f.key === 'vacancy_lamp_row');
    const open = definition => button(definition.title + ', Bronze');
    try {
      await load();
      await press(button('Feats'));
      await layout();
      const families = new Set(initial.catalog.map(f => f.category));
      const options = await select.locator('option').evaluateAll(items => items.map(el => el.value));
      assert.deepEqual(new Set(options), new Set(['all', ...families]));
      for (const [key, path] of Object.entries(destinations)) {
        const feat = initial.catalog.find(f => f.key === key);
        assert.ok(feat, key + ' is present in the board');
        await select.selectOption(feat.category);
        await page.getByRole('searchbox', { name: 'Search feats' }).fill(feat.title);
        await fit(open(feat), key);
        await layout();
        if (key === 'draft_lineups') await snapshot('lineup');
        await press(open(feat));
        const dialog = page.getByRole('dialog', { name: feat.title, exact: true });
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(feat.description);
        await expect(link).toHaveAttribute('href', path);
        await fit(link, key + ' destination');
        await fit(button('Track this feat'), key + ' pin');
        if (key === lamp.key) {
          await press(button('Track this feat'));
          await expect(button('Untrack feat')).toBeEnabled();
          assert.deepEqual((await board()).pinned, [lamp.key]);
          await snapshot('tracked');
        }
        if (key === 'bellwake_dawns') {
          await snapshot('bellwake');
          const mythic = dialog.locator('.dh-tier-list > div').last();
          await expect(mythic).toContainText('Mythic');
          await expect(mythic).toContainText('+' + feat.points.at(-1) + ' DH');
          await mythic.scrollIntoViewIfNeeded();
          await expect(mythic).toBeInViewport({ ratio: 0.99 });
          await fit(link, 'Jump after scrolling requirements');
        }
        await press(dialog.getByRole('button', { name: 'Close', exact: true }));
      }
      await load();
      await fit(open(lamp), 'Tracked after reload');
      await press(open(lamp));
      await press(button('Untrack feat'));
      await expect(button('Track this feat')).toBeEnabled();
      assert.deepEqual((await board()).pinned, []);
      await press(link);
      await expect(page.getByText('Feature destination', { exact: true })).toBeVisible();
      await page.addInitScript(() => { window.disabledFeatAssets = ['vacancy', 'bellwake', 'media-lists']; });
      await load();
      await press(button('Feats'));
      for (const disabled of ['vacancy', 'bellwake', 'everlist']) {
        await expect(select.locator('option[value="' + disabled + '"]')).toHaveCount(0);
      }
      assert.deepEqual(errors, []);
      console.log('PASS', width, height, 'filters, destinations, pin, reload, asset gating');
    } catch (error) {
      await snapshot('failed');
      console.error(errors.slice(0, 3));
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
  await backend.close();
}
