// The actual game owns all stroke records. The driver reads these saves only to compare what
// the scorecard, launcher, input handlers, and reloaded handheld present to the player.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';

async function readRound(page, owner, courseId) {
  return page.evaluate(
    async ({ owner, courseId }) => {
      const { readParkRound } = await import('/src/lib/arcade/chainParkRound.ts');
      return readParkRound(owner, courseId);
    },
    { owner, courseId },
  );
}

async function monitorCamera(page, prior = null) {
  await page.evaluate((prior) => {
    const selector = '.chain-course-canvas[data-course-view="follow"]';
    const canvas = document.querySelector(selector);
    const first = canvas.getBoundingClientRect();
    if (!first.width || !first.height) throw new Error('Follow view has no measurable area');
    const initial = prior?.initial ?? {
      x: Number(canvas.dataset.cameraX),
      y: Number(canvas.dataset.cameraY),
      hole: canvas.dataset.hole,
      width: canvas.width,
      height: canvas.height,
    };
    const result = prior ?? { initial, moved: false, leftInitialView: false };
    window.parkBrowserCamera = result;
    const sample = () => {
      const field = document.querySelector(selector);
      if (!field || field.dataset.hole !== initial.hole) return;
      const x = Number(field.dataset.cameraX),
        y = Number(field.dataset.cameraY);
      const focusX = Number(field.dataset.focusX),
        focusY = Number(field.dataset.focusY);
      if (Math.hypot(x - initial.x, y - initial.y) > 2) result.moved = true;
      if (
        focusX < initial.x ||
        focusX >= initial.x + initial.width ||
        focusY < initial.y ||
        focusY >= initial.y + initial.height
      )
        result.leftInitialView = true;
    };
    new MutationObserver(sample).observe(document.querySelector('[data-chain-screen]'), {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-focus-x', 'data-focus-y', 'data-camera-x', 'data-camera-y'],
    });
    sample();
  }, prior);
}

async function checkGameBounds(page) {
  const bounds = await page.evaluate(() => {
    const selectors = ['.chain-course-canvas', '.mm-a', '.mm-b', '.mm-start-key'];
    const fits = (el) => {
      const box = el.getBoundingClientRect();
      return (
        box.width > 1 &&
        box.height > 1 &&
        box.left >= -1 &&
        box.top >= -1 &&
        box.right <= innerWidth + 1 &&
        box.bottom <= innerHeight + 1
      );
    };
    return {
      clips: selectors.filter(
        (s) => !document.querySelector(s) || !fits(document.querySelector(s)),
      ),
      overflow:
        document.documentElement.scrollWidth > innerWidth + 1 ||
        document.documentElement.scrollHeight > innerHeight + 1,
    };
  });
  assert.deepEqual(
    bounds,
    { clips: [], overflow: false },
    'The complete handheld and course are visible',
  );
}

async function playPark(
  { openCartridge, fieldDisc, owner, backend },
  definition,
  firstHoleProof,
  touch,
) {
  const { id, name, holes } = definition;
  const ui = await openCartridge(touch ? 360 : 1280, touch ? 780 : 800, touch, touch);
  const { page, screen, root } = ui;
  const activate = async (name) => {
    // The physical D-pad also exposes 'Hole map' and 'Scorecard' shortcuts.
    const area = name === 'Game menu' ? page : root.locator('.pocket-lcd');
    const button = area.getByRole('button', { name, exact: typeof name === 'string' });
    await expect(button).toBeEnabled();
    if (touch) await button.tap();
    else await button.click();
  };
  const canvas = page.locator('.chain-course-canvas');
  const read = () => readRound(page, owner, id);
  const rpcStart = backend.traffic.length;
  const initialTotals = await backend.collection(owner.userId, { p_club_id: owner.clubId });
  const choose = () => activate('Choose ' + name);
  await ui.settings();
  await activate('Courses');
  await screen('courses');
  await expect(page.getByRole('region', { name: 'Park clubhouse' })).toBeVisible();
  await choose();
  await ui.shot(id + '-clubhouse');
  await activate('View scorecard');
  await screen('scorecard');
  await expect(page.getByRole('button', { name: /^Hole 1,.*no score/ })).toBeVisible();
  if (holes === 18) {
    await activate('Back nine');
    await expect(page.getByRole('button', { name: /^Hole 18,.*no score/ })).toBeVisible();
    await activate('Front nine');
  }
  await activate('Back');
  await activate('Play ' + name);
  await screen('aiming');
  await expect(root).toHaveAttribute('data-chain-course', id);
  await expect(root).toHaveAttribute('data-chain-hole', '0');
  await fieldDisc(ui, 'park-issue', 'mold-v1:park-issue');
  await expect(canvas).toHaveAttribute('data-course-view', 'follow');
  await checkGameBounds(page);
  const world = [
    Number(await canvas.getAttribute('data-world-width')),
    Number(await canvas.getAttribute('data-world-height')),
  ];
  assert.ok(world[0] > 160 || world[1] > 128, 'The follow view covers one part of a larger hole');
  await ui.shot(id + '-tee');
  if (touch) await activate('Hole map');
  else await page.keyboard.press('ArrowUp');
  await screen('course-map');
  await expect(canvas).toHaveAttribute('data-course-view', 'overview');
  await expect(canvas).toHaveAttribute('data-world-width', String(world[0]));
  await expect(canvas).toHaveAttribute('data-world-height', String(world[1]));
  await expect(canvas).toHaveAttribute('data-camera-x', '0');
  await expect(canvas).toHaveAttribute('data-camera-y', '0');
  await checkGameBounds(page);
  await ui.shot(id + '-map');
  if (touch) {
    const portrait = page.viewportSize();
    await page.setViewportSize({ width: 780, height: 360 });
    await checkGameBounds(page);
    await ui.shot(id + '-landscape-map');
    await page.setViewportSize(portrait);
    await screen('course-map');
  }
  await activate('Back to play');
  await screen('aiming');
  await monitorCamera(page);
  const fresh = await read();
  assert.equal(fresh.totalStrokes, 0);
  assert.equal(fresh.courseId, id);
  assert.deepEqual(fresh.disc, { id: 'park-issue', profile: 'mold-v1:park-issue' });
  assert.ok(firstHoleProof.length > 1, 'The route checks both travel and finishing at the basket');
  for (const [index, command] of firstHoleProof.entries()) {
    await ui.throwDisc(command);
    await screen('aiming');
    if (index === 0) {
      const offTee = await read();
      assert.deepEqual(offTee.disc, fresh.disc);
      assert.equal(offTee.scores.length, 0);
      assert.ok(offTee.holeStrokes > 0);
      assert.notDeepEqual(offTee.lie, fresh.lie, 'The first drive changed the lie');
      await ui.shot(id + '-drive');
      const motion = await page.evaluate(() => window.parkBrowserCamera);
      await page.reload();
      await screen('title');
      await activate('Courses');
      await choose();
      await activate('Resume ' + name);
      await screen('aiming');
      const partial = await read();
      assert.deepEqual(
        partial,
        offTee,
        'Partial score, disc, lie and throw history survive a reload',
      );
      await monitorCamera(page, motion);
    }
  }
  const camera = await page.evaluate(() => window.parkBrowserCamera);
  assert.ok(camera.moved, 'The camera followed a real drive down the fairway');
  assert.ok(camera.leftInitialView, 'A throw crossed the opening viewport before the next hole');
  const completedHole = await read();
  assert.equal(completedHole.scores.length, 1);
  assert.equal(completedHole.scores[0].throws, firstHoleProof.length);
  assert.equal(completedHole.baskets, 1);
  await activate('Game menu');
  await activate('Scorecard');
  await screen('scorecard');
  const firstScoreLabel = new RegExp('^Hole 1,.*' + completedHole.scores[0].strokes + ' strokes');
  await expect(page.getByRole('button', { name: firstScoreLabel })).toBeVisible();
  await ui.shot(id + '-live-scorecard');
  await activate('Back');
  await activate('Save & clubhouse');
  await screen('courses');
  await page.reload();
  await screen('title');
  if (touch) {
    // A basket on the park earns Windfall. Trying another disc must not change the active course.
    await activate('Disc bag');
    await activate(/^Inspect Windfall.*owned/i);
    await activate('Equip Windfall');
    await expect(page.getByRole('button', { name: /^Inspect Windfall.*equipped/i })).toBeVisible();
    await page.reload();
    await screen('title');
  }
  await activate('Courses');
  await choose();
  await activate('Resume ' + name);
  await screen('aiming');
  await fieldDisc(ui, 'park-issue', 'mold-v1:park-issue');
  const resumed = await read();
  assert.equal(resumed.id, fresh.id);
  assert.equal(resumed.totalStrokes, completedHole.totalStrokes);
  assert.deepEqual(resumed.lie, completedHole.lie);
  assert.deepEqual(resumed.scores, completedHole.scores);
  await expect(root).toHaveAttribute('data-chain-hole', '1');
  for (let hole = 1; hole < holes; hole++) {
    await activate('Game menu');
    await activate('Pick up hole');
    await screen('pickup');
    await activate(/^Pick up for \d+$/);
    await screen(hole + 1 === holes ? 'course-result' : 'aiming');
    const round = await read();
    assert.equal(round.scores.length, hole + 1);
    assert.ok(round.scores[hole].strokes >= round.scores[hole].par);
  }
  const finished = await read();
  assert.ok(finished.terminal);
  assert.equal(finished.scores.length, holes);
  assert.equal(
    finished.totalStrokes,
    finished.scores.reduce((sum, row) => sum + row.strokes, 0),
  );
  if (holes === 18) await activate('Back nine');
  const finalScoreLabel = new RegExp(
    '^Hole ' + holes + ',.*' + finished.scores.at(-1).strokes + ' strokes',
  );
  await activate(finalScoreLabel);
  await expect(root).toContainText('Picked up');
  await ui.shot(id + '-finished');
  await activate('Clubhouse');
  await screen('courses');
  await choose();
  await activate('View scorecard');
  await expect(page.getByRole('region', { name: 'Park scorecard' })).toBeVisible();
  await activate('Back');
  if (touch) {
    await activate('Play ' + name);
    await screen('aiming');
    await fieldDisc(ui, 'windfall', 'mold-v1:windfall');
    assert.notEqual((await read()).id, finished.id);
  }
  const ranked = backend.traffic
    .slice(rpcStart)
    .filter(
      (item) =>
        item.member === owner.userId &&
        ['start', 'status', 'shots', 'submit'].includes(item.body.action),
    );
  assert.deepEqual(ranked, [], 'Stroke play did not request or write a ranked Daily ticket');
  assert.deepEqual(
    await backend.collection(owner.userId, { p_club_id: owner.clubId }),
    initialTotals,
  );
  await ui.close();
  console.log(
    'PASS',
    name,
    holes + ' holes',
    touch ? 'touch' : 'keyboard',
    'course map, moving camera, pinned save, scorecard, clubhouse',
  );
}

export async function checkParkCourses(env) {
  const routes = JSON.parse(
    await readFile(
      new URL('../../src/test/fixtures/chainParkRetunedProofs.json', import.meta.url),
      'utf8',
    ),
  );
  await playPark(
    env,
    { id: 'park-nine', name: 'Alderbrook Park', holes: 9 },
    routes['park-nine'][0],
    true,
  );
  await playPark(
    env,
    { id: 'ridge-eighteen', name: 'Kestrel Ridge', holes: 18 },
    routes['ridge-eighteen'][0],
    false,
  );
}
