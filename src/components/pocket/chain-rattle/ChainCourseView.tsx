import { useLayoutEffect, useRef } from 'react';
import {
  FIELD_HEIGHT,
  FIELD_WIDTH,
  type ChainFlight,
  type ChainHole,
  type ChainPoint,
} from '../../../../supabase/functions/_shared/arcade/chainRattle';
import {
  displayAltitude,
  paintAim,
  paintBasket,
  paintDisc,
  paintGround,
  paintImpact,
  paintObstacle,
  paintPlayer,
} from './coursePixels';

interface CourseViewProps {
  hole: ChainHole;
  lie: ChainPoint;
  aimDegrees?: number;
  bend?: -1 | 1;
  flight?: ChainFlight | null;
  frame?: number;
  reducedMotion?: boolean;
  showAim?: boolean;
  targetPulse?: boolean;
  flightPath?: boolean;
  lieMark?: boolean;
}

function areaName(p: ChainPoint) {
  const row = p.y < FIELD_HEIGHT / 3 ? 'upper' : p.y > (FIELD_HEIGHT * 2) / 3 ? 'lower' : 'middle';
  const column = p.x < FIELD_WIDTH / 3 ? 'left' : p.x > (FIELD_WIDTH * 2) / 3 ? 'right' : 'center';
  return `${row} ${column}`;
}

// Use an edge indicator while the simulation continues outside the visible field.
function inView(p: ChainPoint) {
  return {
    x: Math.max(3, Math.min(FIELD_WIDTH - 4, p.x)),
    y: Math.max(3, Math.min(FIELD_HEIGHT - 4, p.y)),
  };
}

export function ChainCourseView({
  hole,
  lie,
  aimDegrees = 0,
  bend = 1,
  flight,
  frame = 0,
  showAim = true,
  reducedMotion = false,
  targetPulse = false,
  flightPath = true,
  lieMark = true,
}: CourseViewProps) {
  const element = useRef<HTMLCanvasElement>(null);
  const ground = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  useLayoutEffect(() => {
    const ctx = element.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    // The same family and variant always have exactly the same immutable ground.
    // Wind, aim changes, charge and playback only redraw the small foreground.
    const key = `${hole.family}/${hole.variant}`;
    if (ground.current?.key !== key) {
      const layer = document.createElement('canvas');
      layer.width = FIELD_WIDTH;
      layer.height = FIELD_HEIGHT;
      const terrain = layer.getContext('2d', { alpha: false });
      if (!terrain) return;
      paintGround(terrain, hole);
      ground.current = { key, canvas: layer };
    }
    ctx.imageSmoothingEnabled = false;
    const index = Math.max(0, Math.min(Math.floor(frame), (flight?.frames.length ?? 1) - 1));
    const disc = flight?.frames[index];
    const caught = flight?.outcome === 'basket' && index === flight.frames.length - 1;
    const discGround = disc ? inView(disc) : lie;
    const elevation = disc ? Math.min(displayAltitude(disc.z), Math.max(0, discGround.y - 3)) : 0;
    const above = { x: discGround.x, y: discGround.y - elevation };
    const events = flight?.events.filter(
      (event) => event.tick <= index && event.tick >= index - 17,
    );
    const activeEvent = events?.[events.length - 1];
    function draw(shake: number) {
      if (!ctx || !ground.current) return;
      ctx.drawImage(ground.current.canvas, 0, 0);
      // The full hole stays framed. Fixed shadows and transparent near foliage allow
      // a player to see exactly where a disc strikes a trunk and comes to rest.
      for (const obstacle of hole.obstacles) paintObstacle(ctx, obstacle, above);
      paintBasket(ctx, hole.basket, shake);
      if (targetPulse || caught) paintImpact(ctx, hole.basket, 5, 'basket', reducedMotion);
      paintPlayer(ctx, lie, aimDegrees);
      if (showAim && !disc) paintAim(ctx, lie, aimDegrees, bend);
      if (flight && disc && flightPath && !reducedMotion) {
        for (const distance of [8, 5, 3]) {
          const past = flight.frames[index - distance];
          if (!past) continue;
          ctx.fillStyle = distance === 8 ? '#b1b585' : '#e3d4a0';
          ctx.fillRect(
            Math.round(past.x) - 1,
            Math.round(past.y - displayAltitude(past.z)),
            distance === 3 ? 3 : 2,
            1,
          );
        }
      }
      if (activeEvent) {
        const spot = inView(activeEvent);
        const contactHeight = flight?.frames[activeEvent.tick]?.z ?? 0;
        if (activeEvent.kind === 'tree' || activeEvent.kind === 'metal')
          spot.y -= displayAltitude(contactHeight);
        paintImpact(ctx, spot, index - activeEvent.tick, activeEvent.kind, reducedMotion);
      }
      if (caught) {
        // The simulator snaps to basket center on a catch. Nest the cream disc
        // in the basket illustration at that center, below the orange band.
        ctx.fillStyle = '#ffeab7';
        ctx.fillRect(Math.round(hole.basket.x) - 2, Math.round(hole.basket.y) - 6, 5, 1);
      } else {
        paintDisc(
          ctx,
          discGround,
          elevation,
          lieMark && (!flight || index === flight.frames.length - 1),
        );
      }
    }
    draw(0);
    if (caught && !reducedMotion) {
      const start = performance.now();
      let animation = 0;
      function rattle(now: number) {
        const elapsed = now - start;
        draw(elapsed < 205 ? (Math.floor(elapsed / 42) % 2 ? -1 : 1) : 0);
        if (elapsed < 205) animation = requestAnimationFrame(rattle);
      }
      animation = requestAnimationFrame(rattle);
      return () => cancelAnimationFrame(animation);
    }
  }, [
    hole,
    lie,
    aimDegrees,
    bend,
    flight,
    frame,
    reducedMotion,
    showAim,
    targetPulse,
    flightPath,
    lieMark,
  ]);

  return (
    <canvas
      ref={element}
      width={FIELD_WIDTH}
      height={FIELD_HEIGHT}
      className="chain-course-canvas"
      role="img"
      aria-label={`${hole.name} disc golf course. Tee ${areaName(hole.tee)}. Basket ${areaName(hole.basket)}. Your lie is ${areaName(lie)}.`}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        minWidth: 0,
        minHeight: 0,
        objectFit: 'contain',
        imageRendering: 'pixelated',
      }}
    />
  );
}
