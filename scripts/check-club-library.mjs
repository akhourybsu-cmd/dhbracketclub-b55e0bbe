// Controlled club and asset transport. The real routes, library, drawers, asset
// hook, onboarding preview and account gates run against the Vite app.
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';

const output = await mkdtemp(join(tmpdir(), 'club-library-'));
console.log('Screenshots', output);
const useWebKit = process.env.LIBRARY_BROWSER === 'webkit';
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = useWebKit ? await webkit.launch() : await chromium.launch({
    executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  });
  for (const [width, height, theme] of [[390, 844, 'dark'], [1440, 960, 'light'], [320, 568, 'light'], [844, 390, 'dark']]) {
    const mobile = width < 1024;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: mobile,
      serviceWorkers: 'block', isMobile: mobile, colorScheme: theme, reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(18000);
    page.setDefaultNavigationTimeout(55000);
    await installHomeFixture(page, { pocket: { admin: true, deadAir: 'available', installedSlugs: [
      'chat','events','daily-find','posts','media-lists','draft-arena','nfl-pickem','workout-competition',
      'portfolio-wars','brackets','nexus-defense','rune-delve','call-sheet-football','deep-claim','vacancy',
      'landfall','lockbox','dh-showdown','readshift','narrative-rpg','splendid-journey',
      'bellwake','chain-rattle','mesomon','riftwatch','shared-media','polls','feed','rankings','birthdays-milestones','lore',
    ] } });
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme);
    await page.route('**/src/hooks/useOnboardingStatus.ts*', route =>
      route.fulfill({ contentType: 'text/javascript', body: "export const useOnboardingStatus=()=>({state:'approved',loading:false});" }));
    const button = name => page.getByRole('button', { name, exact: true });
    const press = locator => mobile ? locator.tap() : locator.click();
    const select = name => press(button(name));
    const category = name => press(page.getByRole('group', { name: 'Categories' })
      .getByRole('button', { name, exact: true }));
    const dialog = page.getByRole('dialog');
    const snapshot = async label => {
      // The app route transition runs on animation frames. It may still be
      // transparent after the grid has mounted, especially in mobile WebKit.
      await page.waitForFunction(() => {
        let el = document.querySelector('.asset-shelf, .club-settings');
        if (!el) return false;
        for (; el; el = el.parentElement) if (Number(getComputedStyle(el).opacity) < .99) return false;
        return true;
      });
      await page.evaluate(async () => {
        await document.fonts.ready;
        const covers = Array.from(document.querySelectorAll('.club-art img')).filter(img => {
          const rect = img.getBoundingClientRect();
          return rect.top < innerHeight && rect.bottom > 0 && rect.width > 0;
        });
        await Promise.all(covers.map(img => img.decode()));
        await Promise.all(document.getAnimations().filter(animation =>
          animation.effect?.getComputedTiming().iterations !== Infinity
        ).map(animation => animation.finished.catch(() => {})));
      });
      await page.screenshot({ path: join(output, width + '-' + label + '.png') });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (await dialog.count() === 1) {
        assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().bottom <= innerHeight + 1), true);
      }
    };
    try {
      await page.goto(base + 'club/assets', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.shelf-card')).toHaveCount(32);
      await snapshot('shelf');
      // Decode every catalog cover even if the real shelf lazy-loads it below the fold.
      if (width === 390) {
        const paths = await page.locator('.shelf-card .club-art > img:first-child').evaluateAll(async images =>
          Promise.all(images.map(async img => {
            const cover = new Image();
            cover.src = img.src;
            await cover.decode();
            return cover.src;
          })));
        assert.equal(new Set(paths).size, 32);
      }
      await category('DH Games');
      await expect(button('Manage Nexus Defense')).toBeVisible();
      await expect(button('Manage Mesomon')).toHaveCount(0);
      await snapshot('games');
      // The artwork itself is part of the hit area for the card button.
      const cover = page.locator('.shelf-art').first();
      await cover.evaluate(el => el.scrollIntoView({block: 'center', behavior: 'instant'}));
      const box = await cover.boundingBox();
      if (mobile) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await select('Preview member tour');
      await expect(page.getByText('Your pulse cannon fires on its own. You choose what to build.')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(button('Disable')).toBeVisible();
      await select('Done');
      await expect(button('Manage Nexus Defense')).toBeFocused();
      await category('DH Pocket');
      await page.getByRole('searchbox').fill('Dead Air');
      await select('Preview Dead Air');
      await expect(dialog).toContainText('HOUSE and TAPE');
      await snapshot('preview');
      assert.deepEqual(await page.evaluate(() => window.homeQa.writes), []);
      await select('Add to Club');
      await expect(dialog).toContainText('Dead Air is ready');
      await expect(page.getByRole('link', {name:'Play Dead Air'})).toHaveAttribute('href','/dh-pocket?game=dead-air');
      await snapshot('installed');
      await select('Manage');
      await select('Remove from club');
      await select('Cancel');
      await select('Done');
      assert.equal(new URL(page.url()).searchParams.get('category'), 'pocket');
      await page.reload({ waitUntil:'domcontentloaded' });
      await expect(button('Manage Dead Air')).toBeVisible({timeout: 15000});
      await expect(button('Manage Nexus Defense')).toHaveCount(0);
      await category('Club life');
      await select('Manage Chat');
      await expect(dialog.getByRole('link', { name: 'Message reports' })).toHaveCount(0);
      await select('Done');
      await select('Manage Celebrations');
      await press(dialog.getByRole('link', { name: 'Celebration settings' }));
      const panel = page.getByRole('region', { name: 'Celebration settings' });
      await expect(panel).toBeFocused();
      await expect(panel).toBeInViewport();
      await snapshot('celebrations');
      await press(page.getByRole('tab', {name:'General'}));
      await expect(page.getByLabel('Club name')).toHaveValue('Dry My Horse');
      await snapshot('settings');
      assert.deepEqual(errors, []);
      console.log('PASS', width, theme, 'category, preview, install, reload, focus, cancel, setup shortcut, settings');
    } catch (err) {
      console.log(errors.slice(0, 3));
      await page.screenshot({ path:join(output, 'failure.png') });
      throw err;
    } finally { await context.close(); }
  }
} finally {
  await browser?.close();
  await server.close();
}
