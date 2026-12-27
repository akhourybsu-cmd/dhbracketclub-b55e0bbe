// Run with node scripts/check-lockbox.mjs [webkit]. Offline club fixtures only.
// Database authorization and replay coverage live in test-lockbox-adventure-db.mjs.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { readFile, mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';

const web = process.argv.includes('webkit');
const output = process.env.LOCKBOX_OUTPUT || (await mkdtemp(join(tmpdir(), 'lockbox-')));
const club = '22222222-2222-4222-8222-222222222222';
const member = '11111111-1111-4111-8111-111111111111';
// Use the actual server function. Only membership and the test clock are
// supplied by the fixture. No request may reach the live database.
const day = '2026-12-15';
const db = new PGlite();
async function setupDatabase() {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create table clubs(id uuid primary key);
    insert into auth.users values('${member}');
    insert into clubs values('${club}');
    create function auth.uid() returns uuid language sql stable as $$select '${member}'::uuid$$;
    create function lockbox_enabled_v1(uuid) returns boolean language sql as $$select $1='${club}'::uuid$$;`);
  const migration = new URL('../supabase/migrations/20261227110000_lockbox_adventure.sql', import.meta.url);
  await db.exec(
    (await readFile(migration, 'utf8')).replaceAll(
      'clock_timestamp()',
      "timestamptz '2026-12-15 20:00:00-05'",
    ),
  );
}
await mkdir(output, { recursive: true });

async function installClub(page) {
  await installHomeFixture(page, {
    mesomon: true,
    pocket: {
      installedSlugs: ['lockbox'],
      clubId: club,
      userId: member,
    },
  });
  await page.route('**/src/hooks/useOnboardingStatus.ts*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "export const useOnboardingStatus=()=>({state:'approved',loading:false});",
    }),
  );
  // Preserve the home fixture's isolated client for every non-game request.
  await page.route('**/src/integrations/supabase/client.ts*', (route) => {
    if (route.request().url().endsWith('?baseFixture')) return route.fallback();
    return route.fulfill({
      contentType: 'text/javascript',
      body: `
      import {supabase as base} from '/src/integrations/supabase/client.ts?baseFixture';
      export const supabase = {...base, rpc: (name, args) => name === 'lockbox_adventure_v1'
        ? window.checkLockbox(args) : base.rpc(name, args)};
    `,
    });
  });
  await db.exec('reset role; truncate lockbox_adventure_books; set role authenticated');
  const book = {};
  const receipts = [];
  let interrupt = page.viewportSize().width === 320;
  await page.exposeFunction('checkLockbox', async (args) => {
    const { p_club, p_member, p_level: level = null, p_day = null, p_moves: moves = null } = args;
    assert.equal(p_club, club);
    assert.equal(p_member, member);
    const { rows } = await db.query('select lockbox_adventure_v1($1,$2,$3,$4,$5) as receipt', [
      p_club,
      p_member,
      level,
      p_day,
      moves && JSON.stringify(moves),
    ]);
    const data = rows[0].receipt;
    if (level !== null) {
      // Lose the first save response AFTER commit. Retrying must recover.
      if (interrupt) {
        interrupt = false;
        return { data: null, error: { message: 'Simulated outage' } };
      }
      receipts.push({ level, moves, score: data.score, award: data.award });
    }
    Object.assign(book, data);
    return { data, error: null };
  });
  return { book, receipts };
}

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'error',
});
let browser;
try {
  await setupDatabase();
  await server.listen();
  const base = server.resolvedUrls.local[0].replace(/\/$/, '');
  const rules = await server.ssrLoadModule('/src/lib/lockbox/adventure.ts');
  const { edition, nextHint } = await server.ssrLoadModule('/src/lib/lockbox/edition.ts');
  browser = web
    ? await webkit.launch()
    : await chromium.launch({
        executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
      });
  console.log('Vaultbound captures', output);
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [1280, 800],
    [740, 360],
  ]) {
    const touch = width < 1000;
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      serviceWorkers: 'block',
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const { book, receipts } = await installClub(page);
    const press = (locator) => (touch ? locator.tap() : locator.click());
    const start = page.locator('[data-start]');
    const map = page.locator('.lb-map');
    const stage = page.locator('.lb-stage');
    const mechanism = stage.locator('.lb-mechanism');
    const win = page.locator('.lb-win');
    const home = page.locator('.lb-home').first();
    const button = (name) => page.getByRole('button', { name, exact: true });
    const snap = (name) => page.screenshot({ path: join(output, width + '-' + name + '.png') });

    async function inspect(name) {
      await page.evaluate(() => document.fonts.ready);
      // A software compositor can start the first frame after a fixed delay.
      // Wait for finite entrances only, not the perpetual idle effects.
      await page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const motion = document
          .getAnimations()
          .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
        await Promise.allSettled(motion.map((a) => a.finished));
      });
      await snap(name);
      const clipped = await page.locator('.lb-world').evaluate((root) => {
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('Horizontal page scroll');
        if (root.scrollWidth > root.clientWidth + 1) issues.push('Horizontal game overflow');
        const back = root.querySelector('.lb-bar a')?.getBoundingClientRect();
        const totals = root.querySelector('.lb-totals span')?.getBoundingClientRect();
        if (back && totals && back.right > totals.left && back.bottom > totals.top) {
          issues.push('Campaign stars overlap the exit button');
        }
        for (const control of root.querySelectorAll(
          '.lb-stage button, .lb-win button, [data-start], [data-tab]',
        )) {
          const b = control.getBoundingClientRect();
          if (!b.width || !b.height) continue;
          if (b.top < -1 || b.bottom > innerHeight + 1 || b.left < -1 || b.right > innerWidth + 1) {
            issues.push([control.getAttribute('aria-label') || control.textContent, b.toJSON()]);
          }
        }
        return issues;
      });
      assert.deepEqual(clipped, [], width + ' ' + name + ' clipped controls: ' + JSON.stringify(clipped));
    }

    async function solve(level) {
      const before = receipts.length;
      const submitted = [];
      const plates = edition(level, day);
      for (const [layer, plate] of plates.entries()) {
        await expect(mechanism).toHaveAttribute('data-kind', plate.kind, { timeout: 9000 });
        if (level !== 2 || width === 390) await inspect((level || 'daily') + '-' + layer + '-' + plate.kind);
        const path = [];
        let board = plate.initial;
        while (!rules.solved(plate, board)) {
          assert.ok(path.length < rules.MAX_MOVES, 'Hint loop in ' + plate.kind);
          const expected = nextHint(plate, board);
          assert.ok(expected >= 0, 'Hint missing in ' + plate.kind);
          const pick = mechanism.locator('button[data-hint=true]');
          if (!(await pick.count())) await press(stage.locator('.lb-hint'));
          await expect(pick).toHaveAttribute('data-action', String(expected));
          if (level === 1 && !path.length) await inspect('hint');
          await press(pick);
          path.push(expected);
          const next = rules.tap(plate, board, expected);
          assert.notEqual(next, board);
          board = next;
          if (level === 1 && path.length === 1 && width === 390) {
            const firstDial = stage.locator('.lbm-wheel').first().locator('b');
            await expect(firstDial).toHaveText(String(board[0]));
            await page.reload({ waitUntil: 'domcontentloaded' });
            await expect(stage.or(map)).toBeVisible({ timeout: 60000 });
            if (await map.isVisible()) await press(start);
            await expect(firstDial).toHaveText(String(board[0]));
            await expect(button('Unmute sound')).toBeVisible();
            await press(button('Undo'));
            await expect(firstDial).toHaveText(String(plate.initial[0]));
            await press(mechanism.locator('button[data-action="0"]'));
            await expect(firstDial).toHaveText(String(board[0]));
          }
        }
        submitted.push(path);
      }
      if (level === 1 && width === 320) {
        await expect(button('Retry save')).toBeVisible();
        assert.equal(receipts.length, before);
        assert.deepEqual(book.best, []);
        await inspect('save-failed');
        await press(button('Retry save'));
      }
      await expect(win).toBeVisible({ timeout: 10000 });
      assert.equal(receipts.length, before + 1, 'Submit exactly once');
      const receipt = receipts.at(-1);
      assert.equal(receipt.level, level);
      assert.deepEqual(receipt.moves, submitted);
      assert.equal(receipt.award, rules.prize(level, day));
      if (level === 1 || receipt.award !== null) {
        await page.waitForTimeout(550);
        await inspect((level || 'daily') + '-win');
      }
    }

    try {
      await page.goto(base + '/lockbox?mode=adventure#journey', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await expect(map).toBeVisible({ timeout: 60000 });
      await expect(page).toHaveURL(base + '/vaultbound?mode=adventure#journey');
      await expect(page.getByRole('heading', { name: 'Vaultbound', exact: true })).toBeVisible();
      await expect(page.locator('.lb-wordmark')).toBeVisible();
      await expect(page.locator('.app-desktop-sidebar')).not.toBeVisible();
      await inspect('map');
      await expect(map.locator('button:disabled')).toHaveCount(9);
      if (width === 390) {
        await press(button('Mute sound'));
        await press(button('Next chapter'));
        await expect(map.locator('button:disabled')).toHaveCount(10);
        await expect(button('Chapter locked')).toBeDisabled();
        await inspect('locked');
        await press(start);
        await expect(map.locator('button:disabled')).toHaveCount(9);
      }
      if (touch) await press(start);
      else await start.press('Enter');
      const count = width === 390 ? 6 : 2;
      for (let n = 1; n <= count; n++) {
        await solve(n);
        if (n < count) await press(win.locator('.lb-next'));
      }
      assert.equal(book.best.length, count);
      await press(win.getByRole('button', { name: 'Back to map' }));
      await expect(map).toBeVisible();
      await expect(map.locator('button:enabled')).toHaveCount(count + 1);
      await press(page.locator('[data-tab=daily]'));
      await expect(start).toBeVisible();
      await inspect('daily');
      await press(start);
      await solve(0);
      assert.equal(book.dailyCount, 1);
      assert.equal(
        book.relics.reduce((sum, n) => sum + n, 0),
        1 + Math.floor(count / 5),
      );
      await press(home);
      await press(page.locator('[data-tab=collection]'));
      await expect(page.locator('.lb-relic-art').first()).toBeVisible();
      const found = page.locator('.lb-shelves button').nth(rules.prize(0, day));
      await expect(found).toHaveAttribute('data-empty', 'false');
      await press(found);
      await expect(page.locator('.lb-relic-info h3')).toBeVisible();
      await inspect('collection');
      await press(page.locator('[data-tab=daily]'));
      await expect(start).toContainText('Replay');
      await press(page.getByRole('link', { name: 'Back to DH Games' }));
      await expect(page.locator('.dh1-info h2')).toHaveText('Vaultbound', { timeout: 20000 });
      assert.deepEqual(errors, []);
      console.log(
        width,
        'PASS',
        receipts.map((r) => r.level || 'daily'),
      );
    } catch (error) {
      console.error(width, errors);
      await snap('failure');
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
  await db.close();
}
