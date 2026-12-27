// People on the street come from departed crews. A pledge, an unfilled
// crossing or an assistant at the motel must never put a body in the field.
(() => {
  'use strict';
  const jobs=new Map(window.ColonyEngine.MISSIONS.map(m=>[m.id,m]));
  const colours=[0xe8a039,0x479b95,0xd96341,0x6e95ae,0x96a554,0xdbc495];
  const dutyTools={
    water0:'pail',water1:'cloth',water2:'lamp',water3:'notes',
    talk:'notes',load:'crate',haul:'pail',route:'lamp',repair:'tool',intake:'tool',
    lookout:'lamp',brace:'tool',rescue:'lamp',assist:'cloth'
  };
  // A late signup can still take the intake, the battery or the spigot.
  // Post numbers refer to fixed places in the model, never the signup order.
  const posts={
    'Pumping station':{intake:0,brace:1,lookout:2,rescue:2},
    'County depot':{repair:0,route:1},
    'Cistern':{water0:0,water1:1,water2:2,water3:3},
    'Ferry landing':{talk:0,load:1,search:1,haul:1,route:0}
  };
  const campTools={meal:'pail',pantry:'crate',garden:'pail',clinic:'tool',install:'tool'};
  const colourFor=p=>colours[((p?.keyNo||1)-1)%colours.length]||colours[0];
  function jacket(p){
    const coat=colours.includes(p?.coat)?p.coat:colourFor(p);
    return '<i class="watch-swatch" aria-hidden="true" style="--coat:#'+coat.toString(16)+'"></i>';
  }
  function roster(s,place,missionId){
    const workers=[],taken=new Set();
    const add=(id,role,m)=>{
      const who=s.survivors.find(p=>p.id===id);
      if(!who||who.condition!=='Ready')return;
      const slot=posts[place]?.[role];
      const post=slot!==undefined&&!taken.has(slot)?slot:marks[place]?.findIndex((_,i)=>!taken.has(i));
      if(post>=0)taken.add(post);
      workers.push({
        playerId:id,coat:colourFor(who),
        tool:dutyTools[role]||campTools[m.id]||(m.delivery?'crate':'lamp'),
        post:post>=0?post:undefined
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
    'County depot':[[-1.86,0,4.15],[1.18,0,3.28]],
    'Ferry landing':[[3.77,1.045,3.94],[4.83,1.045,2.37]],
    'Pumping station':[[-.61,1.285,.87],[1.81,1.285,.91],[-1.86,1.245,5.23]],
    'Clinic':[[.55,0,2.25]],
    'Diner':[[-.52,0,3.37],[1.21,0,3.12]],
    'Courtyard':[[-1.59,0,5.41]],
    'Garage':[[.72,0,3.91],[2.53,0,2.51],[-1.49,0,4.61],[-3.12,0,4.32]],
    'Motel office':[[.68,0,3.84],[2.16,0,3.58],[-.91,0,4.23],[3.57,0,3.63]]
  };
  // Faces, pouches, tools and clothes match the figures seen walking at
  // home. Rotate each field worker towards their station or a co-worker.
  const bearings={
    'Cistern':[1.73,2.31,2.64,2.41],
    'County depot':[2.28,-2.38],
    'Ferry landing':[-2.11,-2.28],
    'Pumping station':[1.18,1.05,2.18],
    'Clinic':[1.22], 'Diner':[2.11,-2.29], 'Courtyard':[1.27],
    'Garage':[1.19,-2.55,2.37,1.93],'Motel office':[1.79,-1.86,1.81,-1.17]
  };

  // Arm joints 9 and 10 rotate about the shoulder. The fractional part
  // stores the heading in radians divided by eight. Transform back
  // to coat space first, so a hammer swings forward even in profile.
  // An integer joint belongs to a stationary counter or district actor.
  const shader=`
    float facing=(joint-floor(joint+.5))*8.;
    float swing=joint>9.5 ? .19+.47*sin(time*3.7+pivot.x) : .095*sin(time*1.93+pivot.x*2.);
    mat2 effort=rotate(swing);
    mat2 local=rotate(-facing),heading=rotate(facing);
    p.xz=pivot.xz+local*(p.xz-pivot.xz);
    n.xz=local*n.xz;
    p.yz=pivot.yz+effort*(p.yz-pivot.yz);
    n.yz=effort*n.yz;
    p.xz=pivot.xz+heading*(p.xz-pivot.xz);
    n.xz=heading*n.xz;
  `;

  // Convert one local courtyard rig at a time into the street mesh.
  // Courtyard boots start .074 m above the origin. On the street, the
  // soles meet pavement or the raised deck, and the coat is life-sized.
  function worker(kit,person,[x,y,z],angle,meter){
    const scale=1.66;
    const world=([u,v,w])=>[x+u*scale,y+(v-.074)*scale,z+w*scale];
    const rotate=kit.pose(x,z,angle);
    const head=[7,x,y+1.47,z],body=[6,x,y,z];
    const arm=[(person.tool==='tool'&&!meter?10:9)+angle/8,...world([0,.754,0])];
    const joint=([bone])=>bone<=24?undefined:bone===26?head:bone>=29?arm:body;
    const model={
      box(u,v,w,a,b,c,colour,surface,p){
        kit.box(...world([u,v,w]),a*scale,b*scale,c*scale,colour,surface,joint(p));
      },
      tube(a,b,r,s,colour,count,surface,p){
        kit.tube(world(a),world(b),r*scale,s*scale,colour,count,surface,joint(p));
      },
      beam(a,b,r,colour,p){
        kit.beam(world(a),world(b),r*scale,colour,joint(p));
      },
      quad(a,b,c,d,colour,surface,p){
        if(p[0]===21)return; // Ground shadow is baked into the street atlas.
        kit.quad(world(a),world(b),world(c),world(d),colour,surface,joint(p));
      },
      glow(u,v,w,r,colour,p){
        rotate.lamp(...world([u,v,w]),r*scale,colour,joint(p));
      }
    };
    if(!y)kit.shade(x,z,.79,.44,.91);
    else kit.box(x,y+.006,z,.54,.012,.29,0x503d2e);
    // A battery tester carries a meter instead of beating on the battery.
    window.VacancyNeighborsModel.build(model,[meter?{...person,tool:'notes'}:person]);
    if(meter){
      const panel=[29];
      model.box(.156,.67,-.257,.193,.258,.055,0x223737,0,panel);
      model.box(.156,.724,-.258,.163,.083,.06,0x9cc779,1,panel);
      model.tube([.156,.614,-.222],[.156,.614,-.207],.038,.035,0xffb744,7,0,panel);
      for(const side of [-1,1]){
        const colour=side>0?0xbb4228:0x192b2c;
        const a=[.156+side*.045,.544,-.249],bend=[.156+side*.064,.453,-.259];
        model.beam(a,bend,.009,colour,panel);
        model.beam(bend,[.156+side*.1,.568,-.262],.009,colour,panel);
      }
    }
    // A reflective stripe at the coat hem and a rolled canvas above the satchel.
    const back=[25];
    model.tube([0,.443,0],[0,.538,0],.176,.164,person.coat,8,0,back);
    model.tube([0,.447,0],[0,.467,0],.18,.178,0xf4dfab,8,0,back);
    model.tube([-.143,.762,.171],[-.148,.762,.171],.049,.049,0xefdbb0,8,0,back);
    model.tube([-.147,.762,.171],[.147,.762,.171],.05,.05,0xefdbb0,8,0,back);
    for(const side of [-1,1]){
      model.tube([.092*side,.762,.171],[.072*side,.762,.171],.054,.054,0x663924,8,0,back);
    }
    rotate.finish();
  }
  function build(place,staff,kit) {
    const line=marks[place]||[];
    for(const [i,person] of staff.slice(0,line.length).entries()){
      const index=person.post??i;
      worker(kit,person,line[index],bearings[place][index],place==='County depot'&&person.tool==='tool');
    }
  }
  // On devices without WebGL, pin the same raincoats to the foreground
  // of the still. The crew list below remains the readable source of names.
  function cutouts({place,staff,displaced}){
    if(!staff.length||displaced)return '';
    const hands={
      battery:'<path d="M-6 1h3v4h-3zm9 0h3v4H3z" fill="#dae3dd"/><rect x="-8" y="3" width="16" height="11" rx="1" fill="#223338"/><path d="M-8 4H8" stroke="#af4631" stroke-width="2"/><path d="M-6 9h4m-2-2v4m6-2h4" stroke="#ffde8f"/>',
      meter:'<path d="m6 4 3 11 9-3" fill="none" stroke="#b34622"/><rect x="5" y="-4" width="10" height="13" rx="1" fill="#233738"/><path d="M7-2h6v5H7z" fill="#acc675"/><circle cx="10" cy="6" r="2" fill="#efb04b"/>',
      tool:'<path stroke="#945627" stroke-width="3" d="m10 3-3-10"/><path stroke="#b9d4d0" stroke-width="4" d="m3-6 8-2"/>',
      lamp:'<rect x="6" y="3" width="8" height="11" rx="2" fill="#ffcd77"/><path d="M6 11h8M10 3v8" fill="none"/>',
      crate:'<rect x="4" y="1" width="12" height="11" fill="#bc7a43"/><path d="M4 1l12 11M4 12 16 1"/>',
      cloth:'<path d="M4 0h12v7H4z" fill="#fcdfae"/><path d="M5 4h10"/>',
      notes:'<path d="m4-7 10-2 2 12-10 2z" fill="#ffedb4"/><path d="m7-4 5-1m-4 4 4-1"/>',
      pail:'<path d="M5 9Q10-6 15 9L13 18H7z" fill="#568793"/><path d="M5 9h10" stroke="#f0dcaa"/>'
    };
    const group=staff.slice(0,place==='Road'?4:marks[place]?.length||0);
    const art=group.map(({coat,tool},i)=>{
      const x=(i-(group.length-1)/2)*34;
      return '<g transform="translate('+x+' '+(i%2?2:-2)+')" fill="#'+coat.toString(16)+'" stroke="#282c26" stroke-width="1.5">'+
        '<ellipse cy="21" rx="13" ry="3" fill="#101e20" opacity=".6"/>'+
        '<path d="M-4 6v13m8-13v13" stroke="#222e2c" stroke-width="6"/>'+
        '<path d="M-7-7h13l5 9-3 7H-9l1-6-5-1z"/><path d="M-8 5H8" stroke="#ffe4a5"/>'+
        '<path d="M-5-16H5v9H-5z" fill="#925334"/><path d="M-9-13q9-16 18 0z"/>'+
        '<rect x="-8" y="-5" width="11" height="11" rx="2" fill="#855430"/>'+
        '<rect x="-9" y="-6" width="13" height="4" rx="1" fill="#ffe6ad"/>'+(hands[place==='County depot'&&tool==='tool'?'meter':tool]||'')+'</g>';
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
  window.VacancyShiftWatch={roster,build,jacket,signal,cutouts,colourFor,shader,marks,bearings};
})();
