// Keep the sprite in the document so WebKit resolves shared paint servers in <use>.
document.body.insertAdjacentHTML('afterbegin', `
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
  <!-- Night Line | Bellwether County, one print per story.
       320 × 150 full bleed. Handset is a separate 64 × 64 menu stamp. -->
  <defs>
    <linearGradient id="nl-dusk" x2="0" y2="1">
      <stop stop-color="#293f50"/><stop offset=".37" stop-color="#986267"/>
      <stop offset=".75" stop-color="#e58250"/><stop offset="1" stop-color="#ffda88"/>
    </linearGradient>
    <linearGradient id="nl-dawn" x2="0" y2="1">
      <stop stop-color="#246477"/><stop offset=".52" stop-color="#93b9a0"/>
      <stop offset="1" stop-color="#ffe2a4"/>
    </linearGradient>
    <linearGradient id="nl-midnight" x2="0" y2="1">
      <stop stop-color="#102439"/><stop offset=".55" stop-color="#215064"/>
      <stop offset="1" stop-color="#7ab7a5"/>
    </linearGradient>
    <linearGradient id="nl-water" x2="0" y2="1">
      <stop stop-color="#59888a"/><stop offset="1" stop-color="#0a242e"/>
    </linearGradient>
    <linearGradient id="nl-honey" x2="0" y2="1">
      <stop stop-color="#fff3ae"/><stop offset=".5" stop-color="#ffa83b"/>
      <stop offset="1" stop-color="#b0402b"/>
    </linearGradient>
    <radialGradient id="nl-glow">
      <stop stop-color="#fff9c5"/><stop offset=".2" stop-color="#ffce63" stop-opacity=".76"/>
      <stop offset=".6" stop-color="#ffaa4c" stop-opacity=".24"/><stop offset="1" stop-color="#e27026" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="nl-shade" r=".73">
      <stop offset=".55" stop-color="#091421" stop-opacity="0"/><stop offset="1" stop-color="#091421" stop-opacity=".6"/>
    </radialGradient>
    <pattern id="nl-grain" width="45" height="37" patternUnits="userSpaceOnUse">
      <path stroke="#ffe3a7" opacity=".29" d="M0 7h1m7 12h.6M9 5h.6M14 15h1m8 13h.7m12 6h1.8M25 2h.8M0 32h1M4 29h1m13 5h.7m4-14h1M37 3h.9M31 9h2m6 12h.7M11 31h.6m5-7h.8M41 11h.8M29 18h.6M31 24h.6M6 24h1"/>
      <path stroke="#051e21" opacity=".34" d="M8 13h.8M2 24h1M13 20h1M12 27h.7m4 5h1m2-29h1M42 35h1M42 17h.8M24 23h1M5 3h.8M34 21h1M4 15h2M15 9h.8M21 7h1M28 35h1M28 9h.6M34 28h.8M41 2h1M27 31h.8M1 11h1M25 13h1M35 15h.9M4 35h1"/>
    </pattern>
    <g id="nl-print">
      <path fill="url(#nl-shade)" d="M0 0h320v150H0z"/>
      <path fill="url(#nl-grain)" d="M0 0h320v150H0z"/>
      <path fill="none" stroke="#ffefb8" opacity=".33" d="M5 5.5h310v139H5z"/>
    </g>
    <path id="nl-nightsky" stroke="#ffefb1" stroke-linecap="round" d="M5 8h.2M23 18h.3M61 11h.2M44 30h.6M76 26h.1M94 34h.3M121 8h.2M131 28h.5M161 23h.2M170 6h.2M203 32h.3M226 12h.1M241 21h.4M265 11h.3M311 27h.2M283 41h.3M210 44h.4M113 45h.3M29 47h.3M57 42h.1"/>
    <g id="nl-sun">
      <circle r="49" fill="url(#nl-glow)"/><circle r="19" fill="#fff0ad"/>
      <path d="M-27 8h42l-22 1zM-17 13h46l-21-1z" fill="#ffb361"/>
    </g>
    <path id="nl-clouds" opacity=".62" d="M0 19q9-7 21-2 11-1 18 6l21 4H0zm10 12h53l12 2H39zm84 21h24q11-5 19-3 7-5 23-1l23 3 24 2H94zm139-31 26-5q9-8 16-5 23-10 32 1l13-2v11zm-14 4 81-1-31 3zm70 14 23-3 8-2v5zM0 57l66 2-66 2z"/>
    <path id="nl-ridge" d="M0 53 20 55 29 60 40 58 72 68 90 66 111 72 118 71 140 75 167 72 189 65 208 63 220 59 228 60 261 47 280 51 296 50 320 43V110H0Z"/>
    <path id="nl-pines" d="M0 23 2 17 3 20 5 11 7 17 8 15 10 21 13 7 16 17 18 13 21 24 24 19 26 23 29 10 32 17 34 12 37 24 40 14 42 21 46 5 49 17 51 12 53 19 56 9 60 21 62 12 65 20 66 16 68 22 71 6 74 15 76 9 80 23 80 35H0Z"/>
    <g id="nl-grove">
      <use href="#nl-pines"/><use href="#nl-pines" x="80"/><use href="#nl-pines" x="160"/><use href="#nl-pines" x="240"/>
    </g>
    <path id="nl-fir" d="M0 0 4 18 2 16 8 28 4 25 12 40 6 36 15 55 9 50 19 67 11 64 22 82 2 77 2 94H-2L-2 75-21 83-13 66-19 70-8 48-14 54-5 33-10 39-3 21-6 25Z"/>
    <path id="nl-birds" fill="none" stroke="#182927" stroke-width="1.35" stroke-linecap="round" d="M0 1q4-2 7 2 1-5 6-6M22 10q3 0 5 2 2-4 5-4M26-1q4-1 6 1 2-3 5-3"/>
    <g id="nl-post">
      <path fill="#141c21" d="m-2 3 3-3 3 88h-8zM-11 7h22v2h-22zM-8 14H9v2H-8z"/>
      <path stroke="#18242a" stroke-width="2" d="M-9 8V4M8 8V4M-6 14v-3M6 14v-3"/>
      <path fill="none" stroke="#eca361" d="M1 8h9M-7 15h6M1 17l1 32"/>
    </g>
    <path id="nl-ripples" d="M0 2h50L39 4H2zm23 7 58 1-45 1zm30-4 50-1-24 2zm42 8 53-1-28 3zM0 19h35l-35 3zm44-1h17l-9 1zm35 4h57l-21 2zm62-20h63l-33 2zm24 6h71l-37 2zm-24 8 32-1-13 3zm67 4 92-2-38 3zm23-9 89-1-41 3zm44-8 45-1v3zm5 23h40v2zM0 32h75l-24 2zm100 1h63l-19 3zm72-6h27l-9 2zm64 5h60l-41 3z"/>
  </defs>

  <symbol id="nl-drip" viewBox="0 0 320 150">
    <!-- Out behind the office the street lights have gone dark. -->
    <path fill="#203133" d="M0 0h320v150H0z"/>
    <path fill="url(#nl-midnight)" d="M0 0h234v85H0z"/>
    <use href="#nl-nightsky"/>
    <circle cx="54" cy="27" r="14" fill="#ffefc9"/>
    <use href="#nl-clouds" fill="#5e8b8d" transform="translate(0 9) scale(.7)"/>
    <use href="#nl-ridge" fill="#304a53" transform="translate(0 -5) scale(.7 .95)"/>
    <use href="#nl-grove" fill="#122d36" transform="translate(0 50) scale(.7 .9)"/>
    <use href="#nl-post" transform="translate(23 22) scale(.65)"/>
    <path d="M0 21Q45 36 121 12M29 26q39 20 126-11" fill="none" stroke="#142031"/>
    <path fill="#121d23" d="M0 0h13v85H0zM84 0h9v85h-9zM216 0h16v85h-16zM0 40h222v4H0zM0 77h232v13H0z"/>
    <path fill="#675444" d="M235 0h4v84h-4zm14 0h2v82h-2zm15 0h3v76h-3zm14 0h2v88h-2zm14 0h4v85h-4zm14 0h3v86h-3z"/>
    <path fill="#503831" d="M0 94 320 69v81H0z"/>
    <path fill="#956142" d="m0 104 320-31v39L0 139z"/>
    <path fill="#d98a4d" d="m130 106 190-30v12zm80 2 110-13v4zM3 136l171-26L0 140z"/>
    <path d="M22 127 75 105l31 7 5 11-67 20z" fill="#f2d297"/>
    <path stroke="#ab7651" d="m42 126 41-15m-37 18 34-13m-26 14 32-12"/>
    <circle cx="272" cy="31" r="102" fill="url(#nl-glow)"/>
    <path fill="#37262a" d="M270 43h7v31l18 6v5l-42 3v-6l17-9z"/>
    <path fill="#e9a34b" d="M275 44h2v30l15 7-18-2zm-20 38 31 1-33 2z"/>
    <path d="M253 2h43l17 44q-34 12-77 2z" fill="url(#nl-honey)"/>
    <path d="m236 46 17-44h8l-10 46zm56-44h4l17 44-9 3z" fill="#c66d2b"/>
    <ellipse cx="275" cy="47" rx="38" ry="4" fill="#ffefa1"/>
    <path d="M299 48v16" stroke="#ffe2a6"/><circle cx="299" cy="64" r="2.5" fill="#492e28"/>
    <path fill="#151d1e" d="M64 122l86-19 97-8 15 10-40 16-67 14z"/>
    <path d="M98 65C44 63 76 98 55 102C13 109 4 134 50 136Q88 135 103 114" fill="none" stroke="#101a20" stroke-width="8"/>
    <path d="M98 63C44 61 76 96 55 100C13 107 4 132 50 134Q88 133 103 112" fill="none" stroke="#b86d41" stroke-width="3" stroke-dasharray="1 3"/>
    <!-- Enamel rotary phone. -->
    <path fill="#151c21" d="M108 45h92l27 48 4 18-68 18-77-8-2-12z"/>
    <path fill="#712829" d="m106 53 95-4 25 40 2 18-66 16-74-8-1-12z"/>
    <path fill="#da5534" d="M108 53h88l24 31 6 14-73 13-66-7z"/>
    <path fill="#f2964e" d="M153 111l65-16-21-36 4-6 24 34 3 13-73 14-68-8 2-3z"/>
    <path fill="#a72d26" d="m115 56 64-7 24 13 12 27-42-18-43 15-10 12-31 2z"/>
    <g transform="translate(155 87) skewX(10) scale(1 .65)">
      <circle r="36" fill="#481f20"/><circle r="33" fill="#e4a65f"/>
      <circle r="30" fill="#17262b" stroke="#ffda8c" stroke-width="1.8"/>
      <circle r="23" fill="none" stroke="#f8d58c" stroke-width="8" stroke-dasharray="8.5 4.6" stroke-dashoffset="4"/>
      <circle r="14" fill="#b57243"/><circle r="11" fill="#fae4a8"/>
      <path d="M-6 0H6m-10 3h8" stroke="#805038" stroke-width="2"/>
      <path d="m22 18 15-1-9 10z" fill="#dc8439"/>
    </g>
    <path d="M70 63Q65 35 92 30Q142 16 198 29q31 5 33 29l-5 10-34 2-5-11c-3-18-72-15-73 1l-2 11-32 4z" fill="#141d21" stroke="#151b20" stroke-width="3"/>
    <path d="M73 58Q70 38 91 32q57-15 110-1 19 3 23 15-39-16-74-13-53-1-77 25Z" fill="#475c58"/>
    <path d="M97 31q46-13 102 0-65-6-102 0" fill="#93a98a"/>
    <path d="M177 27q45-2 53 30l-6-2q-5-20-47-28M73 62l36-5 1 4-36 6zm115-5 41-3v5l-39 1z" fill="#ef9f53"/>
    <path d="m193 57 27-2-3-10-13-3zM78 59l21-3 9-13-15 4z" fill="#43514b"/>
    <g fill="#211e1d" transform="rotate(-17 267 120)">
      <circle cx="253" cy="123" r="8" fill="none" stroke="#d8b575" stroke-width="3"/>
      <path d="M235 126v-3h16v4h-5v3h-3v-3z" fill="#e5a353"/>
      <path d="m258 124 18-14 19 8-11 12z" stroke="#efc461" stroke-width="2"/>
      <path d="m268 122 9-7 9 4-9 6z" fill="#268877"/>
    </g>
    <use href="#nl-print"/>
  </symbol>
  <!-- Last boat on the Bellwether. -->
  <symbol id="nl-lunchpail" viewBox="0 0 320 150">
    <path fill="url(#nl-dusk)" d="M0 0h320v103H0z"/>
    <use href="#nl-clouds" fill="#eba16e"/>
    <use href="#nl-sun" transform="translate(208 59) scale(1.34)"/>
    <use href="#nl-ridge" fill="#78545a" transform="translate(0 -10)"/>
    <use href="#nl-grove" fill="#48404b" transform="translate(0 58)"/>
    <use href="#nl-birds" transform="translate(232 29) scale(.67)"/>
    <path fill="#192f38" d="M0 38 52 57l34 2 18 12 27 2 27 10H0zm320 7-20 8-26 13-19 3-14 9-24 5h103Z"/>
    <path fill="url(#nl-water)" d="M0 81h320v69H0z"/>
    <path fill="#e9a46b" d="M0 82h320v2H0zm176 3h59l-9 3h-51zm3 6 59-1-5 3h-48zm14 5h31l6 2h-50zm-10 7h62l-9 3h-58zm4 7 44 1-12 3h-34zm0 7h55l-15 4-45-1zm-7 8h72l-20 4h-62zm0 7h51l-12 3h-42z"/>
    <use href="#nl-ripples" fill="#ffd699" opacity=".55" y="86"/>
    <use href="#nl-ripples" fill="#d27755" opacity=".5" transform="translate(320 114) scale(-1 1)"/>
    <g transform="translate(85 38)" stroke-linejoin="round">
      <path fill="#111f27" d="M0 48h105l-10 14H11L1 52zm13-11h82v11H13z"/>
      <path fill="#9a4d35" d="M3 51h99l-2 4H6zm9-16h83v5H12z"/>
      <path fill="#edb868" d="M10 34h86v2H10zm-10 13h105v2H0zM21 21h63v13H21z"/>
      <path fill="#2c3638" d="M18 18h68l3 4H17zm6 5h12v8H24zm15 0h10v8H39zm13 0h12v8H52zm16 0h12v8H68zM48 5h2v14h-2zm-7 4h17v2H41zM70 8h7v10h-7z"/>
      <path stroke="#fff7ad" stroke-width="3" d="M26 25h8m7 0h6m7 0h8m8 0h8M20 43h5m5 0h5m5 0h5m5 0h5m5 0h5m5 0h5m5 0h5"/>
      <path fill="#1d262d" d="M25 54h8v2h-8zm14 0h8v2h-8zm14 0h8v2h-8zm14 0h8v2h-8z"/>
      <path fill="none" stroke="#1c2c34" d="M0 48V38l14 4v5m78-8 12-8v17M20 18 49 9l35 9"/>
      <circle cx="49" cy="5" r="10" fill="url(#nl-glow)"/>
      <circle cx="49" cy="5" r="1.6" fill="#fff6c0"/>
      <path stroke="#131e29" stroke-width="3" d="M14 65h78m-59 5h52m-50 6h31" opacity=".55"/>
    </g>
    <path fill="#1b272b" d="M0 95 63 98l49 15h-36l-22 37H0zm320-6-64 20h15l19 41h30z"/>
    <path stroke="#b47747" d="M0 98l85 10M0 103l61 8m-61-2 48 8m272-25-44 12m44-6-25 7"/>
    <path fill="none" stroke="#101e25" stroke-width="2" d="M10 57q69 72 83 19m147 5q31 46 73-14"/>
    <use href="#nl-post" transform="translate(38 10) scale(1.4)"/>
    <path stroke="#141d24" fill="none" d="M0 7q16 15 27 13Q135 51 325 3M0 16l25 13q144 46 299-19"/>
    <path fill="#0e181e" d="M67 71h6v63h-6zm18 2h6v52h-6zm151 0h6v45h-6zm54-16h9v93h-9z"/>
    <use href="#nl-fir" x="8" y="4" fill="#15222b"/>
    <use href="#nl-fir" x="316" y="1" fill="#122530"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-handset" viewBox="0 0 64 64">
    <path fill="#171f1c" opacity=".75" d="M9 47h48l2 9-12 4H10l-6-6z"/>
    <path fill="none" stroke="#18241f" stroke-width="4" d="M9 20q-8 17 1 23t9-4"/>
    <path fill="#77362a" stroke="#17241f" stroke-width="2.8" d="M9 46l11-25h24l11 25v8H8z"/>
    <path fill="#cc5b3e" d="M10 46l10-23h24l10 23z"/>
    <path fill="#ef9c62" d="M12 45l9-21h3l-8 20 32 2H12z"/>
    <circle cx="32" cy="34" r="13" fill="#693331"/>
    <circle cx="32" cy="33" r="11" fill="#efc87f" stroke="#ffc66e" stroke-width="2"/>
    <circle cx="32" cy="33" r="8" stroke-dasharray="2.6 2.45" fill="#d9954b" stroke="#4a3026" stroke-width="3"/>
    <circle cx="32" cy="33" r="5" fill="#fff1be"/>
    <path d="M4 25Q1 9 16 8q18-4 32 0 14 1 12 17l-14-2-3-7q-12-2-22 0l-3 7z" stroke="#17241f" stroke-width="3" fill="#e97241" stroke-linejoin="round"/>
    <path d="M9 16q4-6 13-6h22q7 0 9 4" stroke="#ffe3a0" stroke-width="2.5" fill="none"/>
    <path d="M4 21l14-3m28 0 14 3M11 50h13" stroke="#743329" stroke-width="3"/>
  </symbol>
  <symbol id="nl-pearbell" viewBox="0 0 320 150">
    <path fill="url(#nl-dusk)" d="M0 0H320V150H0Z"/>
    <use href="#nl-clouds" fill="#ffb66c"/>
    <use href="#nl-sun" transform="translate(184 61) scale(1.35)"/>
    <use href="#nl-ridge" y="12" fill="#995452"/>
    <use href="#nl-grove" y="70" fill="#573d43"/>
    <path fill="#d08b3f" d="M0 95Q150 85 320 105V150H0Z"/>
    <path fill="#923429" d="M66 100V73L84 53 103 73V100Z"/>
    <path fill="#532439" d="M103 100V72L151 68V95Z"/>
    <path fill="#292431" d="M61 78L69 61 84 51 132 50 145 56 156 71 102 76 95 63 84 55 72 64 66 77ZM75 100V81H93V100Z"/>
    <path stroke="#ffcc74" fill="none" d="M85 52L132 50 145 56 156 71M75 99V81H93V99L75 81M93 81L75 99M107 76V98"/>
    <path stroke="#ffdf87" stroke-width="4" d="M84 68V74M115 79V84M138 77V82"/>
    <g id="nl-nl-pear">
      <path fill="#463133" d="M0 0L-4 12H6L3-17 21-36 0-21-20-35Z"/>
      <path fill="#42383a" stroke="#de8344" d="M5-31Q-15-20-21-31T-18-48Q-12-65 0-60Q15-71 19-53Q31-48 25-35T5-31Z"/>
      <path stroke="#de5c33" stroke-width="5" stroke-linecap="round" d="M16-40h1M-5-53h1M-10-35h1"/>
    </g>
    <path fill="#794636" d="M0 150V117L171 96 27 130 183 98 87 150Z"/>
    <use href="#nl-nl-pear" transform="translate(62 106) scale(.6)"/>
    <use href="#nl-nl-pear" transform="translate(27 121) scale(1.35)"/>
    <use href="#nl-nl-pear" transform="translate(299 107) scale(1.7)"/>
    <path fill="#192529" d="M119 150Q130 123 208 126L220 75 209 68 190 74 173 68 174 61 204 48Q199 39 192 37Q207 35 212 45L222 44Q239 31 250 35L233 52Q237 114 300 122L320 114V150Z"/>
    <path stroke="#221f28" stroke-width="3" fill="none" d="M218 50Q168 29 170 5M182 26L168 25 153 14M196 38L188 9M224 47Q264 22 250 0M233 39L233 9M254 18L277 6M217 38L210 14"/>
    <path fill="#f9bb61" d="M199 56l9-4-3 4zM208 74l15-9-12 17zM217 98L208 126 150 132 204 123Z"/>
    <path stroke="#fbdb7b" d="M181 26V38M260 16V28"/>
    <path fill="url(#nl-honey)" stroke="#6d4229" d="M175 46l4-9h5l4 9zM254 36l4-9h5l4 9z"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-greenrow" viewBox="0 0 320 150">
    <path fill="url(#nl-dawn)" d="M0 0H320V150H0Z"/>
    <use href="#nl-clouds" fill="#f4ebbd"/>
    <use href="#nl-ridge" y="9" fill="#648986"/>
    <use href="#nl-birds" x="104" y="39"/>
    <path fill="#35575b" d="M0 113V61L33 72V56L50 67H83V36H94V81L129 76V88H232V66H272V55H299V90H320V120Z"/>
    <path fill="#9f5036" d="M31 119V81L68 62V81L106 62V81L144 62V119Z"/>
    <path stroke="#212f32" stroke-width="10" stroke-dasharray="8 3" d="M35 91H140M32 107H132M250 85H300"/>
    <path fill="url(#nl-water)" d="M0 112H320V150H0Z"/>
    <use href="#nl-ripples" y="113" fill="#cea563"/>
    <g stroke="#192f33" fill="none">
      <path stroke-width="5" d="M162 120L173 54H216L228 120M194 54V123"/>
      <path stroke-width="2" d="M164 110L217 60M222 110L172 60M167 89H224M160 115H227M213 45V8"/>
    </g>
    <path fill="#367064" d="M153 27H234V64L201 75H184L153 64Z"/>
    <path fill="#193f43" d="M196 27H234V64L201 75H184L153 64H196Z"/>
    <path fill="#83a068" d="M160 24H170V64H160Z"/>
    <path fill="#973f2e" d="M145 29L194 9 242 29Z"/>
    <path stroke="#f3cb79" fill="none" d="M148 28L194 9 241 28M153 31V63L181 74M160 120L169 72"/>
    <path stroke="#192f33" stroke-width="2" d="M149 29H238M152 39H234M152 51H234M144 64H242M146 56H240M226 29V87M234 29V87"/>
    <path stroke="#101f26" stroke-width="8" stroke-dasharray="1 5" d="M230 33V89"/>
    <use href="#nl-post" transform="translate(46 28) scale(1.4)"/>
    <path fill="none" stroke="#152833" d="M0 9L31 33Q130 105 288 47M0 54Q140 140 286 59"/>
    <use href="#nl-fir" transform="translate(305 -20) scale(2)" fill="#172a2d"/>
    <path fill="#162829" d="M0 116L114 150H0ZM320 92L210 150H320Z"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-wakecall" viewBox="0 0 320 150">
    <path fill="url(#nl-midnight)" d="M0 0H320V150H0Z"/>
    <use href="#nl-nightsky"/>
    <circle cx="242" cy="38" r="22" fill="#f5edc4"/>
    <use href="#nl-clouds" y="23" fill="#72a2a3"/>
    <use href="#nl-grove" y="83" fill="#102d38"/>
    <path fill="#142635" d="M0 106H320V150H0Z"/>
    <path fill="#8d5d4e" d="M0 37L124 8V124L0 148Z"/>
    <path fill="#392e38" d="M124 8L172 22V40L192 46V74L245 83V112L124 124Z"/>
    <path stroke="#252534" stroke-width="15" stroke-dasharray="9 7" d="M0 70L122 44M0 98L122 72M0 126L122 100M146 56L192 65M146 85L238 98"/>
    <path stroke="url(#nl-honey)" stroke-width="14" d="M31 63L41 61M91 78L102 76M48 116L57 114M161 58L171 60"/>
    <path fill="#151e2a" d="M105 133V10L112 8V4L122 1 132 4V9L140 12V129Z"/>
    <path fill="none" stroke="#fe9260" stroke-width="2" d="M0 44L104 19M0 48L104 23M113 100V15M122 92V9M131 94V15M142 37L172 45"/>
    <path fill="#d05539" d="M73 111L120 93 198 102V111L134 121 73 119Z"/>
    <path fill="#ffe79a" d="M73 111L120 99 198 102 120 102ZM99 119L133 120 180 113 127 126Z"/>
    <path stroke="#ffb838" stroke-width="3" stroke-dasharray="2 4" d="M77 115L121 107 194 106"/>
    <ellipse cx="128" cy="114" rx="68" ry="45" fill="url(#nl-glow)"/>
    <use href="#nl-ripples" fill="#ba6749" y="123"/>
    <use href="#nl-fir" transform="translate(289 2) scale(1.6)" fill="#0d1a27"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-duet" viewBox="0 0 320 150">
    <path fill="url(#nl-dusk)" d="M0 0H320V150H0z"/>
    <use href="#nl-sun" x="198" y="69"/>
    <use href="#nl-clouds" y="16" fill="#ffcf8f"/>
    <use href="#nl-ridge" y="21" fill="#844652"/>
    <use href="#nl-grove" y="86" fill="#313648"/>
    <path fill="#192731" d="M0 0h320v7h-31L160 36 21 14v92H0zm0 110h320v40H0zM114 19h7v90h-7zm24 10h4v80h-4z"/>
    <path fill="#9f674d" d="M0 7l159 27L289 7l-130 32zM0 149v-28l155-13h28L13 149z"/>
    <path fill="#ffb36f" d="M170 110l-108 40H48zm5 0 89 40h-16z"/>
    <path fill="#1b2931" d="M210 85l110-64v114l-110-27z"/>
    <path fill="#c45337" d="M211 89l109-59v54l-109 14zm0 14 109-6v18l-109-9z"/>
    <path fill="#ffca75" d="M214 89l5-2v8l-5 1zm9-4 8-4v12l-8 1zm15-7 12-6v17l-12 2zm21-11 17-8v24l-17 4zm29-14 24-12v35l-24 5z"/>
    <path fill="#141e27" d="M66 0h7v38h-7zM32 127l5-24 3-3q-7-13 2-13t3 13l4 5 1 20zm20-2 4-20q-5-12 2-12t2 12l4 19zm16-2 2-18q-6-14 2-14t2 14l4 17zm14-2 3-15q-4-12 2-12t1 12l4 14z"/>
    <circle cx="70" cy="56" r="35" fill="#102633" stroke="#e29557" stroke-width="2"/>
    <circle cx="70" cy="56" r="28" fill="#ffe8a2" stroke="#835139" stroke-width="4" stroke-dasharray="2 12.66"/>
    <path fill="none" stroke="#20283a" stroke-width="4" d="M56 48l14 8 7-21"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-foulball" viewBox="0 0 320 150">
    <path fill="url(#nl-dawn)" d="M0 0H320V150H0z"/>
    <use href="#nl-clouds" fill="#ffe3a2"/>
    <use href="#nl-ridge" fill="#435968"/>
    <use href="#nl-grove" y="51" fill="#214343"/>
    <path fill="#295649" d="M0 69H320V150H0z"/>
    <path fill="#172f38" d="M0 63l147 20 173-21v14L159 95 0 77zM63 68V29h-4V15h33v14H75v43zm177 0V24h-5V10h33v14h-17v45z"/>
    <path stroke="#ffe59d" stroke-width="4" stroke-dasharray="4 3" d="M63 19h27m-27 6h27m149-11h27m-27 6h27"/>
    <g fill="url(#nl-glow)"><circle cx="75" cy="23" r="47"/><circle cx="251" cy="18" r="44"/></g>
    <path fill="#fff4a9" opacity=".2" d="M82 30l196 100H126L64 30zm180-6-69 99H57L239 24z"/>
    <path fill="#b3613c" d="M0 115Q155 43 320 117v33H0z"/>
    <path fill="#507343" d="M54 115l106-27 108 27-108 27z"/>
    <path stroke="#ffe6b2" fill="none" stroke-width="2" d="M0 107l160 42 160-42"/>
    <ellipse cx="160" cy="111" rx="39" ry="10" fill="#d88741"/>
    <ellipse cx="162" cy="113" rx="33" ry="6" fill="#92dfce"/>
    <path fill="#fff0b5" d="M142 113l21-2 20 2h-41zm-99 1 9-3 11 3-9 3zm214 0 10-3 12 3-12 3zm-103-25 6-2 7 2-8 2z"/>
    <use href="#nl-birds" x="182" y="34"/>
    <use href="#nl-fir" x="5" y="20"/><use href="#nl-fir" x="316" y="15"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-stars" viewBox="0 0 320 150">
    <path fill="url(#nl-midnight)" d="M0 0H320V150H0z"/>
    <use href="#nl-nightsky"/>
    <circle cx="264" cy="40" r="22" fill="#ffe5ab"/>
    <use href="#nl-clouds" y="28" fill="#557788"/>
    <use href="#nl-ridge" y="32" fill="#284450"/>
    <path fill="#152934" d="M0 78h47V63h66v22h88V72h36V58h5v14h18V50h6v28h54v72H0z"/>
    <path fill="#ffc267" d="M216 81h6v9h-6zm14 0h6v9h-6zm42 6h7v8h-7zm14 0h7v8h-7z"/>
    <path fill="#a04a34" d="M30 23h170v78H30z" stroke="#141f29" stroke-width="5"/>
    <path fill="#fff2be" d="M41 31h148v61H41z"/>
    <path fill="#ffe2a3" opacity=".33" d="M190 31l121 80L40 92z"/>
    <circle cx="115" cy="61" r="26" fill="#ee9559"/>
    <use href="#nl-birds" transform="translate(84 55) scale(1.55)"/>
    <path fill="#1a232a" d="M0 96h208v54H0z"/>
    <path fill="#bd5738" d="M0 101h199v4H0zm0 13h199v4H0z"/>
    <path id="nl-vn-crow" fill="#0c1922" d="M0 0l-13-2 11-4q5-12 16 0l7 8q12 6 16 24l9 17-18-9-8-8v12h-3V25Q3 20 5 8Z"/>
    <use href="#nl-vn-crow" x="223" y="77"/>
    <use href="#nl-vn-crow" transform="translate(277 82) scale(.8)"/>
    <use href="#nl-vn-crow" transform="translate(73 11) scale(-.4 .4)"/>
    <path fill="#0c1922" d="M0 112h320v38H0z"/>
    <path stroke="#ebc279" stroke-width="2" d="M0 113h320"/>
    <circle cx="230" cy="75" r="1.6" fill="#ffe28e"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-knuckles" viewBox="0 0 320 150">
    <path fill="url(#nl-dusk)" d="M0 0H320V150H0z"/>
    <use href="#nl-sun" x="166" y="66"/>
    <use href="#nl-clouds" fill="#ffbc83"/>
    <use href="#nl-ridge" fill="#ad5041" y="15"/>
    <use href="#nl-grove" y="71" fill="#51333c"/>
    <path fill="#683a36" d="M0 95h320v55H0z"/>
    <path fill="#d97e4d" d="M133 95h48l126 55H39z"/>
    <path fill="#ffd682" d="M152 95h17l25 55H93zm-48 13h87v2h-89zm-21 14h149l5 2H77z"/>
    <path fill="none" stroke="#21232c" stroke-width="1.4" d="M0 0Q135 94 320 0M0 32Q225 98 320 20"/>
    <g fill="#eb7347">
      <path d="M74 36l11 3-9 13zm42 9 12 1-6 14zm43 2 11-1-5 14zm49-6 12-3-1 15zm47-14 12-5 1 15z"/>
      <path fill="#ffdd7c" d="M95 41l11 3-7 14zm44 6h11l-6 13zm44-2 13-2-3 14zm48-10 13-4-3 15z"/>
    </g>
    <g id="nl-vn-stall">
      <path fill="#242735" d="M0 10h90v70h-5V30H7v50H0z"/>
      <path fill="#ebc87f" d="M0 0h86l17 22H-13z"/>
      <path fill="currentColor" d="M0 0h12L1 22h-14zm24 0h12l-2 22H17zm25 0h11l6 22H50zm23 0h14l17 22H84z"/>
      <path fill="#81382f" d="M-13 22h116v5H-13z"/>
      <path fill="#352630" d="M0 27h63v45H0z"/>
      <path fill="#a35d39" d="M-6 57h89v23H-6z"/>
      <path fill="#eda45c" d="M-8 56h93v4H-8zm36 4h3v20h-3zm30 0h3v20h-3z"/>
      <path d="M0 64h79m-79 8h79" stroke="#582d2b" stroke-width="2"/>
      <path fill="#e07241" d="M0 56q8-20 23 0zm32 0q12-17 24 0z"/>
      <path fill="#96a55c" d="M57 56q9-23 22 0z"/>
      <circle cx="72" cy="35" r="21" fill="url(#nl-glow)"/>
      <path d="M72 26v7" stroke="#2f2325"/><circle cx="72" cy="35" r="3.5" fill="#ffe9a1"/>
    </g>
    <use href="#nl-vn-stall" transform="translate(98 62) scale(.42)" color="#358b82"/>
    <use href="#nl-vn-stall" transform="translate(224 60) scale(-.47 .47)" color="#cc533a"/>
    <use href="#nl-vn-stall" transform="translate(3 32) scale(1.21)" color="#c64839"/>
    <use href="#nl-vn-stall" transform="translate(322 24) scale(-1.36 1.36)" color="#277374"/>
    <g id="nl-vn-shopper" fill="#18222b">
      <circle r="5"/><path d="M-4 4h8l6 25H5l-1 10h-3V29h-3l-2 10h-3l1-10h-4z"/>
      <path stroke="#ffb46b" d="M4 4l4 14"/>
    </g>
    <use href="#nl-vn-shopper" transform="translate(153 82) scale(.52)"/>
    <use href="#nl-vn-shopper" transform="translate(173 84) scale(.65)"/>
    <use href="#nl-vn-shopper" transform="translate(121 78)"/>
    <use href="#nl-vn-shopper" transform="translate(83 76) scale(1.4)"/>
    <use href="#nl-vn-shopper" transform="translate(220 77) scale(-1.45 1.45)"/>
    <use href="#nl-vn-shopper" transform="translate(245 75) scale(-1.65 1.65)"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-doublebill" viewBox="0 0 320 150">
    <path fill="url(#nl-midnight)" d="M0 0h320v150H0z"/>
    <use href="#nl-nightsky"/>
    <circle cx="235" cy="38" r="34" fill="url(#nl-glow)" opacity=".55"/>
    <circle cx="235" cy="38" r="15" fill="#ffedb4"/>
    <use href="#nl-clouds" fill="#65858f" y="29"/>
    <use href="#nl-ridge" y="17" fill="#254456"/>
    <path fill="#152634" d="M0 61h48v29h128V61h14v-9h7v9h8v17h36V65h42V51h17v-8h8v9h12v98H0z"/>
    <path fill="#32545a" d="M0 112h320v38H0z"/>
    <path fill="#1a303e" d="M0 119l320-6v3L0 143z"/>
    <path fill="#ee894b" d="M36 116h132l-74 34H0zm161-38h6v5h-6zm60-9h7v8h-7zm43-10h7v6h-7z"/>
    <path fill="#722e36" d="M37 112V49h26V38h17V25h50v13h16v11h27v63z"/>
    <path fill="#c96243" d="M48 112V52h22V43h15V27h40v16h15v9h22v60z"/>
    <path fill="#233041" d="M80 112V48h10V15h30v33h10v64z"/>
    <path fill="none" stroke="#ffad50" stroke-width="3" d="M51 69V55h23v-8h12V32m33 0v15h17v8h22v14M96 61V19h18v42"/>
    <path fill="#ffe295" d="M105 9l3 13 8 5-8 2-3 19-3-19-8-2 8-5z"/>
    <path fill="#13262d" d="M49 80h111v33H49z"/>
    <path fill="url(#nl-honey)" d="M54 85h15v24H54zm19 0h16v24H73zm24 1h16v14H97zm23-1h16v24h-16zm20 0h15v24h-15z"/>
    <path fill="#f16137" d="M25 56h160l-5 23-75 11-75-11z" stroke="#582538" stroke-width="3"/>
    <path fill="#ffe8a5" d="M32 61h145l-3 13-69 9-70-9z"/>
    <path fill="none" stroke="#ffdb72" stroke-width="2.5" stroke-dasharray="2.5 4" d="M28 57h153M32 78l73 10 72-10"/>
    <path fill="#b64439" d="M77 66h19v3H77zm37 0h19v3h-19zm-9-4 7 7-7 9-7-9z"/>
    <path fill="#ffde8c" d="M57 117h89l-30 6H49zm9 8h48l-57 25H27z"/>
    <use href="#nl-ripples" y="116" fill="#182e40"/>
    <use href="#nl-post" transform="translate(268 21) scale(1.2)"/>
    <path fill="none" stroke="#0c202c" stroke-width="1.5" d="M0 15Q99 20 257 31Q282 49 320 40M0 17Q144 37 276 31L320 18"/>
    <use href="#nl-fir" transform="translate(12 11) scale(1.4)" fill="#0e1f28"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-linen" viewBox="0 0 320 150">
    <defs>
      <g id="nl-moth">
        <path fill="#edf5db" d="M0-1Q-11-12-16-8L-8 2Q-12 8-4 11L0 4 4 11Q12 8 8 2L16-8Q11-12 0-1Z"/>
        <path fill="#609fa8" d="M-1 0-13-7-7 1l4 1zm2 0 12-7-6 8-4 1zM-5 4h3l-2 4zm10 0H2l2 4z"/>
        <path stroke="#304a5c" d="M0-2v8m0-7-3-4m3 4 3-4"/>
      </g>
    </defs>
    <path fill="#131e2a" d="M0 0h320v150H0Z"/>
    <path fill="#704239" d="M0 0h320v16H0Zm0 85h320v65H0z"/>
    <rect x="34" y="9" width="252" height="93" rx="14" fill="#13252b" stroke="#d59e5e" stroke-width="3"/>
    <path fill="url(#nl-midnight)" d="M45 18h230v74H45z"/>
    <use href="#nl-nightsky" transform="translate(45 23) scale(.7)"/>
    <circle fill="#f9e5b4" cx="153" cy="49" r="21"/>
    <circle fill="url(#nl-glow)" cx="153" cy="49" r="45" opacity=".38"/>
    <use href="#nl-ridge" fill="#355765" transform="translate(45 30) scale(.72 .57)"/>
    <use href="#nl-grove" fill="#1c3b48" transform="translate(45 60) scale(.72 .93)"/>
    <path fill="#1a2929" d="M40 73h235v3H40zm0-8h235v2H40zm63-49h4v78h-4zm99 0h4v78h-4z"/>
    <g id="nl-silk">
      <path fill="#3f889a" d="M10 0h97Q95 38 58 65l16 43-62 1z"/>
      <path fill="#215873" d="M14 0h16l4 60L48 0h15L46 62 81 0h15L55 63l11 45H42l-3-38-9 39H15z"/>
      <path fill="none" stroke="#83cace" d="M103 0Q81 46 39 70L77 6M56 65l16 42M20 13l9 39"/>
      <path fill="#e4ad5d" d="M15 62h45v6H15zm42 4 6 12-6 9-5-9z"/>
    </g>
    <use href="#nl-silk" transform="translate(320) scale(-1 1)"/>
    <path fill="#221a24" d="M0 100q64 1 82 50H0zm320 0q-64 1-82 50h82z"/>
    <path fill="#986441" d="M93 112h135l48 38H45z"/>
    <path fill="#d69250" d="M99 116h123l20 14H80z"/>
    <circle cx="171" cy="90" r="55" fill="url(#nl-glow)"/>
    <path fill="#1a2929" d="M159 69h21l-5 5v34l7 5h-26l7-5V74z"/>
    <path fill="url(#nl-honey)" d="M157 68h26l12 25h-50z"/>
    <use href="#nl-moth" transform="translate(118 62) rotate(-24) scale(.91)"/>
    <use href="#nl-moth" transform="translate(195 44) rotate(30) scale(.55)"/>
    <use href="#nl-moth" transform="translate(92 22) rotate(-26) scale(.5)"/>
    <use href="#nl-moth" transform="translate(224 74) rotate(40) scale(1.05)"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-ashes" viewBox="0 0 320 150">
    <path fill="url(#nl-dawn)" d="M0 0h320v150H0z"/>
    <use href="#nl-sun" transform="translate(231 64) scale(1.42)"/>
    <use href="#nl-clouds" fill="#ffe5a7"/>
    <use href="#nl-ridge" fill="#477482" transform="translate(0 18)"/>
    <use href="#nl-grove" fill="#2b4753" y="76"/>
    <path fill="#594336" d="M0 96h320v54H0Z"/>
    <path fill="#efaf6d" d="M0 140 304 93 0 144Zm64 10L321 96v3L91 150z"/>
    <path d="M12 27c30-23 59-32 97-20s27-12 55 7l51 23-23 12q-8 2-18-11l-63-11-41 2z" fill="#e6dcc5" opacity=".8"/>
    <path fill="#241e25" d="M0 47h101v72H0zM86 36h55v77H86zm-9-6h72v9H77zm60 19h65v58h-65zm27-26h30l-7 14v18h-16V38zm38 35h24v46h-24zm19 47 25 16h-44v-16z"/>
    <path fill="#b64e34" d="M0 77h91v22H0zm92-5h41v26H92zm50 18h76v11h-76z"/>
    <path fill="#f5c875" d="M0 75h90v3H0zm98-30h28v18H98zM87 37h53v2H87zm51 16h64v4h-64zM0 98h218v2H0z"/>
    <path stroke="#bd9560" stroke-width="2" d="M85 60H0m109-16v21m13 0V43m41 11v27m27-27v29m26-23v37"/>
    <g id="nl-gear-wheel">
      <circle r="16" fill="#16262b" stroke="#bb7646" stroke-width="2"/>
      <path d="M0-14v28M-14 0h28M-10-10l20 20M10-10l-20 20" stroke="#785248" stroke-width="2"/>
      <circle r="5" fill="#ac7549"/>
    </g>
    <use href="#nl-gear-wheel" x="35" y="112"/>
    <use href="#nl-gear-wheel" x="112" y="112"/>
    <use href="#nl-gear-wheel" x="153" y="112"/>
    <use href="#nl-gear-wheel" x="191" y="112"/>
    <path stroke="#c4925e" stroke-width="4" d="M111 116l78-7"/>
    <circle r="33" cx="222" cy="68" fill="url(#nl-glow)"/>
    <circle r="7" cx="222" cy="68" fill="#fff3b1"/>
    <use href="#nl-post" transform="translate(273 21) scale(1.21)"/>
    <path fill="none" stroke="#142532" stroke-width="2" d="M200 0q46 34 86 31l34-16M262 37l58-12"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-icebox" viewBox="0 0 320 150">
    <path fill="#402935" d="M0 0h320v150H0z"/>
    <path fill="url(#nl-midnight)" d="M0 0h182v96H0z"/>
    <use href="#nl-nightsky"/>
    <use href="#nl-grove" fill="#192330" transform="translate(0 61) scale(.55 1)"/>
    <path fill="#1a1a24" d="M0 36h181v5H0zM88 0h7v96h-7zM0 85h183v11H0z"/>
    <path fill="#883d3a" d="M0 0h81Q59 46 29 60l19 51H0zM140 0h56v81Q161 61 140 0"/>
    <path fill="none" stroke="#d5815b" stroke-width="3" d="M22 0Q20 30 10 54l8 39M51 0Q38 44 22 58l8 38M0 54l32 3"/>
    <circle cx="253" cy="48" r="87" fill="url(#nl-glow)"/>
    <path fill="#502b2d" stroke="#d6944c" d="M229 99q0-5 17-8l4-54h6l3 54q15 3 17 8z"/>
    <path fill="url(#nl-honey)" stroke="#ffcf78" d="M229 11q25-4 48 0l20 44q-42 8-87 0z"/>
    <path fill="#fff4aa" d="M229 12l-12 40 8 1 8-41zm22-2-4 44h8l-1-44z"/>
    <path fill="#743d32" d="M0 100l320-13v63H0z"/>
    <ellipse cx="155" cy="116" rx="114" ry="19" fill="#131c29" stroke="#cc9c71" stroke-width="5"/>
    <path fill="url(#nl-water)" stroke="#c4fbec" stroke-width="2" d="M79 63l35-28 111 11 3 52-45 26-102-10z"/>
    <path fill="#91cdd2" d="M79 63l35-28 111 11-45 24z"/>
    <path fill="#4d98ab" d="M80 65l100 6 3 51-101-10z"/>
    <path fill="url(#nl-honey)" stroke="#705044" stroke-width="3" d="M103 87l9-7 41 3 9 10-7 12-44-4z"/>
    <path fill="#724332" d="M110 89h4v4h-4zm42 3h4v4h-4z"/>
    <path fill="#cffdf1" opacity=".6" d="M80 63l100 6-36 3-38 42 17-41-42 13zm79 6-30 49 13-2 24-43zm24 52 4-49 36-25-37 12 19-15-86-6 40 20-53-15 12-7 107 9-43 26zM207 63l17-8-20 50 2-18-20 29z"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-porch" viewBox="0 0 320 150">
    <path fill="url(#nl-midnight)" d="M0 0h320v103H0z"/>
    <use href="#nl-nightsky"/>
    <circle cx="99" cy="38" r="18" fill="#fff1c7"/>
    <use href="#nl-clouds" fill="#69989a"/>
    <use href="#nl-ridge" fill="#2f575b"/>
    <use href="#nl-grove" y="59" fill="#1e3b46"/>
    <path fill="#122835" d="M0 84l38-27 33 24v13l25-16 23 13v8H0zM202 94V45l40-29 36 27h42v56z"/>
    <path fill="#375560" d="M194 49l48-38 42 35 36-1v-5h-35L242 7l-50 39zM233 38h20v17h-20z"/>
    <path fill="#ad5e38" d="M196 95V67h91v29z"/>
    <path fill="#462b29" d="M222 94V74h17v20zm27 0V75h20v19z"/>
    <circle cx="213" cy="75" r="44" fill="url(#nl-glow)"/>
    <path fill="#101c24" d="M175 71l25-14h85l17 13H178zm12-1h5v30h-5zm90 0h6v30h-6zm-88 16h92v2h-92zM242 37h2v20h-2z"/>
    <circle cx="213" cy="75" r="4" fill="#fff6a7"/>
    <path fill="url(#nl-water)" d="M0 94h320v56H0z"/>
    <path fill="#ffb450" d="M202 94h24l-8 3 8 3-12 2 18 2-9 3h-26l9-2-4-4 10-3-15-1zm-1 17h21l-9 2zm-7 7h33l-17 2zm13 7h13l-6 2zm-4 10h27l-19 1z"/>
    <use href="#nl-ripples" fill="#93c3b8" y="98" opacity=".63"/>
    <use href="#nl-post" transform="translate(39 17) scale(1.2)"/>
    <path fill="none" stroke="#111d29" d="M0 17Q87 59 182 0M49 25Q103 34 155 0"/>
    <path fill="#091922" d="M59 110q43 6 104-2l-14 12H75zM88 114l2-17 6-1 9 10 8-4-8 10zm32 0 4-11h6l5 12zM0 132l32-4 43 12 47 10H0z"/>
    <g fill="#101c24"><circle cx="93" cy="93" r="5"/><circle cx="127" cy="100" r="4"/></g>
    <path stroke="#e5bc7b" d="M63 111q58 5 99-3M103 104l30 21"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-bushel" viewBox="0 0 320 150">
    <path fill="url(#nl-dawn)" d="M0 0h320v150H0z"/>
    <use href="#nl-sun" transform="translate(175 52)"/>
    <use href="#nl-grove" fill="#51685b" y="44"/>
    <path fill="#542f2b" d="M0 0h320v18H0zM64 0h13v89H64zm177 0h15v88h-15zM0 60h320v5H0zM0 77h320v73H0z"/>
    <path fill="#cc5532" d="M0 0h320v29q-20 16-40 0-20 16-40 0-20 16-40 0-20 16-40 0-20 16-40 0-20 16-40 0-20 16-40 0-20 16-40 0z"/>
    <path fill="#ffe198" d="M0 0h45l-5 29q-20 16-40 0zm86 0h37l-3 29q-20 16-40 0zm74 0h37l3 29q-20 16-40 0zm76 0h36l8 29q-20 16-40 0z"/>
    <path fill="#97623a" d="M70 79h43l-44 71H0zm49 0h41l-4 71H77zm47 0h47l52 71H164zm53 0h101v71h-48z"/>
    <path fill="url(#nl-water)" stroke="#2b2022" stroke-width="5" d="M128 112l24-17 43 4 22 10 23 20-43-6-23 15-43-7-25 1z"/>
    <path fill="#80ced1" d="M133 119h53l-36 3zm21-12h46l-19 3zm8 19h25l-18 2zM180 103q-7-18-17-18 15-4 17 9 8-18 16-12-10 2-12 21z"/>
    <path fill="#532c20" stroke="#eca85b" d="M104 121l45-42 23 2-23 15-9 1-7 9zM196 95l35 7 32 32-54-20z"/>
    <defs><g id="nl-vn-bushel-sack">
      <path fill="#dc9d51" stroke="#58352a" stroke-width="2" d="M-15 1l8-5 10 3 8-4 4 5-9 14q33 26 19 57-24 7-51 0-11-17 0-35l20-22z"/>
      <path fill="#835036" d="M-5 13q-31 46-13 51l45-5-2 12q-22 6-50 0-14-24 0-37z"/>
      <path fill="#ffe9a2" d="M5 18q19 12 21 36L12 31zM-13 0l11 9-5-12z"/>
      <path stroke="#70402c" stroke-width="4" d="M-9 13H9M-25 48l51-4m-51 11 51-4"/>
    </g></defs>
    <use href="#nl-vn-bushel-sack" transform="translate(258 43) scale(.65)"/>
    <use href="#nl-vn-bushel-sack" transform="translate(295 34) scale(1.2)"/>
    <use href="#nl-vn-bushel-sack" transform="translate(97 47) scale(.82)"/>
    <use href="#nl-vn-bushel-sack" transform="translate(42 28) scale(1.4)"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-shoes" viewBox="0 0 320 150">
    <path fill="url(#nl-dusk)" d="M0 0h320v150H0z"/>
    <use href="#nl-clouds" fill="#ffc991"/>
    <use href="#nl-sun" x="271" y="64"/>
    <use href="#nl-ridge" y="21" fill="#61444b"/>
    <use href="#nl-grove" y="75" fill="#283039"/>
    <use href="#nl-post" x="245" y="26"/>
    <path d="M184 6Q237 46 252 34T320 9M251 35Q282 72 320 56" stroke="#201e29" fill="none"/>
    <path fill="#172732" d="M0 0h217v102h103v48H0z"/>
    <path fill="url(#nl-water)" d="M0 115h320v35H0z"/>
    <path fill="url(#nl-honey)" d="M8 25h177v73H8z"/>
    <path fill="#9f402a" d="M187 25h19v78h-19zM0 0h209l10 28H0z"/>
    <path stroke="#ffd68f" stroke-width="12" d="M8 0 0 27M40 0l-6 27M72 0l-4 27M104 0v27M136 0l3 27M168 0l6 27M200 0l9 27"/>
    <path stroke="#4b2924" stroke-width="4" d="M0 28h220M50 30v70M143 30v70M8 71h41m95 0h40"/>
    <defs><g id="nl-vn-boot" stroke="#371f1e" stroke-width="2" stroke-linejoin="round">
      <path fill="#783722" d="M13 0H0v24h9v-2l7 2h14q2-8-9-9l-7-6z"/>
      <path fill="#bc6131" d="M3 3h9l1 8 8 5q8 1 8 5H9L4 13Z" stroke="none"/>
      <path stroke="#eeb56b" stroke-width="1.3" d="M1 2h11m-3 3h4m-4 3h5m-4 3h5m-3 3h6"/>
      <path d="M0 23h31"/>
    </g></defs>
    <use href="#nl-vn-boot" transform="translate(59 36) scale(2.43)"/>
    <use href="#nl-vn-boot" x="12" y="45"/><use href="#nl-vn-boot" x="12" y="73"/>
    <use href="#nl-vn-boot" x="148" y="45"/><use href="#nl-vn-boot" x="148" y="73"/>
    <path d="M0 103h210M0 110h243M282 111h38" stroke="#eaa269" stroke-width="2"/>
    <use href="#nl-ripples" y="114" fill="#ffbd66"/>
    <path fill="#0a1921" d="M0 139q62 5 140-1l-42 6h94l128-10v16H0z"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-glove" viewBox="0 0 320 150">
    <path fill="url(#nl-dawn)" d="M0 0h320v106H0z"/>
    <use href="#nl-clouds" fill="#fddba1"/>
    <use href="#nl-sun" x="109" y="68"/>
    <use href="#nl-ridge" y="15" fill="#62776a"/>
    <use href="#nl-grove" y="77" fill="#344f40"/>
    <path fill="#bd9046" d="M0 100q145 20 320-14v64H0z"/>
    <path fill="#847336" d="m102 110 64 40h37zm14 0 115 40h60zM97 111l-61 39h32Z"/>
    <defs><g id="nl-vn-hive" stroke="#443222" stroke-width="2">
      <path fill="#e7c680" d="M0 0h24v29H0Z"/><path fill="#824130" d="M-4 0h31v5H-4z"/>
      <path d="M1 15h23M7 25h11m-16 4v5m19-5v5"/>
    </g></defs>
    <use href="#nl-vn-hive" x="43" y="89"/>
    <use href="#nl-vn-hive" transform="translate(75 94) scale(.64)"/>
    <path fill="#182d28" d="M0 0h320v150h-57l15-51-9-41-31-27-58-6-30-8-82 9L0 17Zm0 23 35 7-25 8-7 37Z"/>
    <path fill="none" stroke="#9f6430" stroke-width="4" d="M167 18q83-4 108 32l12 39M189 22v26"/>
    <path fill="#4d642d" d="M70 8q32 3 19 29Q69 32 70 8m172 19q-6 32-37 20 13-19 37-20M0 0h46L26 18Z"/>
    <path fill="#e9a443" d="M68 21c6 1 4 11 10 15q8 17-11 17T57 35q4-14 11-14m181 16q5 7 9 15 6 15-8 15t-8-16Z"/>
    <path fill="#b25d31" stroke="#482a20" stroke-width="4" d="M171 44h37l5 17q20-12 21 2-2 10-13 26-8 21-31 20-35 0-39-31-3-20 16-18Z"/>
    <path fill="#733725" stroke="#f9b75d" stroke-width="3" d="M175 50h28l3 14q-29 8-17 34-30-2-31-25l13-8Z"/>
    <path stroke="#fbd078" stroke-width="3" fill="none" d="m163 66 4 10m3-15 4 10m3-13 5 10m6-9 1 7m24 10 16-12"/>
    <circle cx="183" cy="83" r="28" fill="url(#nl-glow)"/>
    <path stroke="#51271a" stroke-width="4" stroke-linecap="round" d="m123 58 3 1m18 21 3-2m28 9 3 1m9-11h3m9 11 3 1m14 13 2 1m-69-53 3 1"/>
    <path stroke="#fff4b0" stroke-width="2" d="m124 56 2-4m19 26-2-5m32 13-2-5m15-6 4-4m8 15 1-4m16 18 5-2m-72-49 3-4"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-halftime" viewBox="0 0 320 150">
    <path fill="#161d28" d="M0 0h320v150H0z"/>
    <path fill="url(#nl-midnight)" d="M63 0h242v121H63z"/>
    <use href="#nl-nightsky"/>
    <circle cx="228" cy="29" r="13" fill="#fff5c1"/>
    <use href="#nl-ridge" y="10" fill="#153746"/>
    <use href="#nl-grove" y="66" fill="#101f2b"/>
    <path fill="#a45538" stroke="#172530" stroke-width="3" d="M130 96V69l54-19 57 17v29Z"/>
    <path fill="url(#nl-honey)" d="M139 72h89v18h-89Z"/>
    <path stroke="#39292b" stroke-width="4" d="M151 70v21m16-21v21m16-21v21m16-21v21m16-21v21"/>
    <path stroke="#131d25" stroke-width="3" d="M111 98V42m141 56V42"/>
    <defs><g id="nl-vn-flood">
      <circle r="30" fill="url(#nl-glow)"/>
      <path stroke="#fff4b8" stroke-width="4" stroke-dasharray="4 2" d="M-8 0H8M-8 5H8"/>
    </g></defs>
    <use href="#nl-vn-flood" x="111" y="41"/><use href="#nl-vn-flood" x="252" y="41"/>
    <path fill="#10202a" d="M183 0h7v98h-7zM0 95h320v55H0Z"/>
    <path fill="#853d2f" d="M0 0h101L67 72l13 27H0ZM308 0h12v101h-44z"/>
    <path stroke="#cf7840" stroke-width="4" d="m77 0-24 65M44 0l-7 61m29 9 10 26M317 6l-31 89"/>
    <path fill="#9f5734" d="m0 120 320-12v42H0Z"/>
    <ellipse cx="115" cy="122" rx="100" ry="9" fill="#45242a"/>
    <path stroke="#e6be89" stroke-width="2" d="M117 63 154 12"/>
    <rect x="47" y="60" width="132" height="65" rx="10" fill="#b95332" stroke="#321d1a" stroke-width="4"/>
    <rect x="56" y="69" width="72" height="47" rx="4" fill="#312728"/>
    <path stroke="#d98e4a" stroke-width="3" stroke-dasharray="4 4" d="M60 74h64M60 81h64M60 88h64M60 95h64M60 102h64M60 109h64"/>
    <circle cx="151" cy="83" r="45" fill="url(#nl-glow)"/>
    <circle cx="151" cy="83" r="14" fill="url(#nl-honey)" stroke="#4c2723" stroke-width="3"/>
    <path stroke="#432b20" stroke-width="3" d="m151 85 7-10"/>
    <path stroke="#edc18a" stroke-width="10" stroke-linecap="round" d="M142 110h1m16 0h1"/>
    <path stroke="#181d23" fill="none" stroke-width="8" d="M230 119c-21-58 66-65 49-1"/>
    <path stroke="#d38f54" fill="none" stroke-width="3" d="M226 111c-6-49 60-54 56-3"/>
    <path stroke="#141c26" stroke-width="18" stroke-linecap="round" d="m230 116 7 12m39-12-6 12"/>
    <path stroke="#221c1c" fill="none" stroke-width="3" d="M237 128q-7 18-46 7t-31-16"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-saucers" viewBox="0 0 320 150">
    <path d="M0 0h320v92H0z" fill="url(#nl-dusk)"/>
    <use href="#nl-nightsky"/><use href="#nl-sun" x="92" y="43"/>
    <use href="#nl-clouds" fill="#f7bb83"/><use href="#nl-ridge" fill="#59434a"/>
    <use href="#nl-grove" y="56" fill="#213537"/>
    <path fill="#d1a594" d="M42 25Q22 17 53 5L32 0h61L61 12q-19 5-12 13"/>
    <path fill="#213137" d="M0 68l38-20 1-24h-3v-5h18v5h-3l2 25 34 14 16-8 35 20v20H0z"/>
    <path fill="#a25237" d="M45 24h5l2 28 39 18v19H45z"/>
    <path stroke="#ffc46b" stroke-width="2" d="M38 21h15M47 34h5m-5 8h5m2 10 33 15m-30 6h7m5 1h7"/>
    <circle cx="34" cy="75" r="47" fill="url(#nl-glow)"/>
    <path d="M21 91V78a13 13 0 0 1 26 0v13z" fill="url(#nl-honey)" stroke="#692e26" stroke-width="4"/>
    <use href="#nl-birds" x="129" y="20"/>
    <path fill="#492f2c" d="M0 95l320-27v82H0z"/>
    <path fill="#bb6d41" d="M0 96l320-26v18L0 122zm0 30 243-25L12 138z"/>
    <ellipse cx="199" cy="123" rx="105" ry="17" fill="#1c252c"/>
    <g id="nl-willow-rim">
      <path d="M98 106q8 22 81 22t81-22z" fill="#87a6a4" stroke="#192c41" stroke-width="3"/>
      <ellipse cx="179" cy="106" rx="81" ry="15" fill="#ffefbf" stroke="#20436a" stroke-width="3"/>
      <ellipse cx="179" cy="106" rx="73" ry="11" fill="#afc2af" stroke="#245380" stroke-width="4" stroke-dasharray="6 3"/>
    </g>
    <use href="#nl-willow-rim" y="-8"/>
    <path d="M227 60q54-35 37 2-9 17-43 20" fill="none" stroke="#203554" stroke-width="15"/>
    <path d="M227 60q54-35 37 2-9 17-43 20" fill="none" stroke="#ffdda2" stroke-width="8"/>
    <path d="M121 42q4 45 29 57v6q26 8 56 0v-6q27-12 30-57z" fill="#ffefbe" stroke="#173352" stroke-width="3"/>
    <path d="M211 48q-6 49-59 50l52 4q24-13 30-56" fill="#90b0ac"/>
    <ellipse cx="179" cy="42" rx="57" ry="10" fill="#a26e4a" stroke="#fff0be" stroke-width="4"/>
    <path d="M122 47q48 18 113 0m-86 52q27 5 58 0" fill="none" stroke="#244779" stroke-width="4"/>
    <path fill="#fff3c1" opacity=".55" d="M164 40c16-12-24-18 2-34-17 16 20 22-2 34m20 1c19-9-9-12 7-23-10 10 16 15-7 23"/>
    <path fill="#1b4c76" d="M141 86q14-5 7-21l-8 15q-2-22 14-19 13-3 13 18l-9-13q6 8-2 18l15 3V74l15-12 15 12h-6v12l17-3-7 9-55-1zm37-8v8h8v-8z" fill-rule="evenodd"/>
    <use href="#nl-print"/>
  </symbol>

  <symbol id="nl-caption" viewBox="0 0 320 150">
    <path fill="#221e28" d="M0 0h320v150H0z"/>
    <path fill="#812f35" d="M0 0h101L58 95H0zm320 0h-79l20 102h59z"/>
    <path stroke="#bb4f39" stroke-width="8" d="M20 0 6 91M45 0 24 94M70 0 51 88M277 0l18 99M299 0l17 90"/>
    <path fill="#240e22" d="M29 0h11l-29 88zm58 0L60 84l8-53zm174 0 24 95-13-12zm31 0 22 94-17-41z"/>
    <path d="M73 14l193 4-2 67-192 5z" stroke="#dd9a5b" stroke-width="5" fill="#191d22"/>
    <path d="M80 20h180v60H80z" fill="url(#nl-dawn)"/>
    <use href="#nl-sun" x="197" y="49"/>
    <path fill="#546963" d="M80 40l23-7 9 2 4 20 27 8 41-2 31 6 15-14 6-20 19 1 5 27v19H80z"/>
    <use href="#nl-birds" x="141" y="34"/>
    <path fill="#243f41" d="M80 78q54-21 127-4l53-14v20H80zm40-8V44h4v13q5 0 4-9h3q1 9-7 12v10z"/>
    <path fill="#ffedab" opacity=".18" d="M0 9 255 21 84 82 0 13z"/>
    <path stroke="#ffe2a1" d="M31 24h2m37 14h1m-22-8h1m-8-10h1m35 2h2m-7 27h1m19-14h1"/>
    <path fill="#e78647" stroke="#4c2228" stroke-width="3" d="M0 89h320v7H0z"/>
    <defs><g id="nl-velvet-seat">
      <path fill="#742936" stroke="#171e25" stroke-width="3" d="M0 30V8Q3-3 18 1q10 1 10 8v21z"/>
      <path fill="none" stroke="#df7049" stroke-width="2" d="M3 16V8q1-8 20-4"/>
    </g>
    <g id="nl-velvet-bank">
      <use href="#nl-velvet-seat"/><use href="#nl-velvet-seat" x="30"/><use href="#nl-velvet-seat" x="60"/><use href="#nl-velvet-seat" x="90"/>
    </g>
    </defs><g id="nl-velvet-row" transform="translate(-11 92)">
      <use href="#nl-velvet-bank"/><use href="#nl-velvet-bank" x="120"/><use href="#nl-velvet-bank" x="240"/>
    </g>
    <use href="#nl-velvet-row" transform="translate(11 -13) scale(1 1.3)"/>
    <path fill="#14212b" d="m0 131 320-22v41H0z"/>
    <g transform="translate(37 128) rotate(-5)">
      <path d="M0 0h90l15 5-15 5H0z" stroke="#171c25" stroke-width="2" fill="#fc9b42"/>
      <path d="M90 1h3l12 4-12 4h-3z" fill="#ffe8ac"/>
      <path d="M16 3h72M17 7h74" stroke="#7c3530" stroke-width="2"/>
      <path d="M9 1h7v8H9z" fill="#b7c8a4"/>
    </g>
    <g transform="translate(175 110) rotate(-14)" fill="#fac467" stroke="#552d27" stroke-width="2">
      <path d="M0 0h105v12a7 7 0 0 0 0 14v12H0V26a7 7 0 0 0 0-14z"/>
      <path d="M12 5h63v28H12zM81 0v38" fill="none" stroke-dasharray="3 2"/>
      <path fill="#9b3829" d="m44 8 3 7 8 1-6 5 2 8-7-4-8 4 2-8-5-5 7-1z"/>
    </g>
    <use href="#nl-print"/>
  </symbol>

  <symbol id="nl-forward" viewBox="0 0 320 150">
    <path fill="#182932" d="M0 0h320v150H0z"/>
    <defs><g id="nl-mail-slot">
      <path fill="#503436" stroke="#946546" stroke-width="2" d="M0 0h61v33H0z"/>
      <path fill="#241f26" d="M4 4h53v20H4z"/>
      <path fill="#bd8253" d="M4 24h53v2H4zm0 6h53v1H4z"/>
      <path d="M20 25h21v5H20z" fill="#302c2a" stroke="#eca25c"/>
    </g>
    <g id="nl-mail-case">
      <use href="#nl-mail-slot"/><use href="#nl-mail-slot" x="62"/><use href="#nl-mail-slot" x="124"/>
      <use href="#nl-mail-slot" x="186"/><use href="#nl-mail-slot" x="248"/><use href="#nl-mail-slot" x="310"/>
      <path d="M11 23v-7l41 3v4zm61 0 1-13 43 2v11zm183 0v-6h48v6z" fill="#eba363"/>
      <path d="M8 23v-3h48v3zm65 0 1-6 39-3 1 9zm184 0v-5l42 3v2z" fill="#ffdda2"/>
    </g>
    </defs><g transform="translate(-25 -7) skewY(-4)">
      <use href="#nl-mail-case"/><use href="#nl-mail-case" transform="translate(370 34) scale(-1 1)"/>
      <use href="#nl-mail-case" y="68"/>
    </g>
    <circle cx="42" cy="42" r="113" fill="url(#nl-glow)"/>
    <path fill="#344d47" stroke="#18232a" stroke-width="4" d="M0 81l320-18v87H0z"/>
    <path fill="#8d8260" d="m0 84 207-13L0 101zm0 31 85-9-85 13z"/>
    <path fill="#19282d" d="m37 119 154-47 92 50-123 26H69Z"/>
    <g id="nl-mail-stack" transform="translate(47 65) rotate(-12)" stroke-linejoin="round">
      <path fill="#ba7244" stroke="#2b2226" stroke-width="3" d="M0 0h139v75l-7 8H-5l-2-7z"/>
      <path fill="none" stroke="#ffce84" stroke-width="2" d="M0 71h136M0 76h132M0 80h126"/>
      <path fill="#ffde99" stroke="#673b32" stroke-width="2" d="M0 0h139v67H0z"/>
      <path fill="#efab60" stroke="#a46541" d="M0 67l69-43 70 43z"/>
      <path fill="#ffeabe" stroke="#b77343" d="M0 0h139L73 44h-9z"/>
      <circle cx="69" cy="41" r="12" fill="#9b322b" stroke="#55252a" stroke-width="3"/>
      <circle cx="68" cy="40" r="8" fill="#bc462b" stroke="#f2854f" stroke-width="2"/>
      <path fill="#751e26" d="M68 45c-14-10-2-13 0-8 2-5 14-2 0 8Z"/>
    </g>
    <g transform="translate(250 109) rotate(14)">
      <circle cx="9" cy="-22" r="18" fill="none" stroke="#162429" stroke-width="8"/>
      <circle cx="9" cy="-22" r="18" fill="none" stroke="url(#nl-honey)" stroke-width="4"/>
      <path d="M3-5h10l10 15-16 25-17-25z" fill="#3f9387" stroke="#163538" stroke-width="3"/>
      <path fill="#ffbf57" stroke="#532d28" stroke-width="2" d="M1-14H-40v-8h-6v8h-8v11H1z"/>
    </g>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-afloat" viewBox="0 0 320 150">
    <path fill="url(#nl-dusk)" d="M0 0H320V150H0Z"/>
    <use href="#nl-clouds" fill="#ffc582" y="10"/>
    <use href="#nl-sun" transform="translate(122 56) scale(.78)"/>
    <use href="#nl-ridge" fill="#904e53" y="7"/>
    <use href="#nl-grove" fill="#392f3a" y="67"/>
    <path fill="#35313c" d="M37 90V62L56 53 71 60V45H83V90ZM68 46L77 21 86 46Z"/>
    <path stroke="#ffbf76" stroke-width="2" d="M76 50v7M45 72v7M53 72v7M61 72v7"/>
    <path fill="url(#nl-water)" d="M0 89H320V150H0Z"/>
    <use href="#nl-ripples" y="90" fill="#de9462"/>
    <path fill="#1a3437" d="M151 117L179 144 257 150 275 116Z"/>
    <path fill="#cd8151" d="M187 114L171 127 195 128 182 141 231 136 213 133 229 117Z"/>
    <g transform="rotate(5 205 90)">
      <path fill="#542f32" d="M151 111V66L190 35 262 53V108Z"/>
      <path fill="#d37742" d="M150 64L190 37 220 71V110H150Z"/>
      <path fill="#232631" d="M131 72L189 29 251 26 275 57 218 68 188 36 144 72ZM214 40V17H226V42ZM167 109V78H183V109Z"/>
      <path fill="none" stroke="#e5a063" d="M132 72L189 29 251 26M202 36H251M208 45L259 41M217 53L265 47M220 62L270 52"/>
      <path fill="url(#nl-honey)" d="M183 51H194V63H183ZM190 77H212V95H190ZM236 71H249V93H236Z"/>
      <path stroke="#533035" d="M200 77V95M190 86H212M242 71V93"/>
      <path fill="#201f23" d="M130 74L147 66H219L224 75ZM136 105H228L275 98V111L227 116H136ZM140 72H144V106H140ZM216 72H220V110H216Z"/>
      <circle fill="url(#nl-glow)" r="24" cx="159" cy="80"/>
      <path fill="#fff6aa" d="M156 76H162V84H156Z"/>
      <path fill="none" stroke="#eee1ba" opacity=".6" stroke-width="4" d="M219 14Q214 8 231 9T270 -4"/>
    </g>
    <path stroke="#172830" fill="none" stroke-width="2" d="M146 98Q88 141 64 105L44 127"/>
    <use href="#nl-ripples" y="115" fill="#f7b267" opacity=".62"/>
    <use href="#nl-fir" transform="translate(6 -13) scale(1.8)" fill="#13232a"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-static" viewBox="0 0 320 150">
    <path fill="url(#nl-midnight)" d="M0 0H320V150H0Z"/>
    <use href="#nl-nightsky"/>
    <use href="#nl-nightsky" transform="translate(320 67) scale(-.8 -1)"/>
    <path fill="#fff7cf" d="M110 22a17 17 0 0 0 28 17 18 18 0 1 1-28-17"/>
    <use href="#nl-ridge" fill="#245058" y="10"/>
    <use href="#nl-grove" fill="#14333c" y="61"/>
    <path fill="url(#nl-water)" d="M0 87H320V150H0Z"/>
    <path fill="#172737" d="M0 58L97 67H188V72H93L0 66ZM44 63H58V110H44ZM136 70H143V96H136Z"/>
    <path stroke="#11202c" stroke-width="3" fill="none" d="M0 58L16 30 43 62 69 41 93 68 121 47 141 69 163 52 187 70M14 30L163 52"/>
    <g stroke="#0c1924">
      <path fill="none" stroke-width="6" d="M184 102L198 44H238L252 105M217 49V105"/>
      <path fill="none" stroke-width="2" d="M188 94L237 55M245 94L198 55M191 79H244"/>
      <path fill="#233847" d="M188 24H247V53L223 62H210L188 53Z"/>
      <path fill="#0e1f32" d="M181 25L215 10 253 25ZM182 51H251V55H182Z"/>
      <path fill="#517985" d="M189 26H199V50H189Z"/>
      <path d="M186 32H248M185 43H248"/>
    </g>
    <path stroke="#ace8e4" d="M198 56V94M202 61V97M205 60V92M209 64V97M201 96l-7-6M203 96l9-8" stroke-dasharray="6 3"/>
    <path fill="#f6c85e" d="M210 92H261L252 102H217ZM229 88V79H251V88Z"/>
    <path fill="#162432" d="M222 78L236 73H251L255 79ZM212 93L217 104H253L262 93Z"/>
    <circle fill="url(#nl-glow)" cx="230" cy="86" r="22"/>
    <use href="#nl-ripples" y="103" fill="#6ba3a2"/>
    <path fill="#091321" d="M0 150V91L77 129 320 146V150ZM0 73L130 150H100L0 88ZM37 82H51V150H37Z"/>
    <use href="#nl-post" transform="translate(295 -3) scale(1.8)"/>
    <use href="#nl-print"/>
  </symbol>
  <symbol id="nl-regatta" viewBox="0 0 320 150">
    <path fill="url(#nl-water)" d="M0 0H320V150H0Z"/>
    <path fill="#b6c9ae" d="M0 0H320V28Q156 69 0 24Z"/>
    <path fill="#365149" d="M0 13L77 24 194 18 282 4 320 13V0H0Z"/>
    <use href="#nl-ripples" fill="#92c6bd" y="49"/>
    <use href="#nl-ripples" fill="#e2dea8" y="17"/>
    <g id="nl-vn-paper">
      <path fill="#133438" d="M-57 1Q4 6 75-2L24 19-44 14Z"/>
      <path fill="#d06c3e" d="M-58-23L0-10 54-24 2 2Z"/>
      <path fill="#fff4c6" d="M-25-6L3-48 26-8 58-26 35 3H-37L-59-24Z"/>
      <path fill="#cfaf83" d="M3-48L26-8 0-2ZM-58-24L0-2-37 3Z"/>
      <path fill="#d48750" d="M0-2L58-26 35 3Z"/>
      <path stroke="#765c4d" opacity=".72" d="M-18-12L-6-30M-15-11L-3-29M-11-10L-4-21"/>
      <path fill="none" stroke="#eae0bc" d="M-64-1H-40M-57 5H-23M4 10H39M40 4H55"/>
    </g>
    <use href="#nl-vn-paper" transform="translate(87 46) scale(.43)"/>
    <use href="#nl-vn-paper" transform="translate(233 56) rotate(5) scale(.56)"/>
    <use href="#nl-vn-paper" transform="translate(57 95) rotate(6) scale(.66)"/>
    <use href="#nl-vn-paper" transform="translate(171 114) rotate(-6) scale(1.46)"/>
    <use href="#nl-ripples" y="117" fill="#58a7a0"/>
    <path fill="#172f31" d="M0 150V77L15 125 9 67 27 127 58 86 34 137 79 119 49 150ZM320 150H227L279 132 261 89 294 124 290 51 309 112 320 71Z"/>
    <use href="#nl-print"/>
  </symbol>
</svg>
`);
