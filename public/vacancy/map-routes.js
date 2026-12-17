(() => {
  'use strict';
  // The map shows the access point. Keep the precise work site for the crew
  // and the report, even when several roads leave by the same marker.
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
      return (window.VacancyWorld.broken(s,'depot')?'The depot is barred. Repair it in Town to use its stores. ':'')+beds;
    }
    if(id==='Motel office'&&c.displaced)return 'The last room flooded. Meet at the office to find dry rooms.';
    if(id==='Pumping station'&&s.survivors.some(p=>p.condition==='Stranded'))return 'A survivor is stranded at the pumps. Bring them home before the rescue deadline.';
    return point.note;
  }
  const bed='<path fill="#332d20" d="M0 0l118-40 92 24v13l-118 41L0 13Z"/>'+
    '<path fill="#624933" stroke="#b99664" stroke-width="4" d="M0 0l118-40 92 24-118 41Z"/>'+
    '<path fill="none" stroke="#cfb678" stroke-width="3" d="M21 6l118-40M72 20l118-41"/>'+
    [0,1].map(i=>'<g transform="translate('+(32+i*43)+' '+(i*12)+')">'+
      [0,1,2,3,4].map(j=>'<g transform="translate('+(j*23)+' '+(-j*8)+')">'+
        '<path fill="#496337" d="M0 1Q-14 0-13-15Q-2-15 0-4Q3-25 14-18Q16-4 0 1"/>'+
        '<path fill="#96ad57" d="M1 1Q-12-16-5-20L1-13 10-15Z"/></g>').join('')+'</g>').join('');
  function art(s){
    const c=s.colony;
    const svg=[
      c.garden&&'<g data-scene="beans" transform="translate(390 447)">'+bed+'</g>',
      c.garden>=2&&'<g data-scene="rows" transform="translate(505 482)">'+bed+'</g>',
      c.van&&'<g data-scene="van"><path fill="#514939" d="M878 730L971 704 993 746 910 770Z"/>'+
        '<path fill="#d9cdb1" stroke="#96866a" stroke-width="4" d="M878 730L976 705 1002 718 905 748Z"/>'+
        '<path stroke="#fff2b5" stroke-width="9" d="M910 755l17-5m50-14 14-4"/></g>',
      window.VacancyWorld.broken(s,'depot')&&'<g data-scene="barred" transform="translate(398 575)" stroke="#513a2a" stroke-width="5">'+
        '<path fill="#e3ba72" d="M0 0l93-36v20L0 20ZM0-36L93 0v20L0-16Z"/></g>',
      c.displaced&&'<g data-scene="flood"><path fill="#365967" fill-opacity=".72" d="M0 580Q320 530 580 590T1086 565V1448H0Z"/>'+
        '<path fill="none" stroke="#b2d0cc" stroke-width="5" stroke-linecap="round" opacity=".72" d="M130 594h112m95 49h88m211 52h140m-47-34h45M115 734h223m4 58h172m252 123h114M702 935h89M75 971h156"/></g>'
    ].filter(Boolean).join('');
    return svg?'<svg class="motel-changes" aria-hidden="true" viewBox="0 0 1086 1448">'+svg+'</svg>':'';
  }
  window.VacancyMap={pin,location,caption,note,art};
})();
