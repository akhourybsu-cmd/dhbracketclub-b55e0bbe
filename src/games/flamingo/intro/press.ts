import { clamp, cos, ease, glint, gradient, halo, path, sin, type Brush, type Point } from './paint';

export type PressSeat = {
  id:number; right:boolean; x:number; belt:number; size:number; shots:number[];
};

// x measures inward from the nearest edge of the facade. Inner reporters
// kneel further up the carpet. Shoot across the two lines in counterpoint.
export const widePress:PressSeat[]=[
  {id:4,right:false,x:437,belt:729,size:223,shots:[5.74,7.62]},
  {id:5,right:true,x:428,belt:732,size:236,shots:[5.29]},
  {id:2,right:false,x:276,belt:740,size:248,shots:[4.81]},
  {id:3,right:true,x:266,belt:737,size:258,shots:[7.14]},
  {id:0,right:false,x:80,belt:743,size:276,shots:[6.64]},
  {id:1,right:true,x:70,belt:744,size:265,shots:[6.18]},
];
export const tallPress:PressSeat[]=[
  {id:0,right:false,x:199,belt:1044,size:218,shots:[4.81,6.64]},
  {id:3,right:true,x:197,belt:1042,size:226,shots:[5.29,7.14]},
  {id:2,right:false,x:91,belt:1060,size:203,shots:[5.74,7.62]},
  {id:1,right:true,x:90,belt:1062,size:209,shots:[6.18]},
];

// Positions in a 512-unit torso frame, with the belt buckle as pivot.
const eyes:Point[]=[[301,130],[289,127],[267,110],[293,120],[276,121],[262,101]];
const lapels=['#64335a','#af6b45','#36253c','#302642','#764b46','#483655'];
const glassScale=.365;

export function pressPose(seat:PressSeat,t:number,width:number,carX:number) {
  const {id,right,size,belt,shots}=seat;
  const side=right?-1:1;
  const x=right?width-seat.x:seat.x;
  const target=clamp(.5+side*(carX-x)/width)*2-1;
  const [eyeX,eyeY]=eyes[id];
  // A few people hold their focus as the nose swings round, without
  // firing another flash. All positions come from film time for replays.
  const focus=5.14+.19*((id+2)%6);
  let lift=.95*ease(t,focus-.38,focus+.04)*(1-ease(t,focus+.41,focus+.94));
  let flash=0, recoil=0;
  for(const at of shots){
    const age=t-at;
    lift=Math.max(lift,ease(age,-.53,-.11)*(1-ease(age,.16,.61)));
    recoil+=ease(age,0,.065)*(1-ease(age,.065,.24));
    flash+=ease(age,0,.038)*(1-ease(age,.04,.31))**2;
  }
  const lean=.134*target-.059*lift+.032*sin(t*4.2+id*4)-.031*recoil;
  const crouch=(1-lift)*(19+13*cos(t*4+id*2));
  const cx=260+(eyeX-260)*lift+target*(45-21*lift);
  const cy=355+(eyeY+54-355)*lift+6*sin(t*6+id)*(1-lift)-10*recoil;
  const tilt=.13*target+.076*cos(id*2+t*3.2)-lean*.8-.036*recoil;
  // Locate both wrists and the strobe on the same rigid camera body.
  const mount=(u:number,v:number):Point=>[
    cx+(u*cos(tilt)-v*sin(tilt))*glassScale,
    cy+(u*sin(tilt)+v*cos(tilt))*glassScale,
  ];
  const [fx,fy]=mount(-18,-328);
  const strobe:Point=[
    x+side*size/512*((fx-256)*cos(lean)-(fy-500)*sin(lean)),
    belt+size/512*(crouch+(fx-256)*sin(lean)+(fy-500)*cos(lean)),
  ];
  return {x,side,crouch,lean,lift,cx,cy,tilt,flash,strobe,
    leftHand:mount(-327,229),rightHand:mount(200,234)};
}

// The elbow projects out as the forearm rises. Taper each sleeve from
// shoulder to cuff, keeping both cuffs attached to the operator's hands.
function arm(c:Brush,id:number,side:number,lift:number,hand:Point) {
  const ax=256+side*136, ay=id===2 || id===5?266:232;
  const ex=256+side*(147+43*lift), ey=449-lift*115;
  const color=lapels[id];
  const rim=side<0?'#ec9c58':'#9b4f82';
  function sleeve(x:number,y:number,u:number,v:number,r:number,end:number,cuff:boolean) {
    const length=Math.hypot(u-x,v-y);
    c.save();
    c.translate(x,y);
    c.rotate(Math.atan2(v-y,u-x));
    const wool=gradient(c,[0,-r],[0,r],'#171222',color,color,'#23172d','#130d1e');
    c.beginPath();
    c.moveTo(0,-r);
    c.lineTo(.33*length,-r*.87);
    c.lineTo(.44*length,-r*.94);
    c.lineTo(.54*length,-r*.72);
    c.lineTo(.65*length,-r*.89);
    c.lineTo(length,-end);
    c.quadraticCurveTo(length+end*.64,0,length,end);
    c.lineTo(.68*length,r*.92);
    c.lineTo(.50*length,r*.77);
    c.lineTo(.4*length,r);
    c.lineTo(0,r);
    c.bezierCurveTo(-r*1.26,r,-r*1.26,-r,0,-r);
    c.fillStyle=wool;
    c.fill();
    const edge=(cuff?-1:1)*side;
    path(c,[[-r*.74,edge*r*.54],[0,edge*r],[length,edge*end]],null,rim,3);
    path(c,[[.3*length,-r*.85],[.46*length,r*.22],[.39*length,-r*.82]],'#120b1c86');
    path(c,[[.55*length,r*.83],[.62*length,-r*.2],[.45*length,r*.82]],'#0d091869');
    path(c,[[.43*length,-r*.93],[.53*length,-r*.72],[.34*length,-r*.53]],'#ffceb256');
    path(c,[[.6*length,-r*.83],[.69*length,-r*.85],[.39*length,r*.27]],'#1710236c');
    path(c,[[.19*length,-r*.93],[-.34*r,-r*.91],[-.71*r,-.54*r]],null,'#ffddb565',3);
    path(c,[[.38*length,r*.94],[.53*length,r*.78],[.32*length,r*.51]],'#e89b7e49');
    if(cuff){
      path(c,[[length-18,-end],[length,-end],[length,end],[length-17,end]],'#dad1c7');
      path(c,[[length-19,-end],[length-17,end]],null,'#0e0b16',5);
    }
    c.restore();
  }
  sleeve(ax,ay,ex,ey,52,45,false);
  sleeve(ex,ey,...hand,45,31,true);
}

export function reporter(c:Brush,bodies:HTMLImageElement,cameras:HTMLImageElement,
  seat:PressSeat,pose:ReturnType<typeof pressPose>) {
  const {size,id,belt}=seat;
  const {x,side,crouch,lean,lift,cx,cy,tilt,leftHand,rightHand}=pose;
  c.save();
  c.translate(x,belt);
  c.scale(side*size/512,size/512);
  c.translate(0,crouch);
  c.rotate(lean);
  c.translate(-256,-500);
  path(c,[[92,470],[376,463],[415,604],[76,604]],'#181023');
  c.drawImage(bodies,(id%3)*256,Math.floor(id/3)*256,256,256,0,0,512,512);
  if(cameras.naturalWidth){
    // A slack neck strap becomes a loop under the camera when raised.
    c.beginPath();
    c.moveTo(cx-70,cy+17);
    c.bezierCurveTo(cx-136,cy+132,271+lean*172,478,cx+58,cy+24);
    c.strokeStyle='#160e1e';
    c.lineWidth=10;
    c.stroke();
    c.strokeStyle='#a55d50';
    c.lineWidth=2;
    c.stroke();
    arm(c,id,-1,lift,leftHand);
    arm(c,id,1,lift,rightHand);
    const grip=id===3?2:id===2 || id===5?1:0;
    c.translate(cx,cy);
    c.rotate(tilt);
    c.scale(glassScale,glassScale);
    c.drawImage(cameras,grip*180,0,180,180,-400,-411,724,724);
    glint(c,-32,-33,7+lift*16,'#9eeaff');
  }
  c.restore();
}

export function exposure(c:Brush,pose:ReturnType<typeof pressPose>,curb:number,center:number) {
  const {flash,strobe:[x,y]}=pose;
  if(!flash)return;
  c.save();
  c.globalCompositeOperation='lighter';
  c.globalAlpha=flash;
  halo(c,x,y,156,132,'#85c7fe');
  halo(c,x,y,79,79,'#f1fbff');
  glint(c,x,y,61,'#b5f3ff');
  halo(c,x,y,330,6,'#b8edff');
  halo(c,x,curb+46,64,171,'#74bef7');
  c.globalAlpha=flash*.27;
  halo(c,center+(center-x)*.51,y*.76,49,49,'#afcfff');
  c.restore();
}
