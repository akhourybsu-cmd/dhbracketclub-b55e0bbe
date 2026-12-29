// Six Fronts. A small orthographic world. Drawing never mutates gameplay.
(()=>{
'use strict';
const F=globalThis.VacancyFronts;
const pine='#17312f',ink='#112427',ivory='#fff1c8',gold='#ffbd58',mint='#95e3bc';
const colors=['#ffb345','#65d4bf','#f48266','#92b2fc','#b9d455','#e3a5df','#81b4bc','#fed18f'];
const threats=['#f76f4f','#9fc3d7','#a8edbf','#edac5d','#c0a3ed','#aabd77'];
const plots=[[208,305],[209,431],[760,285],[345,463],[580,463]];
const wall=[[90,248],[465,537],[860,175],[101,444]];
const neighbors=[[248,226],[691,217],[233,415],[706,422]];
const roads=[[120,118],[461,92],[827,116],[114,541],[457,534],[838,549]];
const at=(id,title,x,y,tone='')=>({id,title,x,y,tone});
function features(s,zone){
 const f=s.fronts;
 if(zone==='roads')return [at('base','Motel',475,333,'gold'),...F.routes.map((r,i)=>at('trade'+i,r.name,...neighbors[i],'friendly')),
  ...F.factions.map((g,i)=>at('threat'+i,f.known.some(n=>n>>1===i)?g.name+'  '+(f.scores[i]>0?'+':'')+f.scores[i]:'Unknown',...roads[i],f.known.some(n=>n>>1===i)?'red':'fog'))];
 if(zone.startsWith('site')){
  const id=+zone.slice(4),g=F.factions[id>>1];
  return [at('roads','County road',478,569),at('mission'+id,g.sites[id%2],480,210,'red'),at('mission'+id,'Scouting blind',256,364,'gold'),at('mission'+id,'Cache',704,367)];
 }
 const out=[at('lodge','Bunkhouse',431,170),at('depot','Stockpile',202,178),at('radio','Radio',676,163),
  at('garage','Caravan',764,438),at('roads','County road',474,607,'gold'),
  ...plots.map(([x,y],i)=>at('plot'+i,f.plots[i]?F.lots[f.plots[i]][0]:'+ Plot',x,y,f.plots[i]?'':'fog')),
  ...F.posts.map(([name],i)=>at('post'+i,name,...wall[i],f.attack?'red':'watch'))];
 const positions={farm:[232,310],power:[760,285],timber:[342,315],metal:[674,351],cook:[536,220],guard:[572,495],idle:[548,337]};
 const used={};
 f.npcs.forEach((n,i)=>{
  let [x,y]=positions[n.job];const j=used[n.job]||0;used[n.job]=j+1;
  if(['farm','power'].includes(n.job)){
   const index=f.plots.map((v,k)=>v===n.job?k:-1).filter(k=>k>=0)[j];
   if(plots[index]){const [u,v]=plots[index];x=u+57;y=v+27;}
  }else{x+=((j%3)-1)*65*(j>0?1:0);y+=Math.ceil(j/3)*45;}
  out.push(at('npc'+i,n.name.split(' ')[0],x,y,'npc'));
 });
 return out;
}
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
// Paint beyond the playable rectangle, keeping all travel and hit testing in the
// same 960 × 640 map. The sky, road and hills are cached across animation frames.
function daylight(s){
 const minute=globalThis.ColonyCalendar.civil(s.minute,s)%1440;
 return minute<330||minute>=1200?'night':minute<470||minute>=1020?'dusk':'day';
}
function horizon(c,w,h,size,light,zone){
 const night=light==='night',warm=light==='dusk',rng=random(5185);
 const [sky,low,sun,far,mid,near,ground]=night?
  ['#0b172f','#426380','#f9eccc','#263e59','#192f45','#112a33','#091c24']:
  warm?['#462f53','#ff9660','#ffe7a7','#aa5250','#693d49','#33313a','#152626']:
  ['#326574','#ffcf89','#fff2b0','#928476','#6a7566','#39564b','#19372f'];
 const top=(h-640*size)/2,foot=h-top,left=(w-960*size)/2;
 const box=(x,y,a,b,tint)=>{c.fillStyle=tint;c.fillRect(Math.round(x),Math.round(y),Math.ceil(a),Math.ceil(b));};
 const fade=(y,to,start,end)=>{
  const g=c.createLinearGradient(0,y,0,to);g.addColorStop(0,start);g.addColorStop(1,end);box(0,y,w,to-y,g);
 };
 function pine(x,y,height,color,edge){
  const u=height/22;
  box(x-u,y-12*u,2*u,12*u,color);
  for(let k=0;k<4;k++){
   const y0=y-height+k*4*u;
   for(let j=0;j<6;j++){
    const a=(.5+j*(.45+.16*k))*u;
    box(x-a,y0+j*1.35*u,a*2,1.6*u,color);
    if(edge)box(x-a,y0+j*1.35*u,a*.74,1.5*u,edge);
   }
  }
 }
 box(0,0,w,h,ground);
 if(top>1){
  fade(0,top,sky,low);
  const cx=w*(zone==='base'?.69:.33),cy=top*.55,r=Math.min(w*.079,top*.178);
  if(night)for(let i=0;i<95;i++)box(rng()*w,rng()*top,1.25,1.25,'#fff3ccba');
  const halo=c.createRadialGradient(cx,cy,r*.3,cx,cy,r*3.8);
  halo.addColorStop(0,night?'#b8cce66b':'#ffb552ca');halo.addColorStop(1,'transparent');
  box(0,0,w,top,halo);
  for(let i=-10;i<=10;i++){
   const d=Math.sqrt(105-i*i)*r/10;
   box(cx-d,cy+i*r/10,d*2,r*.11,sun);
  }
  for(let j=0;j<16;j++){
   const x=rng()*w,y=top*(.15+rng()*.5),a=w*(.04+rng()*.2);
   box(x,y,a,top*.018,night?'#7288a735':'#fff2c746');
   box(x+a*.24,y-top*.02,a*.42,top*.024,night?'#7288a722':'#fff2c737');
  }
  for(const [b,color] of [far,mid,near].entries()){
   for(let x=0;x<w;x+=3){
    const j=30*x/w+9*b;
    const start=top*(.66+b*.125+Math.sin(j*.41)*.075+Math.sin(j)*.032+rng()*.022);
    box(x,start,3,top+3,color);
   }
   if(b===0){
    // A ruined town, its water tower and an emergency radio mast.
    for(let j=0;j<22;j++){
     const x=rng()*w*.48,H=top*(.05+rng()*.16),a=5+rng()*w*.04;
     box(x,top*.81-H,a,H,mid);box(x+2,top*.79-H,a*.5,H,mid);
     for(let k=0;k<4;k++)if(rng()>.5)box(x+1+k*3,top*.82-H,1,2,'#ffefac');
    }
    const x=w*.27,y=top*.57,m=top/48;
    for(const off of [-2,2])box(x+off*m,y,1.1*m,13*m,mid);
    box(x-3*m,y-4*m,7*m,5*m,mid);box(x-2*m,y-5*m,5*m,1*m,mid);
    box(w*.48,top*.45,1.5,top*.44,mid);box(w*.48-1,top*.45,3,3,'#ff6853');
   }
  }
  for(let i=0;i<w;i+=6)pine(i,top+5,top*(.1+rng()*.21),ground);
 }
 if(left>1){
  for(let layer=0;layer<3;layer++){
   for(let y=-10;y<h+100;y+=24)for(let i=0;i<2;i++){
    const x=(rng()+.2)*left,side=i?w-x:x;
    pine(side,y,50+65*rng(),['#294940','#1c3b32','#0d2426'][layer],'#85a37226');
   }
  }
  // Highway continues on either side of the yard.
  if(zone==='base'||zone==='roads'){
   const y=top+size*(zone==='base'?613:324);
   box(0,y-20*size,w,40*size,'#38413e');
   for(let x=0;x<w;x+=28*size)box(x,y,12*size,2*size,'#c79c57');
  }
  const shade=c.createLinearGradient(0,0,w,0),end=Math.min(.49,(left+60*size)/w);
  shade.addColorStop(0,'#071619c7');shade.addColorStop(end,'transparent');
  shade.addColorStop(1-end,'transparent');shade.addColorStop(1,'#071619c7');
  box(0,0,w,h,shade);
 }
 if(foot<h){
  const trail=zone==='base'?.5:.52;
  box(0,foot,w,h-foot,near);
  c.beginPath();c.moveTo(w*trail-17*size,foot);c.lineTo(w*.32,h);c.lineTo(w*.59,h);c.lineTo(w*trail+22*size,foot);
  c.fillStyle='#796547';c.fill();
  for(let j=0;j<6;j++){
   const y=foot+top*(j+.8)/5;
   for(let x=-6;x<w+10;x+=12)if(Math.abs(x-w*trail)>w*.065)
    pine(x,y,top*(.08+rng()*.15)+8,ground,j<2?'#88b89528':'#60867c1a');
  }
  fade(foot,h,'#0b1c2100','#08151bf5');
 }
}
function draw(c,s,v){
 const zone=v.zone,base=zone==='base',county=zone==='roads',f=s?.fronts,t=v.t||0;
 const pixel=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h);};
 const rect=pixel;
 const line=(x,y,a,b,w,color)=>{c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.lineWidth=w;c.strokeStyle=color;c.stroke();};
 const polygon=(pts,color)=>{c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fillStyle=color;c.fill();};
 const circle=(x,y,r,color,ry=r)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,ry,0,0,Math.PI*2);c.fill();};
 const txt=(str,x,y,color,size=12,face='monospace')=>{
  c.font='bold '+size+'px '+face;c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(str,x,y);
 };
 const glow=(x,y,r,color)=>{
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');circle(x,y,r,g);
 };
 function tree(x,y,h,shade){
  const a=h*.41;
  circle(x+6,y,0.92*a,'#0c1c22a0',h*.13);
  rect(x-3,y-h*.38,6,h*.4,'#312f27');
  for(let i=0;i<3;i++){
   const top=y-h*(.64+.19*i),w=a*(1-.19*i),b=top+h*.53;
   polygon([x,top,x+w,b-5,x+7,b-6,x+3,b,x-w,b-3],shade?'#132e2c':'#173c32');
   polygon([x,top,x+2,b-8,x-6,b-11,x-2,b-7,x-w,b-4],shade?'#265047':'#35634a');
   polygon([x,top,x-4,top+15,x-w*.8,b-10],shade?'#3d6351':'#568452');
  }
 }
 function ground(seed){
  const r=random(seed);
  rect(0,0,960,640,base?'#596648':'#3d5643');
  for(let j=0;j<390;j++){
   const x=r()*960,y=r()*640;
   circle(x,y,r()*58+10,['#abb46311','#1d372720','#878c451b','#9ead6c10'][j%4],r()*21+4);
  }
  for(let j=0;j<1350;j++){
   const x=r()*960,y=r()*640;
   rect(x,y,3+Math.floor(r()*5),2,j%2?'#9eb36450':'#172e3266');
   if(j%4===0){rect(x+2,y-5,2,6,'#2d4834');rect(x+5,y-4,2,4,'#a2af59');}
  }
  for(let y=0;y<=660;y+=32)for(let x=2;x<=986;x+=25){
   const a=x+r()*21,b=y+r()*26;
   if(base?(x<47||x>894||y<46):(x<54||x>881||y<36||y>590||r()<.18))tree(a,b,27+r()*38,r()<.4);
  }
 }
 function path(points,w,road=false){
  const r=random(339+points[0]);
  c.lineJoin=c.lineCap='round';
  for(const [sw,col] of [[w+9,'#34342a4a'],[w+3,road?'#746946':'#7e764b'],[w,road?'#4b504b':'#a78c60'],[w-6,road?'#3f4948':'#b0966a']]){
   c.strokeStyle=col;c.lineWidth=sw;c.beginPath();
   for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.stroke();
  }
  for(let i=2;i<points.length;i+=2){
   const x=points[i-2],y=points[i-1],dx=points[i]-x,dy=points[i+1]-y;
   for(let j=0;j<Math.hypot(dx,dy)*w/190;j++){
    const m=r();rect(x+m*dx+(r()-.5)*w,y+m*dy+(r()-.5)*w,3+r()*5,2,road?'#141f262f':j%2?'#fbe29a55':'#5c48344f');
   }
  }
  if(road){
   c.setLineDash([13,14]);c.lineWidth=2;c.strokeStyle='#dcba75';c.beginPath();for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.stroke();c.setLineDash([]);
  }
  c.lineCap='butt';
 }
 function crate(x,y){
  rect(x+3,y-8,17,13,'#212a27a5');rect(x,y-15,16,16,'#483828');rect(x+1,y-14,14,13,'#ac7642');
  rect(x+2,y-12,12,9,'#745231');line(x+2,y-3,x+13,y-12,2,'#db9b60');rect(x+1,y-15,13,3,'#e5b264');
 }
 function drum(x,y,red=false){
  rect(x-7,y-18,15,18,ink);rect(x-6,y-18,12,17,red?'#b25237':'#48827b');
  rect(x-6,y-17,3,16,'#ede2b52f');for(const j of [5,12])rect(x-6,y-j,13,2,'#1e312e');
  circle(x,y-18,7,red?'#e99148':'#98b5a7',3);circle(x+2,y-19,1.6,ink);
 }
 function vehicle(x,y,col,level=1){
  circle(x+2,y+2,37,'#162520a5',9);
  for(const k of [-21,20]){circle(x+k,y-3,8,ink);circle(x+k,y-3,4,'#827863');}
  rect(x-32,y-18,65,12,col);rect(x-31,y-25,35,9,'#694a32');
  for(let j=0;j<3;j++)rect(x-32,y-23+j*5,37,3,'#b88753');
  for(const j of [-29,-1])rect(x+j,y-26,3,18,ink);
  rect(x+4,y-32,20,20,col);rect(x+8,y-29,15,10,'#293a38');rect(x+18,y-28,4,8,'#afd9cd');
  rect(x+3,y-33,22,3,ivory);rect(x+28,y-16,6,5,gold);rect(x-34,y-10,71,3,'#495045');
  if(level>=3){rect(x-29,y-31,33,14,'#5c786e');rect(x-25,y-34,26,4,'#a1ad86');}
 }
 function house(cx,y,w,h,color,kind,lv=1){
  const x=cx-w/2,b=y-h,door=kind==='garage'?w*.56:21;
  const tint=kind==='lodge'?'#c7744a':'#688578';
  polygon([x,y-4,x+18,y+9,x+w+19,y+9,x+w,y-20], '#15261e7a');
  rect(x-2,b-3,w+4,h+4,ink);
  rect(x,b,w,h-4,'#a6936c');
  for(let i=0;i<h-4;i+=6)rect(x,b+i,w,2,'#56483444');
  for(let i=0;i<w;i+=30)rect(x+i,b,4,h-3,'#544b37');
  rect(x,b,w,12,'#2227228f');
  rect(cx-door/2-3,y-h*.67-3,door+6,h*.67+3,ink);
  rect(cx-door/2,y-h*.67,door,h*.67,kind==='garage'?'#30413b':tint);
  if(kind==='garage'){for(let j=0;j<6;j++)rect(cx-door/2,y-h*.67+j*5,door,2,'#5d7266');}
  else{rect(cx-6,y-h*.6,12,h*.27,'#263f38');rect(cx+5,y-13,3,3,ivory);}
  for(let dx=16;dx<w-10;dx+=29){
   if(Math.abs(dx-w/2)<door*.5+10)continue;
   const l=x+dx,r=b+h*.32;
   rect(l-10,r-3,21,h*.43+4,ink);rect(l-8,r,17,h*.38,lv>=2||dx%2?gold:'#7ca9a1');
   rect(l-1,r,2,h*.38,'#6a573f');rect(l-10,r+5,20,2,'#544f3b');
   rect(l-12,r+h*.4+1,24,3,'#ddba85');
   if(lv>=2||dx%2)glow(l,r+5,25,'#ffbd492f');
  }
  const roof=kind==='lodge'?41:30;
  polygon([x-10,b+4,x+4,b-roof,x+w-6,b-roof,x+w+10,b+4],ink);
  polygon([x-7,b+1,x+6,b-roof+2,x+w-8,b-roof+2,x+w+7,b+1],color);
  for(let j=9;j<w-2;j+=10)line(x+j,b-roof+3,x+j-9,b,2,'#fbeaae35');
  for(let j=7;j<roof;j+=10)rect(x+4-j*.16,b-roof+j,w-10+j*.33,2,'#24181b38');
  rect(x+4,b-roof-1,w-9,3,'#f2ce88');
  rect(x-8,b,w+16,8,'#172628');rect(x-9,b,w+18,4,color);rect(x-7,b,w+14,2,'#f0bc83');
  rect(cx-door*.5-6,y-2,door+12,6,'#564938');rect(cx-door*.5-4,y-2,door+8,2,'#c9b589');
  if(kind==='lodge'){
   for(let j=12;j<w-4;j+=13)rect(x+j,b+4,4,3,'#ffd983');
   rect(cx-69,b-roof-15,138,36,ink);rect(cx-67,b-roof-13,134,31,'#df7046');
   rect(cx-65,b-roof-11,130,27,'#592f29');
   txt('V A C A N C Y',cx,b-roof+3,'#ffe7b0',16);
   for(let j=0;j<16;j++)rect(cx-62+8*j,b-roof-13,3,2,gold);
   for(let j=0;j<2;j++){rect(x+9+j*(w-24),y-h+7,5,h-6,'#f8cb7e');}
  }
  for(let j=1;j<lv;j++){rect(x+8+21*(j-1),b-roof+6,19,13,'#9daea5');rect(x+10+21*(j-1),b-roof+8,15,9,'#243f50');}
 }
 function fence(x,y,a,b,up){
  const metal=up>1,w=Math.ceil(Math.hypot(a-x,b-y)/16),h=13+up*4;
  line(x,y,a,b,6,'#181e1ca0');
  for(let i=0;i<w;i++){
   const u=x+(a-x)*i/w,v=y+(b-y)*i/w,d=Math.abs(b-y)>1?8:15;
   const size=h+(i%3===0?5:0);
   rect(u-d/2,v-size,d,size,ink);rect(u-d/2+1,v-size+1,d-2,size-3,metal?'#526a68':i%2?'#776047':'#654a35');
   rect(u-d/2+1,v-size,d-2,3,metal?'#b5c6bd':'#ba8858');
  }
  for(let i=1;i<=2;i++)line(x,y-h*i*.33,a,b-h*i*.33,3,metal?'#92a899':'#be8854');
 }
 // The keepsake mounted on the south gate matches the one in the register.
 function keepsake(x,y,id,k){
  c.save();c.translate(x,y);c.scale(k,k);
  const brass='#e7ad55',light='#fff3bc',iron='#839caa';
  const ring=(x,y,r,tone)=>{
   circle(x,y,r+2,ink);circle(x,y,r,tone);circle(x,y,r-4,ink);
   rect(x-3,y-r,6,2,light);
  };
  if(id===0){
   for(let j=-2;j<=2;j++){
    const a=j*13,b=6-3*j*j;
    ring(a,b,10,j%2?brass:iron);
    if(j>-2)line(a-16,9-3*(j-1)**2,a,b,4,light);
   }
  }else if(id===1){
   rect(-16,-27,32,54,ink);rect(-12,-24,24,48,iron);
   for(let j=-2;j<=2;j++){
    line(-19,j*8+3,19,j*8-3,8,'#7a3524');line(-19,j*8+2,19,j*8-4,4,'#f59651');
   }
  }else if(id===2){
   polygon([0,-32,23,-10,20,14,0,31,-20,14,-23,-10],ink);
   polygon([0,-27,19,-9,0,26,-18,-10],'#aae8ce');
   polygon([-18,-10,0,26,-17,12,0,-26,0,26,18,-10,17,12,0,26],'#42848a');
   rect(-4,-12,8,16,light);
  }else if(id===3){
   polygon([-26,-18,-14,-29,0,-21,14,-29,26,-18,17,2,26,20,12,17,0,30,-12,17,-26,20,-17,1],brass);
   polygon([-16,-19,0,-16,16,-19,11,1,15,12,0,21,-15,12,-11,1],'#924630');
   for(let j=-2;j<=2;j++)line(-6,j*6,6,j*6+2,2,light);
  }else if(id===4){
   for(let j=0;j<7;j++){
    const a=j===6?0:Math.sin(j*Math.PI/3)*19,b=j===6?0:Math.cos(j*Math.PI/3)*19;
    polygon([a-6,b-10,a+6,b-10,a+11,b,a+6,b+10,a-6,b+10,a-11,b],light);
    circle(a,b,7,j===6?'#ef8642':'#bb6125');rect(a-3,b-5,4,4,gold);
   }
  }else{
   ring(0,-14,15,iron);
   for(const d of [-1,1]){
    c.save();c.rotate(-d*.46);
    const metal=d<0?brass:iron;
    rect(-3,1,7,28,metal);rect(-9,16,8,4,metal);rect(-11,24,9,5,metal);
    ring(0,0,10,metal);c.restore();
   }
  }
  c.restore();
 }
 function tower(x,y,i,lv){
  if(i===1){
   for(const d of [-1,1]){
    rect(x+d*40-6,y-48,12,50,ink);rect(x+d*40-5,y-48,9,48,'#95734b');
    rect(x+d*40-6,y-51,12,5,gold);
   }
   rect(x-38,y-32,76,24,ink);
   for(let k=0;k<7;k++)rect(x-36+10*k,y-31,9,21,lv>1?'#809188':'#965f42');
   line(x-36,y-10,x+35,y-31,4,'#caaa75');
   line(x-36,y-31,x+35,y-10,4,'#caaa75');
   return;
  }
  if(i===3){
   house(x,y,70,41,'#a8ad84','aid',lv);rect(x-12,y-66,24,23,'#e8d9ad');rect(x-3,y-63,6,17,'#b34431');rect(x-8,y-58,16,6,'#b34431');return;
  }
  const wood=lv===1?'#997342':'#7f9491';
  for(const d of [-1,1]){
   rect(x+d*15-3,y-54,7,54,ink);rect(x+d*15-2,y-53,4,51,wood);
   line(x+d*13,y-6,x-d*13,y-38,4,wood);
  }
  rect(x-25,y-43,50,6,ink);rect(x-23,y-54,46,13,wood);rect(x-24,y-54,48,2,ivory);
  if(lv>1||i===0){
   for(const d of [-1,1])rect(x+d*18-2,y-77,4,23,'#534637');
   polygon([x-29,y-73,x-14,y-88,x+13,y-88,x+30,y-73],lv>1?'#46787a':'#ba663c');
   rect(x-27,y-74,55,3,ink);
  }
  if(i===2||lv===3){
   rect(x-2,y-107,4,50,ink);rect(x-10,y-99,20,2,ivory);rect(x-13,y-94,26,2,ivory);rect(x-2,y-110,5,6,'#ff5f49');
  }
 }
 function plot(x,y,type){
  rect(x-54,y-63,108,64,'#37372d55');rect(x-52,y-61,104,59,type==='farm'?'#715339':'#99865d');
  for(const m of [-1,1])for(const n of [-1,1]){
   const u=x+m*50,b=y-27+n*27;rect(u-3,b-13,6,13,ink);rect(u-2,b-13,4,12,'#ac7951');rect(u-3,b-14,6,3,'#f0c584');
  }
  if(!type){
   for(let k=-45;k<47;k+=12){rect(x+k,y-57,6,2,'#e6cb8e');rect(x+k,y-5,6,2,'#e6cb8e');}
   rect(x-11,y-34,22,6,'#d6bc85');rect(x-3,y-42,6,22,'#d6bc85');
  }else if(type==='farm'){
   for(let n=0;n<4;n++){
    const b=y-8-n*13;
    rect(x-46,b-2,92,5,'#503b2a');
    for(let k=-40;k<=45;k+=13){
     circle(x+k,b-5,5,'#345131');circle(x+k-2,b-6,3,'#91b943');rect(x+k+2,b-11,4,6,'#c7d65c');
     if((k+n)%3===0)rect(x+k-2,b-3,4,3,'#ea8839');
    }
   }
  }else{
   house(x,y,82,36,type==='bastion'?'#575d50':type==='mill'?'#b46838':'#396a6e',type,2);
   if(type==='power')drum(x+42,y,true);
   if(type==='mill')for(let j=0;j<3;j++)circle(x-30+j*9,y,6,'#cea36e');
  }
 }
 function camp(){
  ground(234);
  path([-12,617,236,615,485,612,981,609],55,true);
  path([478,619,472,528,461,381,407,290,423,144],50);
  path([70,242,207,226,379,284,677,227,870,187],38);
  path([105,457,263,379,428,369,561,354,721,388,770,449],36);
  path([202,167,261,281,269,389,216,453],25);
  path([679,156,656,228,688,322,674,417,574,487],25);
  path([347,456,459,488,609,483],27);
  const perimeter=Math.max(1,s.colony.town.levels.perimeter||1);
  fence(71,86,890,86,perimeter);fence(71,86,71,524,perimeter);fence(890,86,890,524,perimeter);
  fence(71,525,424,525,perimeter);fence(505,525,897,525,perimeter);
  house(431,170,276,65,'#b64c34','lodge',f.build.lodge);
  house(202,178,132,54,'#4e7972','store',f.build.depot);house(676,163,118,50,'#457879','radio',f.build.radio);
  for(let n=0;n<4;n++){rect(592,65+n*12,26,3,'#352f29');line(594,65+n*12,616,77+n*12,2,ink);}
  line(590,144,604,38,4,ink);line(618,139,604,38,4,ink);circle(604,36,4,'#ff7452');
  for(let i=0;i<3;i++){rect(699,96-i*11,9,11,'#3c4947');}
  crate(144,186);crate(160,185);crate(152,173);drum(563,181,true);drum(574,178);
  drum(720,174);drum(734,171,true);
  for(const [i,[x,y]] of plots.entries())plot(x,y,f.plots[i]);
  house(764,438,135,57,'#536f68','garage',f.build.garage);
  if(f.build.garage&&!f.trip)vehicle(811,452,'#c95537',f.build.garage);
  if(!f.build.garage){crate(815,441);crate(799,441);circle(811,442,9,ink);circle(811,442,5,'#706448');}
  wall.forEach(([x,y],i)=>tower(x,y,i,f.posts[i]));
  if(f.badges.length&&!f.over){
   rect(421,478,88,9,ink);rect(424,478,82,3,gold);
   circle(465,486,22,ink);
   keepsake(465,486,f.last?.won?f.last.who:f.badges.at(-1),.6);
  }
  for(const [x,y] of [[842,289],[848,318],[123,357],[311,360],[589,261],[578,252],[322,233]])tree(x,y,43,false);
  for(let i=0;i<8;i++)circle(326+(i%4)*8,220+Math.floor(i/4)*7,5,'#c08951');
  for(let j=0;j<2;j++){crate(609+j*17,311);drum(131+j*15,487,!!j);}
  for(let i=0;i<10;i++)circle(478+Math.cos(i*.63)*20,302+Math.sin(i*.63)*11,6,i%2?'#554232':'#7c6848',4);
  for(let i=0;i<5;i++){
   const x=i*213+24;
   rect(x,484,5,74,'#443f31');rect(x-8,488,21,3,'#6c5136');rect(x-7,486,3,4,ivory);
   if(i){
    c.beginPath();c.moveTo(x-213,490);c.quadraticCurveTo(x-104,544,x,490);c.strokeStyle='#212d29';c.lineWidth=1.5;c.stroke();
   }
  }
  vehicle(270,592,'#954633');
  for(let j=0;j<3;j++){drum(656+j*17,588,j%2===0);}
  for(let k=0;k<2;k++)for(let n=0;n<9;n++)tree(11+k*797+n*20,651,31+8*(n%3),n%2);
 }
 function beast(x,y,i,b){
  circle(x,y,13,'#14231fb0',5);
  if(i===3||i===4){
   const col=threats[i];
   for(const d of [-1,1]){line(x+d*5,y-10,x+d*12,y-1,3,ink);line(x+d*3,y-15,x+d*15,y-20,2,col);}
   circle(x,y-12,11,ink,7);circle(x,y-14,7,col,5);circle(x+8,y-12,5,ink);
   rect(x+9,y-14,3,3,'#ff645a');
  }else{
   person(x,y,threats[i],i+6,b,false);
   if(i===1){rect(x-9,y-32,18,14,'#36444a');rect(x-8,y-30,16,4,'#b2d6c9');rect(x-6,y-24,12,2,'#ff4739');}
   if(i===2){circle(x,y-27,10,'#a8edbf',9);for(const d of [-1,1])circle(x+d*4,y-26,2,ink,3);}
   if(i===5)rect(x-7,y-26,14,7,'#92a665');
  }
 }
 function outpost(x,y,i,k=1){
  circle(x,y-9,62,'#413c31a9',24);
  if(i===0){vehicle(x-15,y-8,'#d25839');fence(x-56,y+3,x+42,y+3,1);rect(x+32,y-67,4,62,ink);polygon([x+35,y-65,x+63,y-52,x+35,y-45],'#ed6148');}
  if(i===1){house(x,y,85,35,'#616e71','garage',2);tower(x-37,y,2,1);}
  if(i===2){glow(x,y-32,70,'#43ffd677');circle(x,y-33,51,'#132732',19);circle(x,y-37,47,'#42757c',14);circle(x,y-45,23,'#88e5c1',19);rect(x-39,y-32,78,4,'#a0f9cf');}
  if(i===3){for(let j=0;j<4;j++)tree(x-45+j*32,y-12,52+(j%2)*18,false);beast(x-10,y-5,i,0);beast(x+25,y,i,0);}
  if(i===4){for(let a=-1;a<2;a++)for(let b=0;b<4-Math.abs(a);b++){circle(x+a*22,y-10-b*13,16,'#65406e',14);circle(x+a*22,y-15-b*13,12,'#9771ac',10);circle(x+a*22,y-14-b*13,5,'#34273d',6);}}
  if(i===5){for(let j=0;j<3;j++)vehicle(x+(j===2?0:j*45-22),y-2-Math.floor(j/2)*23,j%2?'#716144':'#7b4b34');drum(x+38,y-1,true);}
  if(k===2){crate(x-34,y-3);drum(x-42,y-2,true);}
 }
 function world(){
  ground(572);path([569,-15,614,142,564,261,577,369,522,503,567,660],44);
  path([569,-15,614,142,564,261,577,369,522,503,567,660],38,true);
  path([478,664,493,432,474,331,455,249,461,-19],38,true);
  path([-8,320,183,335,476,324,684,311,979,328],33,true);
  for(const [i,[x,y]] of roads.entries()){
   path([x,y,x+(x<300?64:x>650?-64:35),y<300?206:418,i%3===1?469:x<300?258:693,321],18);
   if(f.known.some(n=>n>>1===i))outpost(x,y,i);
   else{circle(x,y-28,43,'#1e332fdf',34);txt('?',x,y-27,'#89a392',35);}
  }
  for(const [i,[x,y]] of neighbors.entries()){
   house(x-14,y,86,36,'#538580','town',2);house(x+36,y+3,48,26,'#b67747','town',1);drum(x-47,y);if(f.partners[i])crate(x+29,y+4);
  }
  house(475,333,170,44,'#bf5239','lodge',2);
 }
 function field(){
  const id=+zone.slice(4),i=id>>1;
  ground(21+id);path([470,658,482,481,562,373,480,202],38,true);
  path([239,361,417,332,561,386,704,355],25);
  for(let j=0;j<3;j++)outpost(317+163*j,j===1?210:163,i,1+(id%2));
  house(256,364,96,41,'#676545','blind',1);
  for(let j=0;j<8;j++)crate(676+(j%4)*17,322+Math.floor(j/4)*18);
  vehicle(608,519,'#936738');drum(653,522,true);
  rect(0,0,960,640,threats[i]+'18');
 }
 function person(x,y,col,k,b,own){
  const skin=['#efad74','#975c41','#f2bf87','#c77e54','#965332'][k%5],leg=b?3:0;
  c.save();
  if(!v.tile&&v.label>17){
   c.translate(x,y);
   const scale=Math.min(1.34,v.label/18);c.scale(scale,scale);c.translate(-x,-y);
  }
  circle(x,y-1,13,'#11262190',5);
  if(own){circle(x,y-1,17,gold,6);circle(x,y-1,14,'#463822',4);}
  for(const d of [-1,1]){rect(x+d*4-3,y-11,6,10-(d>0?leg:0),ink);rect(x+d*4-3,y-4-(d>0?leg:0),6,3,'#483021');}
  rect(x-8,y-22,16,14,ink);rect(x-6,y-20,12,11,col);rect(x-2,y-18,2,9,'#392e2777');
  rect(x-10,y-19,4,9,col);rect(x+6,y-19,4,9,col);
  rect(x-10,y-12,4,4,skin);rect(x+6,y-12,4,4,skin);
  rect(x-8,y-32,16,13,ink);rect(x-6,y-30,12,11,skin);rect(x-7,y-32,14,5,'#4a3028');rect(x-4,y-25,2,3,ink);rect(x+3,y-25,2,3,ink);
  if(own||k%2===0){rect(x-7,y-35,15,6,col);rect(x-9,y-30,18,3,col);}
  else rect(x-10,y-31,4,11,'#4a3028');
  if(own){const q=Math.round(2*Math.sin(t/290));polygon([x-6,y-45+q,x+6,y-45+q,x,y-39+q],gold);}
  c.restore();
 }
 // Use the same sprites on signs, field notes and decision screens as in the yard.
 if(v.tile){
  const type=v.tile,n=v.index||0,lv=v.level||1;
  c.translate(48,74);
  if(type==='person'||type==='npc'){
   c.scale(2.6,2.6);
   const k=type==='npc'?n+2:n;
   person(0,7,colors[(type==='npc'?n+3:n-1)%8],k,false,type==='person');
  }else if(type==='relic')keepsake(0,-24,n,1.16);
  else if(type==='plot')plot(0,0,n||'');
  else if(type==='post'){c.scale(.77,.77);tower(0,8,n,lv);}
  else if(type==='site'){c.scale(.78,.78);outpost(0,0,n);}
  else if(type==='garage') {c.scale(1.32,1.32);vehicle(0,-1,'#d35735',lv);}
  else if(type==='depot'){c.scale(2,2);crate(-20,0);crate(-2,0);crate(-11,-16);}
  else if(type==='radio'){c.scale(.8,.8);tower(0,12,2,2);}
  else if(type==='town'){house(-14,0,51,32,'#4b8475','town',lv);house(19,-2,43,24,'#bc7047','town',1);}
  else if(type==='lodge'){c.scale(.54,.75);house(0,2,152,47,'#bc5135','lodge',lv);}
  return;
 }
 if(!v.layer){
  if(base)camp();else if(county)world();else field();
  const shadow=c.createRadialGradient(484,320,210,484,320,582);
  shadow.addColorStop(0,'transparent');shadow.addColorStop(1,'#0819259e');rect(0,0,960,640,shadow);
  if(v.terrain)return;
 }else c.drawImage(v.layer,0,0,960,640);
 const night=v.light==='night',evening=v.light==='dusk';
 if(night||evening){
  rect(0,0,960,640,night?'#0b1c42a1':'#823a342c');
  const lights=base?[[431,145],[200,148],[676,138],[765,420],[465,520],[90,214],[860,140],[101,415]]:
   county?[[475,315],...neighbors]:[[256,339],[480,180],[607,504]];
  for(const [x,y] of lights){
   glow(x,y,82,night?'#ffa73c86':'#ffbc5752');
   rect(x-3,y-5,6,5,'#ffda79');
   if(night){rect(x-1,y-4,3,3,ivory);glow(x,y,18,'#ffac38a3');}
  }
  if(base)for(const dx of [317,345,374,489,517,547]){
   rect(dx-6,126,13,20,'#f9bb56');rect(dx-1,126,2,20,'#90513a');rect(dx-6,133,13,2,'#90513a');
  }
 }
 if(base){
  // The marquee, mast, chimney and embers respond to the club clock.
  for(let j=0;j<15;j++)rect(374+j*8,53,3,3,(j+Math.floor(t/225))%4?'#ffbe57':'#fff5b5');
  glow(432,69,86,night?'#ff603854':'#ff89312e');
  glow(604,36,12+3*Math.cos(t/320),'#ff553a9e');
  if(t%2000<760)rect(602,34,5,5,'#ffefd9');
  for(let j=0;j<6;j++){
   const k=(t/3700+j/6)%1;
   c.globalAlpha=(1-k)*.4;
   const x=702+18*k+Math.sin(k*8)*5;
   rect(x,71-57*k,6+10*k,6+5*k,'#f9edf0');
  }
  c.globalAlpha=1;
  for(let j=0;j<9;j++){
   const k=(t/1700+j/9)%1;
   rect(479+Math.sin(j*6.3+k*4)*12+Math.cos(j*2)*7,286-k*31,2,3,k>.68?'#e0814855':ivory);
  }
  if(f.attack){
   const id=F.factions[f.attack.who].waves[f.attack.wave],[x,y]=wall[id];
   glow(x,y-20,84+8*Math.cos(t/350),'#ff542b83');
   c.strokeStyle='#ffbc71';c.lineWidth=3;c.setLineDash([6,7]);c.lineDashOffset=-t/85;
   c.beginPath();c.ellipse(x,y-24,51,44,0,0,2*Math.PI);c.stroke();c.setLineDash([]);
  }
 }

 if(base){
  glow(479,298,60+4*Math.sin(t/140),'#ffac3d7a');
  for(let j=0;j<7;j++){
   const x=466+j*4,fl=13+Math.sin(t/150+j*5)*9;
   polygon([x-4,301,x+2,303-fl,x+6,303],j%2?'#f78939':'#ffd267');
  }
  if(f.attack){
   const a=f.attack,g=F.factions[a.who],w=g.waves[a.wave],dest=wall[w];
   rect(0,0,960,640,'#881d2525');
   for(let j=0;j<11;j++){
    const k=((j*.193+t/9800)%1),from=[[8,457],[655,628],[955,338],[19,589]][w];
    const x=from[0]+(dest[0]-from[0])*k*.75+Math.sin(j*17)*18,y=from[1]+(dest[1]-from[1])*k*.75+Math.cos(j*2)*11;
    beast(x,y,a.who,(t/180+j)%2<1);
    if(j%3===1&&a.crew.length){
     const p=wall[a.crew[j%a.crew.length].post],m=(t/1700+.2*j)%1;
     line(p[0]+(x-p[0])*m,p[1]-38+(y-p[1]+22)*m,p[0]+(x-p[0])*(m+.04),p[1]-38+(y-p[1]+22)*(m+.04),2,'#ffda87');
    }
   }
  }
 }else if(county&&f.trip){
  const r=f.trip,[x,y]=neighbors[r.id],k=1-Math.abs((s.minute-r.from)/(r.at-r.from)*2-1);
  vehicle(487+(x-487)*k,355+(y-355)*k,'#ec7948',f.build.garage);
 }else if(!county){
  for(let j=0;j<5;j++)beast(300+j*91+Math.sin(t/1800+j*3)*48,264+Math.cos(t/2000+j*8)*28,(+zone.slice(4))>>1,(t/230+j)%2<1);
 }
 const chips=[],people=[],spots=features(s,zone);
 // Leave roofs, faces and working plots visible even when the map is fit to a phone.
 const scenery=spots.filter(o=>o.tone!=='npc').map(o=>({
  x:o.x,y:o.y-27,w:o.id==='lodge'?268:o.id.startsWith('post')?58:94,h:54
 }));
 // Give interactive places priority over player nameplates. Every label uses
 // the same measured rectangle for painting and hit testing.
 function chip(title,x,y,tone,soft=false){
  const color=({goal:'#1f241b',gold,red:'#ffa481',watch:'#c5e1ee',npc:mint,fog:'#c5d4c6',friendly:mint})[tone]||ivory;
  const size=v.label||13;c.font='bold '+size+'px sans-serif';
  let label=title;
  if(soft&&label.length>12)label=label.slice(0,11)+'…';
  const w=Math.ceil(c.measureText(label).width)+18,h=size+10;
  const clamp=(u,a,b)=>Math.max(a,Math.min(u,b));
  const cx=clamp(x,w/2+4,956-w/2),cy=clamp(y,h/2+2,638-h/2);
  const free=(x,y)=>{
   const hits=i=>Math.abs(i.x-x)<(w+i.w)/2+3&&Math.abs(i.y-y)<(h+i.h)/2+3;
   return !chips.some(hits)&&(!soft||(!scenery.some(hits)&&!people.some(hits)));
  };
  const candidates=soft?[[0,0],[.71,.85],[-.71,.85],[.5,0],[-.5,0],[0,-.5]]:
   [[0,0],[0,1],[0,-1],[.44,0],[-.44,0],[0,2],[0,-2]];
  let found=false;
  for(const [dx,dy] of candidates){
   x=clamp(cx+dx*w,w/2+4,956-w/2);y=clamp(cy+dy*(h+4),h/2+2,638-h/2);
   if(free(x,y)){found=true;break;}
  }
  if(!found&&soft)return;
  chips.push({x,y,w,h});
  rect(x-w/2-1,y-h/2-1,w+2,h+2,'#0b171af0');rect(x-w/2,y-h/2,w,h,tone==='goal'?'#ffda74':tone==='gold'?'#443823':tone==='red'?'#492828':'#162724ec');
  rect(x-w/2,y-h/2,Math.max(3,size*.16),h,color);txt(label,x+1,y+.5,color,size,'sans-serif');
  return {x,y,w,h};
 }
 const alive=s.survivors.filter(p=>p.condition==='Ready');
 const posted={},names=[];
 const nameGap=52+Math.round(((v.label||13)+10)/2);
 for(const p of alive){
  const q=f.attack?.crew.find(r=>r.key===p.keyNo),stop=p.frontStop?.season===f.season?p.frontStop:null;
  let x=394+(p.keyNo%5)*37,y=394+Math.floor((p.keyNo%20)/5)*30;
  if(q&&base){const u=posted[q.post]||0;posted[q.post]=u+1;
   x=wall[q.post][0]+(q.post===2?-1:1)*(26+u%3*22);y=wall[q.post][1]-10+Math.floor(u/3)*28;
  }else if(p.id===v.id)continue;
  else if(q||zone!==(stop?.zone||'base')||!F.ready(s,p))continue;
  else if(stop)({x,y}=stop);
  person(x,y,colors[(p.keyNo-1)%8],p.keyNo,false,false);
  people.push({x,y:y-19,w:24,h:38});
  if(q||alive.length<=5)names.push([p.name,x,y-nameGap,q?'gold':'watch']);
 }
 const aim=spots.find(o=>o.id===v.target);
 for(const obj of spots){
  const {x,y,title,tone}=obj;
  if(tone==='npc'){
   people.push({x,y:y-19,w:24,h:38});
   const k=+obj.id.slice(3);person(x,y,colors[(k+3)%8],k+2,Math.sin(t/420+k)>0,false);
   continue;
  }
  obj.box=chip(title,x,y+Math.max(15,v.label*.85),obj===aim?'goal':tone);
 }
 people.push({x:v.x,y:v.y-19,w:24,h:38});
 for(const o of spots)if(o.tone==='npc')o.box=chip(o.title,o.x,o.y-nameGap,'npc',true);
 for(const args of names)chip(...args,true);
 const p=s.survivors.find(q=>q.id===v.id);
 if(aim?.box){
  const {x,y,w,h}=aim.box;
  c.strokeStyle='#ffe296';c.lineWidth=2;
  c.strokeRect(x-w/2-1,y-h/2-1,w+2,h+2);
 }
 if(v.dest){
  c.strokeStyle=gold;c.lineWidth=2;c.beginPath();c.ellipse(v.dest.x,v.dest.y,12,6,0,0,Math.PI*2);c.stroke();
 }
 if(p&&(!F.onWatch(s,p)||!base))person(v.x,v.y,colors[(p.keyNo-1)%8],p.keyNo,v.dest&&t%360<180,true);
 return spots;
}
globalThis.FrontArt={draw,features,wall,horizon,daylight};
})();
