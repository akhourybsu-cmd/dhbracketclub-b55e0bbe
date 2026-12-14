type Badge = 'classic' | 'lineup' | 'live' | 'cup' | 'turn';

/** Keep the shared gradients in the document. WebKit can lose paint
 * references when a symbol and its gradients live in an external file. */
export function DraftBadgeSheet() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" className="absolute pointer-events-none">
      <defs>
        <linearGradient id="da-badge-brass" x1="0" y1="0" x2=".55" y2="1">
          <stop stopColor="#fff8cb"/><stop offset=".27" stopColor="#ffe595"/><stop offset=".56" stopColor="#f4b64c"/>
          <stop offset=".78" stopColor="#dd8331"/><stop offset="1" stopColor="#ffc463"/>
        </linearGradient>
        <linearGradient id="da-badge-steel" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fcffff"/><stop offset=".48" stopColor="#abf3ff"/><stop offset="1" stopColor="#438abd"/>
        </linearGradient>
        <linearGradient id="da-badge-enamel" x1="0" y1="0" x2=".15" y2="1">
          <stop stopColor="#307979"/><stop offset="1" stopColor="#072433"/>
        </linearGradient>
        <linearGradient id="da-badge-red" x1="0" y1="0" x2=".5" y2="1">
          <stop stopColor="#ffb97e"/><stop offset="1" stopColor="#e84850"/>
        </linearGradient>
      </defs>
      <symbol id="da-badge-classic" viewBox="0 0 64 64">
        <g strokeWidth="2" strokeLinejoin="round">
          <rect x="9" y="12" width="31" height="44" rx="4" transform="rotate(-16 24 34)" fill="#173d53" stroke="#ad7350"/>
          <rect x="15" y="9" width="31" height="45" rx="4" fill="#285058" stroke="#efb058"/>
          <g transform="rotate(13 38 32)">
            <rect x="22" y="7" width="34" height="48" rx="4" fill="#673d29" stroke="#c68136"/>
            <rect x="22" y="5" width="34" height="48" rx="4" fill="url(#da-badge-brass)" stroke="#ffdc84"/>
            <rect x="26" y="9" width="26" height="40" rx="2" fill="url(#da-badge-enamel)" stroke="#805124"/>
            <path d="m39 15 4 9 8 4-8 4-4 10-4-10-8-4 8-4z" fill="url(#da-badge-brass)"/>
            <path d="m28 11 8 0-8 7zm22 36h-8l8-7z" fill="#ffeaa4"/>
          </g>
        </g>
      </symbol>
      <symbol id="da-badge-lineup" viewBox="0 0 64 64">
        <path d="M8 10 55 5l4 48-48 6z" fill="#193752" stroke="#5c9ec8" strokeWidth="3"/>
        <g transform="rotate(-6 32 32)" fill="url(#da-badge-steel)" stroke="#b5faff" strokeWidth="1.8">
          <rect x="13" y="12" width="17" height="17" rx="3"/><rect x="35" y="12" width="17" height="17" rx="3"/>
          <rect x="13" y="34" width="17" height="17" rx="3"/>
          <rect x="35" y="34" width="17" height="17" rx="3" fill="url(#da-badge-brass)" stroke="#ffdd88"/>
          <path d="M39 42h9m-4.5-4.5v9" stroke="#633e20" strokeWidth="3" strokeLinecap="round"/>
        </g>
      </symbol>
      <symbol id="da-badge-live" viewBox="0 0 64 64">
        <g fill="none" stroke="url(#da-badge-red)" strokeLinecap="round" strokeWidth="5">
          <path d="M14 10Q-6 30 14 50M50 10Q70 30 50 50M22 18Q10 30 22 42M42 18Q54 30 42 42"/>
        </g>
        <path d="m32 25 12 32H20z" fill="url(#da-badge-red)" stroke="#ffce95" strokeLinejoin="round" strokeWidth="2"/>
        <circle cx="32" cy="29" r="8" fill="#ff6d54" stroke="#ffdfaa" strokeWidth="3"/>
        <circle cx="30" cy="27" r="3" fill="#fff9de"/>
      </symbol>
      <symbol id="da-badge-turn" viewBox="0 0 64 64">
        <circle cx="32" cy="33" r="25" fill="url(#da-badge-enamel)" stroke="url(#da-badge-brass)" strokeWidth="3"/>
        <path d="m33 4-20 34h15L22 60 51 24H36L47 4z" transform="translate(0 2)" fill="#924619" stroke="#733b17" strokeLinejoin="round" strokeWidth="3"/>
        <path d="m33 3-20 34h15L22 59 51 23H36L47 3z" fill="url(#da-badge-brass)" stroke="#ffe7a4" strokeWidth="2" strokeLinejoin="round"/>
        <path d="m34 5-17 29h4L40 5z" fill="#fff8bf"/>
      </symbol>
      <symbol id="da-badge-cup" viewBox="0 0 64 64">
        <path d="M19 14H6q1 20 19 20m20-20h13q-1 20-19 20" fill="none" stroke="url(#da-badge-brass)" strokeWidth="5" strokeLinejoin="round"/>
        <path d="M27 31h10v12l7 6H20l7-6z" fill="url(#da-badge-brass)"/>
        <path d="M15 10H49Q48 39 32 39T15 10" fill="url(#da-badge-brass)" stroke="#cc7c30" strokeWidth="2"/>
        <path d="M18 11h6q0 20 7 25-12-4-13-25" fill="#fff0a3"/>
        <path d="M32 12l3 7 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1z" fill="#9a531f"/>
        <rect x="12" y="6" width="40" height="6" rx="3" fill="#ffdf83"/>
        <path d="M18 48h28l4 10H14z" fill="#174457" stroke="#d6883e" strokeWidth="2"/>
        <rect x="22" y="50" width="20" height="5" rx="1" fill="url(#da-badge-brass)"/>
        <path d="m51 1 1 5 5 2-5 1-1 6-2-6-5-1 5-2z" fill="#ffffdc"/>
      </symbol>
    </svg>
  );
}

export function DraftBadge({ badge }: { badge: Badge }) {
  return <svg aria-hidden="true" className="da-badge-art" width="32" height="32" viewBox="0 0 64 64">
    <use href={'#da-badge-' + badge} />
  </svg>;
}
