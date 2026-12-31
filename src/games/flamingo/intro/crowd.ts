import { ease, glint, gradient, path, sin, type Brush, type Point } from './paint';
import { exposure, pressPose, reporter, type PressSeat } from './press';

export type CrowdArt = {
  reporters:HTMLImageElement; cameras:HTMLImageElement;
  party:HTMLImageElement; reactions:HTMLImageElement;
};
type Guest = {
  row:number; x:number; hair:number; size:number; reverse:boolean;
  notice:number; cheer:number;
};

const wideGuests:Guest[][]=[
  [
    {row:3,x:502,hair:378,size:151,reverse:true,notice:5.09,cheer:6.39},
    {row:2,x:351,hair:375,size:155,reverse:false,notice:4.89,cheer:6.07},
    {row:1,x:194,hair:364,size:169,reverse:true,notice:4.72,cheer:6.77},
    {row:0,x:60,hair:373,size:166,reverse:false,notice:4.61,cheer:6.29},
  ],[
    {row:0,x:504,hair:382,size:144,reverse:true,notice:5.42,cheer:6.71},
    {row:1,x:354,hair:362,size:166,reverse:false,notice:5.24,cheer:6.19},
    {row:2,x:203,hair:376,size:167,reverse:true,notice:5.03,cheer:6.52},
    {row:3,x:49,hair:359,size:168,reverse:false,notice:5.33,cheer:6.89},
  ],
];
const tallGuests:Guest[][]=[
  [
    {row:1,x:208,hair:668,size:152,reverse:true,notice:4.98,cheer:6.64},
    {row:0,x:91,hair:683,size:151,reverse:false,notice:4.67,cheer:6.13},
  ],[
    {row:2,x:205,hair:677,size:144,reverse:true,notice:5.31,cheer:6.45},
    {row:3,x:88,hair:663,size:154,reverse:false,notice:5.07,cheer:6.21},
  ],
];

// Illustrated turns run on individual cues. A short anticipation before
// the turn and the recoil at the curb connect the four drawn poses.
export function guestPose(t:number,notice:number,cheer:number) {
  const surprise=5.39+(notice-4.6)*.7;
  const pose=t<notice?0:t<surprise?1:t<cheer?2:3;
  const startle=ease(t,surprise-.13,surprise+.09)*(1-ease(t,surprise+.09,surprise+.45));
  const lift=ease(t,cheer-.13,cheer+.16);
  const beat=(t-cheer)*(12+notice%1*5);
  const bounce=lift*(1+sin(beat));
  const lean=.045*sin(3*t+notice*11)-.13*startle+.063*bounce;
  const rise=3*sin(t*5+notice*22)+11*startle+6*bounce;
  return {pose,lean,rise,beat};
}

function guest(c:Brush,sheet:HTMLImageElement,g:Guest,t:number) {
  const {row,x,hair,size,reverse,notice,cheer}=g;
  const {pose,lean,rise,beat}=guestPose(t,notice,cheer);
  const tux=row%2===1;
  c.save();
  c.translate(x,hair+size);
  c.scale((reverse?-1:1)*size/209,size/209);
  c.rotate(lean);
  c.translate(-104,-209-rise);
  const draw=()=>c.drawImage(sheet,pose*209+1,row*209+1,207,205,0,0,209,208);
  if(pose!==3)draw();
  else {
    // Split at the wrist for a wave and both cuffs for applause. Rotate
    // the painted hands around those joints while the shoulders settle.
    const parts=tux?[
      {outline:[[86,162],[135,85],[174,86],[146,179],[112,182]],pivot:[116,170],angle:-.21},
      {outline:[[174,86],[202,89],[179,180],[146,179]],pivot:[155,169],angle:.19},
    ]:[
      {outline:[[131,-2],[208,-2],[208,78],[156,89]],pivot:[173,78],angle:.32},
    ];
    function outline(points:number[][]){
      c.moveTo(points[0][0],points[0][1]);
      points.slice(1).forEach(([a,b])=>c.lineTo(a,b));
      c.closePath();
    }
    c.save();
    c.beginPath();
    c.rect(-1,-1,211,211);
    parts.forEach(({outline:points})=>outline(points));
    c.clip('evenodd');
    draw();
    c.restore();
    for(const {outline:points,pivot:[u,v],angle} of parts){
      c.save();
      c.translate(u,v);
      c.rotate(angle*(tux?(.5+.5*sin(beat)):sin(beat*.74)));
      c.translate(-u,-v);
      c.beginPath();
      outline(points);
      c.clip();
      draw();
      c.restore();
    }
  }
  c.restore();
}

// Clip along the brass posts so guests stay behind the velvet ropes.
const wideRail:Point[]=[[0,744],[497,744],[510,525],[559,514],[601,511],[601,314],[0,314]];
const tallRail:Point[]=[[0,1060],[234,1060],[234,854],[270,835],[270,605],[0,605]];

function barrier(c:Brush,portrait:boolean,t:number) {
  const y=portrait?792:493;
  const length=portrait?270:601;
  const gold=gradient(c,[0,y],[0,y+16],'#ff974e','#ffdf8b','#8d351e','#f3943d','#2e0b17');
  c.fillStyle=gradient(c,[0,y],[0,y+203],'#8c1235','#420f31','#1d0c25','#180e21');
  c.fillRect(0,y+9,length,257);
  for(let i=0;i<length;i+=39){
    path(c,[[i,y+15],[i+8,y+15],[i+21,y+179]],'#19091c60');
    path(c,[[i+10,y+15],[i+14,y+15],[i+25,y+123]],'#ec2c4926');
  }
  c.fillStyle=gold;
  c.fillRect(0,y,length,16);
  c.fillStyle='#fc955a';
  c.fillRect(0,y+19,length,2);
  for(let i=length-11;i>0;i-=portrait?211:292){
    const brass=gradient(c,[i-9,0],[i+9,0],'#9c461f','#ffea97','#b35421','#5c1c17','#ffbc54');
    c.fillStyle=brass;
    c.fillRect(i-7,y-5,14,168);
    c.beginPath();
    c.arc(i,y-6,10,0,Math.PI*2);
    c.fill();
    c.fillRect(i-10,y+2,20,3);
    glint(c,i-4,y-10,5+10*Math.max(0,sin(t*4+i))**6);
  }
}

export function crowd(c:Brush,art:CrowdArt,press:PressSeat[],width:number,curb:number,
  portrait:boolean,t:number,carX:number) {
  const {reactions,party,reporters,cameras}=art;
  const rail=portrait?tallRail:wideRail;
  const guests=portrait?tallGuests:wideGuests;
  for(const side of [0,1]){
    c.save();
    if(side){c.translate(width,0);c.scale(-1,1);}
    path(c,rail,null);
    c.clip();
    if(party.naturalWidth){
      const h=portrait?380:388;
      c.save();
      c.translate(portrait?269:600,portrait?646:337);
      if(side)c.scale(-1,1);
      c.drawImage(party,side?0:-3*h,0,h*3,h);
      c.restore();
    }
    if(reactions.naturalWidth)guests[side].forEach(g=>guest(c,reactions,g,t));
    if(reactions.naturalWidth || party.naturalWidth){
      barrier(c,portrait,t);
      const edge=rail.slice(1,portrait?4:5);
      path(c,edge,null,'#8b4028',8);
      path(c,edge,null,'#ffbf69',3);
    }
    c.restore();
  }
  if(!reporters.naturalWidth)return 0;
  const poses=press.map(seat=>pressPose(seat,t,width,carX));
  c.save();
  c.beginPath();
  c.rect(0,0,width,portrait?1057:742);
  c.clip();
  press.forEach((seat,i)=>reporter(c,reporters,cameras,seat,poses[i]));
  c.restore();
  if(!cameras.naturalWidth)return 0;
  for(const pose of poses)exposure(c,pose,curb,width*.5);
  return Math.max(...poses.map(p=>p.flash));
}
