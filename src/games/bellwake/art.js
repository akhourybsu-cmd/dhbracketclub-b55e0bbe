import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { createBellwakeActors } from './actors.js';
import { drawBellBearing, drawBellposts } from './bells.js';
import { createBellwakeCover } from './frontispiece.js';
import { drawBellGround, drawBellAttacks, drawBellWarnings } from './ordnance.js';
import { createParishMap, drawParishMotion } from './parish.js';
import { parishLight, drawWatchLight } from './watchLight.js';

// Measure the playable aperture in parish pixels. At either seawall the extra
// space behind the HUD is ocean, so the keeper's hat and feet remain visible.
export function bellwakeView(keeper, w, h, insets) {
  const margin = size => Math.min(Math.floor(h / 3), Math.max(0, Math.ceil(size)));
  const top = margin(insets?.top ?? 16), bottom = margin(insets?.bottom ?? 14);
  const p = { x: Math.round(keeper.x), y: Math.round(keeper.y) };
  const camera = E.camera({ p }, w, h - top - bottom);
  return { x: Math.floor(camera.x), y: Math.floor(camera.y) - top, w, h, top, bottom };
}

// The renderer reads one simulation frame. Only the engine owns time, position and hit detection.
export function createBellwakeArt() {
  const paintCover = createBellwakeCover();
  const visibleFoes = [];
  let actors;
  let parish;
  let idleHandle;

  function warmNext() {
    idleHandle = undefined;
    if (document.hidden) return;
    if (!parish) {
      parish = parishLight(createParishMap(E), E.SOLIDS);
      scheduleWarmup();
    } else {
      actors ??= createBellwakeActors();
    }
  }

  function scheduleWarmup() {
    if (idleHandle !== undefined || (actors && parish)) return;
    idleHandle = window.requestIdleCallback
      ? window.requestIdleCallback(warmNext)
      : window.setTimeout(warmNext, 160);
  }

  function cover(g) {
    paintCover(g);
    // Give the title its first paint, then prep the two atlas-sized resources on separate turns.
    scheduleWarmup();
  }

  function dispose() {
    if (idleHandle === undefined) return;
    if (window.requestIdleCallback) window.cancelIdleCallback(idleHandle);
    else window.clearTimeout(idleHandle);
    idleHandle = undefined;
  }

  function arena(g, s, reduced = false, lastGlassTick = 0, insets) {
    const {width: w, height: h} = g.canvas;
    const view = bellwakeView(s.p, w, h, insets);
    parish ??= parishLight(createParishMap(E), E.SOLIDS);
    actors ??= createBellwakeActors();
    g.imageSmoothingEnabled = false;
    g.save();
    g.translate(-view.x, -view.y);
    // drawImage clips out-of-map source pixels. Clear those strips on every
    // frame so they never retain a previous frame's scenery or markers.
    if (view.y < 0 || view.y + h > E.H) {
      g.fillStyle = '#102039';
      if (view.y < 0) g.fillRect(view.x, view.y, w, -view.y);
      if (view.y + h > E.H) g.fillRect(view.x, E.H, w, view.y + h - E.H);
    }
    drawWatchLight(g, parish, s, view, E, reduced);
    drawParishMotion(g, s, view, reduced);
    drawBellGround(g, s, view, reduced);
    drawBellposts(g, E.POSTS, s, view, reduced);

    // Foot position determines overlap; sorting a scratch list never changes replay iteration order.
    visibleFoes.length = 0;
    for (const foe of s.foes) {
      if (foe.hp > 0 &&
          foe.x >= view.x - 36 && foe.x <= view.x + w + 36 &&
          foe.y >= view.y - 36 && foe.y <= view.y + h + 36) visibleFoes.push(foe);
    }
    visibleFoes.sort((a, b) => a.y - b.y || a.id - b.id);
    for (const foe of visibleFoes) actors.drawFoe(g, foe, s.tick, reduced, s.p);
    drawBellAttacks(g, s, view, reduced);
    drawBellWarnings(g, s, view, reduced);
    actors.drawKeeper(g, s.p, s.tick, reduced, s.input[0] !== 0 || s.input[1] !== 0);
    g.restore();
    drawBellBearing(g, E.POSTS, s, view, lastGlassTick);
  }
  return { arena, cover, dispose };
}
