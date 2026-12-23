// Real DH Pocket and Club Asset Library. Auth and catalog transport are fixtures.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';

const engine = process.env.DEAD_AIR_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const output = process.env.DEAD_AIR_OUTPUT || await mkdtemp(join(tmpdir(), 'dead-air-pocket-'));
await mkdir(output, { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
const direct = '/dh-pocket?game=dead-air';
const shelf = '/dh-pocket';
const installed = { deadAir: 'installed', riftwatch: true };
let browser;
let base;

const button = (page, name) => page.getByRole('button', { name, exact: true });
const screen = page => page.locator('[data-dead-air-screen]');
const caption = (page, words) => page.getByText(words, { exact: typeof words === 'string' });
const select = (page, name) => button(page, name).tap();
const shelfTitle = page => page.getByRole('heading', { name: 'Select a Game' });

async function prepare(context, pocket = installed) {
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.setDefaultNavigationTimeout(30_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await installHomeFixture(page, { mesomon: true, pocket });
  await page.route('**/src/hooks/useOnboardingStatus.ts*', route =>
    route.fulfill({ contentType: 'text/javascript', body: "export const useOnboardingStatus=()=>({state:'approved',loading:false});" }));
  return { page, errors };
}

async function withPage(name, options, pocket, check) {
  const context = await browser.newContext({ serviceWorkers: 'block', ...options });
  const { page, errors } = await prepare(context, pocket);
  try {
    await check(page, context);
    assert.deepEqual(errors, []);
    console.log('PASS ' + engine + ' ' + name);
  } catch (error) {
    console.error('Failed ' + name, page.url(), errors, await page.locator('body').innerText().catch(() => ''));
    await page.screenshot({ path: join(output, engine + '-' + name + '-failure.png') }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function assertControlBounds(page, name) {
  const item = button(page, name);
  await expect(item).toBeVisible();
  const bounds = await item.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(bounds.x >= -1 && bounds.y >= -1 && bounds.x + bounds.width <= viewport.width + 1 &&
    bounds.y + bounds.height <= viewport.height + 1, name + ' fits entirely inside the viewport');
}

async function holdRight(page, until) {
  const rect = await button(page, 'Move right').boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  try {
    await until();
  } finally {
    await page.mouse.up();
  }
}

async function touchscreen(context, page) {
  const session = await context.newCDPSession(page);
  return {
    async point(name, id) {
      const control = button(page, name);
      await expect(control).toBeVisible();
      const rect = await control.boundingBox();
      return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2), id };
    },
    send: (type, touchPoints = []) => session.send('Input.dispatchTouchEvent', { type, touchPoints }),
    close: () => session.detach(),
  };
}

async function manualCrossing(context, page) {
  const touch = await touchscreen(context, page);
  const right = await touch.point('Move right', 1);
  const jump = await touch.point('A — Jump', 2);
  const tune = await touch.point('B — Tune channel', 3);
  try {
    await touch.send('touchStart', [right, jump]);
    await touch.send('touchEnd', [jump]);
    await expect(button(page, 'Move right')).toHaveAttribute('aria-pressed', 'true');
    // The supplied regression checks accept mid-air tune presses across most of the arc.
    await page.waitForTimeout(210);
    await touch.send('touchStart', [tune]);
    await touch.send('touchEnd', [tune]);
    await expect(caption(page, 'TAPE / 1986')).toBeVisible();
    await expect(caption(page, /Nell lands beside Ruth’s mark/)).toBeVisible({ timeout: 2_000 });
    await touch.send('touchEnd', [right]);
    await expect(button(page, 'Move right')).toHaveAttribute('aria-pressed', 'false');

    await touch.send('touchStart', [right, jump]);
    await touch.send('touchEnd', [jump]);
    await expect(caption(page, /The deck is on the far end of the desk/)).toBeVisible({ timeout: 2_000 });
    await touch.send('touchEnd', [right]);

    await touch.send('touchStart', [right]);
    await expect(button(page, 'Move right')).toHaveAttribute('aria-pressed', 'true');
    await touch.send('touchCancel');
    await expect(button(page, 'Move right')).toHaveAttribute('aria-pressed', 'false');
    assert.equal(await page.evaluate(() => window.scrollY), 0);
  } finally {
    await touch.send('touchCancel').catch(() => {});
    await touch.close();
  }
}

async function assistedCrossing(page) {
  await select(page, 'Open pause menu');
  const menu = page.getByRole('dialog', { name: 'Paused' });
  const assist = menu.getByRole('button', { name: /^Cue assist/ });
  await expect(assist).toHaveAttribute('aria-pressed', 'false');
  await assist.tap();
  await expect(assist).toHaveAttribute('aria-pressed', 'true');
  await menu.getByRole('button', { name: 'Resume', exact: true }).tap();
  await select(page, 'A — Jump');
  await expect(caption(page, /Nell lands beside Ruth’s mark/)).toBeVisible();
  await select(page, 'A — Jump');
  await expect(caption(page, /The deck is on the far end of the desk/)).toBeVisible();
  await expect(caption(page, 'TAPE / 1986')).toBeVisible();
}

async function completeOpening(page, context) {
  await page.goto(base + '/dashboard');
  const launch = page.getByRole('link', { name: 'Launch DH Pocket' });
  await expect(launch).toHaveAttribute('href', shelf);
  await launch.scrollIntoViewIfNeeded({ timeout: 30_000 });
  await launch.tap({ timeout: 30_000 });
  await expect(page.locator('[data-pocket-screen="boot"]').getByRole('img', { name: 'DH Games' })).toBeVisible();
  await expect(shelfTitle(page)).toBeVisible();
  const consoleNode = await page.locator('.pocket-device').elementHandle();
  await select(page, 'Browse left');
  const cart = button(page, 'Play Dead Air');
  await expect(cart).toHaveAttribute('aria-current', 'true');
  await expect.poll(() => cart.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await cart.tap();
  await expect(page).toHaveURL(base + direct);
  await expect(screen(page)).toHaveAttribute('data-dead-air-screen', 'title');
  await expect(page.locator('.pocket-device')).toHaveCount(1);
  await expect(screen(page).locator('canvas')).toHaveCount(1);
  await expect(screen(page).locator('canvas')).toHaveAttribute('width', '320');
  await expect(screen(page).locator('canvas')).toHaveAttribute('height', '180');
  assert.ok(await consoleNode.evaluate(node => node === document.querySelector('.pocket-device')));
  await page.screenshot({ path: join(output, engine + '-camera-two-title.png') });
  await select(page, 'Tune in');
  await expect(screen(page)).toHaveAttribute('data-dead-air-screen', 'intro');
  await expect(caption(page, /cutting off my shoes/)).toBeVisible();
  await select(page, 'Next');
  await expect(caption(page, /that’s my mark/)).toBeVisible();
  await page.reload();
  await select(page, 'Continue');
  await expect(caption(page, /that’s my mark/)).toBeVisible();
  await page.screenshot({ path: join(output, engine + '-camera-two-film.png') });
  await select(page, 'Skip film');
  await expect(screen(page)).toHaveAttribute('data-dead-air-screen', 'room');
  await assertControlBounds(page, 'A — Jump');
  await assertControlBounds(page, 'B — Tune channel');
  await select(page, 'Open pause menu');
  const settings = page.getByRole('dialog', { name: 'Paused' });
  if (await settings.getByRole('button', { name: 'Sound on', exact: true }).isVisible()) {
    await settings.getByRole('button', { name: 'Sound on', exact: true }).tap();
    await expect(settings.getByRole('button', { name: 'Sound off', exact: true })).toBeVisible();
  }
  await settings.getByRole('button', { name: 'Resume', exact: true }).tap();
  await select(page, 'View monitor');
  await expect(caption(page, /Two worn shoes straddle a taped X/)).toBeVisible();
  await select(page, 'Back to studio');

  // Find the riser in play. Reload to check the named checkpoint and begin the jump
  // at its canonical safe position rather than depending on test runner latency.
  await holdRight(page, () => expect(caption(page, /strip of gaffer tape ends/)).toBeVisible());
  await page.reload();
  await select(page, 'Open pause menu');
  await select(page, 'New game');
  await expect(page.getByRole('dialog', { name: 'Start a new game?' })).toBeVisible();
  await expect(button(page, 'Keep progress')).toBeFocused();
  await page.keyboard.press('z');
  await expect(page.getByRole('dialog', { name: 'Cartridge menu' })).toBeVisible();
  await expect(button(page, 'Resume')).toBeFocused();
  await page.keyboard.press('z');
  await select(page, 'Replay film');
  await select(page, 'Skip film');
  await expect(caption(page, 'HOUSE / 2026')).toBeVisible();
  await expect(screen(page)).toHaveAttribute('data-dead-air-checkpoint', 'mark');
  await expect(button(page, 'View monitor')).toHaveCount(0);
  await select(page, 'B — Tune channel');
  await expect(caption(page, /Back on solid ground/)).toBeVisible();
  await expect(caption(page, 'HOUSE / 2026')).toBeVisible();

  if (engine === 'chromium') await manualCrossing(context, page);
  else await assistedCrossing(page);
  await holdRight(page, () => expect(button(page, 'Inspect deck')).toBeVisible());
  await select(page, 'Inspect deck');
  await expect(caption(page, /An empty deck/)).toBeVisible();
  await page.screenshot({ path: join(output, engine + '-camera-two-empty-deck.png') });

  await page.reload();
  await select(page, 'Continue');
  await expect(caption(page, 'HOUSE / 2026')).toBeVisible();
  await expect(screen(page)).toHaveAttribute('data-dead-air-checkpoint', 'booth');
  await expect(caption(page, /Find the sign-off master on the desk/)).toBeVisible();
  await holdRight(page, () => expect(button(page, 'Load master')).toBeVisible());
  await select(page, 'Load master');
  await expect(screen(page)).toHaveAttribute('data-dead-air-screen', 'outro');
  await expect(caption(page, /the back of her own coat/)).toBeVisible();
  await page.reload();
  await select(page, 'Continue');
  await expect(screen(page)).toHaveAttribute('data-dead-air-screen', 'outro');
  await select(page, 'Next');
  await expect(caption(page, /Hold up a hand if you can hear me/)).toBeVisible();
  await select(page, 'Raise hand');
  await expect(caption(page, /Now keep rolling/)).toBeVisible();
  await page.reload();
  await select(page, 'Continue');
  await expect(caption(page, /Now keep rolling/)).toBeVisible();
  await expect(button(page, 'Raise hand')).toHaveCount(0);
  await select(page, 'Next');
  await select(page, 'File reel');
  await expect(screen(page)).toHaveAttribute('data-dead-air-room', 'continuity');
  await expect(caption(page, 'HOUSE / 2026')).toBeVisible();
  await select(page, 'Right — Next door');
  await select(page, 'B — Tune channel');
  await select(page, 'Inspect Garden');
  await select(page, 'Follow scuffs');
  await page.reload();
  await select(page, 'Continue');
  await expect(caption(page, /Nell stands sideways/)).toBeVisible();
  await select(page, 'B — Tune channel');
  await select(page, 'Lift latch');
  await select(page, 'Take crew map');
  await expect(screen(page)).toHaveAttribute('data-dead-air-room', 'stand-by');
  await select(page, 'B — Tune channel');
  await select(page, 'Right — Next frame');
  await expect(caption(page, /both hands in her pockets/)).toBeVisible();
  await select(page, 'Right — Next frame');
  await expect(caption(page, /open palm/)).toBeVisible();
  await select(page, 'Right — Next frame');
  await expect(caption(page, /circles one finger/)).toBeVisible();
  await select(page, 'B — Tune channel');
  await select(page, 'Right — Next key');
  await select(page, 'Press Hold');
  await page.reload();
  await select(page, 'Continue');
  await expect(caption(page, /HOLD is lit/)).toBeVisible();
  await select(page, 'Right — Next key');
  await select(page, 'Press Roll');
  await expect(screen(page)).toHaveAttribute('data-dead-air-screen', 'end');
  await expect(caption(page, /RUTH BELL — FLOOR DIRECTOR/)).toBeVisible();
  await select(page, 'File crew credit');
  await page.reload();
  await select(page, 'Continue');
  await select(page, 'Check coat pocket');
  await expect(caption(page, /Both heels, rubber/)).toBeVisible();
  await select(page, 'Back to panel');
  await expect(button(page, 'Read receipt')).toBeVisible();
  await page.screenshot({ path: join(output, engine + '-camera-two-completed.png') });

  const resumedConsole = await page.locator('.pocket-device').elementHandle();
  await select(page, 'Return to cartridges');
  await expect(page).toHaveURL(base + shelf);
  await expect(shelfTitle(page)).toBeVisible();
  await expect(button(page, 'Play Dead Air')).toBeFocused();
  await expect(page.locator('[data-pocket-screen="boot"]')).toHaveCount(0);
  assert.ok(await resumedConsole.evaluate(node => node === document.querySelector('.pocket-device')));

  await select(page, 'Browse right');
  await expect(button(page, 'Play Mesomon')).toHaveAttribute('aria-current', 'true');
  await select(page, 'Play Mesomon');
  await expect(page.getByRole('button', { name: /^(Begin|Continue) journey$/ })).toBeEnabled();
  await select(page, 'Exit game');
  await expect(shelfTitle(page)).toBeVisible();
  await select(page, 'Browse right');
  await expect(button(page, 'Play Riftwatch')).toHaveAttribute('aria-current', 'true');
  await select(page, 'Play Riftwatch');
  await expect(button(page, 'Practice')).toBeEnabled();
  await select(page, 'Eject cartridge');
  await expect(shelfTitle(page)).toBeVisible();
  await select(page, 'Browse right');
  await expect(button(page, 'Play Dead Air')).toHaveAttribute('aria-current', 'true');
  await select(page, 'Play Dead Air');
  await expect(button(page, 'Continue')).toBeEnabled();
  await select(page, 'Close handheld and return to DH Club');
  await expect(page).toHaveURL(base + '/dashboard');
  await expect(page.locator('.pocket-device')).toHaveCount(0);

  for (const scope of [{ userId: 'different-member' }, { clubId: 'different-club' }]) {
    const { page: other, errors } = await prepare(context, { ...installed, ...scope });
    try {
      await other.goto(base + direct);
      await expect(button(other, 'Tune in')).toBeEnabled();
      await expect(button(other, 'Continue')).toHaveCount(0);
      assert.deepEqual(errors, []);
    } finally {
      await other.close();
    }
  }
}

async function checkLayout(page, width) {
  await page.goto(base + direct);
  await select(page, 'Tune in');
  if (width === 844) {
    for (let beat = 0; beat < 6; beat++) await select(page, 'Next');
    await expect(caption(page, /finds two pictures of the same room/)).toBeVisible();
    await select(page, 'Enter studio');
  } else {
    await select(page, 'Skip film');
  }
  for (const name of ['Move left', 'Move right', 'A — Jump', 'B — Tune channel', 'Open pause menu']) {
    await assertControlBounds(page, name);
  }
  const { clientWidth, clientHeight } = await screen(page).evaluate(root => ({
    clientWidth: root.clientWidth, clientHeight: root.clientHeight,
  }));
  assert.ok(clientWidth > 0 && clientHeight > 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: join(output, engine + '-camera-two-' + width + '.png') });
  if (width === 320) {
    await expect(screen(page)).toHaveAttribute('data-da-reduced', 'true');
    await holdRight(page, () => expect(caption(page, /strip of gaffer tape ends/)).toBeVisible());
    await page.reload();
    await select(page, 'Continue');
    await assistedCrossing(page);
  }
  await select(page, 'Open pause menu');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await select(page, 'Return to cartridges');
  await expect(shelfTitle(page)).toBeVisible();
}

async function checkInstall(page) {
  await page.goto(base + direct);
  await expect(page).toHaveURL(base + shelf);
  await expect(button(page, 'Play Dead Air')).toHaveCount(0);
  await page.goto(base + '/club/assets');
  await expect(page.getByRole('heading', { name: 'Asset Library' })).toBeVisible();
  await page.getByRole('group', { name: 'Categories' }).getByRole('button', { name: 'DH Pocket', exact: true }).tap();
  await page.getByRole('searchbox', { name: 'Search apps' }).fill('Dead Air');
  await expect(page.getByRole('heading', { name: 'Dead Air' })).toBeVisible();
  await select(page, 'Preview Dead Air');
  assert.deepEqual(await page.evaluate(() => window.homeQa.writes), []);
  await select(page, 'Add to Club');
  await expect(page.getByRole('heading', { name: 'Dead Air is ready' })).toBeVisible();
  await select(page, 'Manage');
  await expect(button(page, 'Disable')).toBeEnabled();
  assert.deepEqual(await page.evaluate(() => window.homeQa.writes), ['club_installed_assets']);
  await page.goto(base + direct);
  await expect(button(page, 'Tune in')).toBeEnabled();
}

try {
  await server.listen();
  base = server.resolvedUrls.local[0].replace(/\/$/, '');
  browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.DEAD_AIR_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--no-sandbox'],
  });
  const mobile = {
    hasTouch: true, isMobile: true, deviceScaleFactor: engine === 'webkit' ? 1 : 3,
    reducedMotion: engine === 'webkit' ? 'reduce' : undefined, viewport: { width: 360, height: 780 },
  };
  await withPage('360x780-opening-and-resume', mobile, installed, completeOpening);
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await withPage(width + 'x' + height + '-controls', {
      ...mobile, viewport: { width, height }, reducedMotion: width === 320 ? 'reduce' : undefined,
    }, installed, page => checkLayout(page, width));
  }
  await withPage('desktop-keyboard', { viewport: { width: 1280, height: 800 } }, installed, async page => {
    await page.goto(base + direct);
    await expect(button(page, 'Tune in')).toBeVisible();
    await page.keyboard.press('z');
    await expect(screen(page)).toHaveAttribute('data-dead-air-screen', 'intro');
    await button(page, 'Skip film').click();
    await page.keyboard.press('x');
    await expect(caption(page, 'TAPE / 1986')).toBeVisible();
    await page.keyboard.press('Escape');
    const menu = page.getByRole('dialog', { name: 'Paused' });
    await expect(menu).toBeVisible();
    await expect(button(page, 'Resume')).toBeFocused();
    await page.keyboard.press('z');
    await expect(menu).toHaveCount(0);
    await expect(caption(page, 'TAPE / 1986')).toBeVisible();
  });
  await withPage('club-install', mobile, { ...installed, deadAir: 'available', admin: true }, checkInstall);
  await withPage('desktop-filed-reel', { viewport: { width: 1280, height: 800 } },
    { ...installed, clubId: 'archive-club', userId: 'archive-member' }, async page => {
      await page.addInitScript(() => {
        const key = 'dh:dead-air:save:v1:archive-club:archive-member';
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
          version: 1, chapter: 'camera-two', room: 'studio-a', checkpoint: 'booth',
          story: { onCamera: true, raisedHand: true }, filedCredits: ['sign-off-master'], mementos: [],
        }));
      });
      await page.goto(base + direct);
      await expect(button(page, 'Continue')).toBeVisible();
      await page.keyboard.press('z');
      await expect(screen(page)).toHaveAttribute('data-dead-air-room', 'continuity');
      for (const key of ['ArrowRight', 'x', 'z', 'z', 'x', 'z', 'z']) await page.keyboard.press(key);
      await expect(screen(page)).toHaveAttribute('data-dead-air-room', 'stand-by');
      for (const key of ['ArrowRight', 'z', 'ArrowRight', 'z']) await page.keyboard.press(key);
      await expect(caption(page, /RUTH BELL — FLOOR DIRECTOR/)).toBeVisible();
      await page.keyboard.press('ArrowDown');
      await expect(caption(page, /Both heels, rubber/)).toBeVisible();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Return to cartridges' }).press('Enter');
      await expect(button(page, 'Play Dead Air')).toBeFocused();
    });
  await withPage('admin-hidden', mobile, { ...installed, deadAir: 'hidden', admin: true }, async page => {
    await page.goto(base + direct);
    await expect(button(page, 'Tune in')).toBeEnabled();
  });
  for (const deadAir of ['available', 'hidden', 'disabled']) {
    await withPage('member-' + deadAir, mobile, { ...installed, deadAir }, async page => {
      await page.goto(base + direct);
      await expect(page).toHaveURL(base + shelf);
      await expect(shelfTitle(page)).toBeVisible();
      await expect(button(page, 'Play Dead Air')).toHaveCount(0);
      await expect(button(page, 'Play Mesomon')).toBeVisible();
    });
  }
} finally {
  await browser?.close();
  await server.close();
  console.log('Browser screenshots: ' + output);
}
