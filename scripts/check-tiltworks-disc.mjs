// Run with node scripts/check-tiltworks-disc.mjs. Only disposable fixtures
// and loopback requests. The real router, guards, DH1 and game stay mounted.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';

const db = new PGlite();
try {
  const base = await readFile('supabase/migrations/20260509210000_platform-assets.sql', 'utf8');
  const install = await readFile('supabase/migrations/20261228100000_tiltworks_asset.sql', 'utf8');
  // No club or installation tables in this database. Auto-installing would fail.
  await db.exec(base.slice(0, base.indexOf('create table if not exists public.club_installed_assets')));
  await db.exec(install);
  const read = () => db.query('select name,slug,category,placement_area,is_active from public.platform_assets');
  assert.deepEqual((await read()).rows, [
    { name: 'Tiltworks', slug: 'dh-pinball', category: 'games', placement_area: 'games', is_active: true },
  ]);
  await db.exec("update public.platform_assets set is_active=false where slug='dh-pinball'");
  await db.exec(install);
  const { rows } = await read();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].is_active, false);
  console.log('PASS optional catalog registration and retry preserve disabled status');
} finally { await db.close(); }
if (process.argv.includes('--catalog-only')) process.exit(0);

const output = process.env.DH1_OUTPUT || await mkdtemp(join(tmpdir(), 'tiltworks-disc-'));
await mkdir(output, { recursive: true });
console.log('Tiltworks captures', output);
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0].replace(/\/$/, '');
  browser = await chromium.launch({ executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined });
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const touch = width < 600;
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block',
      reducedMotion: touch ? 'no-preference' : 'reduce',
    });
    const errors = [];
    page.setDefaultNavigationTimeout(120000);
    page.on('pageerror', error => errors.push(error.message));
    await installHomeFixture(page, { mesomon: true, pocket: { tiltworks:true, installedSlugs: ['nexus-defense', 'dh-pinball', 'dead-air'] } });
    await page.route('**/src/hooks/useOnboardingStatus.ts*', route => route.fulfill({
      contentType: 'text/javascript', body: "export const useOnboardingStatus=()=>({state:'approved',loading:false});",
    }));
    await page.route('**/__qa/tilt-board', route => {
      const { p_period: period } = route.request().postDataJSON();
      const entries = Array.from({ length: 15 }, (_,i) => ({
        rank:i+1,displayName:i===1?'Dakota':'Player '+(i+1),score:500000-i*25000,isMe:i===1,
        wave:0,achievedAt:'2026-12-29T12:00:00Z',avatarUrl:null,
      }));
      return route.fulfill({json:{data:{entries,period,totalMembers:15,personalBest:entries[1]},error:null}});
    });
    await page.route('**/__qa/arcade-run', route => {
      const scope = route.request().postDataJSON();
      return route.fulfill({json:{...scope,status:'started',runId:'44444444-4444-4444-8444-444444444444',seed:'1'}});
    });
    const shot = name => page.screenshot({ path: join(output, width + '-' + name + '.png') });
    const button = name => page.getByRole('button', { name, exact: true });
    const press = locator => touch ? locator.tap() : locator.click();
    const selected = page.locator('.dh1-info h2');
    const disc = page.getByRole('link', { name: 'Tiltworks', exact: true });
    const table = page.locator('.tw-root[data-view=attract]');
    const back = button('Back to DH Games');
    try {
      await page.goto(base + '/dh-games');
      await expect(selected).toHaveText('Nexus Defense', { timeout: 120000 });
      await press(button('All games'));
      await expect(page.getByRole('list', { name: 'Games' }).getByRole('link')).toHaveCount(2);
      await expect(disc).toHaveAttribute('href', '/pinball');
      await disc.locator('.dh1-picture').evaluate(img => img.decode());
      await shot('grid');
      await press(disc);
      await expect(selected).toHaveText('Tiltworks');
      await page.waitForTimeout(570);
      await shot('shelf');
      await press(disc);
      if (touch) await press(button('Skip'));
      await expect(page).toHaveURL(base + '/pinball');
      await expect(table).toBeVisible({ timeout: 25000 });
      await expect(page.locator('.app-main-content, .app-desktop-sidebar')).toHaveCount(0);
      await expect(page.getByRole('navigation', { name: 'Club tabs' })).toHaveCount(0);
      await expect(page.getByText('Best on this device')).toBeVisible();
      await shot('attract');
      await press(button('Club leaderboard'));
      await expect(page.getByText('Dakota')).toHaveCount(1);
      await expect(page.getByText('Wave 0')).toHaveCount(0);
      await press(button('This Week'));
      await expect(button('This Week')).toHaveAttribute('aria-pressed','true');
      await press(button('Today'));
      await expect(page.getByText('Dakota')).toBeVisible();
      await shot('leaders');
      await press(button('Close'));
      await press(button('Play'));
      await expect(page.locator('.tw-root[data-view=live]')).toBeVisible();
      await press(button('Pause'));
      await press(button('Club leaderboard'));
      await press(button('Close'));
      await expect(button('Resume')).toBeVisible();
      await press(back);
      await expect(selected).toHaveText('Tiltworks');
      await press(button('Previous game'));
      await expect(selected).toHaveText('Nexus Defense');

      // A direct link must select its own disc even if the previous game differs.
      await page.goto(base + '/pinball/switchyard-13');
      await expect(table).toBeVisible({ timeout: 18000 });
      await press(back);
      await expect(selected).toHaveText('Tiltworks');
      // A broken lazy chunk must leave the DH1 recovery controls available.
      const entry = '**/src/pages/TiltworksPage.tsx*';
      await page.route(entry, route => route.fulfill({
        contentType: 'text/javascript', body: 'throw new Error("fixture cabinet load failure");',
      }));
      await page.goto(base + '/pinball');
      await expect(page.getByText('This game couldn’t open.')).toBeVisible({ timeout: 18000 });
      await expect(button('Try again')).toBeVisible();
      await press(page.getByRole('link', { name: 'Back to DH Games' }));
      await expect(selected).toHaveText('Tiltworks');
      await page.unroute(entry);
      await page.evaluate(() => {
        const qa = window.homeQa;
        sessionStorage.setItem(qa.installKey, JSON.stringify(qa.assets.map(row =>
          row.asset.slug === 'dh-pinball' ? { ...row, visible_to_members: false } : row)));
      });
      await page.goto(base + '/pinball/switchyard-13');
      await expect(page).toHaveURL(base + '/dashboard', { timeout: 18000 });
      await expect(page.locator('.tw-root')).toHaveCount(0);
      await page.goto(base + '/dh-games');
      await expect(selected).toHaveText('Nexus Defense', { timeout: 18000 });
      await expect(disc).toHaveCount(0);
      assert.deepEqual(errors.filter(message => message !== 'fixture cabinet load failure'), []);
      console.log('PASS', width, 'DH1, grid, skip/reduced motion, real play, pause, deep link, loading failure, selected return and denied entry');
    } catch (error) {
      await shot('failure');
      console.error(width, errors);
      throw error;
    } finally { await page.close(); }
  }
} finally {
  await browser?.close();
  await server.close();
}
