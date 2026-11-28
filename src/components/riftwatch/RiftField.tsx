import { useEffect, useRef, useState, type RefObject } from 'react';
import { stepRun, TICK_RATE, type RunState } from '../../../supabase/functions/_shared/arcade/riftwatch';
import { recordInput, type ReplayEvent } from '../../../supabase/functions/_shared/arcade/replay';
import type { ArcadeInputs } from '@/lib/riftwatch/controls';
import type { RiftPreferences } from '@/lib/riftwatch/preferences';
import { captureRiftwatchEvents, drawRiftwatch } from '@/lib/riftwatch/render';
import type { RiftwatchAudio } from '@/lib/riftwatch/audio';

export interface Flight {
  state: RunState;
  inputs: ReplayEvent[];
  recordable: boolean;
  mode: 'ranked' | 'practice';
  ticket?: { runId: string; expiresAt: string };
}
interface Props {
  flight: Flight;
  playing: boolean;
  best: number;
  settings: RiftPreferences;
  controls: ArcadeInputs;
  sound: RefObject<RiftwatchAudio>;
  onFinish: (flight: Flight) => void;
}

// Cells stay in left-to-right ward groups as damage removes their cover.
function readInstruments(state: RunState) {
  const strength = [0, 0, 0];
  const capacity = [0, 0, 0];
  for (const cell of state.wards) {
    const lane = Math.min(2, Math.floor(cell.x * 3 / 160));
    strength[lane] += cell.hp;
    capacity[lane] += 2;
  }
  return {
    hostiles: state.enemies.length,
    population: state.population,
    cover: strength.map((value, lane) => Math.round(value * 100 / (capacity[lane] || 1))),
  };
}
const wardLanes = ['Left', 'Center', 'Right'];

export function RiftField({ flight, playing, best, settings, controls, sound, onFinish }: Props) {
  const frameElement = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const finish = useRef(onFinish);
  const [instruments, setInstruments] = useState(() => readInstruments(flight.state));
  finish.current = onFinish;
  useEffect(() => {
    const screen = canvas.current;
    const host = frameElement.current;
    if (!screen || !host) return;
    // The game always draws at 160×144. One nearest-neighbor blit can fill an
    // intermediate-sized display without changing its field of view or softening the HUD.
    const source = document.createElement('canvas');
    source.width = 160;
    source.height = 144;
    const ctx = source.getContext('2d', { alpha: false });
    const display = screen.getContext('2d', { alpha: false });
    if (!ctx || !display) return;
    const options = { highScore: best, reducedMotion: settings.reducedMotion, highContrast: settings.highContrast };
    function draw() {
      drawRiftwatch(ctx, flight.state, options);
      display.imageSmoothingEnabled = false;
      display.drawImage(source, 0, 0, screen.width, screen.height);
    }
    function resize() {
      const box = host.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        // Resolve both grid tracks from the LCD itself. A canvas sized from its own
        // intrinsic backing texture can stretch after rotating or entering full screen in WebKit.
        const fieldWidth = Math.min(box.width, box.height * source.width / source.height);
        const fieldHeight = fieldWidth * source.height / source.width;
        host.style.setProperty('--rw-field-width', fieldWidth + 'px');
        host.style.setProperty('--rw-field-height', fieldHeight + 'px');
        // Cap the backing texture on Retina desktop displays and TVs.
        const scale = Math.min(window.devicePixelRatio || 1, 1920 / fieldWidth);
        const width = Math.max(1, Math.round(fieldWidth * scale));
        const height = Math.max(1, Math.round(fieldHeight * scale));
        if (screen.width !== width) screen.width = width;
        if (screen.height !== height) screen.height = height;
      }
      draw();
    }
    resize();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(host);
    window.addEventListener('resize', resize);
    const step = 1000 / TICK_RATE;
    let elapsed = 0;
    let previous: number | null = null;
    let handle = 0;
    function frame(time: number) {
      if (document.hidden) return;
      // Discard any stall beyond 120ms. The simulation never skips an authoritative tick.
      if (previous !== null) elapsed += Math.min(120, Math.max(0, time - previous));
      previous = time;
      let changed = false;
      while (elapsed + .000001 >= step && flight.state.phase !== 'over') {
        const mask = controls.read();
        if (flight.mode === 'ranked' && flight.recordable) flight.recordable = recordInput(flight.inputs, flight.state.tick, mask);
        stepRun(flight.state, mask);
        sound.current?.update(flight.state);
        captureRiftwatchEvents(flight.state);
        if (flight.state.events.some(event =>
          event.kind === 'wave-start' || event.kind === 'kill' || event.kind === 'ward' || event.kind === 'wave-clear'
        )) changed = true;
        elapsed -= step;
      }
      if (changed) setInstruments(readInstruments(flight.state));
      draw();
      if (flight.state.phase === 'over') finish.current(flight);
      else handle = requestAnimationFrame(frame);
    }
    if (playing) handle = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(handle);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [flight, playing, best, settings.highContrast, settings.reducedMotion, controls, sound]);
  return <div className="rw-playfield" ref={frameElement}>
    <div className="rw-instrument rw-formation">
      <div className="rw-instrument-face">
        <p className="rw-instrument-label">Hostiles</p>
        <p className="rw-hostile-count"><strong>{instruments.hostiles}</strong><span> / {instruments.population}</span></p>
        <meter aria-label="Remaining formation" min={0} max={instruments.population} value={instruments.hostiles} />
      </div>
    </div>
    <canvas aria-label="Riftwatch playfield" ref={canvas} width={160} height={144} />
    <div className="rw-instrument rw-wards">
      <div className="rw-instrument-face">
        <p className="rw-instrument-label">Ward cover</p>
        <div className="rw-ward-lanes">{wardLanes.map((lane, index) =>
          <label key={lane}><span>{lane}</span>
            <meter aria-label={lane + ' ward cover'} min={0} max={100} value={instruments.cover[index]} />
          </label>)}</div>
      </div>
    </div>
  </div>;
}
