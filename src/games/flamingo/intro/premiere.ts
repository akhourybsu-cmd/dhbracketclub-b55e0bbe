import { ease, glint, gradient, halo, path, PI, scatter, sin, type Brush, type Point } from './paint';

// Positions in the two paintings. The door opening, flash units and lamps
// travel with the facade, even while the camera crosses the carpet.
type Venue = {
  width:number; height:number; curb:number; center:number;
  door:number; top:number; sill:number; bulbs:number;
  lamps:Point[]; press:Point[]; brass:Point[];
};

const wide:Venue={
  width:1774,height:887,curb:765,center:887,
  door:122,top:324,sill:593,bulbs:277,
  lamps:[[698,382],[1077,382]],
  press:[[357,560],[1415,548],[467,562],[1540,514],[176,539],[1340,563]],
  brass:[[526,537],[1322,573],[580,525],[1153,520],[458,587],[1247,536]],
};
const tall:Venue={
  width:941,height:1672,curb:1080,center:470,
  door:115,top:568,sill:863,bulbs:515,
  lamps:[[294,626],[644,626]],
  press:[[222,842],[808,805],[115,834],[725,836]],
  brass:[[282,845],[681,864],[196,877],[655,849],[249,865],[733,881]],
};
export const portraitShot=(w:number,h:number)=>w/h<.78;

// The camera starts slightly ahead of the car, settles on the entrance,
// then crosses the threshold. Keep the lettering and the near press line
// in frame. Measure the last camera position from the actual door opening.
export function framing(w:number,h:number,t:number,portrait=portraitShot(w,h)) {
  const v=portrait?tall:wide;
  const track=1-ease(t,4.45,6.92);
  const push=ease(t,7.06,9.38);
  const width=portrait?Math.max(w,h*.544):Math.max(w,Math.min(h*1.54,w*1.58));
  const sx=width/v.width;
  const sy=Math.min(sx,h*.673/v.curb);
  const street=Math.min(sy*v.curb,h*.657);
  const target=Math.max(w/(1.28*v.door*sx),h/(.72*(v.sill-v.top)*sy));
  const zoom=(1+.052*track)*target**push;
  const aim=(v.top+v.sill)/2;
  const x=w*.5+track*Math.min(w*.062,(width*zoom-w)*.49);
  const y=(street+(aim-v.curb)*sy)*(1-push)+h*.5*push;
  const left=x-v.center*sx*zoom, top=y-aim*sy*zoom;
  return {v,zoom,left,top,sx:sx*zoom,sy:sy*zoom,curb:top+v.curb*sy*zoom};
}

// A separate lens for the room behind the moving door leaves. The
// chandelier stays in the distance while the jambs pass the camera.
function interior(c:Brush,room:HTMLImageElement,t:number) {
  const {width:w,height:h}=c.canvas;
  c.fillStyle='#351025';c.fillRect(0,0,w,h);
  if(!room.naturalWidth){
    halo(c,w*.5,h*.48,w,h,'#ff8d42');
    return;
  }
  const s=Math.max(w/1672,h/941)*(1+.095*ease(t,8.42,10.1));
  c.save();
  c.translate(w*.5,h*.5);
  c.scale(s,s);
  c.translate(-836,-470);
  c.drawImage(room,0,0);
  c.globalCompositeOperation='lighter';
  halo(c,836,185,370,266,'#652516');
  for(let i=0;i<14;i++){
    const row=i%4;
    const x=836+(scatter(i)-.5)*(442-row*105);
    glint(c,x,24+row*63,3+16*Math.max(0,sin(5*t+i*7))**6);
  }
  c.restore();
}

// Each leaf pivots about its outer edge. Project strips rather than
// scaling a flat rectangle so the fan and handle turn into the room.
function doors(c:Brush, plate:HTMLImageElement,v:Venue,open:number) {
  const {center,door:edge,top,sill}=v;
  const height=sill-top;
  const angle=open*PI*.499;
  for(const side of [-1,1]){
    const hinge=center+side*edge;
    const depth=(d:number)=>1+d*sin(angle)/(edge*3.5);
    const project=(d:number)=>edge-(edge-d*Math.cos(angle))/depth(d);
    c.save();
    c.translate(hinge,top+height/2);
    c.scale(-side,1);
    const inner=project(edge);
    const extent=height/2/depth(edge);
    path(c,[[0,-height/2],[inner,-extent],[inner,extent],[0,height/2]],'#451929');
    c.save();
    c.scale(-side,1);
    for(let d=0;d<edge;d+=2){
      const strip=Math.min(2,edge-d);
      const column=project(d);
      const h=height/depth(d+strip*.5);
      const width=project(d+strip)-column+.24;
      c.drawImage(plate,side===1?hinge-d-strip:hinge+d,top,strip,height,side===1?-column-width:column,-h/2,width,h);
    }
    c.restore();
    path(c,[[0,-height/2],[inner,-extent],[inner,extent],[0,height/2]],'rgba(32,7,25,'+open*.58+')');
    c.fillStyle='#ffbd6a';
    c.fillRect(inner-1,-extent,2.1,2*extent);
    halo(c,inner,0,11,152,'#ff892a');
    c.restore();
  }
}

const shutters=[4.81,5.29,5.74,6.18,6.64,7.14,7.62];
function lights(c:Brush,v:Venue,t:number) {
  const {center,bulbs,curb}=v;
  c.globalCompositeOperation='lighter';
  // The distant searchlights on the causeway now crest the roof.
  if(t<8){
    const roof=v===tall?340:181;
    const span=v===tall?296:515;
    for(const s of [-1,1]){
      const x=center+s*span;
      const tip=x+sin(1.3*t+s*1.6)*roof*.64;
      const beam=gradient(c,[x,roof],[tip,-78],'#ffe1b59c','#ffdcf438','#c8fff61c');
      path(c,[[x-2,roof],[x+2,roof],[tip+69,-78],[tip-69,-78]],beam);
      halo(c,x,roof,38,23,'#eaa567');
    }
  }
  for(const [x,y] of v.lamps){
    halo(c,x,y,39,75,'#ff9b22');
    halo(c,x,y,120,4,'#cb5526');
  }
  // Chasing pools of warm light run just under the projecting canopy.
  for(const s of [-1,1]){
    for(let i=0;i<18;i++){
      const x=center+s*(51+i*15);
      c.globalAlpha=.17+.64*Math.max(0,sin(i*.47-t*6))**5;
      halo(c,x,bulbs,26,14,'#ff9d2f');
    }
  }
  c.globalAlpha=1;
  for(const s of [-1,1]){
    glint(c,center+s*246,bulbs-52,4+23*Math.max(0,sin(t*4.2+s*1.7))**8);
  }
  v.brass.forEach(([x,y],i)=>glint(c,x,y,2+16*Math.max(0,sin(i*27+t*4))**10));
  let flash=0;
  shutters.forEach((at,i)=>{
    const age=t-at;
    if(age<0 || age>.31)return;
    const [x,y]=v.press[i%v.press.length];
    const power=ease(age,0,.038)*(1-ease(age,.04,.31))**2;
    flash=power;
    c.globalAlpha=power;
    halo(c,x,y,166,136,'#85c7fe');
    halo(c,x,y,83,83,'#f1fbff');
    glint(c,x,y,64,'#b5f3ff');
    halo(c,x,y,350,6,'#b8edff');
    halo(c,x,curb+46,64,171,'#74bef7');
    c.globalAlpha=power*.27;
    halo(c,center+(center-x)*.51,y*.76,49,49,'#afcfff');
  });
  c.globalAlpha=1;
  return flash;
}

// Extend the painted reflections down to the lens without stretching
// the crowd. The road darkens towards the foreground.
function pavement(c:Brush,plate:HTMLImageElement,v:Venue,bottom:number) {
  const depth=bottom-v.curb;
  if(depth<=0)return;
  c.drawImage(plate,0,v.curb,v.width,v.height-v.curb,0,v.curb-1,v.width,depth+2);
  c.fillStyle=gradient(c,[0,v.curb],[0,bottom],'#140b2005','#130c274f','#090719cb');
  c.fillRect(0,v.curb,v.width,depth+1);
}

export function premiere(c:Brush,plate:HTMLImageElement,room:HTMLImageElement,t:number) {
  const {width:w,height:h}=c.canvas;
  const frame=framing(w,h,t,plate.naturalWidth?plate.naturalWidth<plate.naturalHeight:portraitShot(w,h));
  const {left,top,sx,sy,v}=frame;
  const open=ease(t,7.98,9.12);
  if(open>0)interior(c,room,t);
  if(t>=9.38)return {...frame,flash:0};
  if(!plate.naturalWidth) {
    if(!open){
      c.fillStyle=gradient(c,[0,0],[0,h],'#281044','#be2352','#170e2c');
      c.fillRect(0,0,w,h);
      halo(c,w*.5,h*.42,w*.55,h*.37,'#ff982f');
    }
    return {...frame,flash:0};
  }
  c.save();
  c.translate(left,top);
  c.scale(sx,sy);
  if(open>0){
    c.save();
    c.beginPath();
    c.rect(0,0,v.width,v.height);
    c.rect(v.center-v.door,v.top,2*v.door,v.sill-v.top);
    c.clip('evenodd');
  }
  c.drawImage(plate,0,0,v.width,v.curb,0,0,v.width,v.curb);
  if(open>0){
    c.restore();
    doors(c,plate,v,open);
  }
  pavement(c,plate,v,(h-top)/sy);
  const flash=lights(c,v,t);
  c.restore();
  return {...frame,flash};
}
