import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { createBellwakeActors } from './actors.js';
import { drawBellBearing, drawBellposts } from './bells.js';
import { createBellwakeCover } from './frontispiece.js';
import { drawBellGround, drawBellAttacks, drawBellWarnings } from './ordnance.js';
import { createParishMap, drawParishMotion } from './parish.js';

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
      parish = createParishMap(E);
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

  function arena(g, s, reduced = false) {
    const {width: w, height: h} = g.canvas;
    // Snap the camera anchor just as the keeper is snapped. Otherwise the
    // keeper flickers between two screen pixels while the terrain scrolls.
    const camera = E.camera({ p: { x: Math.round(s.p.x), y: Math.round(s.p.y) } }, w, h);
    const view = {x: Math.floor(camera.x), y: Math.floor(camera.y), w, h};
    parish ??= createParishMap(E);
    actors ??= createBellwakeActors();
    g.imageSmoothingEnabled = false;
    g.drawImage(parish, view.x, view.y, w, h, 0, 0, w, h);
    g.save();
    g.translate(-view.x, -view.y);
    drawParishMotion(g, s, view, reduced);
    // The last minute slowly warms the stone. Actors and combat signals keep their full contrast.
    const daybreak = Math.min(1, Math.max(0, (s.tick / E.HZ - 540) / 60));
    if (daybreak) {
      g.fillStyle = '#f1c47e';
      g.globalAlpha = daybreak * .12;
      g.fillRect(view.x, view.y, w, h);
      g.globalAlpha = 1;
    }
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
    drawBellBearing(g, E.POSTS, s, view);
  }
  return { arena, cover, dispose };
}
