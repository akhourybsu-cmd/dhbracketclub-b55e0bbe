// Run the real Pocket cartridge and Edge handler against a disposable PostgreSQL instance.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';
import { checkParkCourses } from './fixtures/chain-rattle-courses.mjs';
import { CLUB, PLAYER, createChainBrowserBackend } from './fixtures/chain-rattle-browser.mjs';

const engine = process.env.CHAIN_BROWSER ?? 'chromium';
const suite = process.env.CHAIN_QA_SUITE ?? 'all';
assert.ok(['arcade', 'courses', 'all'].includes(suite));
assert.ok(['chromium', 'webkit'].includes(engine));
const output = process.env.CHAIN_QA_OUTPUT ?? (await mkdtemp(join(tmpdir(), 'chain-rattle-')));
await mkdir(output, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'error',
});
let backend, browser, base;
const owner = { clubId: CLUB, userId: PLAYER };

async function openCartridge(width, height, touch, reduced = false) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    serviceWorkers: 'block',
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (err) => errors.push(err.message));
  await installHomeFixture(page, {
    pocket: { ...owner, chainRattle: true, installedSlugs: ['chain-rattle'] },
  });
  await page.route('**/src/hooks/useOnboardingStatus.ts*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "export const useOnboardingStatus=()=>({state:'approved',loading:false});",
    }),
  );
  await page.route('**/__qa/chain-collection', async (route) => {
    const args = route.request().postDataJSON();
    try {
      const data = await backend.collection(PLAYER, args);
      await route.fulfill({ json: { data, error: null } });
    } catch (error) {
      await route.fulfill({ status: 403, json: { data: null, error: { code: error.code, message: error.message } } });
    }
  });
  let pendingStart = null;
  await page.route('**/__qa/arcade-run', async (route) => {
    const body = route.request().postDataJSON();
    const { status, payload } = await backend.request(PLAYER, body);
    if (body.action === 'start' && pendingStart) await pendingStart;
    await route.fulfill({ status, json: payload }).catch((error) => {
      if (!page.isClosed() && !String(error).includes('Target page')) throw error;
    });
  });
  await page.goto(base + '/dh-pocket?game=chain-rattle');
  const root = page.locator('[data-chain-screen]');
  const screen = (name) => expect(root).toHaveAttribute('data-chain-screen', name);
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const activate = (locator) =>
    touch ? locator.tap({ force: true }) : locator.click({ force: true });
  const act = async (name) => {
    await expect(button(name)).toBeEnabled();
    await activate(button(name));
  };
  const read = (mode) =>
    page.evaluate(
      async ({ owner, mode }) => {
        const { readChainSave } = await import('/src/lib/arcade/chainRattleClient.ts');
        return readChainSave(owner, mode);
      },
      { owner, mode },
    );
  const shot = (label) =>
    page.screenshot({
      path: join(output, engine + '-' + width + 'x' + height + '-' + label + '.png'),
    });
  await screen('title');
  await page.clock.install();
  const cdp = touch && engine === 'chromium' ? await context.newCDPSession(page) : null;
  const tapMode = touch && !cdp;

  async function checkBounds() {
    const art = page.locator('.cr-course');
    await expect(art).toBeVisible();
    const result = await page.evaluate(() => {
      const inView = (rect) =>
        rect.width > 0 &&
        rect.height > 0 &&
        rect.left >= -1 &&
        rect.top >= -1 &&
        rect.bottom <= innerHeight + 1 &&
        rect.right <= innerWidth + 1;
      return {
        noPageScroll:
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          document.documentElement.scrollHeight <= innerHeight + 1,
        visible: [
          '.cr-course',
          '.cr-scoreboard',
          '.cr-field-footer',
          '.mm-a',
          '.mm-b',
          '.mm-dpad',
          '.mm-start-key',
        ].map((selector) => [
          selector,
          inView(document.querySelector(selector).getBoundingClientRect()),
        ]),
      };
    });
    assert.ok(result.noPageScroll, 'No horizontal or vertical shell overflow');
    for (const [selector, visible] of result.visible)
      assert.ok(visible, selector + ' fits the viewport');
  }
  async function settings() {
    await act('Settings');
    const sound = button(/^Sound/);
    if ((await sound.getAttribute('aria-pressed')) === 'true') await activate(sound);
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    if (tapMode) await act(/^Tap to throw/);
    if (reduced) {
      const reduce = button(/^Reduced motion/);
      if ((await reduce.getAttribute('aria-pressed')) !== 'true') await activate(reduce);
    }
    await act('Back');
  }
  async function aimAt(degrees) {
    const from = Number(await root.getAttribute('data-chain-aim'));
    const delta = ((degrees - from + 540) % 360) - 180;
    const left = delta < 0;
    for (let i = 0; i < Math.abs(delta); i++) {
      if (touch)
        await activate(page.locator('[data-mm-action="' + (left ? 'left' : 'right') + '"]'));
      else await page.keyboard.press(left ? 'ArrowLeft' : 'ArrowRight');
    }
    await expect(root).toHaveAttribute('data-chain-aim', String(degrees));
  }
  async function throwDisc(cmd, { cancel = false } = {}) {
    await screen('aiming');
    const [angle, power, bend] = cmd;
    await aimAt(angle);
    if (Number(await root.getAttribute('data-chain-bend')) !== bend) {
      if (touch) await activate(page.locator('[data-mm-action=cancel]'));
      else await page.keyboard.press('x');
    }
    await expect(root).toHaveAttribute('data-chain-bend', String(bend));
    // Freeze only the charge clock. The browser still receives ordinary input, RAF, and release events.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
    const a = page.locator('[data-mm-action=confirm]');
    if (cdp) {
      const box = await a.boundingBox();
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
      });
    } else if (tapMode) await activate(a);
    else await page.keyboard.down('z');
    await expect(page.getByRole('meter', { name: 'Throw power' })).toBeVisible();
    await page.clock.runFor(power * 10);
    if (cancel) {
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      else {
        await page.keyboard.press('x');
        if (!tapMode) await page.keyboard.up('z');
      }
    } else if (cdp)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else if (tapMode) await activate(a);
    else await page.keyboard.up('z');
    await page.clock.resume();
    await expect(root).toHaveAttribute('data-chain-screen', cancel ? 'aiming' : /flying|landing/);
  }
  function close() {
    assert.deepEqual(errors, []);
    return context.close();
  }
  return {
    page,
    root,
    screen,
    act,
    read,
    shot,
    close,
    settings,
    throwDisc,
    checkBounds,
    holdStart: () => {
      let release;
      pendingStart = new Promise((resolve) => {
        release = resolve;
      });
      return release;
    },
  };
}

async function fieldDisc(ui, disc, profile) {
  await expect(ui.root).toHaveAttribute('data-chain-disc', disc);
  await expect(ui.root).toHaveAttribute('data-chain-profile', profile);
  const canvas = ui.root.locator('.chain-course-canvas');
  await expect(canvas).toHaveAttribute('data-disc', disc);
  await expect(canvas).toHaveAttribute('data-flight-profile', profile);
}

async function equipFirstBasket(ui, label) {
  // Enter through the new award on the fairway, then use the normal bag controls.
  await ui.act(/^Open disc bag:.*Windfall.*earned/i);
  await ui.screen('bag');
  const stamps = ui.page.getByRole('button', { name: /^Inspect /i });
  await expect(stamps).toHaveCount(6);
  await ui.act(/^Inspect Quarry Line.*locked/i);
  await expect(ui.root).toContainText(/12 baskets/i);
  await expect(ui.page.getByRole('button', { name: /^Equip Quarry Line$/i })).toHaveCount(0);
  await ui.act(/^Inspect Windfall.*owned/i);
  await expect(ui.page.getByRole('button', { name: 'Equip Windfall', exact: true })).toBeEnabled();
  // Every stamp and the equip control must fit the LCD, even on short landscape.
  const clipped = await ui.page.evaluate(() => {
    const lcd = document.querySelector('.pocket-lcd').getBoundingClientRect();
    return [...document.querySelectorAll('.pocket-lcd button')].filter(button => {
      const rect = button.getBoundingClientRect();
      return rect.width < 1 || rect.height < 1 || rect.left < lcd.left - 1 || rect.right > lcd.right + 1 ||
        rect.top < lcd.top - 1 || rect.bottom > lcd.bottom + 1;
    }).map(button => button.getAttribute('aria-label') || button.textContent.trim());
  });
  assert.deepEqual(clipped, [], 'Disc library controls fit inside the handheld display');
  await ui.shot(label + '-disc-bag');
  await ui.act('Equip Windfall');
  await expect(ui.page.getByRole('button', { name: /^Inspect Windfall.*equipped/i })).toBeVisible();
  await ui.act('Back');
  await ui.screen('aiming');
  await fieldDisc(ui, 'park-issue', 'standard');
}

async function reopenEquippedPractice(ui) {
  await ui.page.reload();
  await ui.act('Practice');
  await ui.act('The Orchard');
  await ui.screen('aiming');
  await fieldDisc(ui, 'windfall', 'touch');
  const expected = { id: 'windfall', profile: 'touch' };
  assert.deepEqual((await ui.read('practice')).practiceDisc, expected);
  // This left-bending throw hits metal with Windfall and lands on grass with the starter.
  const command = [324, 81, -1];
  const physics = backend.physics;
  const run = physics.initialChainRun(physics.ORCHARD_SEED);
  const touch = physics.playChainShot(run, command, false, 'touch');
  const standard = physics.playChainShot(run, command, false, 'standard');
  assert.equal(touch.flight.outcome, 'metal');
  assert.equal(standard.flight.outcome, 'grass');
  await ui.throwDisc(command);
  await expect(ui.root).toHaveAttribute('data-chain-outcome', touch.flight.outcome);
  await ui.page.reload();
  await ui.act('Practice');
  await ui.act('Resume Practice');
  await ui.screen('aiming');
  const save = await ui.read('practice');
  assert.deepEqual(save.practiceDisc, expected);
  assert.deepEqual(save.shots, [command]);
  const basket = physics.getChainHole(save.seed, touch.state.holeIndex).basket;
  await expect(ui.root).toHaveAttribute('data-chain-aim', String(physics.aimAtBasket(touch.state.lie, basket)));
  await expect(ui.root).toHaveAttribute('data-chain-outcome', touch.flight.outcome);
  await fieldDisc(ui, 'windfall', 'touch');
}

async function practice(width, height, touch, commands, expected, label, reduced) {
  const ui = await openCartridge(width, height, touch, reduced);
  await ui.settings();
  await ui.act('Practice');
  await ui.act('The Orchard');
  await ui.screen('aiming');
  await ui.checkBounds();
  const ip = backend.physics;
  let run = ip.initialChainRun(ip.ORCHARD_SEED);
  await ui.shot(label + '-tee');
  if (touch) {
    await ui.throwDisc([325, 33, 1], { cancel: true });
    assert.deepEqual((await ui.read('practice')).shots, [], 'Cancelled charge spends no throw');
  }
  for (const [index, command] of commands.entries()) {
    const actual = ip.playChainShot(run, command);
    assert.equal(actual.flight.outcome, expected[index], 'Course fixture reflects the real flight');
    await ui.throwDisc(command);
    await expect(ui.root).toHaveAttribute('data-chain-outcome', actual.flight.outcome);
    assert.deepEqual((await ui.read('practice')).shots, commands.slice(0, index + 1));
    if (index === 0) await ui.shot(label + '-landing');
    await ui.screen('aiming');
    run = actual.state;
    await expect(ui.root).toHaveAttribute('data-chain-throws', String(run.throwsLeft));
    await expect(ui.root).toHaveAttribute('data-chain-baskets', String(run.baskets));
    await expect(ui.root).toHaveAttribute('data-chain-aces', String(run.aces));
  }
  await equipFirstBasket(ui, label);
  if (width === 360 || !touch) await reopenEquippedPractice(ui);
  if (touch) await ui.act('Game menu');
  else await ui.page.keyboard.press('Escape');
  await ui.act('Save & eject');
  await expect(ui.page.getByRole('button', { name: 'Play Chain Rattle' })).toBeVisible();
  await ui.close();
  console.log('PASS', label, width + 'x' + height, commands.map((c) => c.join('/')).join(' → '));
}

async function daily() {
  const ui = await openCartridge(390, 844, true, true);
  await ui.settings();
  await ui.act('Standings');
  await expect(ui.root).toContainText('No scores yet.');
  await ui.shot('empty-board');
  await ui.act('Back');
  await ui.act('Practice');
  await ui.act('The Orchard');
  await ui.throwDisc([325, 79, 1]);
  await expect(ui.root).toHaveAttribute('data-chain-outcome', 'basket');
  await ui.screen('aiming');
  await equipFirstBasket(ui, 'daily-loadout');
  await ui.page.reload();
  await ui.screen('title');
  const rival = await backend.rivalRound();
  const release = ui.holdStart();
  await ui.act('Daily Course');
  await expect(ui.root).toContainText('Opening the Daily');
  release();
  await ui.screen('aiming');
  await fieldDisc(ui, 'windfall', 'standard');
  const first = await ui.read('daily');
  assert.equal(first.practiceDisc, undefined);
  assert.equal(first.ticket.challengeId, rival.ticket.challengeId);
  assert.equal(first.seed, rival.ticket.seed);
  await ui.checkBounds();
  const lowShot = async () => {
    const angle = Number(await ui.root.getAttribute('data-chain-aim'));
    await ui.throwDisc([angle, 1, 1]);
  };
  await lowShot();
  await ui.page.reload();
  await ui.act('Resume Daily');
  await ui.screen('aiming');
  assert.equal((await ui.read('daily')).id, first.id);
  await fieldDisc(ui, 'windfall', 'standard');
  await expect(ui.root).toHaveAttribute('data-chain-throws', '4');
  for (let i = 0; i < 4; i++) {
    await ui.screen('aiming');
    await lowShot();
  }
  await ui.screen('result');
  const receipt = ui.page.getByRole('status', { name: 'Verified daily result' });
  await expect(receipt).toContainText('Club #2');
  const save = await ui.read('daily');
  assert.equal(save.receipt.shots, 5);
  assert.equal(save.receipt.baskets, 0);
  assert.equal(save.receipt.aces, 0);
  await expect(ui.page.getByRole('button', { name: /Open disc bag:.*Lamplighter.*earned/i })).toBeVisible();
  await ui.act(/Open disc bag:.*Lamplighter.*earned/i);
  await ui.act(/^Inspect Lamplighter.*owned/i);
  await expect(ui.page.getByRole('button', { name: 'Equip Lamplighter', exact: true })).toBeEnabled();
  // Lifetime Daily unlock comes from the same member's verified SQL receipt.
  const totals = await backend.collection(PLAYER, { p_club_id: CLUB });
  assert.equal(totals.dailyRuns, 1);
  await ui.act('Back');
  await ui.screen('result');
  await ui.shot('verified-result');
  await ui.act('Daily standings');
  await expect(ui.page.getByRole('row', { name: /#1 Bea 0 0/ })).toBeVisible();
  await expect(ui.page.getByRole('row', { name: /#2 Alex You 0 0/ })).toBeVisible();
  await ui.shot('two-member-board');
  await ui.act('Back');
  await ui.act('Watch the leader’s shot');
  await ui.screen('replay');
  await fieldDisc(ui, 'park-issue', 'standard');
  await expect(ui.root).toContainText('Bea');
  await expect(ui.root).toHaveAttribute('data-chain-outcome', /\w+/);
  const replay = backend.traffic.findLast(
    (item) => item.member === PLAYER && item.body.action === 'leaderShot',
  );
  assert.deepEqual(replay.payload.shot, rival.first);
  await ui.shot('leader-replay');
  await ui.act('Done');
  assert.deepEqual(
    (await ui.read('daily')).shots,
    save.shots,
    'Watching the replay spends no throws',
  );
  await ui.act('Practice this tee');
  await ui.screen('aiming');
  await fieldDisc(ui, 'windfall', 'touch');
  assert.equal((await ui.read('practice')).seed, save.seed);
  assert.equal((await ui.read('practice')).startHole, save.receipt.holeIndex);
  await ui.page.reload();
  await ui.act('Retry Daily');
  await ui.screen('aiming');
  await fieldDisc(ui, 'windfall', 'standard');
  const retry = await ui.read('daily');
  assert.notEqual(retry.id, first.id);
  assert.equal(retry.ticket.challengeId, first.ticket.challengeId);
  await expect(ui.root).toHaveAttribute('data-chain-throws', '5');
  await ui.close();
  console.log(
    'PASS daily admission, in-flight reload, verified two-member board, leader replay, practice tee, same-day retry',
  );
}

try {
  await server.listen();
  base = 'http://127.0.0.1:' + server.httpServer.address().port;
  backend = await createChainBrowserBackend(server);
  browser = await (engine === 'webkit' ? webkit : chromium).launch({
    ...(engine === 'chromium' && existsSync('/usr/bin/chromium')
      ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] }
      : {}),
  });
  if (suite !== 'courses') {
    await practice(360, 780, true, [[325, 79, 1]], ['basket'], 'orchard-ace', true);
    await practice(
      320,
      568,
      true,
      [
        [319, 77, 1],
        [321, 53, 1],
      ],
      ['tree', 'basket'],
      'orchard-tree',
      true,
    );
    await practice(
      844,
      390,
      true,
      [
        [306, 68, -1],
        [22, 41, 1],
      ],
      ['grass', 'basket'],
      'orchard-layup',
      false,
    );
    await practice(1440, 900, false, [[325, 79, 1]], ['basket'], 'desktop-keyboard', false);
    await daily();
  }
  if (suite !== 'arcade') await checkParkCourses({ openCartridge, fieldDisc, owner, backend });
  console.log('Screenshots', output);
} catch (error) {
  console.error('Chain Rattle browser check failed', error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await backend?.close();
  await server.close();
}
