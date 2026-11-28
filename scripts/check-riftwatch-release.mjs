// Real, signed-out guest route against the Vite production build. Server-side ranking
// has a separate integration suite which exercises the actual Edge handler and SQL.
import assert from 'node:assert/strict';
import { chromium, expect, webkit } from '@playwright/test';
import { preview } from 'vite';

const engine = process.argv[2] ?? 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
  const address = server.httpServer.address();
  const url = `http://127.0.0.1:${address.port}/riftwatch/practice`;
  browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.RIFTWATCH_CHROMIUM || undefined,
  });
  for (const [width, height] of [[320, 568], [390, 844], [480, 320], [568, 320], [844, 390], [1280, 800]]) {
    const context = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor: width < 500 ? 2 : 1, hasTouch: true,
      reducedMotion: width === 320 ? 'reduce' : 'no-preference', serviceWorkers: 'block',
    });
    const page = await context.newPage();
    const errors = [];
    const rankedRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (/\/arcade-run|\/rpc\/arcade_/.test(request.url())) rankedRequests.push(request.url());
    });
    try {
      await page.goto(url);
      const control = name => page.getByRole('button', { name, exact: true });
      const deck = page.locator('[data-rw-screen]');
      await expect(control('Practice')).toBeEnabled();
      await expect(control('Ranked Run')).toHaveCount(0);
      const fullscreen = control('Enter full screen');
      if (await fullscreen.isVisible()) {
        await fullscreen.tap();
        await expect(control('Exit full screen')).toBeVisible();
        await control('Exit full screen').tap();
        await expect(fullscreen).toBeVisible();
      }
      await control('Settings').tap();
      const contrast = page.getByRole('button', { name: /High contrast/ });
      await contrast.tap();
      await expect(contrast).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      await expect(deck).toHaveAttribute('data-rw-screen', 'title');
      // Start, fly, pause and resume with the connection genuinely switched off.
      await context.setOffline(true);
      await control('Practice').tap();
      await expect(deck).toHaveAttribute('data-rw-screen', 'playing');
      const canvas = page.getByLabel('Riftwatch playfield');
      const rect = await canvas.boundingBox();
      const lcd = await page.locator('.rw-playfield').boundingBox();
      const available = Math.min(lcd.width, lcd.height * 160 / 144);
      assert.ok(Math.abs(rect.width - available) < 2 && Math.abs(rect.width / rect.height - 160 / 144) < 0.01,
        `Field ${rect.width}×${rect.height}, LCD ${lcd.width}×${lcd.height}, available width ${available} at ${width}×${height}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 &&
        document.documentElement.scrollHeight <= innerHeight + 1));
      await page.keyboard.down('Space');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.up('Space');
      await control('Pause menu').tap();
      await expect(control('Resume')).toBeVisible();
      for (const [label, target] of [['How to play', 'help'], ['Settings', 'settings']]) {
        await control(label).tap();
        await expect(deck).toHaveAttribute('data-rw-screen', target);
        await control('Back').tap();
        await expect(deck).toHaveAttribute('data-rw-screen', 'paused');
        await expect(control(label)).toBeFocused();
      }
      await control('Resume').tap();
      await expect(deck).toHaveAttribute('data-rw-screen', 'playing');
      await context.setOffline(false);
      await page.keyboard.press('Escape');
      await control('Leave run').tap();
      await control('Return to DH').tap();
      await expect(page).toHaveURL(/\/(?:auth|dashboard)(?:[?#].*)?$/);
      await expect(canvas).toHaveCount(0);
      assert.deepEqual(errors, []);
      assert.deepEqual(rankedRequests, []);
      console.log(`PASS ${engine} ${width}×${height} — field ${Math.round(rect.width)}×${Math.round(rect.height)}, offline flight, pause panels and exit`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  server.httpServer.closeAllConnections();
  await new Promise(resolve => server.httpServer.close(resolve));
}
