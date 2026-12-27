// Lamp Row. The distant ridge stays put as plots, wires and the footpath
// move together. Only the lots and names come from the current motel.
(() => {
  'use strict';
  const esc = value => String(value).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const use = (id,x,y,scale=1) => `<use href="#vhr-${id}" transform="translate(${x} ${y}) scale(${scale})"/>`;

  function horizon(s) {
    const hour = Math.floor(ColonyCalendar.civil(s.minute,s)/60)%24;
    if (hour < 6 || hour >= 20) return 'night';
    if (hour < 8) return 'dawn';
    return hour >= 17 ? 'dusk' : 'day';
  }

  // A single set of SVG stamps serves the entire road, including its ends.
  function scenery(time) {
    const stars = time === 'night' ? Array.from({length:72},(_,i) =>
      `<circle cx="${i*277%1100}" cy="${3+(i*i*3+i*17)%81}" r="${i%7===0 ? 1.4 : .66}"/>`).join('') : '';
    return `<svg class="vhr-ridge" viewBox="0 0 1100 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="vhr-sky" x2="0" y2="1">
          <stop stop-color="var(--sky)"/><stop offset=".68" stop-color="var(--haze)"/><stop offset="1" stop-color="var(--rim)"/>
        </linearGradient>
        <radialGradient id="vhr-aura">
          <stop stop-color="var(--sun)" stop-opacity=".55"/><stop offset="1" stop-color="var(--sun)" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="vhr-wick">
          <stop stop-color="#fffcbe"/><stop offset=".22" stop-color="#ffbf53" stop-opacity=".55"/><stop offset="1" stop-color="#ff993a" stop-opacity="0"/>
        </radialGradient>
        <g id="vhr-cloud" fill="var(--rim)">
          <path d="M0 0Q22-6 43-7Q63-18 81-14Q110-23 137-9L162-8L229 1L138 0L83 4Z"/>
          <path d="M-19 7L79 5L49 8H-19M141-14L210-12L170-11Z"/>
        </g>
        <g id="vhr-pine">
          <path fill="currentColor" d="M0-113L-10-89L-5-90L-16-72L-7-76L-22-55L-13-57L-28-36L-13-41L-34-18L-4-24L-3 0H3L4-22L31-15L20-28L25-25L12-42L28-35L13-57L19-53L8-72L16-69L5-89L9-88Z"/>
          <path fill="var(--needle)" opacity=".7" d="M0-113L-10-89L-5-90L-16-72L-7-76L-22-55L-8-61L-1-69L-10-68L-1-79L-7-78L-1-90ZM-5-52L-11-52L-28-36L-19-39L-11-46L-15-45Z"/>
        </g>
        <g id="vhr-tuft">
          <path fill="var(--pine)" d="M0 0L-7-8L1-5L0-17L4-8L9-20L8-7L19-14L14-4L22-7L18-1Z"/>
          <path fill="var(--needle)" d="M6-4L9-20L4-9L0-17L5-3ZM13-7L19-14L14-4Z"/>
          <path fill="var(--bloom)" d="M7-22h4v3H7zM15-14h4v3h-4zM-2-18h3v3h-3z"/>
        </g>
        <g id="vhr-wood">
          <path fill="#604734" d="M0 0l54-2v12L0 11z"/>
          <path fill="#d29c60" d="M0 0l54-2 9-4-55 2z"/>
          <path fill="#98643c" d="M54-2l9-4V5l-9 5z"/>
          <path stroke="#93663e" fill="none" d="M2 3l19 1 10-2M50 6l-29 2"/>
        </g>
        <g id="vhr-frame">
          <path fill="#59402e" d="M-4 0L-3-38L0-42L4-38V0Z"/>
          <path fill="#ce9f68" d="M-4 0L-3-38L0-42V-2Z"/>
          <path fill="#a95738" d="M-4-33L4-36V-30L-4-27Z"/>
        </g>
        <g id="vhr-plot">
          <ellipse cx="136" cy="218" rx="115" ry="9" fill="#1c2926" opacity=".48"/>
          <path fill="var(--dirt)" d="M31 218L68 182L228 182L262 218L242 223L175 220L122 224Z"/>
          <path fill="none" stroke="#e9d89f" stroke-width="1.6" stroke-dasharray="6 4" d="M39 216L68 184H225L254 216Z"/>
          <path d="M68 152Q146 171 225 152L254 187M68 152L39 187" fill="none" stroke="#56422d" stroke-width="2"/>
          ${use('frame',68,185)}${use('frame',225,185)}${use('frame',254,220)}${use('frame',39,220)}
          ${use('wood',48,204)}${use('wood',56,210)}${use('wood',52,196)}
          <path stroke="#54362b" stroke-width="6" d="M193 180l-5 33m36-33 6 34M197 181l6 33m17-33-6 30"/>
          <path stroke="#d49f57" stroke-width="7" d="M180 182l56-1"/>
          <path stroke="#553d31" stroke-width="8" d="M128 212v-85M170 212v-85"/>
          <path stroke="#bd8961" stroke-width="2" d="M125 211v-86M167 211v-86"/>
          <path fill="#62402f" d="M100 126h98v66h-98z"/>
          <rect x="100" y="122" width="98" height="66" rx="3" stroke="#ebc780" stroke-width="3" fill="#23433d"/>
          <path stroke="#bd9764" fill="none" d="M105 127h88v56h-88z"/>
          <path fill="none" stroke="#f1e2be" stroke-width="3" stroke-linejoin="round" d="M121 154l24-18 24 18M127 150v23h36v-23M140 173v-14h10v14"/>
          <path fill="#ebc780" d="M109 131h3v3h-3zM186 131h3v3h-3zM109 176h3v3h-3zM186 176h3v3h-3z"/>
        </g>
        <g id="vhr-verge">
          <path fill="var(--pine)" d="M0 310L19 307L41 313L61 311L121 317L183 315L237 311L256 314L285 308L300 310V340H0Z"/>
          <path fill="var(--shade)" d="M0 327L38 324L113 331L149 328L240 332L277 325L300 327V340H0Z"/>
          <path fill="var(--dirt)" d="M10 279l30-2-9 4H12zM281 262h-27l8-3h14zM236 302l16-5 6 5zM48 293h14l-5-3h-6z"/>
          ${use('tuft',12,321,1.25)}${use('tuft',42,318,.76)}${use('tuft',246,324,1.15)}${use('tuft',268,319,.8)}
        </g>
        <g id="vhr-lamp">
          <path d="M0 224L-4 222L-2 15H3L5 224Z" fill="var(--post)"/>
          <path stroke="var(--beam)" stroke-width="2" d="M-3 212L-1 16"/>
          <path d="M-11 23h22v4h-22zM-8 18h3v5h-3zM5 18h3v5H5zM-4 56l-18 17V58h2v10l16-16zM-23 57h23v4h-23z" fill="var(--post)"/>
          <path fill="#653e29" d="M-23 63l-9 8h19z"/>
          <path fill="#ffde86" d="M-29 71h13l-2 12h-9z"/>
          <path stroke="#302621" stroke-width="2" fill="none" d="M-29 71h13l-2 12h-9z"/>
          <circle class="vhr-glow" fill="url(#vhr-wick)" cx="-22" cy="76" r="37"/>
        </g>
      </defs>
      <path fill="url(#vhr-sky)" d="M0 0h1100v175H0z"/>
      <g fill="#ffedc1">${stars}</g>
      <circle cx="475" cy="56" r="100" fill="url(#vhr-aura)"/>
      <circle cx="475" cy="56" r="${time==='night' ? 15 : 21}" fill="var(--sun)"/>
      <g class="vhr-clouds" opacity=".5">${use('cloud',90,34,.81)}${use('cloud',286,68,.63)}${use('cloud',471,76,.8)}${use('cloud',638,39,.58)}${use('cloud',800,72,1.15)}</g>
      <path fill="var(--far)" d="M0 97L116 37L196 82L254 67L325 92L382 77L468 105L563 57L626 90L713 59L751 80L841 43L922 73L991 54L1100 84V210H0Z"/>
      <path fill="var(--rim)" opacity=".28" d="M325 92L382 77L377 81L411 98L379 86ZM468 105L563 57L540 78L531 77L501 98ZM642 85L713 59L699 76L683 73L657 85ZM751 80L841 43L818 61L795 66L776 86Z"/>
      <path fill="var(--near)" d="M0 117L85 74L138 102L188 91L245 127L357 90L432 122L496 118L561 100L615 109L712 88L794 124L914 85L985 104L1070 91L1100 94V182H0Z"/>
      <g color="var(--forest-edge)">
        ${Array.from({length:55},(_,i)=>use('pine',i*21,172,.31+((i*11)%17)*.014)).join('')}
      </g>
      <path fill="var(--forest-edge)" d="M0 151Q99 132 222 155T491 145T796 154T1100 144V223H0Z"/>
    </svg><div class="vhr-road" aria-hidden="true"></div>`;
  }

  function frontage(p,actor,time,selected,index) {
    const {built,design,hearth}=p.home;
    const lot = Number(p.home.lot);
    const stars = built ? Number(p.home.starCount ?? p.home.stars.length) : 0;
    const own = p.id === (actor?.id ?? actor);
    const name = esc(p.name);
    const label = built ? (own ? 'Your cabin' : 'Visit cabin') : (own ? 'Build free' : 'Reserved');
    const position = String(lot).padStart(2,'0');
    const house = built ? VacancyHomeArt.cottage(design,{
      night:time==='night'||time==='dusk', hearth, stars, uid:'street-'+lot
    }) : '';
    const starsLabel = stars > 0 ? `<span class="vhr-stars" aria-label="${stars} visitor stars">★ ${stars}</span>` : '';
    const plot = `<span class="vhr-facade" aria-hidden="true">${house}</span>
      <span class="vhr-plaque">
        <span class="vhr-number">${position}</span>
        <span class="vhr-owner"><bdi>${name}</bdi><small>${label} ${starsLabel}</small></span>
        ${built || own ? '<span class="vhr-enter" aria-hidden="true"></span>' : ''}
      </span>`;
    return `<div class="vhr-lot${own?' vhr-mine':''}" data-lot="${lot}" data-index="${index}"${lot===selected?' aria-current="true"':''}>
      <svg viewBox="0 0 300 340" preserveAspectRatio="none" aria-hidden="true">
        <g color="var(--pine)">${use('pine',13,206,1+(lot%3)*.25)}${use('pine',277,201,1.5-(lot%4)*.13)}${use('pine',246,192,.88)}</g>
        <path stroke="var(--shade)" fill="none" stroke-width="1.6" d="M0 27Q69 60 150 55T300 27M0 27Q92 42 146 40T300 27"/>
        <path fill="var(--pine)" d="M0 189L29 202L73 195L154 211L221 188L283 196L300 189V218L213 220L65 210L0 218Z"/>
        <path fill="var(--shade)" d="M0 222h231l63-8-13 14-56 4-112-4-34 2-79-4Z" opacity=".59"/>
        <path fill="var(--dirt)" d="M123 218h54l17 15 21 15-46 11-76-7 28-17 2-9Z"/>
        <path fill="var(--stone)" d="M134 225h37l8 3-6 4-45-2ZM126 233l45 1 11 5-57-2ZM116 240l57 1 10 4-69-1Z"/>
        ${use('lamp',0,0)}
        ${use('lamp',300,0)}
        ${!built ? use('plot',0,0) : ''}
        ${use('tuft',11,234,1.07)}${use('tuft',27,239,.64)}${use('tuft',259,230,1.08)}${use('tuft',282,239,.85)}
        ${own&&!built ? '<circle cx="172" cy="145" r="12" fill="#f0c472"/><path stroke="#24443d" stroke-width="3" d="M166 145h12m-6-6v12"/>' : ''}
        ${use('verge',0,0)}
      </svg>
      ${built || own
        ? `<button class="vhr-porch" type="button" data-action="lamp-visit" data-id="${lot}" aria-label="${label}, ${name}, lot ${lot}${stars ? ', '+stars+' visitor stars' : ''}">${plot}</button>`
        : `<div class="vhr-porch vhr-reserved">${plot}</div>`}
    </div>`;
  }

  function end(side) {
    return `<div class="vhr-end vhr-${side}" aria-hidden="true">
      <svg viewBox="0 0 300 340" preserveAspectRatio="none" color="var(--pine)">
        ${use('pine',110,214,1.65)}${use('pine',147,211,.92)}${use('pine',230,211,1.53)}${use('pine',190,218,1.1)}
        ${use('pine',265,220,1.1)}${use('tuft',181,228)}${use('tuft',272,224)}${use('verge',0,0)}
      </svg>
    </div>`;
  }

  function view(s,actor,selectedLot) {
    const row = VacancyHomes.row(s);
    const time = horizon(s);
    const target = row.find(p=>p.home.lot===Number(selectedLot)) || row.find(p=>p.id===(actor?.id ?? actor)) || row[0];
    const selected = target?.home.lot;
    const arrows = row.length < 2 ? '' : [-1,1].map(dir =>
      `<button class="vhr-pan" type="button" data-action="lamp-pan" data-id="${dir}" aria-label="${dir<0?'Previous':'Next'} lot"
        ${target===row[dir<0?0:row.length-1] ? 'disabled' : ''}><span aria-hidden="true"></span></button>`).join('');
    return `<section class="vhr-street vhr-${time}" aria-label="Lamp Row">
      ${scenery(time)}
      <div class="vhr-scroll" tabindex="${row.length>1 ? 0 : -1}" role="group" aria-label="Cabins. Use left and right arrows to move along the road.">
        ${end('start')}${row.map((p,i)=>frontage(p,actor,time,selected,i+1)).join('')}${end('finish')}
      </div>
      ${arrows}
      ${row.length>1 ? `<span class="vhr-position" role="status">${row.indexOf(target)+1} / ${row.length}</span>` : ''}
    </section>`;
  }

  function road(container) {
    return container?.matches?.('.vhr-scroll') ? container : container?.querySelector('.vhr-scroll');
  }

  // End caps measure half a viewport less half a lot, so the first and last
  // lots can both be centered. Read rendered dimensions to handle rotation.
  function current(container) {
    const strip = road(container);
    const first = strip?.querySelector('.vhr-lot');
    if (!first) return null;
    const count = strip.childElementCount - 2;
    const pitch = count > 1 ? (strip.scrollWidth-strip.clientWidth)/(count-1) : 0;
    const index = pitch ? Math.round(strip.scrollLeft/pitch) : 0;
    const slot = pitch ? strip.children[Math.max(0,Math.min(count-1,index))+1]
      : (strip.querySelector('[aria-current]') || first);
    return Number(slot.dataset.lot);
  }

  function mark(strip,slot) {
    const before = strip.querySelector('[aria-current]');
    if (before === slot) return;
    before?.removeAttribute('aria-current');
    slot.setAttribute('aria-current','true');
    const position = strip.parentElement.querySelector('.vhr-position');
    if (position) position.textContent = slot.dataset.index+' / '+(strip.childElementCount-2);
    for (const arrow of strip.parentElement.querySelectorAll('.vhr-pan')) {
      arrow.disabled = !sibling(slot,Number(arrow.dataset.id));
    }
  }

  function sibling(slot,direction) {
    const next = direction < 0 ? slot.previousElementSibling : slot.nextElementSibling;
    return next?.matches('.vhr-lot') ? next : null;
  }

  function toLot(strip,slot,animated) {
    if (!slot) return null;
    const smooth = animated && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const left = slot.offsetLeft + (slot.offsetWidth-strip.clientWidth)/2;
    if (smooth && strip.scrollTo) strip.scrollTo({left,behavior:'smooth'});
    else strip.scrollLeft = left;
    mark(strip,slot);
    return Number(slot.dataset.lot);
  }

  function pan(container,direction) {
    const strip = road(container);
    const slot = strip?.querySelector(`[data-lot="${current(strip)}"]`);
    return slot ? toLot(strip,sibling(slot,Number(direction)) || slot,true) : null;
  }

  function focus(container,lot,animated=false) {
    const strip = road(container);
    if (!strip) return null;
    if (!strip.dataset.bound) {
      strip.dataset.bound='1';
      strip.addEventListener('scroll',()=>{
        const slot = strip.querySelector(`[data-lot="${current(strip)}"]`);
        if (slot) mark(strip,slot);
      },{passive:true});
      strip.parentElement.addEventListener('keydown',event=>{
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const number = event.key==='Home' ? strip.children[1]?.dataset.lot
          : event.key==='End' ? strip.children[strip.childElementCount-2]?.dataset.lot
          : pan(strip,event.key==='ArrowLeft'?-1:1);
        const slot = strip.querySelector(`[data-lot="${number}"]`);
        if (slot) {
          if (event.key==='Home'||event.key==='End') toLot(strip,slot,true);
          (slot.querySelector('button') || strip).focus({preventScroll:true});
        }
      });
    }
    return toLot(strip,strip.querySelector(`[data-lot="${Number(lot)}"]`) || strip.querySelector('[aria-current]') || strip.querySelector('.vhr-lot'),animated);
  }

  globalThis.VacancyHomeStreet = {view,focus,current,pan};
})();
