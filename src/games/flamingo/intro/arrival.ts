import type { CrowdArt } from './crowd';
import { coupe, type CarShot } from './coupe';
import { cos, ease, gradient, halo, PI, ramp, scatter, sin, type Brush } from './paint';
import { premiere } from './premiere';

// Work in the street plane. Front wheels counter-steer while the rear
// swings out. The last, small correction settles the car at the carpet.
export function slide(t:number) {
  const arc=ease(t,4.56,6.75);
  const run=1-(1-ramp(t,4.44,6.89))**3;
  const yaw=1.13+1.62*ease(t,4.77,6.05)-.63*ease(t,5.82,6.93);
  const sway=.069*sin(arc*PI);
  return {arc,run,yaw,offset:(run-1)*1.27+sway-.036*arc};
}

// Birth positions are sampled from the earlier rear axle, so the plume
// hangs over the road as the car pulls clear of it, even after seeking.
function spray(c:Brush,t:number,cx:number,floor:number,u:number,span:number) {
  for(let k=0;k<40;k++){
    const birth=4.94+scatter(k)*1.37;
    const age=t-birth;
    if(age<=0 || age>1.35)continue;
    const past=slide(birth);
    const axle=cx+span*past.offset-u*(1.37*sin(past.yaw)+.68*cos(past.yaw));
    const x=axle-u*(age*.89+scatter(k+5)*.56);
    const y=floor-u*(.08+age*(.14+scatter(k+77)*.83));
    const r=u*(.11+age*.44)*(1+scatter(k+19)*.62);
    c.globalAlpha=sin(PI*age/1.35)*.36;
    halo(c,x,y,r*1.7,r,k%3?'#ffb2aa':'#a7def7');
  }
  c.globalAlpha=1;
}

function reflection(c:Brush,shot:CarShot) {
  const {x,floor,size:u}=shot;
  // Mirror the camera elevation as well as the car. Both axles now meet
  // the wet road at the same contact patches as their reflection.
  c.save();
  c.translate(0,2*floor);
  c.scale(1,-1);
  c.globalAlpha=.31;
  coupe(c,{...shot,eye:-shot.eye});
  c.restore();
  halo(c,x,floor+.05*u,u*3.02,u*.47,'#0b0416');
  halo(c,x,floor+.09*u,u*2.33,u*.26,'#090716');
  c.fillStyle=gradient(c,[0,floor],[0,floor+1.5*u],'#10072100','#100721a8');
  c.fillRect(0,floor,c.canvas.width,u*1.5);
  for(let i=0;i<58;i++){
    c.fillStyle=i%3?'#240b245c':'#ffceaf36';
    c.fillRect(x+(scatter(i)-.55)*5.1*u,floor+scatter(i+80)*1.4*u,.43*u*scatter(i+22),.012*u);
  }
}

export function arrival(c:Brush,plate:HTMLImageElement,room:HTMLImageElement,crowd:CrowdArt,t:number) {
  const {width:w,height:h}=c.canvas;
  const {arc,run,yaw,offset}=slide(t);
  const {v,zoom,left,sx,curb,flash}=premiere(c,plate,room,crowd,t,offset);
  if(curb>h*1.27)return;
  const span=w*zoom;
  const u=Math.min(w*.178,h*.194)*zoom*(.74+.26*arc);
  const cx=left+v.center*sx;
  const x=cx+offset*span;
  const floor=curb+u*(1.02+.42*sin(arc*PI));
  if(floor-u*1.35>h)return;
  const shot={x,floor,size:u,yaw,eye:1.04,spin:run*51,brake:1,shine:cos(t*5.1),
    steer:-.43*sin(arc*PI),flash};
  reflection(c,shot);
  spray(c,t,cx,floor,u,span);
  c.save();
  c.globalCompositeOperation='lighter';
  c.globalAlpha=ease(t,4.89,5.68);
  halo(c,x+u*1.83,floor+u*.28,u*2.72,u*.35,'#ff8c2e');
  halo(c,x-u*1.8,floor+.08*u,u*1.19,.31*u,'#e31547');
  c.restore();
  coupe(c,shot);
}
