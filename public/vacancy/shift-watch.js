// People on the street come from departed crews. A pledge, an unfilled
// crossing or an assistant at the motel must never put a body in the field.
(() => {
  'use strict';
  const jobs=new Map(window.ColonyEngine.MISSIONS.map(m=>[m.id,m]));
  const colours=[0xe8a039,0x479b95,0xd96341,0x6e95ae,0x96a554,0xdbc495];
  const dutyTools={
    water0:'pail',water1:'cloth',water2:'lamp',water3:'notes',
    talk:'notes',load:'crate',route:'lamp',repair:'tool',intake:'tool',
    lookout:'lamp',brace:'tool',rescue:'lamp',assist:'cloth'
  };
  // The station has a gate, an intake and a lookout on the catwalk.
  // Role order is chosen by the crew and does not determine the post.
  const stationPosts={intake:0,brace:1,lookout:2,rescue:2};
  const facing={pail:1.27,notes:.92,tool:.85,cloth:1.03,crate:1.03};
  const campTools={meal:'pail',pantry:'crate',garden:'pail',clinic:'tool',install:'tool'};
  const colourFor=p=>colours[((p?.keyNo||1)-1)%colours.length]||colours[0];
  const jacket=p=>'<i class="watch-swatch" aria-hidden="true" style="--coat:#'+colourFor(p).toString(16)+'"></i>';
  function roster(s,place,missionId){
    const workers=[];
    const add=(id,role,m)=>{
      const who=s.survivors.find(p=>p.id===id);
      if(!who||who.condition!=='Ready')return;
      workers.push({
        coat:colourFor(who),
        tool:dutyTools[role]||campTools[m.id]||(m.delivery?'crate':'lamp'),
        post:place==='Pumping station'?stationPosts[role]:undefined
      });
    };
    for(const run of Object.values(s.runs)){
      if(run.phase!=='active'||(missionId&&missionId!==run.missionId))continue;
      const m=jobs.get(run.missionId);
      if(!m)continue;
      if(m.id==='depot'&&place==='Garage'){
        for(const id of run.assistants)add(id,'assist',m);
      }
      if(window.VacancyStreet.siteFor(m)!==place)continue;
      for(const player of run.crew)add(player.playerId,player.role,m);
    }
    return workers;
  }

  // Foot positions on walkable surfaces, in model metres. The street camera
  // shows the front row if several assignments share the same counter.
  const marks={
    'Cistern':[[1.15,0,2.66],[-.31,0,3.29],[2.7,0,2.31],[-1.85,0,3.24]],
    'County depot':[[-.71,0,4.15],[1.18,0,3.28]],
    'Ferry landing':[[3.77,1.045,3.94],[4.83,1.045,2.37]],
    'Pumping station':[[-.61,1.285,.87],[1.81,1.285,.91],[-1.86,1.245,5.23]],
    'Clinic':[[.55,0,2.25]],
    'Diner':[[-.52,0,3.37],[1.21,0,3.12]],
    'Courtyard':[[-1.59,0,5.41]],
    'Garage':[[.72,0,3.91],[2.53,0,2.51],[-1.49,0,4.61],[-3.12,0,4.32]],
    'Motel office':[[.68,0,3.84],[2.16,0,3.58],[-.91,0,4.23],[3.57,0,3.63]]
  };
  function build(place,staff,kit) {
    const {box,tube,beam,pose,shade}=kit;
    const steel=0x293939,strap=0x674330,brass=0xf5b752,canvas=0xf3e0af;
    const line=marks[place]||[];
    for(const [i,{coat,tool,post}] of staff.slice(0,line.length).entries()){
      const [x,y,z]=line[post??i];
      const angle=facing[tool]??(x>0?-1.34:.57);
      const turn=pose(x,z,angle);
      const lamp=tool==='lamp',packing=tool==='crate'||tool==='cloth',reading=tool==='notes';
      const body=[6,x,y,z],head=[7,x,y+1.47,z];
      if(!y)shade(x,z,.77,.43,.91);
      else box(x,y+.008,z,.55,.017,.26,0x49382d);
      // Boots and trouser cuffs stay on the deck. The shoulders rise gently
      // under the cape. Both hands move with their props about the shoulder.
      for(const side of [-1,1]){
        const u=x+side*.14,w=z+side*.07;
        box(u,y+.105,w-.025,.192,.204,.319,0x202e2b);
        tube([u,y+.19,w],[u,y+.81,z],.089,.124,0x34434a,7);
        tube([u,y+.2,w],[u,y+.25,w],.102,.1,strap,7);
        const arm=side===1||packing?[tool==='tool'?10:9,x,y+1.28,z]:body;
        const handX=x+side*(packing?.31:.382);
        const handZ=z-(packing?.31:side===1?.39:.16);
        const handY=y+(packing?1:side===1&&(reading||tool==='tool')?1.24:.88);
        const elbow=[x+side*.365,y+1.03,z-.11];
        tube([x+side*.201,y+1.28,z],elbow,.136,.117,coat,7,0,arm);
        tube(elbow,[handX,handY,handZ],.114,.091,coat,7,0,arm);
        box(handX,handY,handZ,.148,.164,.156,strap,0,arm);
        if(side===-1)continue;
        if(tool==='tool'){
          beam([handX,handY-.11,handZ+.05],[handX,handY+.39,handZ-.18],.044,0xaf7441,arm);
          box(handX,handY+.375,handZ-.18,.12,.109,.29,0x9bada8,0,arm);
        }else if(reading){
          box(handX,handY+.11,handZ,.352,.44,.07,strap,0,arm);
          box(handX,handY+.12,handZ+.04,.29,.35,.02,canvas,0,arm);
          box(handX,handY+.31,handZ+.06,.13,.049,.03,brass,0,arm);
        }else if(packing){
          const h=tool==='crate'?.44:.24;
          box(x,handY,handZ-.12,.52,h,.41,tool==='crate'?0xb47438:canvas,0,arm);
          for(const u of [-.16,.16])box(x+u,handY,handZ-.12,.055,h+.018,.427,strap,0,arm);
        }else{
          const bx=handX+.11;
          beam([handX,handY,handZ],[bx,handY-.19,handZ],.019,steel,arm);
          if(lamp){
            box(bx,handY-.31,handZ,.19,.29,.19,steel,0,arm);
            box(bx,handY-.31,handZ,.2,.163,.201,0xffbf51,1,arm);
            turn.lamp(bx,handY-.31,handZ+.105,.56,0xffa63a,arm);
          }else{
            tube([bx,handY-.5,handZ],[bx,handY-.17,handZ],.142,.2,0x4d8a92,10,0,arm);
            tube([bx,handY-.206,handZ],[bx,handY-.17,handZ],.209,.205,canvas,10,0,arm);
          }
        }
      }
      tube([x,y+.55,z],[x,y+1.33,z],.326,.26,coat,10,0,body);
      tube([x,y+.68,z],[x,y+.744,z],.327,.32,canvas,10,0,body);
      tube([x,y+1.24,z],[x,y+1.41,z],.354,.23,coat,10,0,body);
      tube([x,y+1.365,z],[x,y+1.705,z],.159,.214,0x593828,9,0,head);
      box(x,y+1.481,z-.151,.238,.176,.109,0xb67950,0,head);
      box(x,y+1.5,z-.212,.095,.067,.061,0xc78b61,0,head);
      tube([x,y+1.56,z],[x,y+1.652,z],.295,.232,coat,10,0,head);
      tube([x,y+1.64,z],[x,y+1.8,z],.216,.123,coat,10,0,head);
      box(x,y+1.05,z+.237,.413,.474,.21,0x634637,0,body);
      box(x,y+1.167,z+.349,.444,.172,.038,0xb17749,0,body);
      for(const side of [-1,1]){
        box(x+side*.134,y+1.104,z+.374,.04,.245,.023,strap,0,body);
        box(x+side*.134,y+1.05,z+.389,.052,.058,.018,brass,0,body);
      }
      tube([x-.26,y+1.37,z+.24],[x+.26,y+1.37,z+.24],.074,.074,canvas,7,0,body);
      turn.finish();
    }
  }
  // On devices without WebGL, pin the same raincoats to the foreground
  // of the still. The crew list below remains the readable source of names.
  function cutouts({place,staff,displaced}){
    if(!staff.length||displaced)return '';
    const hands={
      tool:'<path stroke="#945627" stroke-width="3" d="m10 3-3-10"/><path stroke="#b9d4d0" stroke-width="4" d="m3-6 8-2"/>',
      lamp:'<rect x="6" y="3" width="8" height="11" rx="2" fill="#ffcd77"/><path d="M6 11h8M10 3v8" fill="none"/>',
      crate:'<rect x="4" y="1" width="12" height="11" fill="#bc7a43"/><path d="M4 1l12 11M4 12 16 1"/>',
      cloth:'<path d="M4 0h12v7H4z" fill="#fcdfae"/><path d="M5 4h10"/>',
      notes:'<path d="m4-7 10-2 2 12-10 2z" fill="#ffedb4"/><path d="m7-4 5-1m-4 4 4-1"/>',
      pail:'<path d="M5 9Q10-6 15 9L13 18H7z" fill="#568793"/><path d="M5 9h10" stroke="#f0dcaa"/>'
    };
    const group=staff.slice(0,marks[place]?.length||0);
    const art=group.map(({coat,tool},i)=>{
      const x=(i-(group.length-1)/2)*34;
      return '<g transform="translate('+x+' '+(i%2?2:-2)+')" fill="#'+coat.toString(16)+'" stroke="#282c26" stroke-width="1.5">'+
        '<ellipse cy="21" rx="13" ry="3" fill="#101e20" opacity=".6"/>'+
        '<path d="M-4 6v13m8-13v13" stroke="#222e2c" stroke-width="6"/>'+
        '<path d="M-7-7h13l5 9-3 7H-9l1-6-5-1z"/><path d="M-8 5H8" stroke="#ffe4a5"/>'+
        '<path d="M-5-16H5v9H-5z" fill="#925334"/><path d="M-9-13q9-16 18 0z"/>'+
        '<rect x="-8" y="-5" width="11" height="11" rx="2" fill="#855430"/>'+
        '<rect x="-9" y="-6" width="13" height="4" rx="1" fill="#ffe6ad"/>'+hands[tool]+'</g>';
    }).join('');
    return '<svg aria-hidden="true" class="watch-cutouts" viewBox="-74 -25 148 50">'+art+'</svg>';
  }

  // A desk stamp can move the return, never the start. Reflect the saved
  // assignment rather than estimating distance or revealing an outcome.
  function signal(s,m,who,{esc,duration}){
    const q=window.VacancyDesk.quote(s,who),r=q.run;
    if(!r||r.missionId!==m.id)return '';
    const waiting=r.phase==='recruiting',short=r.crew.length<m.minCrew;
    const label=waiting?(short?'Need a partner':'Signed up'):'Checked in';
    const job=r.assistants.includes(who.id)?'At garage':m.tier===1?'At work':m.line?'On call':'In field';
    const steps=[label,job,'Report'].map((title,i)=>
      '<span'+(i===(waiting?0:1)?' aria-current="step"':'')+'>'+title+'</span>').join('');
    return '<section class="watch-steps" aria-label="Shift stages">'+steps+'</section>'+
      (q.saved?'<p class="watch-time">Front desk · '+esc(duration(q.saved))+' saved on this shift</p>':'');
  }
  window.VacancyShiftWatch={roster,build,jacket,signal,cutouts,colourFor};
})();
