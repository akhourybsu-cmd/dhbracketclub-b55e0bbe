// Original continuous-tube lettering. The halo and white core share the
// same geometry so the sign stays sharp at any device scale.
const script=[
  'M34 89 C4 51 100 33 170 43 C208 49 235 45 248 29',
  'M143 41 C112 69 98 166 49 177 C8 186 26 151 71 150',
  'M63 114 Q101 100 155 103',
  'M110 154 C163 128 239 25 211 39 C184 48 124 175 161 161 L190 139',
  'M239 113 C240 84 171 125 181 157 C190 182 241 112 248 100 C219 156 215 185 267 128',
  'M285 99 L255 159 C274 132 330 65 310 117 L290 159 C316 123 366 69 347 116 C319 174 336 169 375 131',
  'M392 99 C357 163 361 183 406 129 M403 72 l5 -8',
  'M422 99 L392 159 C413 130 466 72 450 113 C423 176 437 165 477 127',
  'M519 110 C518 84 457 126 464 154 C471 182 516 115 529 100 C505 158 472 228 438 217 C413 208 462 186 495 167 Q521 153 549 123',
  'M590 100 C560 93 516 164 548 160 C578 160 614 92 586 100 C561 112 593 153 638 102',
  'M104 199 C191 179 284 177 422 185 M532 178 Q578 175 616 178',
].join(' ');

export function Marquee() {
  return <h1 className="fp-sign" aria-label="The Flamingo Protocol">
    <svg aria-hidden="true" viewBox="0 0 662 294" fill="none">
      <defs>
        <path id="fp-lettering" d={script} strokeLinejoin="round" strokeLinecap="round"/>
        <path id="fp-spark" d="M0 -23 Q2 -3 16 0 Q2 1 0 23 Q-2 1 -16 0 Q-2 -3 0 -23" fill="#fff9ce"/>
      </defs>
      <g className="fp-script">
        <g transform="translate(1 22) rotate(-6 330 124)">
          <use href="#fp-lettering" stroke="#4c1034" strokeWidth="15" y="5"/>
          <use href="#fp-lettering" className="fp-glass" stroke="#ff136d" strokeWidth="13"/>
          <use href="#fp-lettering" stroke="#ff78aa" strokeWidth="9"/>
          <use href="#fp-lettering" stroke="#fff4ec" strokeWidth="4.8"/>
          <use href="#fp-spark" x="155" y="42"/>
          <use href="#fp-spark" x="586" y="100"/>
        </g>
        <text fill="#ffdd9e" fontSize="24" fontWeight="700" letterSpacing="11" transform="translate(26 45) rotate(-6)">THE</text>
      </g>
      <g className="fp-protocol" fill="#adfff8">
        <text x="331" y="277" textAnchor="middle" textLength="390" lengthAdjust="spacing" fontSize="45" fontWeight="700">PROTOCOL</text>
        <path d="M12 255h95l-3 6H9zm20 13h68l-2 4H30zM556 255h95l-3 6h-95zm-6 13h68l-2 4h-68z"/>
      </g>
    </svg>
  </h1>;
}
