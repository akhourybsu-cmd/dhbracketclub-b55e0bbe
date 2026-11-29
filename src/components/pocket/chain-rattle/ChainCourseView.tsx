import { useLayoutEffect, useMemo, useRef } from 'react';
import { STARTER_DISC, type ChainDisc } from '@/lib/arcade/chainDiscs';
import {
  FIELD_HEIGHT,
  FIELD_WIDTH,
  type ChainFlight,
  type ChainFlightProfile,
  type ChainHole,
  type ChainPoint,
} from '../../../../supabase/functions/_shared/arcade/chainRattle';
import {
  displayAltitude,
  paintAim,
  paintBasket,
  paintDisc,
  paintDiscPlate,
  paintImpact,
  paintObstacle,
  paintPlayer,
} from './coursePixels';
import {
  clamp,
  courseCamera,
  drawVisibleGround,
  fieldSize,
  offscreenPin,
  pinReading,
  type GroundCache,
} from './courseCamera';
import { paintOverview, paintPinPointer } from './parkMapPixels';
import { aimGuide } from './aimGuide';

interface CourseViewProps {
  hole: ChainHole;
  lie: ChainPoint;
  aimDegrees?: number;
  disc?: ChainDisc;
  profile?: ChainFlightProfile;
  power?: number | null;
  bend?: -1 | 1;
  flight?: ChainFlight | null;
  frame?: number;
  reducedMotion?: boolean;
  showAim?: boolean;
  overview?: boolean;
  targetPulse?: boolean;
  flightPath?: boolean;
  lieMark?: boolean;
}

function areaName(p: ChainPoint, width: number, height: number) {
  const row = p.y < height / 3 ? 'upper' : p.y > (height * 2) / 3 ? 'lower' : 'middle';
  const column = p.x < width / 3 ? 'left' : p.x > (width * 2) / 3 ? 'right' : 'center';
  return `${row} ${column}`;
}

// The physical flight can end beyond the boundary. Its marker stays at the
// edge of the *current camera*, including on the far side of a long park.
function inView(p: ChainPoint, camera: ChainPoint) {
  return {
    x: clamp(p.x, camera.x + 3, camera.x + FIELD_WIDTH - 4),
    y: clamp(p.y, camera.y + 3, camera.y + FIELD_HEIGHT - 4),
  };
}

export function ChainCourseView({
  hole,
  lie,
  aimDegrees = 0,
  disc = STARTER_DISC,
  profile = 'standard',
  power = null,
  bend = 1,
  flight,
  frame = 0,
  showAim = true,
  overview = false,
  reducedMotion = false,
  targetPulse = false,
  flightPath = true,
  lieMark = true,
}: CourseViewProps) {
  const element = useRef<HTMLCanvasElement>(null);
  const ground = useRef<GroundCache | null>(null);
  const { width, height } = fieldSize(hole);
  const large = width > FIELD_WIDTH || height > FIELD_HEIGHT;
  const index = Math.max(0, Math.min(Math.floor(frame), (flight?.frames.length ?? 1) - 1));
  const pose = flight?.frames[index];
  const focus = pose ?? lie;
  const windX = hole.wind.x,
    windY = hole.wind.y,
    model = hole.flightModel;
  const drawingGuide = showAim && !flight && !overview;
  const guide = useMemo(
    () =>
      drawingGuide
        ? aimGuide(
            { x: lie.x, y: lie.y },
            aimDegrees,
            bend,
            profile,
            power,
            { x: windX, y: windY },
            model,
          )
        : null,
    [drawingGuide, lie.x, lie.y, aimDegrees, bend, profile, power, windX, windY, model],
  );
  const camera = useMemo(
    () => (overview ? { x: 0, y: 0 } : courseCamera(hole, lie, flight, index, reducedMotion)),
    [hole, lie, flight, index, overview, reducedMotion],
  );
  const showPin = !overview && large && offscreenPin(camera, hole.basket);
  const reading = pinReading(focus, hole.basket);
  const { name, family, variant, patches, obstacles, tee, basket } = hole;
  // Names/geometry are immutable for a given hole. Family and variant alone
  // can name several different fixed-course layouts. Wind is independent of art.
  const key = useMemo(
    () => JSON.stringify([name, family, variant, width, height, tee, basket, patches, obstacles]),
    [name, family, variant, width, height, tee, basket, patches, obstacles],
  );
  const landmarks = useMemo(() => {
    const surfaceNames = { water: 'water', rough: 'rough', hard: 'stone', grass: 'fairway' };
    const kinds = {
      apple: 'apple trees',
      pine: 'pines',
      tower: 'water tower',
      boulder: 'boulders',
    };
    return [
      ...new Set([
        ...patches.map((p) => surfaceNames[p.surface]),
        ...obstacles.map((o) => kinds[o.kind]),
      ]),
    ].join(', ');
  }, [patches, obstacles]);
  useLayoutEffect(() => {
    const ctx = element.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    if (ground.current?.key !== key) ground.current = { key, chunks: new Map() };
    ctx.imageSmoothingEnabled = false;
    if (overview) {
      paintOverview(ctx, hole, focus, ground.current);
      return;
    }
    const caught = flight?.outcome === 'basket' && index === flight.frames.length - 1;
    const discGround = pose ? inView(pose, camera) : lie;
    const elevation = pose
      ? Math.min(displayAltitude(pose.z), Math.max(0, discGround.y - camera.y - 3))
      : 0;
    const above = { x: discGround.x, y: discGround.y - elevation };
    const events = flight?.events.filter(
      (event) => event.tick <= index && event.tick >= index - 17,
    );
    const activeEvent = events?.[events.length - 1];
    function draw(shake: number) {
      if (!ctx || !ground.current) return;
      drawVisibleGround(ctx, hole, camera, ground.current);
      ctx.save();
      ctx.translate(-camera.x, -camera.y);
      for (const obstacle of hole.obstacles) {
        if (
          obstacle.x >= camera.x - 16 &&
          obstacle.x <= camera.x + FIELD_WIDTH + 16 &&
          obstacle.y >= camera.y - 5 &&
          obstacle.y <= camera.y + FIELD_HEIGHT + 30
        )
          paintObstacle(ctx, obstacle, above);
      }
      paintBasket(ctx, hole.basket, shake);
      if (targetPulse || caught) paintImpact(ctx, hole.basket, 5, 'basket', reducedMotion);
      paintPlayer(ctx, lie, aimDegrees);
      if (guide) paintAim(ctx, guide);
      if (flight && pose && flightPath && !reducedMotion) {
        for (const distance of [8, 5, 3]) {
          const past = flight.frames[index - distance];
          if (!past) continue;
          // A few dots behind the disc mark its real ground track. During a
          // climb, screen-space motion alone can make a late fade look reversed.
          ctx.fillStyle = '#536849';
          ctx.fillRect(Math.round(past.x), Math.round(past.y), 2, 1);
          ctx.fillStyle = distance === 8 ? disc.rim : disc.face;
          ctx.fillRect(
            Math.round(past.x) - 1,
            Math.round(past.y - displayAltitude(past.z)),
            distance === 3 ? 3 : 2,
            1,
          );
        }
      }
      if (activeEvent) {
        const spot = inView(activeEvent, camera);
        const contactHeight = flight?.frames[activeEvent.tick]?.z ?? 0;
        if (activeEvent.kind === 'tree' || activeEvent.kind === 'metal')
          spot.y -= displayAltitude(contactHeight);
        paintImpact(ctx, spot, index - activeEvent.tick, activeEvent.kind, reducedMotion);
      }
      if (caught) {
        // The simulator snaps to basket center on a catch. Nest the stamped disc
        // in the basket illustration at that center, below the orange band.
        paintDiscPlate(ctx, Math.round(hole.basket.x), Math.round(hole.basket.y) - 6, disc);
      } else {
        paintDisc(
          ctx,
          discGround,
          elevation,
          lieMark && (!flight || index === flight.frames.length - 1),
          disc,
        );
      }
      ctx.restore();
      if (showPin) paintPinPointer(ctx, hole, focus, camera);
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
    disc,
    flight,
    reducedMotion,
    guide,
    targetPulse,
    flightPath,
    lieMark,
    key,
    overview,
    focus,
    index,
    pose,
    camera,
    showPin,
  ]);

  return (
    <canvas
      ref={element}
      width={FIELD_WIDTH}
      height={FIELD_HEIGHT}
      className="chain-course-canvas"
      data-course-view={overview ? 'overview' : large ? 'follow' : 'fixed'}
      data-camera-x={camera.x}
      data-camera-y={camera.y}
      data-world-width={width}
      data-world-height={height}
      data-focus-x={focus.x}
      data-focus-y={focus.y}
      data-hole={name}
      data-pin-offscreen={showPin}
      data-guide-power={guide?.charge}
      data-guide-turn={guide?.midDirection}
      data-guide-finish={guide?.finishDirection}
      data-disc={disc.id}
      data-flight-profile={profile}
      role="img"
      aria-label={`${name} disc golf course${overview ? ', whole-hole map' : ''}. Tee ${areaName(tee, width, height)}. Basket ${areaName(basket, width, height)}. Your lie is ${areaName(lie, width, height)}. Pin ${reading.meters} meters ${reading.bearing}. ${landmarks ? `Landmarks include ${landmarks}. ` : ''}${disc.name}.${guide ? ` Bend ${bend === 1 ? 'right' : 'left'}. At ${guide.charge}% power, midflight tracks ${guide.midDirection} and the finish points ${guide.finishDirection} relative to release.` : ''}`}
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
