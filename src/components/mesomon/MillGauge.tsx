import { MAX_LEVEL, millState } from '@/lib/mesomon/mill';
import type { MesomonSaveV1 } from '@/lib/mesomon/types';
import './millGauge.css';

// Brass tide staff mounted beside the wheel. The painted pin and numerical
// readout identify the landing even when the player cannot distinguish color.
export function MillGauge({ save }: { save: MesomonSaveV1 }) {
  const { level, target } = millState(save);
  const top = 12 + (MAX_LEVEL - level) * 10;
  const mark = 12 + (MAX_LEVEL - target) * 10;
  return (
    <div className="mm-mill" role="status" aria-live="polite" aria-atomic="true"
      data-motion={save.settings.reducedMotion ? "reduced" : "full"} data-level={level} data-target={target}>
      <svg viewBox="0 0 58 84" shapeRendering="crispEdges" aria-hidden>
        <path fill="#31212a" d="M3 0h52v3h3v78h-3v3H3v-3H0V3h3z"/>
        <path fill="#9c5b37" d="M3 3h52v78H3z"/>
        <path fill="#e4b464" d="M3 3h52v4H3zM3 7h3v70H3zM52 7h3v70h-3zM3 77h52v2H3z"/>
        <path fill="#fff0b4" d="M6 3h46v1H6zM4 8h1v66H4z"/>
        <path fill="#14293b" d="M8 8h42v67H8z"/>
        <g className="mm-reservoir" style={{transform: 'translateY(' + top + 'px)'}}>
          <rect x="10" width="38" height={74 - top} fill="#19779c" />
          <rect x="10" width="38" height="2" fill="#89f7f1" />
          <path fill="#51bdd7" d="M12 3h7v1h-7zM35 2h8v1h-8z"/>
          <path fill="#603731" d="M18 -4h22v5H18z"/>
          <path fill="#dda067" d="M18 -4h22v2H18zM20 -2h2v2h-2zM36 -2h2v2h-2z"/>
        </g>
        {Array.from({length: MAX_LEVEL + 1}, (_, i) => (
          <path key={i} d={'M8 ' + (12 + i * 10) + 'h5m32 0h5'} stroke="#ffedc0" strokeWidth={1} />
        ))}
        <g transform={'translate(0 ' + mark + ')'}>
          <path stroke="#ffe687" strokeWidth="1" strokeDasharray="3 2" d="M9 0h40"/>
          <path fill="#ffcb55" stroke="#472a2a" d="M6 -5h4l7 5-7 5H6zM52 -5h-4l-7 5 7 5h4z"/>
        </g>
      </svg>
      <span>Water <b>{level}</b></span>
      <span>Goal <b>{target}</b></span>
    </div>
  );
}
