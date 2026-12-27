// Original scale models for the courtyard and county landmarks. Geometry is built
// once per material change, never once per animation frame.
(() => {
  'use strict';
  const tau=Math.PI*2;
  const rgb=hex=>[16,8,0].map(n=>((hex>>n)&255)/255);
  const still=[0,0,0,0];
  const unit=v=>{const h=Math.hypot(...v)||1;return v.map(k=>k/h);};
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

  function build(snapshot){
    const {place,sky,garden,van,restored,signStage,displaced,broken,level,filter,occupied,closed,memory,staff=[],lens}=snapshot;
    const custom=lens==='district'||lens==='indoor';
    const night=sky==='night'?1:sky==='day'?0:.48;
    const amber=sky==='dawn'||sky==='dusk'?1:0;
    let seed=31;
    const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
    const mesh=[],lights=[],halos=[];
    const painting=document.createElement('canvas');
    painting.width=painting.height=1024;
    const ctx=painting.getContext('2d');
    ctx.fillStyle='white';
    ctx.fillRect(0,0,1024,1024);
    // The left side of the atlas is an overhead contact shadow map.
    function shade(x,z,w,d,alpha=.62) {
      ctx.save();
      ctx.translate(256+x*10,512+z*20);
      ctx.scale(10*w,20*d);
      const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
      shadow.addColorStop(0,'rgba(11,15,11,'+alpha+')');
      shadow.addColorStop(1,'rgba(11,15,11,0)');
      ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    let labelRow=0;
    function quad(a,b,c,d,color,material=0,joint=still,uv=[0,0,0,0],normal){
      const n=normal||unit(cross(sub(b,a),sub(d,a)));
      const ink=Array.isArray(color)?color:rgb(color);
      const [u,v,r,s]=uv;
      function vertex(p,i,j){mesh.push(...p,...n,...ink,i,j,material,...joint);}
      vertex(a,u,s);vertex(b,r,s);vertex(c,r,v);
      vertex(a,u,s);vertex(c,r,v);vertex(d,u,v);
    }
    function box(x,y,z,w,h,d,color,material,joint){
      const l=x-w/2,r=x+w/2,a=y-h/2,b=y+h/2,t=z-d/2,f=z+d/2;
      const face=(p,q,r,s)=>quad(p,q,r,s,color,material,joint);
      face([l,a,f],[r,a,f],[r,b,f],[l,b,f]);
      face([r,a,t],[l,a,t],[l,b,t],[r,b,t]);
      face([l,a,t],[l,a,f],[l,b,f],[l,b,t]);
      face([r,a,f],[r,a,t],[r,b,t],[r,b,f]);
      face([l,b,f],[r,b,f],[r,b,t],[l,b,t]);
      if(a>0) face([l,a,t],[r,a,t],[r,a,f],[l,a,f]);
    }
    // Tapered beams, pipework, wheels and tree trunks, oriented between two points.
    function tube(a,b,r,s,color,count=7,material=0,joint=still) {
      const dir=unit(sub(b,a));
      const side=unit(cross(dir,Math.abs(dir[1])>.94?[1,0,0]:[0,1,0]));
      const end=cross(dir,side);
      const ring=(p,t,r)=>p.map((v,k)=>v+r*(Math.cos(t)*side[k]+Math.sin(t)*end[k]));
      let prev=ring(a,0,r),tip=ring(b,0,s);
      for(let i=1;i<=count;i++) {
        const next=ring(a,tau*i/count,r),top=ring(b,tau*i/count,s);
        quad(prev,next,top,tip,color,material,joint);
        if(s)quad(tip,top,b,b,color,material,joint);
        prev=next;tip=top;
      }
    }
    function beam(a,b,width,color,joint){tube(a,b,width,width,color,4,0,joint);}
    function glow(x,y,z,r,color,joint=still,style=4){
      halos.push(()=> {
        const c=Array.isArray(color)?color:rgb(color);
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])
          mesh.push(x,y,z,r*u,r*v,0,...c,u,v,style,...joint);
      });
    }
    function lamp(x,y,z,hanging=false){
      const joint=hanging?[3,x,y+.55,z]:still;
      if(hanging)beam([x,y+.6,z],[x,y,z],.017,iron,joint);
      tube([x,y+.08,z],[x,y+.27,z],.24,.05,iron,8,0,joint);
      tube([x,y-.12,z],[x,y+.09,z],.066,.09,lit?0xffe3a1:0x816953,8,lit?1:0,joint);
      if(lit){
        lights.push(x,y-.14,z);
        glow(x,y,z+.08,1.35,0xff862b,joint);
        glow(x,y,z+.1,.4,0xffb348,joint);
      }
    }
    function sign(x,y,z,w,h,text,base,ink,neon=false) {
      const top=labelRow++*128;
      const css=n=>'#'+n.toString(16).padStart(6,'0');
      ctx.save();
      ctx.translate(512,top);
      ctx.fillStyle=css(base);ctx.fillRect(0,0,512,128);
      ctx.strokeStyle=css(ink);ctx.lineWidth=3;ctx.strokeRect(11,9,490,110);
      ctx.font='900 86px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=css(ink);
      if(neon){ctx.shadowBlur=18;ctx.shadowColor=css(ink);ctx.fillText(text,256,69,446);}
      ctx.fillText(text,256,69,446);
      for(let i=0;i<1000;i++){ctx.fillStyle=i%2?'#26161e38':'#fbd89128';ctx.fillRect(rand()*512,rand()*128,rand()*6,rand()*3);}
      ctx.restore();
      box(x,y,z-.07,w+.075,h+.055,.128,iron);
      quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],0xffffff,2,still,
        [.501,(top+2)/1024,.999,(top+126)/1024]);
      if(neon)glow(x,y,z+.03,w*.55,0xbd4515,still,6);
    }
    const iron=0x283d3f, oak=0x986843, timber=0x593825, trim=0xf3cd91, brick=0xab5436;
    const teal=0x32736e, moss=0x596d38, dark=0x203536;
    const lit=!displaced&&!closed;
    const gold=lit?0xffc569:0x4f6868;
    function pine(x,y,z,h,col){
      tube([x,y,z],[x,y+h*.9,z],.033*h,0,timber,5);
      // Stagger branch tips and alternate warm and shaded boughs. Distant
      // trees use fewer facets and stay behind the power lines.
      const count=z<-18?6:10;
      for(let i=0;i<5;i++){
        const top=[x+.07,y+h*(.405+i*.15),z];
        const tip=j=>{
          const a=tau*j/count+i*.69;
          const r=h*(.235-i*.034)*(j%2?.77:1);
          return [x+r*Math.cos(a),y+h*(.102+i*.163+(j%2?.062:0)),z+r*Math.sin(a)];
        };
        const tint=rgb(col).map(v=>v*(.74+i*.092));
        for(let j=1;j<=count;j++)quad(tip(j),tip(j-1),top,top,tint);
      }
    }
    if(!custom)for(let i=0;i<40;i++){
      const x=i*1.65-32;
      const z=-20-rand()*9;
      const y=6+Math.sin(x*.37)*2+Math.cos(x*.18)*2;
      // Overlapping slate faces meet at irregular peaks, so the hills
      // stay continuous when the field camera turns away from the job.
      const peak=[x,y-.47,z],shoulder=[x+1.6,y-1.3,z-.7];
      const apron=[x+1.1,-3,z+4];
      quad([x-4,-3,z+1.5],apron,peak,peak,0x35545a);
      quad(apron,[x+4.4,-3,z+1],shoulder,peak,0x28434b);
      quad([x-4,-3,z-3],[x+4.4,-3,z-4],shoulder,peak,0x344e5a);
      pine(x,y-2.4,z,4+rand()*3,0x26414a);
    }
    if(!custom)for(let i=0;i<30;i++) {
      const x=i*1.35-19;
      pine(x,-1,-10-rand()*6,5+rand()*7,rand()<.5?0x243f3c:0x405a46);
    }
    if(!custom)for(const side of [-1,1]){
      for(let i=0;i<8;i++)pine(side*(8.9+rand()*6),-.55,1+rand()*7,5+rand()*6,0x24483d);
      const x=side*7;
      tube([x,0,-4],[x,7.3,-4],.15,.081,timber);
      box(x,6.3,-4,2,.13,.16,oak);
      for(let wire=0;wire<2;wire++){
        const at=t=>[x+wire*1.5-.75,6.42-.94*Math.sin(t*Math.PI),-4+t*19];
        for(let i=0;i<14;i++)beam(at(i/14),at((i+1)/14),.02,iron);
      }
    }
    function crate(x,z,y=0){
      box(x,y+.32,z,.76,.64,.67,oak);
      for(const i of [-1,1])box(x+i*.325,y+.32,z+.35,.08,.64,.04,timber);
      beam([x-.32,y+.04,z+.38],[x+.32,y+.6,z+.38],.055,trim);
      shade(x,z,.96,.8);
    }
    function planter(x,z,r=.42) {
      shade(x,z,.92,.54);
      tube([x,0,z],[x,.48,z],r*.7,r,brick);
      tube([x,.39,z],[x,.46,z],r*1.08,r*1.08,0xdd773d);
      leaves(x,.46,z,r);
    }
    function leaves(x,y,z,r){
      for(let i=0;i<10;i++) {
        const a=i*tau/10;
        const tip=[x+r*Math.sin(a),y+r*(.56+rand()),z+r*Math.cos(a)];
        const joint=[4,x,y,z];
        tube([x,y,z],tip,r*.35,0,[moss,0x889a46,0x356543][i%3],4,0,joint);
        if(i%3===1)box(tip[0],tip[1],tip[2],r*.19,r*.17,r*.19,i%2?0xffbf4d:0xe27856,0,joint);
      }
    }
    function drum(x,z,h,c){
      tube([x,.015,z],[x,h,z],.37,.37,c,12);
      for(let i=1;i<4;i++)tube([x,h*i*.32,z],[x,h*i*.32+.045,z],.39,.39,iron,12);
      shade(x,z,.84,.69);
    }
    function fan(x,y,z) {
      const axle=[1,x,y,z+.115];
      box(x,y,z,1.04,1.04,.13,iron);
      for(let i=0;i<3;i++){
        const a=tau*i/3;
        tube([x,y,z+.13],[x+.39*Math.cos(a),y+.39*Math.sin(a),z+.13],.032,.12,0x99ac9d,5,0,lit?axle:still);
      }
      tube([x,y,z+.14],[x,y,z+.25],.095,.095,timber,9);
      for(let i=-2;i<3;i++)box(x+i*.19,y,z+.2,.023,1,.026,dark);
    }
    function chimney(x){
      tube([x,3,-2],[x,5.1,-2],.21,.16,iron);
      tube([x,5,-2],[x,5.2,-2],.32,.08,0x4c5148);
      if(lit)for(let i=0;i<9;i++)glow(x,5,-2,.38+i*.03,[i/9,.7,.5],[5,i/9,i,0],5);
    }
    function panes(x,y,w,h,divisions) {
      box(x,y,.044,w+.15,h+.18,.13,timber);
      box(x,y,.14,w,h,.08,gold,lit?1:0);
      for(let i=0;i<divisions;i++){
        const px=x-w/2+(i+.5)*w/divisions;
        const tint=[0xffdc89,0xbd753e,0xeaa954][i%3];
        box(px,y,.19,w/divisions-.05,h-.09,.03,lit?tint:0x446369,lit?1:0);
        box(px,y-h*.33,.225,w/divisions-.05,h*.28,.02,lit?0xad5737:iron);
        if(lit){
          for(let j=0;j<3;j++)box(px,y+h*(.23-.046*j),.214,w/divisions-.03,.017,.026,oak);
          if(i===0||i===divisions-1){
            const edge=px+(i===0?-1:1)*w/divisions*.35;
            box(edge,y,.22,w/divisions*.23,h-.07,.026,brick);
            box(edge,y,.237,.032,h-.07,.024,timber);
          }
        }
        if(i)box(px-w/divisions/2,y,.23,.054,h,.065,iron);
      }
      for(const k of [-1,1])box(x,y+k*(h/2+.04),.18,w+.25,.108,.26,trim);
      box(x,y+.25*h,.25,w,.048,.07,iron);
      if(lit)glow(x,y,.38,w*.58,0xca601c,still,6);
    }
    function door(x,c){
      box(x,1.3,.1,1.46,2.6,.22,trim);
      box(x,1.25,.225,1.21,2.42,.13,c);
      box(x,1.78,.305,.9,1.02,.035,dark);
      box(x,1.76,.33,.81,.91,.035,gold,lit?1:0);
      for(let i=0;i<4;i++)box(x,1.92+i*.093,.36,.86,.052,.03,oak);
      for(const i of [-1,1])box(x+i*.245,.65,.32,.38,.82,.02,iron);
      box(x+.43,1.06,.37,.095,.1,.1,0xffcf68);
    }
    const facade=snapshot.interior?'':place;
    const office=facade==='Motel office',clinic=facade==='Clinic',gardenView=facade==='Courtyard';
    const garage=facade==='Garage',diner=facade==='Diner';
    const mainColor=diner?brick:garage?0x863e2f:clinic?0xc3b896:0xa2815e;
    const paint=diner?0xaf4130:clinic?0x39756d:0x306362;
    function lodge() {
      shade(0,.2,9,4,.96);
      box(0,1.64,-2,10.8,3.32,4,mainColor);
      // Skirting, clapboard siding, dark end posts and a copper drip line.
      box(0,.23,-1.99,11,.48,4.05,0x6f5444);
      for(let i=0;i<17;i++)box(0,.48+i*.167,.014,10.8,.027,.027,0x785541);
      for(const side of [-1,1]){
        box(side*5.37,1.65,.04,.18,3.3,.22,timber);
        for(let i=0;i<22;i++)box(side*5.42,.15+i*.14,-2,.04,.032,4,timber);
        box(side*5.41,1.17,-1,1.2*.08,1.6,1.45,iron);
        box(side*5.47,1.19,-1,.045,1.39,1.3,gold,lit?1:0);
      }
      // Pitched roof with raised seams.
      for(const dir of [-1,1]){
        const top=z=>3.24+(2.7-z)*.38;
        const edge=z=>-2+z*dir;
        quad([-5.84,top(0),edge(0)],[-5.84,top(2.7),edge(2.7)],[5.84,top(2.7),edge(2.7)],[5.84,top(0),edge(0)],paint,0,still,undefined,[0,1,.38*dir]);
        box(0,3.17,edge(2.7),11.74,.19,.17,timber);
        box(0,3.25,edge(2.7),11.82,.067,.2,trim);
        for(let i=-10;i<=10;i++)beam([i*.56,top(0),edge(0)],[i*.56,top(2.7),edge(2.7)],.032,0x719187);
        quad([5.385*dir,3,-4],[5.385*dir,3,0],[5.385*dir,4.26,-2],[5.385*dir,4.26,-2],oak);
        for(const side of [-1,1])beam([5.83*side,top(0),edge(0)],[5.83*side,top(2.7),edge(2.7)],.087,trim);
      }
      box(0,.07,.95,11.53,.154,2.05,0x705341);
      for(let i=-15;i<=15;i++)box(i*.36,.136,1,.34,.04,1.88,rand()<.52?0x926b4e:0xa77958);
      if(!garage){
        for(const x of [-5.16,-1.98,2.1,5.16]){
          box(x,1.45,1.73,.134,2.88,.15,paint);
          box(x,.39,1.73,.22,.58,.22,timber);
          beam([x,2.19,1.74],[x+.49,2.8,1.74],.055,trim);
          beam([x,2.19,1.74],[x-.49,2.8,1.74],.055,trim);
        }
        for(let i=0;i<32;i++) {
          const a=-5.68+i*.355,c=diner&&i%2?trim:paint;
          quad([a,2.98,.03],[a,2.8,2],[a+.356,2.8,2],[a+.356,2.98,.03],c);
          box(a+.177,2.71,1.97,.355,.19,.065,c);
        }
        box(0,2.56,1.92,11.42,.067,.1,trim);
        for(const x of [-3.46,.08,3.52])lamp(x,2.22,1.45,true);
      }
      if(level>1)for(let i=1;i<level;i++)planter(-5.6+i*.8,2.24,.28);
    }
    const field=window.VacancyFieldModels;
    const scenery=snapshot.journey?window.VacancyJourneyRoad:snapshot.interior?window.VacancyWalkRooms:lens==='district'?window.VacancyDistrictModels:window.VacancyIndoorModels;
    const kit={box,quad,tube,beam,glow,lamp,shade,sign,crate,leaves,rand,lights,still,night,amber,pine};
    const site=custom?(scenery.build(place,kit,snapshot)||{angle:0,water:0}):field?.sites.includes(place)?field.build(place,{
      box,beam,tube,quad,crate,drum,glow,lamp,sign,shade,fan,rand,leaves,filter,
      working:staff.length>0,van,battery:snapshot.battery,
    }):null;
    // Moving silhouettes occupy a separate range in the shadow atlas.
    const actors=mesh.length/16;
    if(snapshot.people&&(place==='Motel grounds'||snapshot.journey)&&!displaced){
      if(!snapshot.journey&&!snapshot.convoy)window.VacancyMotelWildlife.build(kit,snapshot);
      window.VacancyNeighborsModel.build(kit,snapshot.people);
    }
    if(!site)lodge();
    if(office){
      door(.18,teal);panes(-3.4,1.67,2.35,1.43,4);panes(3.54,1.69,2.5,1.45,4);
      sign(0,3.37,2.04,3.86,.97,'OFFICE',0x213e3e,lit?0xffd892:0x96815e,lit);
      sign(-3.5,1.83,.29,1.43,.41,'KEYS',0x843f2c,0xffd883);
      // Radio aerial with cross braces.
      for(const x of [2.55,3.42])beam([x,3.5,-2],[3,7,-2],.042,iron);
      for(let i=0;i<5;i++)beam([2.69+i*.047,4.31+i*.47,-2],[3.25-i*.05,4.76+i*.47,-2],.033,iron);
      for(const y of [6.54,6.82])box(3,y,-2,1.7,.04,.04,iron);
      if(lit)glow(3,7,-2,.32,0xff3924);
      // The roadside tube letters are only powered after the real group project.
      for(const x of [-4.46,-2.59])box(x,2.19,3.24,.117,4.38,.16,timber);
      const on=restored&&!displaced;
      sign(-3.525,4.28,3.36,2.93,1.09,'MOTEL',on?0x451916:signStage>=2?0xf1ce8d:0xb99468,on?0xff764b:0x7c281b,on);
      if(signStage)for(const y of [3.69,4.87])box(-3.525,y,3.31,3.12,.079,.19,trim);
      if(on)glow(-3.525,4.23,3.42,2.2,0xff210d,still,6);
      crate(4,2.58);planter(1.6,2.1);
      // The paper jobs clipped to a corkboard.
      box(-1.18,1.6,.39,1.08,.97,.07,timber);
      for(let i=0;i<5;i++)box(-1.55+i%3*.33,1.78-Math.floor(i/3)*.4,.44,.27,.33,.02,i%2?trim:0xc4d2bc);
    }
    if(diner){
      door(-.2,brick);panes(-3.43,1.56,2.52,1.57,5);panes(3.55,1.56,2.54,1.57,5);
      chimney(-4.1);fan(1.31,1.82,.08);
      sign(0,3.46,2.1,5.92,1.17,'ICE MACHINE',0x762723,lit?0xffebac:0xb39272,lit);
      for(let i=0;i<14;i++)box(-2.7+i*.41,2.98,2.18,.061,.066,.06,lit?0xffefb3:iron,lit?1:0);
      for(const x of [-3.83,3.83]) {
        tube([x,.1,2.94],[x,.91,2.94],.12,.065,iron);
        tube([x,.9,2.94],[x,1,2.94],.71,.71,0xbd7050,12);
        for(const y of [-1,1]){
          tube([x+y*.87,0,2.94],[x+y*.87,.57,2.94],.09,.07,iron);
          tube([x+y*.87,.57,2.94],[x+y*.87,.67,2.94],.29,.29,brick,10);
        }
        shade(x,2.94,1.6,1.1);
        tube([x,1,2.94],[x,1.28,2.94],.086,.05,trim);
      }
      planter(-1.9,2.18);
    }
    if(clinic){
      door(-3.46,teal);door(3.46,teal);panes(.04,1.66,2.74,1.42,5);
      sign(0,3.45,1.99,3.23,.95,'CLINIC',0xeedcb0,0x963523);
      for(const x of [-3.46,3.46]){
        box(x,3.45,1.94,.9,.87,.14,trim);
        box(x,3.45,2.02,.61,.19,.038,brick);
        box(x,3.45,2.03,.19,.61,.038,brick);
        planter(x+.78,2.27,.3);
      }
      for(const x of [-1.5,1.48])box(x,.55,1.08,.12,1.1,.14,timber);
      for(const y of [.57,.99,1.23])box(0,y,1.23,3.34,.11,.51,oak);
      // Canvas drying in the breeze.
      beam([3.4,2.51,2],[5.95,2.4,4],.023,iron);
      box(5.95,1.23,4,.06,2.46,.06,oak);
      for(let i=0;i<3;i++){
        const x=3.53+i*.79,z=2.11+i*.62;
        const y=2.51-i*.035;
        const c=i===1?0xacbeac:0xf4e5be;
        for(let j=0;j<5;j++){
          const a=j*.19;
          quad([x,y-a-.19,z],[x+.59,y-a-.19,z+.45],[x+.59,y-a,z+.45],[x,y-a,z],c,0,[2,x,y,z]);
        }
      }
    }
    if(gardenView){
      for(const x of [-3.55,0,3.5]){
        door(x-.79,teal);panes(x+.67,1.73,1.12,1.23,3);
      }
      // A drained pool, sunken planting beds and turquoise coping.
      box(0,.07,3.46,6.76,.14,2.6,0x679f90);
      for(const x of [-3.42,3.42]) box(x,.25,3.46,.23,.5,2.85,0xbbc6a8);
      for(const z of [2.12,4.82])box(0,.23,z,7,.46,.14,0x428177);
      for(let i=0;i<15;i++)box(i*.46-3.22,.48,4.82,.44,.078,.27,0xe2c894);
      for(let bed=0;bed<garden;bed++){
        const x=bed?1.52:-1.52;
        box(x,.47,3.3,2.69,.56,1.65,oak);
        box(x,.76,3.3,2.5,.06,1.51,timber);
        for(let i=0;i<4;i++)leaves(x-.91+i*.62,.76,3.2,.38);
        for(let j=0;j<2;j++)box(x-.95+j*1.9,.47,4.14,.096,.62,.05,timber);
      }
      for(let i=0;i<2;i++){
        const x=1.5+i*.68;
        beam([x,.41,4.73],[x,1.2,4.73],.044,iron);
        beam([x,1.2,4.73],[x,1.2,5.22],.044,iron);
        beam([x,1.2,5.22],[x,0,5.22],.044,iron);
      }
      for(let i=0;i<3;i++)drum(-4.6+i*.64,2.54,1.17,teal);
      if(filter){
        box(-4.94,1.56,2.21,.18,2.04,.18,iron);
        tube([-4.94,1.48,2.21],[-4.94,2.49,2.21],.29,.28,0xb6c2b3,10);
        beam([-4.94,1.55,2.21],[-4.57,1.12,2.54],.058,iron);
      }
      crate(4.11,2.52); crate(4.86,2.54);
      if(broken)for(const side of [-1,1])beam([3.42,1+side*.75,2.94],[5.53,1-side*.75,2.94],.12,brick);
      // Drooping string of bulbs over the courtyard.
      const wire=i=>[i*.91,3.45+i*i*.032,3.74];
      for(let i=-6;i<=6;i++){
        const [x,y,z]=wire(i);
        if(i<6)beam([x,y,z],wire(i+1),.022,iron);
        tube([x,y-.19,z],[x,y,z],.07,.035,lit?0xffe59e:iron,6,lit?1:0);
        if(lit)glow(x,y-.19,z,.51,0xffa445);
      }
    }
    if(garage) {
      // Open bay with a roll-up door, a work light, peg wall and service bench.
      box(-1.16,1.44,.09,5.87,2.92,.26,0x182925);
      for(const x of [-4.18,1.86])box(x,1.51,.28,.18,3.04,.24,trim);
      for(let i=0;i<5;i++)box(-1.15,2.47+i*.116,.235,5.96,.1,.11,0x8b9686);
      sign(.26,3.61,.92,4.41,1.08,'GARAGE',0x23483e,0xffd490);
      door(3.01,brick);
      fan(4.47,1.87,.12);
      lamp(-1,2.36,.69);lamp(3.06,2.59,.65);
      box(3.74,.58,1.19,2.55,.92,.71,0x89372a);
      for(let i=0;i<5;i++)box(3.74,.36+i*.125,1.56,2.31,.045,.04,iron);
      box(3.74,1.07,1.2,2.65,.15,.86,oak);
      crate(4.06,1.18,1.14);
      drum(-4.85,2.66,1.1,brick);
      drum(-4,2.65,.98,iron);
      const x=-1.13;
      // The rescue van's battery goes in under the hinged bonnet.
      box(x,1.06,1.98,2.86,1.23,3.08,0xdcb686);
      box(x,1.94,1.58,2.79,.99,2.26,0xd8b488);
      box(x,2.49,1.59,2.92,.16,2.47,0xf5d6a5);
      box(x,1.94,2.72,2.57,.77,.04,0x263d46);
      box(x,1.94,2.76,.071,.78,.056,0xb7ada0);
      for(const side of [-1,1]){
        box(x+side*1.411,2,2,.022,.67,1.18,0x2a3b41);
        box(x+side*1.438,1.12,1.92,.031,.23,3.01,teal);
        box(x+side*1.53,1.83,2.56,.21,.33,.08,iron);
        for(const z of [1.08,2.92]){
          const rim=(t,y,r,c)=>tube([x+side*t,.56,z],[x+side*y,.56,z],r,r,c,12);
          rim(1.13,1.53,.49,0x182024);
          rim(1.54,1.58,.28,0x908c78);
          rim(1.59,1.63,.143,iron);
        }
        const working=van&&!displaced;
        tube([x+side*1.04,1.14,3.49],[x+side*1.04,1.14,3.61],.22,.19,working?0xffefab:0x8c998f,10,working?1:0);
        if(working){
          lights.push(x+side,.44,5.81);
          glow(x+side*1.04,1.14,3.66,1.15,0xffb833);
        }
      }
      box(x,.58,3.61,3.01,.184,.19,iron);
      box(x,1.12,3.54,1.43,.61,.08,iron);
      for(let i=0;i<5;i++)box(x,.92+i*.096,3.6,1.31,.047,.05,0xadaba3);
      shade(x,2.56,2.36,2.86,.98);
      if(!van){
        quad([x-1.4,1.72,2.68],[x-1.4,2.43,3.26],[x+1.4,2.43,3.26],[x+1.4,1.72,2.68],0xb88f66,0,still,undefined,[0,.56,.83]);
        beam([x+1.03,1.71,3.44],[x+1.03,2.41,3.25],.025,iron);
      }
    }
    if(!site)for(const side of [-1,1]){
      for(let j=0;j<4;j++)leaves((5.5+rand())*side,.02,2+j*.69,.54+rand()*.35);
      // Grass silhouettes run into the foreground at the edge of the lens.
      for(let i=0;i<19;i++){
        const z=rand()*6.2+1.4,x=side*((9-z)*.63+1+rand()*3.7);
        if(z<4&&Math.abs(x)<5.85)continue;
        tube([x,0,z],[x+.26,.18+rand()*.53,z],.15,0,i%2?0x64723b:0x415436,4,0,[4,x,0,z]);
      }
    }
    // Bake a worker’s facing once. Only their arm and head joints move
    // during playback. Deferred camera-facing lamps need the same rotation.
    function pose(x,z,angle){
      const start=mesh.length, c=Math.cos(angle), s=Math.sin(angle);
      return {
        lamp(u,y,w,...rest){
          glow(x+c*(u-x)-s*(w-z),y,z+s*(u-x)+c*(w-z),...rest);
        },
        finish(){
          for(let i=start;i<mesh.length;i+=16){
            const u=mesh[i]-x, w=mesh[i+2]-z, a=mesh[i+3], b=mesh[i+5];
            mesh[i]=x+c*u-s*w;
            mesh[i+2]=z+s*u+c*w;
            mesh[i+3]=c*a-s*b;
            mesh[i+5]=s*a+c*b;
          }
        }
      };
    }
    // A grounded figure in a rain slicker, braced against the breeze.
    if(!custom&&staff.length&&!displaced) {
      window.VacancyShiftWatch.build(place,staff,{box,tube,beam,quad,pose,shade});
    }else if(!site&&occupied&&!displaced) {
      const x=garage ? 1.22 : gardenView ? -2.34 : 1.93, z=gardenView?5.53:4.31;
      const body=[6,0,0,0],head=[7,x,1.54,z];
      shade(x,z,.9,.42,.93);
      for(const side of [-1,1]){
        const k=x+side*.143;
        box(k,.113,z-.058,.178,.204,.325,iron);
        tube([k,.16,z],[k,.8,z],.084,.123,0x283e43);
        beam([k+side*.055,1.3,z],[k+side*.196,.89,z-.045],.132,0xe7a13d,body);
        box(k+side*.196,.85,z-.059,.13,.16,.144,timber,0,body);
      }
      tube([x,.56,z],[x,1.36,z],.32,.25,0xdc8b23,9,0,body);
      tube([x,1.17,z],[x,1.43,z],.25,.29,0xf2bc4c,9,0,body);
      tube([x,1.34,z],[x,1.74,z],.17,.203,0x4c3124,9,0,head);
      tube([x,1.53,z],[x,1.7,z],.324,.173,0xd28c25,9,0,head);
      tube([x,1.64,z],[x,1.82,z],.205,.146,0xf8ba41,9,0,head);
      box(x,1.09,z+.23,.4,.47,.25,0x614633,0,body);
      box(x,1.18,z+.357,.412,.18,.044,0x977244,0,body);
      for(const i of [-1,1]){
        box(x+i*.13,1.14,z+.391,.045,.29,.027,timber,0,body);
        box(x+i*.13,1.13,z+.413,.058,.059,.02,0xffcb69,0,body);
      }
      // Rolled blanket, brass clasps and clip-on camp lantern.
      tube([x-.26,1.39,z+.276],[x+.26,1.39,z+.276],.089,.089,teal,9,0,body);
      for(const i of [-1,1])tube([x+i*.14,1.39,z+.276],[x+i*.18,1.39,z+.276],.094,.094,timber,9,0,body);
      box(x-.286,.93,z+.282,.09,.166,.089,iron,0,body);
      box(x-.286,.93,z+.305,.094,.089,.09,0xffc570,1,body);
      if(night)glow(x-.286,.93,z+.36,.48,0xff8e28,body);

    }
    if(snapshot.walk)window.VacancyWalkerModel.build({box,beam,tube,quad,still},snapshot);
    // Combine the static and rigged meshes so each pass uses one draw call.
    const ground=mesh.length/16;
    const water=custom?(lens==='district'&&displaced&&place==='Motel grounds'?.34:0):site?site.water:displaced ? .42 : 0;
    quad([-25.6,water,25.6],[25.6,water,25.6],[25.6,water,-25.6],[-25.6,water,-25.6],water?0x375861:0x60554c,3,still,[0,0,.499,1]);
    const solids=mesh.length/16;
    for(const halo of halos)halo();
    while(lights.length<12)lights.push(0,-200,0);
    // Swing around to the pier side so both volunteers fit on a phone.
    const pier=staff.length>0&&place==='Ferry landing';
    const angle=site?site.angle:office ? .14 : garage ? -.26 : clinic ? .25 : diner ? -.21 : .18;
    return {mesh:new Float32Array(mesh),painting,water,ground,solids,total:mesh.length/16,lights:lights.slice(0,12),
      angle:pier ? .41 : angle,night,amber,lens,actors,walk:snapshot.walk,interior:snapshot.interior};
  }
  window.VacancyStreetModels={build};
})();
