// Local authenticated club fixture. The shelf, cartridge, controls, engine and journal run unchanged.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
const engines = process.env.BELLWAKE_BROWSER ? [process.env.BELLWAKE_BROWSER] : ['chromium', 'webkit'];
const clubId = '22222222-2222-4222-8222-222222222222';
const userId = '11111111-1111-4111-8111-111111111111';
const slot = `dh:bellwake:v1:${clubId}:${userId}:slot`;
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const readWatch = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), slot);
const frames = (page, count) => page.evaluate(n => new Promise(resolve => {
  function next() { if (--n <= 0) resolve(); else requestAnimationFrame(next); }
  requestAnimationFrame(next);
}), count);

async function fits(page, element) {
  await expect(element).toBeVisible();
  const box = await element.boundingBox();
  const { width, height } = page.viewportSize();
  assert.ok(box && box.width > 0 && box.height > 0 && box.x >= -1 && box.y >= -1 &&
    box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
  `Outside ${width}×${height}: ${JSON.stringify(box)}`);
}

async function sweep(page, finger, stick, dx, dy) {
  const box = await stick.boundingBox();
  const cap = stick.locator('.pocket-joystick-cap');
  const thumb = await cap.boundingBox();
  const radius = (Math.min(box.width, box.height) - Math.max(thumb.width, thumb.height)) / 2 - 3;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const capOffset = () => cap.evaluate(el => {
    const t = getComputedStyle(el).transform;
    return t === 'none' ? 0 : Math.hypot(new DOMMatrixReadOnly(t).m41, new DOMMatrixReadOnly(t).m42);
  });
  if (finger) await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  else { await page.mouse.move(x, y); await page.mouse.down(); }
  try {
    const point = { x: x + dx * radius, y: y + dy * radius };
    if (finger) await finger.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
    else await page.mouse.move(point.x, point.y);
    await expect.poll(capOffset).toBeGreaterThan(radius * .16);
    await frames(page, 12);
    return (await capOffset()) / radius;
  } finally {
    if (finger) await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
    await expect.poll(capOffset).toBeLessThan(.1);
  }
}

async function check(browser, engine, base, viewport) {
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(20_000);
  await installHomeFixture(page, { mesomon: true, pocket: { userId, clubId, installedSlugs: ['bellwake'] } });
  await page.route('**/src/hooks/useOnboardingStatus.ts*', route => route.fulfill({
    contentType: 'text/javascript', body: "export const useOnboardingStatus=()=>({state:'approved',loading:false});",
  }));
  const lcd = page.getByRole('main', { name: 'Bellwake game screen' });
  const scene = name => expect(lcd).toHaveAttribute('data-scene', name);
  const stick = page.getByRole('group', { name: 'Movement joystick' });
  const pad = page.getByRole('group', { name: 'Browse cartridges' });
  const cart = button(page, 'Play Bellwake');
  const back = button(page, 'B — Back or pause');
  const finger = engine === 'chromium' ? await context.newCDPSession(page) : null;
  try {
    await page.goto(base + '/dh-pocket', { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await expect(page.getByRole('img', { name: 'DH Games' })).toBeVisible({ timeout: 20_000 });
    await expect(pad).toBeVisible();
    await expect(stick).toHaveCount(0);
    await cart.tap();
    await scene('title');
    await fits(page, stick);
    await fits(page, back);
    await expect(pad).toHaveCount(0);
    const practice = button(page, /^Practice\b/);
    await sweep(page, finger, stick, 0, 1);
    await expect(practice).toHaveAttribute('data-active', 'true');
    await button(page, 'A — Select').tap();
    await scene('playing');
    await fits(page, lcd.locator('canvas'));
    const initial = await readWatch(page);
    const shallow = await sweep(page, finger, stick, .48, 0);
    await back.tap();
    await scene('pause');
    const half = await readWatch(page);
    const travelX = half.state.p.x - initial.state.p.x;
    const travelY = Math.abs(half.state.p.y - initial.state.p.y);
    // WebKit rounds pointer coordinates to whole CSS pixels on a subpixel-centered stick.
    assert.ok(travelX > 0 && travelY < Math.max(.5, travelX * .08), 'Shallow stick moves right');
    await button(page, 'Resume').tap();
    const full = await sweep(page, finger, stick, -.95, .65);
    assert.ok(full > .9 && shallow < .65 && full > shallow, 'Stick preserves radial magnitude');
    await back.tap();
    await scene('pause');
    const diagonal = await readWatch(page);
    assert.ok(diagonal.state.p.x < half.state.p.x && diagonal.state.p.y > half.state.p.y, 'Diagonal movement changes both axes');
    await button(page, 'Save & eject').tap();
    await expect(pad).toBeVisible();
    await expect(stick).toHaveCount(0);
    await expect(cart).toHaveAttribute('aria-current', 'true');
    await page.reload();
    await cart.tap();
    await button(page, 'Reset run').tap();
    await scene('reset');
    await expect(button(page, 'Keep run')).toHaveAttribute('data-active', 'true');
    await back.tap();
    await scene('title');
    assert.equal((await readWatch(page)).watchId, initial.watchId);
    await button(page, 'Continue watch').tap();
    await scene('playing');
    await page.keyboard.down('w');
    try { await frames(page, 12); } finally { await page.keyboard.up('w'); }
    await page.keyboard.press('Escape');
    await scene('pause');
    const resumed = await readWatch(page);
    assert.equal(resumed.seed, initial.seed);
    assert.ok(resumed.state.tick > diagonal.state.tick && resumed.state.p.y < diagonal.state.p.y,
      'Keyboard movement continues the same saved watch');

    const restart = button(page, 'Restart Practice');
    await restart.tap();
    await scene('reset');
    await page.keyboard.press('Escape');
    await scene('pause');
    assert.deepEqual(await readWatch(page), resumed);
    await restart.tap();
    await button(page, 'Start fresh').tap();
    await scene('playing');
    const fresh = await readWatch(page);
    assert.notEqual(fresh.watchId, resumed.watchId);
    assert.equal(fresh.state.tick, 0);
    assert.equal(fresh.state.level, 1);
    await back.tap();
    await button(page, 'Save & eject').tap();
    await expect(pad).toBeVisible();
    await cart.tap();
    await button(page, 'Reset run').tap();
    await button(page, 'Discard run').tap();
    await scene('title');
    await expect(button(page, 'Continue watch')).toHaveCount(0);
    await expect(button(page, 'Reset run')).toHaveCount(0);
    await button(page, 'Eject cartridge').tap();
    await expect(pad).toBeVisible();
    assert.equal(await readWatch(page), null, 'Power-off and eject must not revive a discarded watch');
    await button(page, 'Close handheld and return to DH Club').tap();
    await expect(page).toHaveURL(base + '/dashboard');
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine} ${viewport.width}×${viewport.height} · boot, shelf, analog movement, pause, eject, resume, keyboard, restart, discard, power`);
  } catch (error) {
    console.error(page.url(), errors, await page.locator('body').innerText().catch(() => ''));
    throw error;
  } finally { await context.close(); }
}

try {
  await server.listen();
  const base = server.resolvedUrls.local[0].replace(/\/$/, '');
  for (const engine of engines) {
    assert.ok(['chromium', 'webkit'].includes(engine));
    const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({
      executablePath: process.env.BELLWAKE_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args: ['--no-sandbox'],
    });
    try {
      for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
        await check(browser, engine, base, viewport);
      }
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
