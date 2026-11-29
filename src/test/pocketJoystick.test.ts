import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { bindPocketJoystick, joystickVector, type PocketVector } from '../components/pocket/joystickInput';

const zero = { x: 0, y: 0 };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' differs from ' + b);

function makeDeck() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { defaultView: win, hidden: false });
  let owned: number | null = null;
  const base = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    getBoundingClientRect: () => ({ left: 200, top: 50, width: 120, height: 120 }),
    setPointerCapture: (id: number) => {
      owned = id;
    },
    hasPointerCapture: (id: number) => owned === id,
    releasePointerCapture: (id: number) => {
      if (owned === id) owned = null;
    },
  });
  const cap = { style: { transform: '' }, getBoundingClientRect: () => ({ width: 54, height: 54 }) };
  const values: PocketVector[] = [];
  const bind = () =>
    bindPocketJoystick(base as unknown as HTMLElement, cap as unknown as HTMLElement, (v) => values.push(v));
  const motion = (event: string, id: number, x = 30, y = 0, button = 0) =>
    base.dispatchEvent(
      Object.assign(new Event(event, { cancelable: true }), {
        pointerId: id,
        button,
        clientX: 260 + x,
        clientY: 110 + y,
      })
    );
  return { win, doc, bind, values, motion, owns: () => owned };
}

describe('DH Pocket analog input', () => {
  it('maps the full radial dead zone and invalid geometry to neutral', () => {
    for (const [x, y] of [
      [0, 0],
      [14, 0],
      [0, -14],
      [9, 9],
    ])
      assert.deepEqual(joystickVector(x, y, 100), zero);
    assert.deepEqual(joystickVector(2, 2, 0), zero);
    assert.deepEqual(joystickVector(NaN, 3, 100), zero);
  });

  it('rescales gentle deflection and preserves intermediate headings', () => {
    near(joystickVector(57, 0, 100).x, 0.5);
    const v = joystickVector(32, 11, 100);
    near(v.y / v.x, 11 / 32);
    assert.ok(v.x > v.y && v.y > 0 && v.x < 1);
  });

  it('caps cardinal, diagonal, and outside-base drags at the same speed', () => {
    for (const [x, y] of [
      [100, 0],
      [-112, 0],
      [71, -71],
      [103, 140],
    ]) {
      const v = joystickVector(x, y, 100);
      near(Math.hypot(v.x, v.y), 1);
    }
  });

  it('uses the actual grip center and one pointer, even with a second thumb on the screen', () => {
    const g = makeDeck(),
      detach = g.bind();
    g.motion('pointerdown', 3, 0, 0);
    assert.deepEqual(g.values, []);
    g.motion('pointermove', 3, 30, 0);
    assert.deepEqual(g.values[g.values.length - 1], { x: 1, y: 0 });
    g.motion('pointerdown', 4, 0, 30);
    g.motion('pointerup', 4);
    g.motion('pointercancel', 4);
    assert.equal(g.owns(), 3);
    g.motion('pointermove', 3, 0, -70);
    assert.deepEqual(g.values[g.values.length - 1], { x: 0, y: -1 });
    g.motion('pointerup', 3);
    assert.deepEqual(g.values[g.values.length - 1], zero);
    assert.equal(g.owns(), null);
    detach();
  });

  it('cancels for lost capture, pointer cancellation, hidden page, blur, resize, and fullscreen', () => {
    for (const kind of [
      'pointercancel',
      'lostpointercapture',
      'visibilitychange',
      'blur',
      'resize',
      'fullscreenchange',
      'pagehide',
    ]) {
      const g = makeDeck(),
        detach = g.bind();
      g.motion('pointerdown', 1);
      if (kind === 'visibilitychange') {
        g.doc.hidden = true;
        g.doc.dispatchEvent(new Event(kind));
      } else if (kind === 'fullscreenchange') g.doc.dispatchEvent(new Event(kind));
      else if (kind === 'pointercancel' || kind === 'lostpointercapture') g.motion(kind, 1);
      else g.win.dispatchEvent(new Event(kind));
      assert.deepEqual(g.values, [{ x: 1, y: 0 }, zero], kind);
      g.motion('pointermove', 1);
      g.motion('pointerup', 1);
      assert.equal(g.values.length, 2);
      detach();
    }
  });

  it('requires a fresh touch after a screen change and stays neutral after ejection', () => {
    const g = makeDeck();
    const play = g.bind();
    g.motion('pointerdown', 7);
    play();
    assert.deepEqual(g.values[g.values.length - 1], zero);
    const menu = g.bind();
    const n = g.values.length;
    g.motion('pointermove', 7);
    g.motion('pointerup', 7);
    assert.equal(g.values.length, n);
    g.motion('pointerdown', 8, 0, 30);
    assert.deepEqual(g.values[g.values.length - 1], { x: 0, y: 1 });
    menu();
    g.motion('pointerdown', 9);
    assert.deepEqual(g.values[g.values.length - 1], zero);
    assert.equal(g.owns(), null);
  });

  it('ignores secondary mouse buttons and ignores duplicate release', () => {
    const g = makeDeck(),
      detach = g.bind();
    g.motion('pointerdown', 1, 30, 0, 2);
    assert.equal(g.owns(), null);
    g.motion('pointerdown', 2);
    g.motion('pointerup', 2);
    g.motion('lostpointercapture', 2);
    assert.equal(g.values.length, 2);
    detach();
  });
});
