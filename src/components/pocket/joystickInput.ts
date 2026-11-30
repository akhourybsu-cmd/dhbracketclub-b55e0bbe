export interface PocketVector {
  x: number;
  y: number;
}

const DEAD_ZONE = 0.14;

export function joystickVector(dx: number, dy: number, radius: number): PocketVector {
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || !Number.isFinite(radius) || radius <= 0 || distance <= radius * DEAD_ZONE) {
    return { x: 0, y: 0 };
  }
  const strength = (Math.min(distance / radius, 1) - DEAD_ZONE) / (1 - DEAD_ZONE);
  return { x: strength * (dx / distance), y: strength * (dy / distance) };
}

/** Owns one captured pointer. The game samples the resulting vector on its simulation clock. */
export function bindPocketJoystick(
  base: HTMLElement,
  cap: HTMLElement,
  onMove: (vector: PocketVector) => void
) {
  const doc = base.ownerDocument;
  const win = doc.defaultView;
  let owner: number | null = null;
  let centerX = 0,
    centerY = 0,
    radius = 0;
  let previous: PocketVector = { x: 0, y: 0 };

  function publish(vector: PocketVector) {
    if (vector.x === previous.x && vector.y === previous.y) return;
    previous = vector;
    cap.style.transform = 'translate3d(' + vector.x * radius + 'px,' + vector.y * radius + 'px,0)';
    onMove(vector);
  }

  function neutral() {
    const pointer = owner;
    owner = null;
    publish({ x: 0, y: 0 });
    // A system gesture can end the pointer before the layout cleanup runs.
    if (pointer !== null && base.hasPointerCapture(pointer)) {
      try {
        base.releasePointerCapture(pointer);
      } catch {
        /* The browser already released it. */
      }
    }
  }

  function drag(event: PointerEvent) {
    if (event.pointerId !== owner) return;
    publish(joystickVector(event.clientX - centerX, event.clientY - centerY, radius));
  }

  function start(event: PointerEvent) {
    if (owner !== null || event.button !== 0) return;
    const box = base.getBoundingClientRect();
    const capBox = cap.getBoundingClientRect();
    radius = (Math.min(box.width, box.height) - Math.max(capBox.width, capBox.height)) / 2 - 3;
    if (radius <= 0) return;
    centerX = box.left + box.width / 2;
    centerY = box.top + box.height / 2;
    try {
      base.setPointerCapture(event.pointerId);
    } catch {
      return;
    }
    event.preventDefault();
    owner = event.pointerId;
    drag(event);
  }

  function end(event: PointerEvent) {
    if (event.pointerId === owner) neutral();
  }
  function visibility() {
    if (doc.hidden) neutral();
  }

  base.addEventListener('pointerdown', start);
  base.addEventListener('pointermove', drag);
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);
  base.addEventListener('lostpointercapture', end);
  doc.addEventListener('visibilitychange', visibility);
  doc.addEventListener('fullscreenchange', neutral);
  win?.addEventListener('blur', neutral);
  win?.addEventListener('resize', neutral);
  win?.addEventListener('pagehide', neutral);

  return () => {
    base.removeEventListener('pointerdown', start);
    base.removeEventListener('pointermove', drag);
    base.removeEventListener('pointerup', end);
    base.removeEventListener('pointercancel', end);
    base.removeEventListener('lostpointercapture', end);
    doc.removeEventListener('visibilitychange', visibility);
    doc.removeEventListener('fullscreenchange', neutral);
    win?.removeEventListener('blur', neutral);
    win?.removeEventListener('resize', neutral);
    win?.removeEventListener('pagehide', neutral);
    neutral();
  };
}
