import { useRef, useLayoutEffect, useState } from 'react';
import { MESOMON_ASSETS, fieldPlateUrl } from '@/lib/mesomon/assets';
import { getMap, getObjective } from '@/lib/mesomon/engine';
import { pulseAccuracy, sealPhase, SEAL_PASS, SEAL_PERIOD_MS, SEAL_TARGET } from '@/lib/mesomon/seal';
import { getChartRoute } from '@/lib/mesomon/wayfinding';
import type { MesomonSaveV1 } from '@/lib/mesomon/types';

// The needle points down the next walkable leg, including doors between
// rooms. The chart itself explains detours. No automatic inputs or fast travel.
export function ChartPrompt({ save, open }: { save: MesomonSaveV1; open(button: HTMLButtonElement): void }) {
  const route = getChartRoute(save);
  const bearing = route?.legs[0]?.direction ?? route?.facing;
  const label = getMap(save).name.split(' · ')[0];
  return (
    <div className="mm-course">
      <button type="button" className="mm-chart-key" aria-label="Open route map" onClick={event => open(event.currentTarget)} title="Open route map">
        <svg viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true">
          <path fill="#8b5b37" d="M9 1h6v1h4v2h2v3h2v10h-2v3h-3v2H6v-2H3v-3H1V7h2V4h3V2h3z" />
          <path fill="#f4ca78" d="M8 2h8v1h3v2h2v3h1v7h-2v3h-3v2H7v-2H4v-3H2V8h1V5h2V3h3z" />
          <path fill="#173638" d="M8 4h8v1h3v3h1v7h-2v2h-3v1H9v-1H6v-2H4V8h1V5h3z" />
          <path stroke="#90bbab" d="M5 11.5h2m10 0h2M11.5 5v2m0 9v2" />
          <g key={bearing} transform={`rotate(${bearing ? { up: 0, right: 90, down: 180, left: 270 }[bearing] : 45} 12 11.5)`}>
            <path fill="#fff2c6" d="M12 4l-4 8 4-1 4 1z" />
            <path fill="#df8353" d="M12 19l-4-7 4-1 4 1z" />
            <path fill="#ffe3a1" d="M11 10h2v3h-2z" />
          </g>
        </svg>
        Map
      </button>
      <div>
        <strong>{label}</strong>
        <p className="mm-objective" data-mm-objective>{getObjective(save)}</p>
      </div>
    </div>
  );
}

export function RiftDial({ seal, assisted, paused, clock, onPulse }: {
  seal: MesomonSaveV1['seal']; assisted: boolean; paused: boolean;
  clock: { origin: number; paintedAccuracy: number }; onPulse(): void;
}) {
  const dial = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLElement>(null);
  const elapsed = useRef(0);
  useLayoutEffect(() => {
    const face = dial.current, pulse = ring.current;
    if (!face || !pulse) return;
    if (assisted) {
      pulse.style.transform = 'scale(.94)';
      face.dataset.aligned = 'true';
      return;
    }
    if (paused) return;
    // Use the same origin as the A button. Only this ring needs to update.
    clock.origin = performance.now() - elapsed.current;
    let frame: number;
    const draw = () => {
      const progress = sealPhase(performance.now() - clock.origin);
      pulse.style.transform = `scale(${.94 + progress - SEAL_TARGET})`;
      clock.paintedAccuracy = pulseAccuracy(progress);
      face.dataset.aligned = String(clock.paintedAccuracy >= SEAL_PASS);
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      clock.paintedAccuracy = 0;
      cancelAnimationFrame(frame);
      elapsed.current = (performance.now() - clock.origin) % SEAL_PERIOD_MS;
    };
  }, [assisted, paused, clock]);

  return (
    <div className="mm-seal" aria-label="Rift seal">
      <p>Close the rift</p>
      <div ref={dial} className="mm-seal-circles" aria-hidden="true">
        <svg viewBox="0 0 120 120" fill="none">
          <circle cx="60" cy="60" r="54" stroke="#bc9858" strokeDasharray="1 6.0686" strokeWidth="5" />
          {[0, 90, 180, 270].map(angle => (
            <path key={angle} transform={`rotate(${angle} 60 60)`} d="M54 6l6-5 6 5-6 9Z" fill="#eab769" stroke="#ffebb1" />
          ))}
          <path d="M60 34l18 24-18 28-18-28Z" fill="#27707f" stroke="#e3c182" strokeWidth="2" />
          <path d="M60 36l-6 21 6 26 6-26Z" fill="#77e8da" />
          <path d="M60 36L44 58l10-1Z" fill="#d9ffec" />
        </svg>
        <i /><b ref={ring} />
      </div>
      <div className="mm-seal-pips" aria-label={`${seal.pulses} of 3 pulses aligned`}>
        {[0, 1, 2].map(i => <span key={i} data-lit={i < seal.pulses}>◆</span>)}
      </div>
      <button className="mm-primary" onClick={onPulse}>Seal pulse</button>
      <span>{assisted ? "Press three times. No timing needed." : "Press A when the rings meet."}</span>
    </div>
  );
}

export function ChapterClose({ revisit }: { revisit(): void }) {
  const [fallback, setFallback] = useState(false);
  return (
    <div className="mm-end">
      <div className="mm-bookplate" aria-hidden="true">
        <svg viewBox="0 0 112 24" shapeRendering="crispEdges">
          <path fill="#a78752" d="M0 11h42v1H0zm70 0h42v1H70zM33 9h10v1H33zm36 0h10v1H69z"/>
          <path fill="#eec573" d="M56 0l9 12-9 12-9-12zM38 12l3-3 3 3-3 3zm30 0 3-3 3 3-3 3z"/>
          <path fill="#152c33" d="M56 3l7 9-7 9-7-9z"/>
          <path fill="#78dfcb" d="M56 6l5 6-5 6-5-6z"/>
          <path fill="#eefcde" d="M56 6v6h-5z"/>
        </svg>
        Mesomon
      </div>
      <div className="mm-supper" data-fallback={fallback || undefined}>
        {fallback ? <img src={fieldPlateUrl('rillik')} alt="Rillik" /> :
          <img src={MESOMON_ASSETS.closing} alt="Rillik sleeps with its chin on Tavian’s boot, curled up in a coil of rope." onError={() => setFallback(true)} />}
      </div>
      <div className="mm-coda">
        <small>Port Marche ◆ Chapter I complete</small>
        <h2>The harbor has one voice.</h2>
        <p>At dawn, Tavian and Nia will ask the carters about Edda.</p>
        <button className="mm-primary" onClick={revisit}>Revisit the harbor</button>
      </div>
    </div>
  );
}
