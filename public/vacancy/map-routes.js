(() => {
  'use strict';
  // The map shows the access point. Keep the precise work site for the crew
  // and the report, even when several roads leave by the same marker.
  const services={'Motel office':'news',Clinic:'housing',Garage:'armory',Courtyard:'depot',Diner:'bar'};
  const sites=new Map(window.VacancyCounty.map(f=>[f.id,f.place]));
  const county=m=>m.faction || (m.line && window.VacancyLine.story(m.line)?.faction);
  const location=m=>sites.get(county(m)) || m.location;
  function pin(m){
    const site=county(m);
    return site ? (site==='town-0'?'Ferry landing':'County roads') : m.location;
  }
  function caption(s,name,rescue){
    const c=s.colony;
    if(name==='Pumping station'&&rescue)return {label:'Pumps · Rescue',short:'Rescue'};
    if(name==='Motel office'&&c.displaced)return {label:'Office · Relocate',short:'Relocate'};
    if(name==='Motel office'&&c.settlement>1)return {label:'Office · Settlement '+c.settlement,short:'Office '+c.settlement};
    if(name==='Garage'&&c.van)return {label:'Garage · Van ready',short:'Van ready'};
    if(name==='Courtyard'){
      if(window.VacancyWorld.broken(s,'depot'))return {label:'Courtyard · Depot shut',short:'Depot shut'};
      if(c.garden>=2)return {label:'Kitchen garden',short:'Garden 2/2'};
      if(c.garden)return {label:'Courtyard · First bed',short:'Garden 1/2'};
    }
    return {label:name};
  }
  function note(s,id,point){
    const c=s.colony;
    if(id==='Garage'&&c.van)return 'The repaired supply van carries an extra crate on ferry runs.';
    if(id==='Courtyard'){
      const beds=c.garden>=2?'The shallow end now holds the colony kitchen garden. It produces one supply each midnight.':
        c.garden?'The first bed is planted. Finish one more garden shift for a supply each night.':point.note;
      const sign=window.VacancyWorld.roadSign(s,null,0);
      const project=sign.done?' The roadside sign is lit again. Bob kept every signature at the depot.':
        sign.visible&&!window.VacancyWorld.broken(s,'depot')?' Ask Bob about restoring the roadside sign.':'';
      return (window.VacancyWorld.broken(s,'depot')?'The depot is barred. Repair it in Town to use its stores. ':'')+beds+project;
    }
    if(id==='Motel office'&&c.displaced)return 'The last room flooded. Meet at the office to find dry rooms.';
    if(id==='Pumping station'&&s.survivors.some(p=>p.condition==='Stranded'))return 'A survivor is stranded at the pumps. Bring them home before the rescue deadline.';
    return point.note;
  }
  const bed=`<defs>
    <g id="vac-map-shoot">
      <path fill="#1a2e1c" d="M-20-10Q-15-21-5-11Q-13-32 7-28L6-12Q27-29 18-9L4 1-12-1Z"/>
      <path fill="#526537" d="M-3-2Q-22-8-16-18L-4-15 0-26 8-30 5-12 17-19 13-8Z"/>
      <path fill="#8c9d57" d="M0 0Q1-10 17-10L4-3ZM-7-7L-16-18-8-12-2-18 2-11Z"/>
      <path fill="#bebb68" d="M10-16L22-16 18-12ZM-5-17L-12-27-6-22ZM0-23L7-30 3-23Z"/>
    </g>
    <g id="vac-map-bed">
      <path fill="#0e1a1b" opacity=".54" d="M-12 20L54-6 212-6 194 16 142 27 97 52 44 42Z"/>
      <path fill="#4c392b" d="M0 0l118-40 92 24v13l-118 41L0 13Z"/>
      <path fill="#795336" d="M0 0l92 25v13L0 13Z"/>
      <path fill="#31271d" stroke="#ad8658" stroke-width="4" d="M0 0l118-40 92 24-118 41Z"/>
      <path stroke="#bb9353" fill="none" stroke-width="2" d="M2 7l27 7m10 2 21 6m49 4 54-19m26-8 19-7"/>
      <path stroke="#3b3225" fill="none" stroke-width="5" d="M6-61V13M89-24V39M206-65V0"/>
      <path stroke="#d7b37a" stroke-width="2" fill="none" d="M4-61V13M87-26V39M204-65V0M6-50Q45-19 89-18Q138-20 204-56"/>
      ${[0,1].map(i=>[4,3,2,1,0].map(j=>{
        const height=[.79,1,.9,1.36,.82][(j+2*i)%5];
        return `<use href="#vac-map-shoot" transform="translate(${28+44*i+23*j} ${2+i*12-j*8}) scale(${(i+j)%2?-1:1} ${height})"/>`;
      }).join('')).join('')}
    </g>
  </defs>`;
  // Same enamel panel on the workbench and over the painted roadside sign.
  // Local coordinates 270 × 100, left edge at the M end.
  function signFace(stage){
    const bright=stage===3;
    const letters='M22 76V27L41 58 60 27V76M95 26C70 26 70 76 95 76S120 26 95 26ZM129 27H163M146 27V76M209 27H181V76H209M181 51H203M228 27V76H251';
    return '<rect x="2" y="2" width="266" height="96" rx="13" fill="'+(bright?'#612829':stage===2?'#f0d8a4':'#c8a67a')+'" stroke="'+(stage?'#f4bb65':'#836850')+'" stroke-width="5"/>'+
      '<rect x="9" y="9" width="252" height="82" rx="9" fill="none" stroke="'+(bright?'#ffd598':'#644739')+'" stroke-width="3"/>'+
      (bright?'<path d="'+letters+'" stroke="#fa4331" stroke-width="17" fill="none" opacity=".7"/>':'')+
      '<path d="'+letters+'" fill="none" stroke="'+(bright?'#ffe2a6':stage===2?'#ac3528':'#854c38')+'" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  function signStage(s){return Math.floor((s.colony.roadSign?.payments.length||0)/2);}
  // All paths are in the original paintings’ coordinates. The foreground
  // badges may be clamped on a phone, but the light sources never move.
  const wrap=(name,w,h,body)=>
    `<svg class="map-living ${name}" aria-hidden="true" focusable="false" viewBox="0 0 ${w} ${h}">${body}</svg>`;

  const light=(cx,cy,rx,ry,paint='window')=>
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#vac-map-${paint})"/>`;
  const lighting=`<defs>
    <radialGradient id="vac-map-window">
      <stop stop-color="#fff2bd" stop-opacity=".77"/>
      <stop offset=".24" stop-color="#ffbe58" stop-opacity=".51"/>
      <stop offset=".64" stop-color="#f48334" stop-opacity=".21"/>
      <stop offset="1" stop-color="#db5f2e" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vac-map-neon">
      <stop stop-color="#ffb36c" stop-opacity=".96"/>
      <stop offset=".47" stop-color="#ff4f32" stop-opacity=".5"/>
      <stop offset="1" stop-color="#fb2622" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="vac-map-flood" x2=".16" y2="1">
      <stop stop-color="#538691" stop-opacity=".58"/>
      <stop offset=".45" stop-color="#255461" stop-opacity=".83"/>
      <stop offset="1" stop-color="#122d3e" stop-opacity=".93"/>
    </linearGradient>
  </defs>`;

  // Broken streaks through the ruts in the pavement, rather than a solid
  // spotlight. The widest gaps are where the concrete is dry.
  const tarmac=`<path d="M812 850l-29 6m47 2-17 4m9 10-49 12m69-6-18 4m-12 17-21 5m37-4-51 11m38 4-6 2m16 15-27 7m17 9-18 5m23 14-36 10m21 4-14 4M176 754l-36 9m30 2-51 12m89-36-16 4M287 291l-25 7m-11 8-19 5" stroke="#ffdda2" stroke-linecap="round" stroke-width="4" fill="none"/>`;
  const lamps=`<g class="yard-lamps">
    ${[[229,207],[452,116],[579,110],[695,146],[995,202],[1075,218],[164,561],[816,682]]
      .map(([x,y])=>light(x,y,65,87)+`<ellipse cx="${x}" cy="${y}" rx="6" ry="9" fill="#fff5c2"/>`).join('')}
    <path d="M133 219l79-21v43l-79 25ZM245 200l22-4v32l-22 6ZM353 149l17-5v28l-17 5ZM666 129l27 5v27l-27-4ZM786 175l74 14v48l-74-9ZM4 563l239-57v96L5 664Z" fill="#ffbf6a" opacity=".28"/>
    ${light(177,235,106,73)+light(831,219,127,95)+light(131,596,192,140)+light(867,703,151,103)}
    ${light(246,309,113,22)+light(811,910,62,163)+light(155,752,124,43)}
    <g class="yard-glints">${tarmac}</g>
  </g>`;

  function ripples(spots){
    return spots.map(([x,y,r,delay])=>
      `<g transform="translate(${x} ${y})"><ellipse class="yard-drop" style="animation-delay:-${delay}s" rx="${r}" ry="${r/4}" fill="none" stroke="#ffedc0" stroke-width="2.5" /></g>`).join('');
  }
  // The swimming pool is drained. Only the dark puddle in its bottom
  // catches raindrops. The garden subsequently covers that puddle.
  const pool=`<g class="yard-glints">
    <path d="M549 514h12m25-5h9m-15 8h18m8 5h31m-70 13h19m33-4h7" stroke="#fbe4a9" stroke-width="3" stroke-linecap="round" fill="none"/>
  </g>`+ripples([[586,523,26,.9],[623,515,21,2.3]]);
  const runoff=ripples([[459,1018,38,1.7],[510,1039,26,.1],[973,1031,31,2.5],[800,896,29,.75],[573,1245,44,1]]);
  const kitchen=`<g transform="translate(120 332)">
    <path class="yard-steam" d="M-13 0Q-42-29-12-51T-54-119Q14-105 5-66T10 0Z" fill="#dee3d4"/>
    <path class="yard-steam" style="animation-delay:-2.1s" d="M-7 0Q-31-15-17-47C-4-82-49-86-29-135Q-16-105-2-93Q29-73 8-48T7 0Z" fill="#fff4d5"/>
  </g>
  <g transform="translate(170 614)">
    <path class="yard-simmer" d="M-6 0C-27-19 4-29-16-46Q12-40-1-20T3 0Z" fill="#fff6dc"/>
  </g>`;

  const van=`<g data-scene="van">
    <linearGradient id="vac-map-beam" x1="1" y1="0" x2=".15" y2=".8">
      <stop stop-color="#ffd380" stop-opacity=".64"/>
      <stop offset="1" stop-color="#ffc57e" stop-opacity="0"/>
    </linearGradient>
    <g class="yard-lamps">${light(943,813,62,53)+light(887,803,49,41)}
      <path fill="#fff5c3" d="M879 795l15 3v11l-15-2ZM933 803l14 3v14l-14-2Z"/>
      <path fill="url(#vac-map-beam)" d="M883 803L665 933l94 15Z"/>
      <path fill="url(#vac-map-beam)" d="M943 813L729 989l122-41Z"/>
    </g>
  </g>`;
  const signGlow=`<g class="yard-neon">
    <g transform="translate(240 954) rotate(-19)">${light(0,0,233,136,'neon')}</g>
    ${light(282,1266,130,167,'neon')+light(450,1027,121,38,'neon')}
    <path d="M353 1288l-73 26m30 7-26 9m24 8-39 11m201-336-51 11m72 3-31 6m39 4-20 4" stroke="#ff916b" stroke-width="6" stroke-linecap="round"/>
  </g>`;
  // Follow the pool rim and the buildings' footprints, leaving the people
  // at the gate, the diner counter and the roadside sign above water.
  const flood=`<g data-scene="flood">
    <path fill="url(#vac-map-flood)" stroke="#aecfca88" stroke-width="4"
      d="M325 416L479 352Q513 339 547 345L821 423Q857 440 801 481L658 558 566 587Q563 509 533 529L519 552 486 557Q443 471 410 554L335 451Z
      M0 725Q223 679 282 602Q317 578 413 620Q487 606 540 637L692 699V744L812 790Q877 828 969 824L1060 797 1086 819V1448H0Z
      M66 978Q60 931 105 919L120 831Q144 781 184 800L181 881 335 846Q392 838 379 883L372 940 224 1010V1084L213 1090V1019L182 1030 179 1102 105 1118 102 1076 84 1074Z"
      fill-rule="evenodd"/>
    <g class="yard-tide" fill="none" stroke="#b2d0cc" stroke-width="4" stroke-linecap="round" opacity=".64">
      <path d="M369 430l42 1 6 4 57-4m88-23 39 1 9 3 32-4M604 495l53 4 15-4 41-1M348 651l39 1 13-3 20 1M117 756l74 9 22-3 86-2m43 32 108-1 34 7 30-4m328 121 38-7M702 935l50 5 41-5M550 1150l53 3 57-3m36-26h107m-522 215h56"/>
      <path stroke-width="2" d="M302 723h157m-66 10h22m232 190h78m-20 92h180M399 896h74m-64 14h78M121 1280h174m680-50h89M814 860h138"/>
    </g>${ripples([[598,467,65,1],[515,669,77,2],[771,852,92,.5],[929,1090,64,2.4],[500,1242,93,.12]])}
  </g>`;
  function art(s){
    const c=s.colony;
    const stage=signStage(s);
    const atmosphere=wrap('motel-air',1086,1448,
      lighting+(c.displaced?'':lamps+kitchen+runoff+(stage===3?signGlow:''))+
      (c.displaced||c.garden>=2?'':pool));
    const changes=[
      !c.displaced&&stage>0&&'<g data-scene="roadside-'+stage+'" transform="matrix(1 -.34 .04 1 104 952)">'+signFace(stage)+'</g>',
      c.garden&&bed+'<use href="#vac-map-bed" data-scene="beans" transform="translate(390 447)"/>',
      c.garden>=2&&'<use href="#vac-map-bed" data-scene="rows" transform="translate(505 482)"/>',
      c.van&&van,
      window.VacancyWorld.broken(s,'depot')&&'<g data-scene="barred" transform="translate(398 575)" stroke="#513a2a" stroke-width="5">'+
        '<path fill="#e3ba72" d="M0 0l93-36v20L0 20ZM0-36L93 0v20L0-16Z"/></g>',
      c.displaced&&flood
    ].filter(Boolean).join('');
    return '<div class="yard-grade" aria-hidden="true"></div>'+atmosphere+(changes?wrap('motel-changes',1086,1448,changes):'');
  }

  // The county is a field chart. Follow the river bend by bend with two
  // discontinuous lines of foam. Break the current at the ferry road.
  const river='M847-12C885 120 1072 145 1106 275C1125 354 1044 405 1134 477Q1189 511 1150 544M1139 597C1118 646 1260 670 1172 787C1100 882 905 923 951 1100';
  const trees=`<path d="M0 0l-9-1 5-6-3-1 4-5-3-1L0-28 6-14l-3 1 5 5-4 1 6 6Z" fill="#445f48"/><path d="M1-25L0 3" stroke="#372f25" stroke-width="2"/>`;
  function copse(x,y){
    return `<g transform="translate(${x} ${y})" opacity=".7"><path d="M-42 8l29-4-12 6 48-8-15 5 30-6" fill="none" stroke="#71684c" stroke-width="2"/>
      <g transform="translate(-21 4) scale(.88)">${trees}</g><g transform="translate(0 -1) scale(1.38)">${trees}</g>
      <g transform="translate(19 3) scale(1.01)">${trees}</g><g transform="translate(34 0) scale(.7)">${trees}</g></g>`;
  }
  const countyInk=`<defs>
    <radialGradient id="vac-map-beacon">
      <stop stop-color="#fff7c9"/><stop offset=".23" stop-color="#ffce78" stop-opacity=".94"/>
      <stop offset=".52" stop-color="#ffad52" stop-opacity=".43"/><stop offset="1" stop-color="#ec9b41" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g fill="none" stroke-linecap="round">
    <path d="${river}" stroke="#2c7673" stroke-width="29" stroke-opacity=".26"/>
    <path class="atlas-flow" d="${river}" stroke="#fffbdc" stroke-width="3" stroke-dasharray="32 7 8 29 12 62"/>
    <path class="atlas-flow" transform="translate(-8 1)" d="${river}" stroke="#fffbdc" stroke-width="2" stroke-dasharray="11 23 5 51"/>
    <path d="M0 467C151 441 183 589 327 595S498 529 626 601S807 500 966 522Q1032 533 1140 558" stroke="#315b51" stroke-opacity=".44" stroke-width="4"/>
  </g>
  ${[[246,220],[480,422],[187,744],[879,215],[949,571],[565,960],[1290,544],[563,148],[771,942],[1050,761],[1253,151]].map(([x,y])=>copse(x,y)).join('')}
  <g class="atlas-compass" transform="translate(611 424) rotate(-10)" fill="#6f593b" opacity=".74">
    <circle r="59" fill="none" stroke="#6f593b" stroke-width="3" stroke-dasharray="1 5"/>
    <circle r="52" fill="none" stroke="#6f593b" stroke-width="2"/>
    <path d="M-67 0L-8-8 0-69 8-8 67 0 8 8 0 69-8 8Z" fill="#eee4bd" stroke="#6f593b" stroke-width="2"/>
    <path d="M0-68L8-8 0 0ZM0 68L-8 8 0 0ZM-68 0L-8-8 0 0ZM68 0L8 8 0 0Z"/>
    <circle r="6" fill="#ac522d"/>
    <path d="M-7-77V-100L7-77V-100" stroke="#6f593b" stroke-width="4" fill="none"/>
  </g>
  <g class="atlas-beacons">
    ${[[464,738],[475,730],[794,366],[775,378],[1028,239],[1145,590],[705,800],[939,709]].map(([x,y])=>light(x,y,42,42,'beacon')).join('')}
  </g>`;
  function regionArt(){
    return wrap('county-ink',1440,1080,countyInk);
  }
  window.VacancyMap={services,pin,location,caption,note,art,regionArt,signFace,signStage};
})();
