// Real NFL routes, styles, data hooks and mutations against disposable PostgREST responses.
import { createServer } from 'vite';
import { chromium, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { installNflFixture } from './fixtures/nfl-fixture.mjs';

const output = process.env.NFL_UI_OUTPUT || await mkdtemp(join(tmpdir(), 'dh-nfl-availability-'));
await mkdir(output, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 0 },
  mode: 'test',
  define: {
    'import.meta.env.VITE_SUPABASE_URL': 'window.location.origin',
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('isolated-browser-fixture'),
  },
});

async function checkFits(page, width) {
  assert.ok(await page.evaluate(() => {
    return document.documentElement.scrollWidth <= innerWidth + 1 && document.body.scrollWidth <= innerWidth + 1;
  }), `Horizontal overflow at ${width}px on ${page.url()}`);
}

async function weeklyPicks(page, db, touch, snapshotPick) {
  const away = page.getByRole('button', { name: /Pick San Francisco/i });
  const home = page.getByRole('button', { name: /Pick Los Angeles/i });
  const closed = page.getByRole('button', { name: /Pick Green Bay/i });
  await expect(away).toBeEnabled();
  await expect(closed).toBeDisabled();
  if (touch) await away.tap(); else { await away.focus(); await page.keyboard.press('Enter'); }
  await expect(away).toHaveAttribute('aria-pressed', 'true');
  await expect(home).toHaveAttribute('aria-pressed', 'false');
  const saved = page.locator('.nfl-pick-match').filter({ has: away });
  await expect(saved.getByRole('status')).toContainText('Your pick · SF');
  await saved.scrollIntoViewIfNeeded();
  await page.screenshot({ path: snapshotPick });

  const failure = db.holdNextPick();
  await home.click();
  await failure.started;
  await expect(home).toBeDisabled();
  await expect(away).toBeDisabled();
  failure.release(false);
  await expect(away).toHaveAttribute('aria-pressed', 'true');
  await expect(home).toHaveAttribute('aria-pressed', 'false');
  const retry = page.getByRole('button', { name: /retry/i });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(home).toHaveAttribute('aria-pressed', 'true');
  assert.deepEqual(db.pickWrites.map(p => p.picked_team_id), ['SF', 'LAR', 'LAR']);
  assert.deepEqual(db.reads.nfl_picks.map(p => p.picked_team_id), ['LAR']);
  await page.reload();
  await expect(home).toHaveAttribute('aria-pressed', 'true');
  await home.click();
  await expect(home).toHaveAttribute('aria-pressed', 'false');
  assert.deepEqual(db.reads.nfl_picks, []);
}

async function lastMinutePicks(page, db, touch) {
  // The feed still lists the earlier game as scheduled, with a legacy override.
  const closed = page.getByRole('article', { name: 'GB at DET' });
  await expect(closed.getByRole('button').first()).toBeDisabled();
  await expect(closed.getByText('100% of club')).toBeVisible();

  const game = page.getByRole('article', { name: 'BUF at MIA' });
  const away = game.getByRole('button', { name: /Pick Buffalo/ });
  const home = game.getByRole('button', { name: /Pick Miami/ });
  const points = page.getByRole('spinbutton', { name: 'Predict total combined points' });
  const later = page.getByRole('button', { name: /Pick San Francisco/ });
  if (touch) await away.tap(); else await away.press('Enter');
  await expect(away).toHaveAttribute('aria-pressed', 'true');
  await points.fill('42');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved · 42 total points')).toBeVisible();
  await home.click();
  await expect(home).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(home).toHaveAttribute('aria-pressed', 'true');
  await expect(game.getByText(/% of club/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Share My Pick Card/ })).toHaveCount(0);
  await expect(points).toHaveValue('42');

  const kickoff = db.kickoff('next');
  await db.advanceTo(kickoff - 500);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(home).toBeEnabled();
  await expect(points).toBeEnabled();
  await db.advanceTo(kickoff);
  // The page's real deadline timer closes both fields without navigating.
  await expect(home).toBeDisabled();
  await expect(away).toBeDisabled();
  await expect(points).toBeDisabled();
  await expect(later).toBeEnabled();
  await page.reload();
  await expect(home).toBeDisabled();
  await expect(home).toHaveAttribute('aria-pressed', 'true');
  await expect(game.getByText('50% of club')).toHaveCount(2);
  await expect(points).toHaveValue('42');
  await expect(points).toBeDisabled();
  await later.click();
  await expect(later).toHaveAttribute('aria-pressed', 'true');
  assert.deepEqual(db.reads.nfl_picks.map(pick => [pick.game_id, pick.picked_team_id]), [['next', 'MIA'], ['open', 'SF']]);
}

async function chainAvailability(page, db) {
  const advisory = page.getByRole('button', { name: /Questionable Quarterback/ });
  await expect(advisory).toBeEnabled();
  await expect(page.getByRole('button', { name: /Pending Recheck Receiver/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /Unavailable Running Back/ })).toBeDisabled();
  await advisory.click();
  await page.getByRole('button', { name: 'Save picks for SF at LAR' }).click();
  await expect.poll(() => db.chainWrites.length).toBe(1);
  assert.deepEqual(db.chainWrites[0], { _game_id: 'open', _market_ids: ['cancelled', 'advisory'] });
  await page.reload();
  await expect(advisory).toHaveAttribute('aria-pressed', 'true');
}

async function checkViewport(browser, base, { width, height, theme, motion }) {
  const touch = width < 800;
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: motion,
    colorScheme: theme, serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const db = await installNflFixture(page, base, theme);
    await page.goto(base + '/nfl');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp(theme));
    const nav = page.getByRole('navigation', { name: /NFL/i });
    await expect(nav).toBeVisible();
    await checkFits(page, width);
    await expect(page.locator('#nfl-slate-title')).toHaveText('Week 1');
    await expect(page.locator('.nfl-matchup-row')).toHaveCount(3);
    await expect(page.getByText(/\d+ links? on your card/)).toBeVisible();
    await expect(page.getByText('Loading weekly slate…')).toHaveCount(0);
    await page.screenshot({ path: join(output, `${width}-${theme}-center.png`) });
    await nav.locator('a[href="/pickem"]').click();
    await expect(page).toHaveURL(base + '/pickem');
    await page.locator('main a[href="/pickem/week/1"]').first().click();
    await weeklyPicks(page, db, touch, join(output, `${width}-${theme}-saved-pick.png`));
    await lastMinutePicks(page, db, touch);
    await checkFits(page, width);
    await page.screenshot({ path: join(output, `${width}-${theme}-picks.png`) });
    await nav.locator('a[href="/nfl/crazy-chain"]').click();
    await chainAvailability(page, db);
    await checkFits(page, width);
    await page.screenshot({ path: join(output, `${width}-${theme}-chain.png`) });
    assert.deepEqual(errors, []);
    assert.deepEqual(db.unexpected, []);
    console.log(`PASS ${width}×${height}, ${theme}, ${motion}: edits through kickoff, tiebreaker, pick privacy, later games, retry, reload and Crazy Chain availability`);
  } catch (error) {
    console.error('Browser failure', page.url(), errors, (await page.locator('body').innerText().catch(() => '')).slice(-2400));
    await page.screenshot({ path: join(output, `${width}-${theme}-failure.png`) }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0].replace(/\/$/, '');
  browser = await chromium.launch({
    executablePath: process.env.NFL_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    headless: true,
  });
  for (const viewport of [
    { width: 320, height: 660, theme: 'light', motion: 'reduce' },
    { width: 390, height: 844, theme: 'dark', motion: 'no-preference' },
    { width: 844, height: 390, theme: 'dark', motion: 'reduce' },
    { width: 1440, height: 900, theme: 'light', motion: 'no-preference' },
  ]) await checkViewport(browser, base, viewport);
} finally {
  console.log('Screenshots:', output);
  await browser?.close();
  await server.close();
}
