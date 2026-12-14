// Check real member routes. Only club/auth data and remote transport are isolated.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';

const engine = process.env.MESOMON_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const output = process.env.POCKET_OUTPUT || await mkdtemp(join(tmpdir(), 'dh-pocket-'));
await mkdir(output, { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;

async function prepare(context, theme, mesomon = true, pocket) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push({ url: page.url(), message: error.message, stack: error.stack }));
  await installHomeFixture(page, { mesomon, pocket });
  await page.addInitScript(theme => { localStorage.setItem('theme', theme); }, theme);
  await page.route('**/src/hooks/useOnboardingStatus.ts*', route =>
    route.fulfill({ contentType: 'text/javascript', body: "export const useOnboardingStatus=()=>({state:'approved',loading:false});" }));
  return { page, errors };
}

function assertVisibleBounds(element) {
  return element.evaluate(node => {
    const { left, top, right, bottom } = node.getBoundingClientRect();
    return left >= -1 && top >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1;
  }).then(inside => assert.ok(inside, 'The entire control fits inside the handheld viewport'));
}

async function checkViewport(base, { width, height, theme, touch }) {
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: touch, hasTouch: touch,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  });
  const { page, errors } = await prepare(context, theme);
  const select = element => touch ? element.tap() : element.click();
  const launch = page.getByRole('link', { name: 'Launch DH Pocket', exact: true });
  const title = page.getByRole('heading', { name: 'Select a Game', exact: true });
  const card = page.getByRole('button', { name: 'Play Mesomon', exact: true });
  const exiting = page.getByRole('button', { name: 'Exit game', exact: true });
  const journey = page.getByRole('button', { name: /^(Begin|Continue) journey$/ });
  const screen = name => page.locator('[data-pocket-screen="' + name + '"]');
  const screenshot = name => page.screenshot({ path: join(output, engine + '-' + width + 'x' + height + '-' + name + '.png') });
  try {
    await page.goto(base + '/dashboard');
    await expect(launch).toHaveAttribute('href', '/dh-pocket');
    await launch.scrollIntoViewIfNeeded();
    await screenshot('home');
    await select(launch);
    await expect(page).toHaveURL(base + '/dh-pocket');
    await expect(screen('boot').getByRole('img', { name: 'DH Games' })).toBeVisible();
    if (width === 390) {
      await page.waitForFunction(() => {
        const mark = document.querySelector('[data-pocket-screen="boot"] [data-dh-games-logo]');
        return mark && Number(getComputedStyle(mark).opacity) > .98;
      });
      await screenshot('power-on');
    }
    await expect(title).toBeVisible();
    await expect(card).toBeVisible();
    await expect(page.locator('.app-main-content')).toHaveCount(0);
    await expect(page.getByText('DH POCKET', { exact: true }).first()).toBeVisible();
    await assertVisibleBounds(card);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await screenshot('library');

    // There is one published cartridge. Browsing past either edge must keep it playable.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await expect(card).toBeVisible();
    if (touch) await select(card);
    else await page.keyboard.press('Enter');
    await expect(screen('loading')).toContainText(/loading.*mesomon/i);
    if (width === 390) await screenshot('insert');
    await expect(journey).toBeEnabled();
    await expect(page).toHaveURL(/\/dh-pocket\?game=mesomon$/);
    await expect(page.locator('.mm-device')).toHaveCount(1);
    await assertVisibleBounds(journey);
    await assertVisibleBounds(page.getByRole('button', { name: 'A — Begin journey' }));
    await screenshot('game');
    await page.reload();
    await expect(journey).toBeEnabled();

    if (width === 390) {
      await select(journey);
      const intro = page.getByRole('dialog', { name: 'Opening cinematic' });
      await select(intro.getByRole('button', { name: 'Skip opening' }));
      await expect(page.locator('.mm-screen')).toHaveAttribute('data-art-ready', 'true');
      await select(page.getByRole('button', { name: 'Start', exact: true }));
      const menu = page.getByRole('dialog', { name: 'Start menu' });
      await select(menu.getByRole('button', { name: 'Exit game', exact: true }));
    } else {
      await select(exiting);
    }
    await expect(title).toBeVisible();
    await expect(screen('boot')).toHaveCount(0);
    await expect(card).toBeFocused();
    await expect(page).toHaveURL(base + '/dh-pocket');

    // The physical A control launches the selected cart without touching its label.
    const confirm = page.getByRole('button', { name: /Launch cartridge/i });
    await assertVisibleBounds(confirm);
    await select(confirm);
    await expect(journey).toBeEnabled();
    if (width === 390) await expect(journey).toHaveText(/Continue journey/i);
    await select(exiting);
    await expect(title).toBeVisible();
    const close = page.getByRole('button', { name: /Close handheld/i }).first();
    await assertVisibleBounds(close);
    await select(close);
    await expect(page).toHaveURL(base + '/dashboard');
    await expect(launch).toBeVisible();
    await expect(page.locator('.mm-device')).toHaveCount(0);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error('Failed on ' + width + '×' + height, page.url(), errors, await page.locator('body').innerText().catch(() => ''));
    await screenshot('failure').catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function checkInterruptedBoot(base) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
  });
  const { page, errors } = await prepare(context, 'dark');
  try {
    await page.addInitScript(() => {
      // Reproduce WebKit cancelling Phaser's two 32×32 inline PNGs during
      // navigation. Let the browser deliver real image errors in either order.
      const png32 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAg';
      const NativeImage = window.Image;
      window.interruptedTextures = 0;
      window.Image = class extends NativeImage {
        get src() { return super.src; }
        set src(value) {
          if (this.onload && this.onerror && value.startsWith(png32)) {
            if (++window.interruptedTextures === 2) window.Image = NativeImage;
            super.src = 'data:image/png;base64,';
          } else super.src = value;
        }
      };
    });
    // An actual missing sprite sheet must still require an explicit retry.
    const people = '**/games/mesomon/people.png*';
    await page.route(people, route => route.abort());
    await page.goto(base + '/dh-pocket?game=mesomon');
    await page.getByRole('button', { name: 'Begin journey', exact: true }).tap();
    await page.getByRole('button', { name: 'Skip opening' }).tap();
    const retry = page.getByRole('button', { name: 'Reload artwork' });
    await expect(retry).toBeVisible();
    await expect(page.locator('.mm-pixels canvas')).toHaveCount(0);
    await page.unroute(people);
    await retry.tap();
    await expect(page.locator('.mm-screen')).toHaveAttribute('data-art-ready', 'true');
    assert.equal(await page.evaluate(() => window.interruptedTextures), 2);
    await expect(page.locator('.mm-pixels canvas[data-scene="field"]')).toHaveCount(1);
    await expect(retry).toHaveCount(0);
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Start menu' }).getByRole('button', { name: 'Exit game', exact: true }).tap();
    await expect(page.getByRole('button', { name: 'Play Mesomon' })).toBeFocused();
    await expect(page.locator('canvas[data-scene]')).toHaveCount(0);
    await expect(page.locator('.mm-device')).toHaveCount(1);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error('Interrupted boot failed', page.url(), errors);
    await page.screenshot({ path: join(output, engine + '-interruption-failure.png') }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function checkClubLibraries(base, width) {
  const touch = width < 1024;
  const context = await browser.newContext({
    viewport: { width, height: touch ? 844 : 900 }, isMobile: touch, hasTouch: touch,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const { page, errors } = await prepare(context, touch ? 'dark' : 'light', true, {
    installedSlugs: ['mesomon', 'riftwatch', 'dead-air', 'nexus-defense', 'rune-delve', 'draft-arena'],
  });
  const activate = link => touch ? link.tap() : link.click();
  const children = 'a[href="/riftwatch"], a[href="/mesomon"], a[href*="/dh-pocket?game="], a[href="/nexus"], a[href="/rune-delve"]';
  try {
    await page.goto(base + '/dashboard');
    if (touch) await activate(page.getByRole('button', { name: 'Open navigation menu' }));
    const menu = touch ? page.getByRole('dialog') : page.locator('aside.app-desktop-sidebar');
    await expect(menu.locator('a[href="/dh-pocket"]')).toHaveCount(1);
    await expect(menu.locator('a[href="/dh-games"]')).toHaveCount(1);
    await expect(menu.locator(children)).toHaveCount(0);
    await activate(menu.locator('a[href="/dh-games"]'));

    const library = page.getByRole('region', { name: 'DH Games', exact: true });
    await expect(library.getByRole('link', { name: /Nexus Defense/ })).toHaveAttribute('href', '/nexus');
    await expect(library.getByRole('link', { name: /Rune Delve/ })).toHaveAttribute('href', '/rune-delve');
    await expect(library.getByRole('list', { name: 'Games' }).getByRole('link')).toHaveCount(2);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: join(output, engine + '-' + width + '-dh-games.png') });
    await activate(library.getByRole('link', { name: 'Compete', exact: true }));

    const compete = page.locator('.app-main-content');
    const libraries = compete.getByRole('region', { name: 'Game libraries' });
    await expect(libraries.getByRole('link')).toHaveCount(2);
    await expect(libraries.getByRole('link', { name: /DH Games.*2 games/ })).toBeVisible();
    await expect(compete.locator(children)).toHaveCount(0);
    await expect(compete.getByRole('link', { name: /Draft Arena/ })).toHaveAttribute('href', '/drafts');
    await activate(libraries.getByRole('link', { name: /DH Pocket.*3 cartridges/ }));
    await expect(page.getByRole('heading', { name: 'Select a Game' })).toBeVisible();
    for (const name of ['Mesomon', 'Riftwatch', 'Dead Air']) {
      await expect(page.getByRole('button', { name: 'Play ' + name, exact: true })).toHaveCount(1);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

try {
  await server.listen();
  const base = server.resolvedUrls.local[0].replace(/\/$/, '');
  browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.MESOMON_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--no-sandbox'],
  });
  await checkInterruptedBoot(base);
  for (const size of [
    { width: 390, height: 844, theme: 'dark', touch: true },
    { width: 320, height: 568, theme: 'light', touch: true },
    { width: 844, height: 390, theme: 'dark', touch: true },
    { width: 1440, height: 900, theme: 'light', touch: false },
  ]) await checkViewport(base, size);

  for (const width of [390, 1440]) await checkClubLibraries(base, width);

  const member = await browser.newContext({ serviceWorkers: 'block' });
  const { page } = await prepare(member, 'dark');
  await page.goto(base + '/mesomon');
  await expect(page.getByRole('button', { name: 'Begin journey' })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Exit game' })).toHaveAttribute('href', '/compete');
  await member.close();

  const limited = await browser.newContext({ serviceWorkers: 'block' });
  const { page: noCarts } = await prepare(limited, 'dark', false);
  await noCarts.goto(base + '/dashboard');
  await expect(noCarts.getByRole('heading', { name: 'Hey, Alex.' })).toBeVisible();
  await expect(noCarts.getByRole('link', { name: 'Launch DH Pocket' })).toHaveCount(0);
  await noCarts.goto(base + '/dh-pocket?game=mesomon');
  await expect(noCarts.getByRole('heading', { name: 'No cartridges installed' })).toBeVisible();
  await expect(noCarts).toHaveURL(base + '/dh-pocket');
  await expect(noCarts.getByRole('button', { name: 'Begin journey' })).toHaveCount(0);
  await limited.close();
  console.log('PASS Pocket home, boot, selector, loading, title, artwork retry, interrupted textures, saved game exit, close, direct entry and club access in ' + engine);
} finally {
  await browser?.close();
  await server.close();
  console.log('Browser screenshots: ' + output);
}
