import { coupe } from './coupe';
import { clamp, cos, ease, gradient, halo, path, PI, ramp, scatter, sin, type Brush } from './paint';

// Door leaves are texture-mapped onto two vertical planes. Fixed hinges on
// the jambs, brass edge thickness and foreshortening as they swing inward.
function doors(c:Brush, plate:HTMLImageElement, open:number) {
  if (open<=0) return;
  const edge=168, top=305, height=389;
  const angle=open*PI*.499;
  c.clearRect(719,top,edge*2,height);
  for(const side of [-1,1]){
    const hinge=887+side*edge;
    const project=(d:number)=>edge-(edge-d*cos(angle))/(1+d*sin(angle)/510);
    c.save();
    c.translate(hinge,top+height/2);
    c.scale(-side,1);
    const inner=project(edge);
    const extent=height/2/(1+edge*sin(angle)/510);
    path(c,[[0,-height/2],[inner,-extent],[inner,extent],[0,height/2]],'#451929');
    for(let d=0;d<edge;d+=3){
      const column=project(d);
      const h=height/(1+(d+1.5)*sin(angle)/510);
      c.save();
      c.translate(column,0);
      const width=project(d+3)-column+.38;
      if(side===1){c.translate(width,0);c.scale(-1,1);}
      c.drawImage(plate,side===1?hinge-d-3:hinge+d,top,3,height,0,-h/2,width,h);
      c.restore();
    }
    path(c,[[0,-height/2],[inner,-extent],[inner,extent],[0,height/2]],'rgba(32,7,25,'+open*.41+')');
    c.fillStyle='#ffab56';
    c.fillRect(inner-1,-extent,3,2*extent);
    halo(c,inner,0,14,206,'#ff8932');
    c.restore();
  }
}

function spray(c:Brush, t:number,x:number,y:number,unit:number){
  const p=t-4.87;
  for(let k=0;k<52;k++){
    const age=p-scatter(k)*1.58;
    if(age<0 || age>1.41)continue;
    const r=unit*(.21+age*.56)*(1+scatter(k+19)*.88);
    const left=x-unit*(1.3+scatter(k+81)*1.35+age*1.7);
    c.globalAlpha=sin(PI*age/1.41)*.46;
    halo(c,left,y-unit*(.09+age*scatter(k+77)*1.6),r*1.43,r,k%3?'#ff8d83':'#80ddf3');
  }
  c.globalAlpha=1;
}

export function arrival(c:Brush,plate:HTMLImageElement,t:number){
  const {width:w,height:h}=c.canvas;
  const arc=ease(t,4.58,6.8);
  const swing=ease(t,4.65,6.08);
  const track=1-ease(t,4.46,6.85);
  const push=ramp(t,6.87,9.84);
  const dolly=push*push;
  const startW=Math.max(w,h*1.265);
  const startH=Math.min(startW/2,h*.92);
  const zoom=1+(Math.max(w/startW*8.36,h/startH*3.72)-1)*dolly;
  const originX=w*(.5+.15*track);
  const originY=h*(.38-.028*track+.12*push);
  const cx=originX-887*startW/1774*zoom;
  const cy=originY-499*startH/887*zoom;
  const cut=cy+829*startH/887*zoom;
  c.fillStyle='#120b21';c.fillRect(0,0,w,h);
  if (plate.naturalWidth) {
    c.save();
    c.translate(cx,cy);
    c.scale(startW/1774*zoom,startH/887*zoom);
    c.drawImage(plate,0,0,1774,887);
    c.globalCompositeOperation='lighter';
    halo(c,884,198,405,125,'#590b1a');
    for(const s of [-1,1]){
      halo(c,887+259*s,394,43,94,'#ff891b');
      halo(c,887+259*s,394,142,5,'#c95413');
    }
    c.globalCompositeOperation='source-over';
    doors(c,plate,ease(t,8.1,9.76));
    c.restore();
  } else {
    halo(c,w/2,h*.45,w*.8,h*.6,'#a40f49');
    const gap=w*ease(t,8.1,9.76);
    c.clearRect(w*.5-gap*.5,0,gap,h);
  }
  if(cy>-1){
    c.fillStyle=gradient(c,[0,cy],[0,cy+68],'#120b21','#120b2100');
    c.fillRect(0,cy-1,w,70);
  }
  if(cut>h+.3*h)return;

  const road=cut-startH*zoom*.054;
  c.fillStyle=gradient(c,[0,road],[0,Math.max(road+5,cut+startH*zoom*.06)],'#1e0d2400','#381532','#1c1631');
  c.fillRect(0,road,w,h);
  for(let i=0;i<58;i++){
    const x=w*(i/57+track*.08),depth=h-road;
    c.globalAlpha=.1+scatter(i)*.28;
    halo(c,x,road+depth*.28,scatter(i+14)*w*.049+2,depth*(.28+scatter(i)*.7),i%5?'#ff5755':'#61ffed');
  }
  c.globalAlpha=1;
  for(let i=0;i<210;i++){
    c.fillStyle=i%2?'#ffd68b32':'#08051495';
    c.fillRect(w*scatter(i),road+(h-road)*scatter(i+258),w*.06*scatter(i+41),h*.002);
  }
  const stop=ramp(t,4.44,6.94);
  const slide=1-(1-stop)**3;
  const yaw=1.26+1.62*swing-.75*ease(t,5.71,6.94)+.054*sin((t-6.9)*15)*clamp(1-Math.abs(t-6.9)*3);
  const u=Math.min(w*.172,h*.209)*zoom*(.72+.28*arc);
  const x=originX+((slide-1)*1.27+.06*sin(arc*PI)-.028*arc)*w*zoom;
  const floor=originY+(h*.401+sin(arc*PI)*h*.047)*zoom;
  const shot={x,floor,size:u,yaw,eye:1.09,spin:(slide-.5)*48,brake:1,shine:cos(t*6),
    steer:-.47*sin(arc*PI)};
  c.save();
  c.translate(0,floor*1.83);
  c.scale(1,-.8);
  c.globalAlpha=.27;
  coupe(c,shot);
  c.restore();
  halo(c,x,floor+.032*u,u*3.42,u*.57,'#0b0416');
  halo(c,x,floor+.026*u,u*2.69,u*.42,'#090716');
  spray(c,t,x,floor,u);
  if(arc>.3){
    const glow=ease(t,5.02,5.36);
    c.globalAlpha=glow;
    halo(c,x+u*2,floor+u*.24,u*2.8,u*.39,'#ffb443');
    halo(c,x-u*1.72,floor+.1*u,u*1.42,.38*u,'#ff2152');
    c.globalAlpha=1;
  }
  coupe(c,shot);
}
