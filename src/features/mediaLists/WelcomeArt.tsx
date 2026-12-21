// An original, title-free opening illustration. Keep the three objects separate
// so the sleeve, slate and ticket can settle independently on entry.
export function WelcomeArt() {
  return (
    <svg className="ml-illustration" aria-hidden="true" viewBox="0 0 510 344" fill="none">
      <defs>
        <linearGradient id="ml-sleeve" x2=".8" y2="1">
          <stop stopColor="#ab96ff"/><stop offset="1" stopColor="#5c45b5"/>
        </linearGradient>
        <linearGradient id="ml-disc" x2=".9" y2=".42">
          <stop stopColor="#11101b"/><stop offset=".26" stopColor="#444052"/>
          <stop offset=".46" stopColor="#171522"/><stop offset=".69" stopColor="#110f19"/>
          <stop offset=".88" stopColor="#444052"/><stop offset="1" stopColor="#14121c"/>
        </linearGradient>
        <linearGradient id="ml-slate" x2=".85" y2="1">
          <stop stopColor="#4a454f"/><stop offset="1" stopColor="#171621"/>
        </linearGradient>
        <linearGradient id="ml-ticket" x2=".96" y2=".5">
          <stop stopColor="#ffaf62"/><stop offset="1" stopColor="#ff6940"/>
        </linearGradient>
        <path id="ml-spark" d="M0-20Q2-2 18 0Q2 2 0 20Q-2 2-18 0Q-2-2 0-20" fill="currentColor"/>
        <path id="ml-star" d="M0-16 4-5 16-5 7 2 10 14 0 7-10 14-7 2-16-5-4-5Z" fill="currentColor"/>
        <pattern id="ml-stripe" width="44" height="28" patternUnits="userSpaceOnUse">
          <rect width="44" height="28" fill="#23212e"/>
          <path d="M-9 28 9 0H31L13 28ZM35 28 53 0H75L57 28Z" fill="#fff2de"/>
        </pattern>
      </defs>
      <g stroke="#ffc69c" strokeOpacity=".2">
        <ellipse rx="242" ry="94" transform="translate(248 186) rotate(-16)" strokeDasharray="4 6"/>
        <ellipse rx="210" ry="132" transform="translate(265 172) rotate(18)"/>
      </g>
      <g className="ml-album" transform="translate(239 68) rotate(11 100 100)">
        <circle cx="124" cy="96" r="99" fill="url(#ml-disc)" stroke="#686071" strokeWidth="2"/>
        {[46,51,55,64,68,72,81,85,91].map(r =>
          <circle key={r} cx="124" cy="96" r={r} stroke="#f1dfec" strokeOpacity=".14"/>)}
        <circle cx="124" cy="96" r="39" fill="#ff704a"/>
        <circle cx="124" cy="96" r="35" stroke="#ffc387"/>
        <circle cx="124" cy="96" r="7" fill="#221c29" stroke="#ffc387" strokeWidth="2"/>
        <path d="M96 115H151M106 122H141" stroke="#5c2d31" strokeWidth="3"/>
        <rect x="-65" y="1" width="183" height="202" rx="6" fill="url(#ml-sleeve)" stroke="#baa7ff" strokeWidth="2"/>
        <circle cx="52" cy="80" r="49" fill="#ffc880"/>
        <path d="M-33 94 9 51 58 105 90 72 118 95V200H-33Z" fill="#71499f"/>
        <path d="M5 180 74 93 95 113 118 100V200H5Z" fill="#372866"/>
        <path d="M-48 19H48M-48 27H1" stroke="#eee3ff" strokeWidth="3"/>
      </g>
      <g className="ml-clapper" transform="translate(65 113) rotate(-12 99 85)">
        <rect x="0" y="9" width="208" height="168" rx="9" fill="#17141d"/>
        <rect width="208" height="171" rx="9" fill="url(#ml-slate)" stroke="#777182" strokeWidth="2"/>
        <rect width="208" height="28" rx="4" fill="url(#ml-stripe)"/>
        <g transform="rotate(-13 4 0)">
          <rect width="208" height="28" y="-28" rx="4" fill="url(#ml-stripe)" transform="translate(208 0) scale(-1 1)"/>
          <path d="M2-27H205" stroke="#fff" strokeOpacity=".5" strokeWidth="2"/>
        </g>
        <path d="M1 35V-21H20L46 35Z" fill="#454151" stroke="#787380" strokeWidth="2"/>
        <g fill="#efdcc9"><circle cx="11" cy="-9" r="4"/><circle cx="12" cy="21" r="4"/><circle cx="29" cy="26" r="4"/></g>
        <g stroke="#ded3cf" strokeWidth="2" strokeOpacity=".73"><path d="M15 60H194M15 116H194M15 149H194M71 116V149M130 116V149"/></g>
        <path d="M23 103 31 86H45L37 103ZM43 103 55 78H69L57 103ZM63 103 79 69H93L77 103Z" fill="#ff8459"/>
        <path d="M108 82H183M104 95H155" stroke="#ded3cf" strokeWidth="5" strokeLinecap="round"/>
      </g>
      <g className="ml-ticket" transform="translate(230 202) rotate(9 100 50)">
        <path d="M0 9Q0 0 9 0H199Q208 0 208 9V36a14 14 0 0 0 0 28V91Q208 100 199 100H9Q0 100 0 91V64a14 14 0 0 0 0-28Z" fill="url(#ml-ticket)" stroke="#ffbd82" strokeWidth="2"/>
        <path d="M18 10H135V90H18V68Q33 50 18 32Z" stroke="#773128" strokeWidth="2"/>
        <path d="M148 3V97" stroke="#a33e2c" strokeDasharray="4 4" strokeWidth="2"/>
        <g color="#5c2524">
          <use href="#ml-star" transform="translate(50 50) scale(.62)"/>
          <use href="#ml-star" transform="translate(79 50)"/>
          <use href="#ml-star" transform="translate(108 50) scale(.62)"/>
        </g>
        <path d="M49 26H109M49 74H109M161 16H191M161 23H191M161 31H191M161 45H191M161 52H191M161 69H191M161 83H191" stroke="#773128" strokeWidth="2"/>
        <path d="M161 37H191M161 60H191M161 76H191" stroke="#773128" strokeWidth="5"/>
      </g>
      <g color="#ffd68c">
        <use href="#ml-spark" transform="translate(74 60) scale(1.25)"/>
        <use href="#ml-spark" transform="translate(101 41) scale(.53)"/>
        <use href="#ml-spark" transform="translate(453 242) scale(.86)"/>
        <use href="#ml-spark" transform="translate(433 59)"/>
      </g>
    </svg>
  );
}
