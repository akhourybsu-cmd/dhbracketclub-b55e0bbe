// A visible routine, not a second simulation. Only the club snapshot decides
// who is at home. Positions and gestures live for this visit on this device.
(() => {
  'use strict';
  const paths=window.VacancyMotelPaths;
  const tools={guide:'bag',medic:'cloth',mechanic:'tool',carpenter:'crate',dispatcher:'notes',cook:'pail',
    Scout:'bag',Mechanic:'tool',Nurse:'cloth',Porter:'crate',Cook:'pail','Radio operator':'notes'};
  const visits=new WeakMap();
  const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
  const tau=Math.PI*2;
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const turn=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

  function roster(s,memberId,sky){
    if(s.colony.displaced)return [];
    const list=[],busy=new Set();
    for(const r of Object.values(s.runs)){
      for(const c of r.crew)busy.add(c.playerId);
      for(const id of r.assistants)busy.add(id);
    }
    // The player or their guide already occupies the trail. The other coats
    // use the same key colours as the crew list and the field models.
    for(const p of s.survivors){
      if(p.condition!=='Ready'||p.id===memberId||busy.has(p.id)||window.VacancyRaids.busy(s,p.id))continue;
      list.push({key:'survivor:'+p.id,name:p.name,label:'Survivor',action:'character',id:p.id,
        coat:window.VacancyShiftWatch.colourFor(p),tool:tools[p.background]||'bag'});
      if(list.length===5)return list;
    }
    const me=s.survivors.find(p=>p.id===memberId);
    if(window.VacancySpareUI.enabled(s,me)){
      const staff=window.VacancyStaff.state(me);
      for(const w of staff.people){
        if(staff.jobs.some(j=>j.id===w.id||j.partner===w.id)||window.VacancyStaff.availableAt(s,w)>s.minute)continue;
        list.push({key:'staff'+w.id,name:w.name,label:'Staff',action:'spare',id:'staff',
          coat:0x87a582,tool:tools[w.trade]||'notes'});
      }
    }
    for(const g of window.VacancyWorld.availableResidents(s)){
      list.push({key:'guest'+g.id,name:g.name,label:'Housing',action:'hub-place',id:'housing',
        coat:0xae7864,tool:tools[g.background]||'bag'});
    }
    // The person doing rounds is a local, never a fabricated player or a
    // claim that someone is online. They take you to the real upkeep bill.
    const dark=sky==='night'||sky==='dusk';
    list.push({key:'rounds',name:dark?'Night watch':'Desk runner',label:'Motel status',
      action:'ledger',id:'tonight',coat:0xca8a56,tool:dark?'lamp':'notes'});
    return list.slice(0,5);
  }

  // Independent lanes leave the five thresholds and the player's starting
  // point clear. Each person slows at the end, turns, then retraces the path.
  function lane(points,speed,wait,offset){
    const stops=points.map(([x,z])=>({x,z}));
    const route=stops.concat(stops.slice(1,-1).reverse());
    let duration=0;
    const legs=route.map((a,i)=>{
      const b=route[(i+1)%route.length],start=duration;
      const length=distance(a,b),end=start+length/speed;
      duration=end+(i===stops.length-2||i===route.length-1?wait:0);
      return {a,b,start,end,until:duration,yaw:Math.atan2(b.x-a.x,a.z-b.z)};
    });
    return {legs,offset,duration,speed};
  }
  const lanes=[
    lane([[-2.27,4.58],[-.73,3.89],[1.27,4.06],[2.38,4.9]],.91,3.8,1.1),
    lane([[-6.26,-1.8],[-3.43,-1.14],[-3.43,5.79],[-3.43,7.45]],1.04,3.1,8.1),
    lane([[6.25,-1.62],[3.44,-1.04],[3.44,6.48],[3.44,7.56]],.94,4.2,7.8),
    lane([[-2.8,-3.87],[.1,-3.72],[2.85,-3.96]],.87,4.6,4.9),
    lane([[-1.96,6.45],[.4,5.91],[2.12,6.72]],.85,2.4,.6),
  ];

  function walk(lane,clock){
    const {legs,offset,duration,speed}=lane;
    const t=(clock+offset)%duration;
    const i=legs.findIndex(l=>t<l.until);
    const {a,b,start,end,until,yaw}=legs[i];
    const f=Math.min(1,(t-start)/(end-start));
    const heading=yaw+turn(yaw,legs[(i+1)%legs.length].yaw)*smooth((t-until+.45)/.45);
    const prior=legs[(i+legs.length-1)%legs.length];
    const pace=(prior.until===prior.end?1:smooth((t-start)/.18))*
      (until===end?1:smooth((end-t)/.18));
    return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,yaw:heading,pace,speed};
  }

  function create(s,memberId,sky,person,passage){
    const party=passage&&window.VacancyJourneyMotion.create(passage.trip);
    const crossing=new Set(passage?.trip.people.map(p=>p.keyNo));
    const people=roster(s,memberId,sky).filter(p=>!party||p.action!=='character'||
      !crossing.has(s.survivors.find(w=>w.id===p.id)?.keyNo)).slice(0,5-(party?.models.length||0));
    const models=people.map(({coat,tool})=>({coat,tool}));
    if(party)models.push(...party.models);
    const poses=new Float32Array(20),motion=new Float32Array(10);
    // Keep the formation together when it passes the player. Choose a
    // shoulder once per crossing, so walking never makes a crew snap sides.
    let side=0;
    const shoulders=[];
    function cross(walker){
      const p=Math.min(1,passage.seconds/passage.duration);
      party.update('grounds',p);
      let left=Infinity,right=-Infinity,z=0;
      for(let i=0;i<party.models.length;i++){
        left=Math.min(left,party.poses[4*i]);
        right=Math.max(right,party.poses[4*i]);
        z+=party.poses[4*i+1]/party.models.length;
      }
      let shift=0;
      if(walker&&passage.trip.missionId!=='cistern'){
        const near=smooth((2.22-Math.abs(walker.z-z))/1.48);
        if(near&&!side)side=walker.x>=(left+right)*.5?-1:1;
        shift=near*(side<0?Math.min(0,Math.max(-3.55-left,walker.x-right-.83)):
          Math.max(0,Math.min(3.55-right,walker.x-left+.83)));
      }
      for(let i=0;i<party.models.length;i++)party.poses[4*i]+=shift;
      poses.set(party.poses.subarray(0,4*party.models.length),4*people.length);
      motion.set(party.motion.subarray(0,2*party.models.length),2*people.length);
      return {left:left+shift,right:right+shift,z};
    }
    // Replacing the DOM on a host refresh must not interrupt a greeting.
    const existing=visits.get(person)||[];
    const tracks=people.map(({key})=>existing.find(row=>row.key===key));
    // A departure frees a lane. Keep everybody else in their own lane,
    // including someone the player is already standing beside.
    const free=lanes.map((_,i)=>i).filter(i=>!tracks.some(row=>row?.lane===i));
    for(const [i,{key}] of people.entries()){
      tracks[i]??={key,lane:free.shift(),delay:0,phase:0,hello:0,near:false,last:null};
    }
    if(person)visits.set(person,tracks);
    function update(time,walker,reduced=false){
      let closest=1.8,contact;
      const pass=party&&cross(walker);
      for(const [i,row] of tracks.entries()){
        const dt=row.last===null?0:Math.max(0,Math.min(.16,time-row.last));
        row.last=time;
        if(reduced)row.delay=0;
        else if(row.near)row.delay+=dt;
        const at=walk(lanes[row.lane],time-row.delay);
        const d=walker?distance(at,walker):Infinity;
        const near=d<(row.near?1.83:1.58)&&paths.clear(at,walker);
        if(near!==row.near){
          row.near=near;row.hello=0;
          if(near){
            // Pick the same shoulder all the way through a pass. Switching
            // sides directly underfoot would pop the figure through the player.
            const dx=(walker.z-at.z)/(d||1),dz=(at.x-walker.x)/(d||1);
            const a=paths.move(at,dx*.76,dz*.76),b=paths.move(at,-dx*.76,-dz*.76);
            row.aside=distance(at,a)>=distance(at,b)?a:b;
          }
        }
        let feet=at;
        if(near){
          row.hello+=dt;
          if(d<closest){closest=d;contact=people[i];}
          const amount=smooth((1.23-d)/.82);
          feet={x:at.x+(row.aside.x-at.x)*amount,z:at.z+(row.aside.z-at.z)*amount};
          people[i].x=feet.x;people[i].z=feet.z;
        }
        let greeting=0;
        if(pass&&!near&&!reduced){
          const dz=Math.abs(pass.z-at.z);
          const dx=Math.max(0,pass.left-at.x,at.x-pass.right);
          greeting=smooth((2.1-dz)/1.4)*smooth((1.8-dx)/1.46);
          if(greeting){
            shoulders[i]??=at.x<(pass.left+pass.right)/2?-1:1;
            const to=shoulders[i]<0?Math.min(0,pass.left-.8-at.x):Math.max(0,pass.right+.8-at.x);
            feet=paths.move(at,to*greeting,0);
          }
        }
        const yaw=near?Math.atan2(walker.x-feet.x,feet.z-walker.z):at.yaw;
        row.yaw=reduced||row.yaw===undefined?yaw:row.yaw+turn(row.yaw,yaw)*Math.min(1,dt*10);
        const pace=near||reduced?0:at.pace;
        row.phase=(row.phase+dt*at.speed*pace*tau/1.02)%tau;
        poses[4*i]=feet.x;poses[4*i+1]=feet.z;poses[4*i+2]=row.yaw;poses[4*i+3]=row.phase;
        motion[2*i]=pace;
        motion[2*i+1]=reduced?0:Math.max(greeting,smooth(row.hello/.26)*smooth((1.66-row.hello)/.36));
      }
      return contact;
    }
    return {models,poses,motion,update};
  }
  window.VacancyMotelLife={roster,create};
})();
