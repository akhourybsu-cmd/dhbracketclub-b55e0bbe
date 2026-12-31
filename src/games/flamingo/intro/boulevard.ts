import { coupe } from './coupe';
import { overpass, searchlights, wayfinder } from './causeway';
import { cos, ease, gradient, halo, path, PI, scatter, sin, type Brush, type Point } from './paint';

type Project = (x:number,z:number,y?:number)=>Point;

function palm() {
  const sprite=document.createElement('canvas');
  sprite.width=500;
  sprite.height=800;
  const c=sprite.getContext('2d')!;
  c.fillStyle='#100d23';
  c.beginPath();
  c.moveTo(227,800);
  c.quadraticCurveTo(222,460,286,192);
  c.lineTo(300,192);
  c.quadraticCurveTo(249,490,267,800);
  c.fill();
  c.strokeStyle='#b94665';c.lineWidth=3;
  c.beginPath();c.moveTo(267,800);c.quadraticCurveTo(249,490,300,192);c.stroke();
  // Spiral strings of warm bulbs pick up the canopy colours downtown.
  for(let i=0;i<39;i++){
    const p=i/40;
    const x=248+44*p*p, y=798-p*555;
    path(c,[[x-16,y-9],[x+14,y]],null,'#e6a454',2);
    halo(c,x+sin(i*5)*12,y-4,16,13,'#ffa938');
    c.fillStyle='#ffecad';
    c.fillRect(x+sin(i*5)*12-2,y-6,5,5);
  }
  c.translate(283,192);
  for(let i=0;i<15;i++){
    c.save();
    c.scale(i%2===0?1:-1,1);
    c.rotate(-1.23+i*.188);
    const r=125+scatter(i)*87;
    const stem=(p:number):Point=>[p*r,r*(p*p-.48*p)*.8];
    path(c,Array.from({length:17},(_,k)=>stem(k/16)),null,'#170e25',5);
    for(let n=0;n<29;n++){
      const p=n/29;
      const [x,y]=stem(p);
      const reach=(1.12-p)*(37+18*scatter(n));
      path(c,[[x,y],[x+reach*.68,y+reach*(.36+p)],[x+reach*.44,y+reach*(1.36+p)],[x+4,y+6]],'#0b0a1d');
      path(c,[[x,y],[x+reach*.87,y-reach*.55],[x+reach*.8,y+reach*.1],[x+2,y+7]],'#0e0a1e');
    }
    c.restore();
  }
  return sprite;
}

function road(c:Brush, project:Project, at:number, w:number,h:number,horizon:number) {
  c.fillStyle=gradient(c,[0,horizon],[0,h],'#cf546a','#603752','#31203b','#090b20','#090618');
  c.fillRect(0,horizon,w,h);
  const edge=(lane:number,f:number,t:number):Point[]=>{
    const points:Point[]=[];
    for(let i=0;i<=22;i++)points.push(project(lane,f*(t/f)**(i/22)));
    return points;
  };
  const lane=(left:number,right:number,fill:string)=>{
    path(c,[...edge(left,1,390),...edge(right,390,1)],fill);
  };
  // Damp asphalt, sunset and neon spilling from the lamp posts.
  halo(c,w*.5,horizon,w*.48,(h-horizon)*1.36,'#ff644b');
  lane(-.078,-.03,'#e6a56a');
  lane(.03,.078,'#e6a56a');
  for(const s of [-1,1]){
    const color=s>0?'#42ebe9':'#ff175f';
    lane(s*6.9,s*390,'#150e26');
    lane(s*6.76,s*6.9,'#ffe2b5');
    lane(s*6.54,s*6.6,'#e47171');
    lane(s*5.64,s*6.5,s>0?'#1abacc4c':'#dd0e5a66');
    const strip=[...edge(s*7,.25,390),...edge(s*7,390,.25).map(([x,y]):Point=>[x,y-(y-horizon)*.46])];
    path(c,strip,'#200e29',color,Math.max(1,h*.002));
    for(const height of [.36,.59]){
      path(c,edge(s*7,.25,390).map(([x,y])=>[x,y-(y-horizon)*height]),null,
        height>.5?'#ffc37c':color,Math.max(1,h*.0024));
    }
    for(let i=0;i<24;i++){
      const z=3+(i*12-at%12);
      if(z<1.5)continue;
      path(c,[project(s*3.4,z),project(s*3.56,z),project(s*3.56,z+4),project(s*3.4,z+4)],'#ffe7cc');
    }
    for(let i=0;i<125;i++){
      const t=((i*.008+at*.0018)%1)**2;
      const y=horizon+(h-horizon)*t;
      const mid=w*(.5+s*scatter(i)*(.06+.46*t));
      const half=w*(.003+scatter(i+31)*.081*t);
      c.fillStyle=i%4===0?'#02052466':i%3?'#ffcbac47':s>0?'#5afff930':'#ff258d42';
      c.fillRect(mid-half,y,half*2,h*(.0006+t*.0021));
    }
  }
}

function traffic(c:Brush,project:Project,z:number,lane:number,scale:number,color:string){
  if(z<1.5 || z>145)return;
  const [x,y]=project(lane,z);
  const u=scale/z;
  c.save();
  c.translate(x,y);
  c.scale(u,u);
  halo(c,0,0,2,.48,'#15081b');
  for(const s of [-1,1])halo(c,s*.7,.28,.49,1.21,'#ff3d37');
  const metal=gradient(c,[0,-1.32],[0,-.12],color,'#371f47',color,'#341328','#150d23');
  const glass=gradient(c,[0,-1.27],[0,-.86],'#ffb29c','#854877','#291c40');
  c.fillStyle='#0c0a19';
  for(const s of [-1,1])c.fillRect(s*.8-.147,-.42,.294,.42);
  path(c,[[-.98,-.17],[-1,-.82],[-.82,-.94],[-.59,-1.31],[.59,-1.31],[.82,-.94],[1,-.82],[.98,-.17]],metal,color,.02);
  path(c,[[-.76,-.91],[-.54,-1.255],[.54,-1.255],[.76,-.91]],glass,'#ffc49e',.015);
  c.fillStyle='#1b1027';c.fillRect(-.95,-.74,1.9,.31);
  c.fillStyle='#ffd5af';
  c.fillRect(-.98,-.82,1.96,.023);
  c.fillRect(-.98,-.34,1.96,.037);
  c.fillStyle='#10091e';c.fillRect(-1,-.298,2,.091);
  c.fillStyle='#f7b192';
  c.fillRect(-.19,-.663,.38,.165);
  c.fillStyle='#462242';c.fillRect(-.13,-.603,.26,.055);
  for(const s of [-1,1]){
    c.fillStyle='#0c0a19';c.fillRect(s*.91-.16,-.959,.32,.086);
    for(let j=0;j<3;j++){
      c.fillStyle=j===2?'#ffb259':'#ff3251';
      c.fillRect(s*(.45+.192*j)-.084,-.695,.168,.198);
      c.fillStyle='#fff0d5';
      c.fillRect(s*(.45+.192*j)-.084,-.635,.168,.024);
    }
    c.globalCompositeOperation='lighter';
    halo(c,s*.69,-.57,.68,.28,'#e6092e');
    c.globalCompositeOperation='source-over';
  }
  c.restore();
}

function roadside(c:Brush,tree:HTMLCanvasElement,project:Project,z:number,s:number,u:number) {
  if(z<2.6 || z>210)return;
  const [tx,ty]=project(s*8.5,z);
  if(tx-6*u>c.canvas.width || tx+6*u<0) return;
  c.save();
  c.translate(tx,ty);c.scale(-s,1);
  c.drawImage(tree,-3*u,-10.8*u,6.75*u,10.8*u);
  c.restore();
  const [x,y]=project(s*7,z);
  const color=s>0?'#56fdf4':'#fe2473';
  c.save();
  c.translate(x,y);c.scale(-s*u,u);
  path(c,[[0,0],[.05,-6.8],[1.09,-7.9],[2.7,-7.9]],null,'#19142c',.15);
  path(c,[[.05,-.2],[.12,-6.8],[1.12,-7.84],[2.7,-7.84]],null,color,.036);
  path(c,[[-.1,0],[.1,0],[.1,-4.76],[-.1,-4.76]],'#16162c',color,.02);
  c.globalCompositeOperation='lighter';
  halo(c,2.41,-7.82,2.3,1.18,color);
  halo(c,2.41,-7.82,3.74,.077,color);
  halo(c,.115,-2.36,.335,3,color);
  c.fillStyle='#fff2be';
  c.fillRect(1.94,-7.93,.91,.17);
  c.fillStyle=color;c.fillRect(.082,-4.29,.06,3.49);
  halo(c,1,0,.65,4,color);
  c.restore();
}


export function boulevard(tree=palm(),panel=wayfinder()) {
  return (c:Brush,sky:HTMLImageElement,t:number)=>{
    const {width:w,height:h}=c.canvas;
    const wide=ease(w/h,.54,1.55);
    const moving=ease(t,0,.6);
    const shift=ease(t,1.4,2.25)-ease(t,2.52,3.63);
    const horizon=h*(.49+wide*.06-.041*moving+.01*sin(t*3));
    const lens=h*(.57+wide*.22);
    const distance=30*t+2.6*t*t;
    const bend=.065*sin(t*2)*moving;
    const onRoad:Project=(x,z,y=0)=>[
      w*.5+lens*((x-2.2*shift)/z+bend*(1-Math.exp(-z*.053))),
      horizon+lens*(1.46-y)/z,
    ];
    const bw=Math.max(w*1.04,h*(1.18+.05*t));
    const bh=Math.min(bw*.5,h*.8);
    c.fillStyle='#130b2b';c.fillRect(0,0,w,h);
    if(sky.naturalWidth)c.drawImage(sky,w*.5-bw*.5+lens*bend*.32,horizon-bh*.989,bw,bh);
    else {
      c.fillStyle=gradient(c,[0,0],[0,horizon],'#161137','#be1861','#ffb463');
      c.fillRect(0,0,w,horizon);
    }
    searchlights(c,w*.5+lens*bend*.32,horizon-bh*.19,h*.58,t);
    road(c,onRoad,distance,w,h,horizon);
    const sign=146-distance;
    for(let i=10;i>=0;i--){
      const z=i*20+11-distance%20;
      if(sign>=z && sign<z+20 && sign>6)overpass(c,panel,onRoad(0,sign),lens/sign);
      for(const s of [-1,1])roadside(c,tree,onRoad,z,s,lens/z);
    }
    traffic(c,onRoad,98-21*t,5.1,lens,'#5899ce');
    traffic(c,onRoad,75-21*t,2.3,lens,'#ff7248');
    traffic(c,onRoad,43-23*t,-2.84,lens,'#fbca6d');
    const u=Math.min(w*(.297-.104*moving),h*(.26-.08*moving))*(1+.07*sin(t*3)*moving+.24*ease(t,3.79,4.68));
    const x=w*(.5+.055*sin(t*3.44)*moving+.075*shift)-u*.31*(1-moving);
    const floor=horizon+u*(1.06+.29*moving)+h*.013;
    const brake=ease(t,3.96,4.31);
    const car={x,floor,size:u,yaw:-.135+moving*(.135+.175*cos(3.38*t)+.59*brake),eye:1.22+.31*moving,
      spin:distance/.33,brake,shine:sin(2*PI*distance/20),steer:0};
    c.save();
    c.globalAlpha=.115;
    c.translate(0,2*floor);
    c.scale(1,-1);
    coupe(c,{...car,eye:-car.eye});
    c.restore();
    halo(c,x,floor+u*.21,2*u,.66*u,'#170720');
    halo(c,x,floor+u*.22,1.35*u,.44*u,'#0c071c');
    for(const s of [-1,1]){
      halo(c,x+s*.78*u,floor+.54*u,u*.46,1.02*u,'#f51a56');
      if(t>0 && t<4.16){
        const boost=(1-Math.abs(cos(PI*t*.787))**.04);
        const [fx,fy]=[x+s*.9*u-u*car.yaw*2.52,floor+u*.135];
        halo(c,fx,fy,.22*u,u*(.1+boost*.65),'#fc5228');
        halo(c,fx,fy,.098*u,u*(.047+boost*.35),'#ffe88d');
      }
    }
    coupe(c,car);
    for(let i=0;i<40;i++){
      const r=(t*1.55+scatter(i))%1;
      const s=i%2?1:-1;
      const dx=w*(.35+scatter(i+1)*.57)*s;
      const dy=h*(scatter(i+3)-.45);
      path(c,[[x+dx*r,horizon+dy*r],[x+dx*(r+.25),horizon+dy*(r+.25)]],null,
        r>.51 && t>0?'#ffdec653':'#ffffff00',.0018*h);
    }
  };
}
