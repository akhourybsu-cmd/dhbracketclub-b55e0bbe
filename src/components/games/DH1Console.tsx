import { useId } from 'react';
import './dh1Console.css';

/** The disc mask meets the center of the open drive at 60% of the chassis height. */
export function DH1Console({ loading }: { loading: boolean }) {
  const id = useId().replace(/:/g, '');
  const paint = (name: string) => `url(#${id}-${name})`;
  return (
    <svg className="dh1-console" data-loading={loading} viewBox="0 0 600 150" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}-shadow`}>
          <stop stopColor="#040608" stopOpacity=".94" />
          <stop offset=".82" stopColor="#040608" stopOpacity=".65" />
          <stop offset="1" stopColor="#040608" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-base`} x2="0" y2="1">
          <stop stopColor="#14171a" />
          <stop offset=".45" stopColor="#33363a" />
          <stop offset=".52" stopColor="#555658" />
          <stop offset=".59" stopColor="#25282b" />
          <stop offset="1" stopColor="#101318" />
        </linearGradient>
        <linearGradient id={`${id}-lid`} x1=".14" y1="0" x2=".75" y2="1">
          <stop stopColor="#dbd8d2" />
          <stop offset=".3" stopColor="#fffaf0" />
          <stop offset=".75" stopColor="#e4dfd5" />
          <stop offset="1" stopColor="#c0bcb6" />
        </linearGradient>
        <linearGradient id={`${id}-shell`} x2="0" y2="1">
          <stop stopColor="#f7f0df" />
          <stop offset=".37" stopColor="#efe9da" />
          <stop offset=".445" stopColor="#fffdf4" />
          <stop offset=".54" stopColor="#ddd8cc" />
          <stop offset=".88" stopColor="#c2bcb2" />
          <stop offset=".95" stopColor="#a59e96" />
          <stop offset="1" stopColor="#676564" />
        </linearGradient>
        <linearGradient id={`${id}-cheeks`}>
          <stop stopColor="#4b4744" stopOpacity=".69" />
          <stop offset=".023" stopColor="#fffdf6" stopOpacity=".7" />
          <stop offset=".06" stopColor="#fffdf6" stopOpacity=".2" />
          <stop offset=".88" stopColor="#a89f90" stopOpacity=".06" />
          <stop offset=".95" stopColor="#6b635e" stopOpacity=".32" />
          <stop offset=".99" stopColor="#655f58" stopOpacity=".65" />
          <stop offset="1" stopColor="#c3c0ba" stopOpacity=".85" />
        </linearGradient>
        <linearGradient id={`${id}-inset`} x2="0" y2="1">
          <stop stopColor="#67625d" />
          <stop offset=".45" stopColor="#98928b" />
          <stop offset=".65" stopColor="#e4dfd4" />
          <stop offset="1" stopColor="#fffdf5" />
        </linearGradient>
        <linearGradient id={`${id}-power`} x1=".25" y1="0" x2=".6" y2="1">
          <stop stopColor="#ffc282" />
          <stop offset=".32" stopColor="#ff8741" />
          <stop offset="1" stopColor="#e74910" />
        </linearGradient>
        <radialGradient id={`${id}-light`}>
          <stop stopColor="#ffed8e" />
          <stop offset=".38" stopColor="#ff6a1a" stopOpacity=".75" />
          <stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
        </radialGradient>
        <path id={`${id}-case`} d="M64 6H536Q550 6 557 14L585 48Q592 56 592 66V102Q592 122 570 122H30Q8 122 8 102V66Q8 56 15 48L43 14Q50 6 64 6Z" />
        <g id={`${id}-vents`} transform="translate(61 20) skewX(-29)">
          {Array.from({ length: 12 }, (_, i) => (
            <g key={i} transform={`translate(${i * 8} 0)`}>
              <rect y="1.5" width="4.8" height="22" rx="2" fill="#fffdf7" />
              <rect width="4.8" height="22" rx="2" fill="#343439" />
              <path d="M3.8 2V20" stroke="#9a9289" />
            </g>
          ))}
        </g>
      </defs>

      <ellipse cx="300" cy="133" rx="300" ry="17" fill={paint('shadow')} />
      <path fill="#090a0c" d="M47 128H115L110 138H50ZM485 128H553L550 138H490Z" />
      <rect x="23" y="100" width="554" height="33" rx="11" fill={paint('base')} />
      <rect x="16" y="86" width="568" height="37" rx="13" fill="#0e1014" />
      <use href={`#${id}-case`} fill={paint('shell')} />
      <use href={`#${id}-case`} fill={paint('cheeks')} />
      <path d="M66 6H534Q548 6 554 14L580 47Q584 52 572 52H28Q16 52 20 47L46 14Q52 6 66 6Z" fill={paint('lid')} />
      <path d="M15 59Q21 56 34 56H566Q579 56 585 59" stroke="#fffdf3" strokeOpacity=".82" strokeWidth="2" fill="none" />
      <use href={`#${id}-vents`} />
      <use href={`#${id}-vents`} transform="translate(600 0) scale(-1 1)" />
      <ellipse cx="300" cy="30" rx="122" ry="18" fill={paint('inset')} />
      <ellipse cx="300" cy="30" rx="117" ry="16.5" fill={paint('lid')} />
      <ellipse cx="300" cy="30" rx="43" ry="6" fill="none" stroke="#9e9992" strokeWidth="1.25" />
      <path fill="#ed6329" d="M286 32L300 26L314 32Z" />

      {/* Recessed seam around both shoulders and below the power key. */}
      <path d="M9 108Q13 112 27 112H573Q587 112 591 108" fill="none" stroke="#6b6761" strokeWidth="1.6" />
      <path d="M11 111Q14 114 27 114H573Q586 114 589 111" fill="none" stroke="#faf5eb" strokeOpacity=".62" />
      <path d="M40 127H560" stroke="#74706a" opacity=".65" />
      <path d="M43 15Q49 7 64 6H536Q551 7 557 15" fill="none" stroke="#fffdf1" />
      <path d="M29 49H173M427 49H571" stroke="#8f8980" strokeOpacity=".7" strokeWidth="1.1" />

      {/* Custom cut type on the left cheek and a recessed optical drive. */}
      <g transform="translate(30 77) skewX(-9)" fill="#242427">
        <path fillRule="evenodd" d="M0 0H14L21 7V19L14 26H0ZM6 6V20H12L15 17V9L12 6Z" />
        <path d="M23 0H29V10H37V0H43V26H37V16H29V26H23Z" />
        <path fill="#df491a" d="M46 6L53 0H58V26H52V9L46 14Z" />
      </g>
      <rect x="94" y="79" width="412" height="23" rx="10" fill={paint('inset')} />
      <rect x="95" y="80" width="410" height="20" rx="9" fill={paint('base')} />
      <rect x="96" y="84" width="408" height="12" rx="6" fill="#040609" />
      <path d="M105 97H495" stroke="#767477" strokeWidth="1.2" />
      <g className="dh1-console__light">
        <path d="M105 97H495" stroke="#ff8a46" strokeWidth="2" />
        <ellipse className="dh1-console__read" cx="300" cy="96" rx="66" ry="7" fill={paint('light')} />
      </g>

      <circle cx="549" cy="90" r="20" fill={paint('inset')} />
      <circle cx="549" cy="90" r="18" fill="#382d26" />
      <circle cx="549" cy="90" r="16" fill="#a0390f" />
      <circle cx="549" cy="88" r="15" fill={paint('power')} />
      <path d="M549 80V87M544 83A7 7 0 1 0 554 83" fill="none" stroke="#492716" strokeLinecap="round" strokeWidth="2.5" />
      <circle cx="518" cy="90" r="5" fill={paint('inset')} />
      <circle cx="518" cy="90" r="4" fill="#241d1b" />
      <circle cx="518" cy="90" r="2.6" fill="#ff7b31" />
      <g className="dh1-console__light">
        <circle cx="518" cy="90" r="17" fill={paint('light')} />
        <circle cx="518" cy="90" r="3" fill="#fffee3" />
      </g>
    </svg>
  );
}
