import { cos, sin, PI, glint, gradient, halo, path, type Brush, type Ink, type Point } from './paint';

type XYZ=[number,number,number];
export type CarShot = {
  x:number; floor:number; size:number; yaw:number; eye:number;
  spin:number; brake:number; shine:number; steer:number; flash?:number;
};

const black='#09081a';
const cyan='#71fbff';
const rose='#ff4788';
const ivory='#fff2ca';

// The car pivots around its axles in local metres (+Z forward, Y up).
// Project each surface in the shot's lens, including the counter-steering
// front wheels. The glass and paint pick up passing light independently.
export function coupe(c:Brush,shot:CarShot) {
  const {x,floor,size:u,yaw,eye,spin,brake,shine,steer,flash=0}=shot;
  const a=cos(yaw), b=sin(yaw), near=b<0?-1:1, end=a>0?-1:1;
  const distance=10;
  const px=(i:number,j:number,k:number):Point=>{
    const scale=u*distance/(distance+k*a-i*b);
    return [x+(i*a+k*b)*scale, floor-eye*u+(eye-j)*scale];
  };
  const face=(fill:Ink|null,points:XYZ[],edge?:Ink,weight=.009)=>
    path(c,points.map(v=>px(...v)),fill,edge,weight*u);
  const line=(ink:Ink,weight:number,...points:XYZ[])=>face(null,points,ink,weight);
  const tint=(high:number,low:number,...stops:string[])=>gradient(c,px(0,high,0),px(0,low,0),...stops);
  const steel=tint(1.18,.06,'#fff1bb','#ff907d','#ff2d76','#7f194b','#281638','#512266','#100d27');
  const glaze=tint(1.2,.74,'#89d9eb','#5d5492','#2c214e','#0c1332','#0c0c20');
  c.save();
  c.lineJoin='round';
  c.lineCap='round';

  if(eye>0){
    // Ground the contact patches on the same perspective plane as the rims.
    face('#0b071acf',panel(-2.06,0,.91,2.12,0,.9));
    for(const s of [-1,1])for(const z of [-1.37,1.35]){
      const [cx,cy]=px(s*.89,0,z);
      halo(c,cx,cy,u*.61,u*.10,'#040313');
      halo(c,cx,cy,u*.37,u*.038,'#04020e');
    }
  }

  function panel(z:number,y:number,width:number,z2:number,y2:number,w2:number):XYZ[] {
    return [[-width,y,z],[width,y,z],[w2,y2,z2],[-w2,y2,z2]];
  }

  function wheel(s:number,z:number) {
    const angle=z>0?steer:0;
    function rim(r:number,t:number,setback=0):XYZ {
      return [s*(.982-setback)+r*cos(t)*sin(angle),.327+r*sin(t),z+r*cos(t)*cos(angle)];
    }
    function circle(r:number,fill:Ink,edge?:Ink,offset=0) {
      const ring:XYZ[]=[];
      for(let i=0;i<28;i++) ring.push(rim(r,i*PI/14,offset));
      face(fill,ring,edge);
    }
    circle(.333,'#090917',black,.205);
    for(let i=0;i<14;i++) {
      const t=PI*i/7, v=t+PI/7;
      face('#0b0915',[rim(.335,t),rim(.335,v),rim(.335,v,.21),rim(.335,t,.21)],black);
    }
    circle(.33,'#080916','#291d39');
    if(s!==near || Math.abs(b)<.08) return;
    circle(.267,'#645572','#191128');
    circle(.245,'#161128',flash>.2?'#affaff':ivory);
    circle(.207,'#251832','#c6967b');
    for(let k=0;k<10;k++){
      const t=spin+k*PI/5;
      face(k%2?'#ac734e':'#ffcb81',[rim(.068,t),rim(.21,t-.18),rim(.22,t+.05),rim(.06,t+.43)]);
    }
    circle(.079,'#55435e',ivory);
    for(let k=0;k<5;k++)line('#ffdd9c',.014,rim(.06,k*PI*.4+spin),rim(.064,k*PI*.4+spin));
    circle(.035,'#181126');
    line('#c2fdff',.014,rim(.255,1),rim(.255,1.4),rim(.255,1.8));
  }
  wheel(-near,-1.37);
  wheel(-near,1.35);
  // Belly, shoulders and rear quarter panels
  face(black,[[-.93,.17,-2.12],[.93,.17,-2.12],[.95,.15,2.11],[-.95,.15,2.11]]);
  const flank:XYZ[]=[
    [1,.19,-2.18],[1,.67,-2.17],[.96,.84,-2.04],[.98,.85,-1.42],[.96,.8,.9],
    [.98,.74,1.56],[.95,.51,2.24],[.99,.16,2.21],
  ];
  for(const s of [-1,1]){
    const side=(pts:XYZ[])=>pts.map(([i,j,k]):XYZ=>[i*s,j,k]);
    face(steel,side(flank),black);
    if(s!==near)continue;
    const sill=tint(.68,.11,'#871742','#330f2c','#190d25','#521137','#240f2a');
    face(sill,side([[1,.63,-2.17],[1,.73,-1.24],[1,.61,1.38],[.99,.48,2.23],[.99,.17,2.22],[.98,.15,-2.17]]));
    line('#201128',.022,...side([[1,.79,-.84],[1,.28,-.75],[1,.27,.76],[1,.72,.86]]));
    line('#ff829a',.011,...side([[1,.73,-.86],[1,.28,-.77],[1,.27,.65]]));
    line(rose,.027,...side([[1,.29,-2.17],[1,.22,.55],[1,.28,2.22]]));
    line(cyan,.013,...side([[.97,.81,-2.12],[.99,.8,-1.39],[.97,.75,.8],[.99,.68,1.58],[.97,.5,2.23]]));
    line('#ffab88',.014,...side([[1,.17,-2.17],[1,.14,.7],[.99,.16,2.22]]));
    // Scoops, strakes and amber side markers
    face('#080a1a',side([[1,.67,-1],[1,.59,.62],[1,.38,-.84]]),'#a43a64');
    for(let i=0;i<4;i++)line(i===0?rose:'#98456e',.012,...side([[1,.65-i*.066,-.97],[1,.58-i*.05,.7]]));
    line('#ffc358',.047,...side([[1,.42,1.94],[1,.42,2.11]]));
    line('#fcafb5',.022,...side([[1,.72,-.68],[1,.72,-.49]]));
    for(const z of [-1.37,1.35]){
      const arch:XYZ[]=[];
      for(let i=0;i<=16;i++)arch.push([.99*s,.292+.388*sin(PI*i/16),z+.404*cos(PI*i/16)]);
      face(black,arch,'#fa6f88',.012);
    }
  }
  wheel(near,-1.37); wheel(near,1.35);
  const deck=panel(-2.18,.819,.97,2.24,.528,.95);
  const paint=gradient(c,px(-1,.85,-1),px(1,.8,-.3),'#872656','#f34a7a','#ffab9d','#ff4576','#8f164b');
  face(paint,deck,rose);
  // Long, wedge-shaped nose
  face(paint,panel(.83,.799,.96,1.56,.74,.98),ivory);
  face(paint,panel(1.56,.74,.98,2.24,.528,.95),'#ff9796');
  for(const s of [-1,1]){
    line(shine>0?ivory:rose,.018,[s*.58,.813,.87],[s*.64,.75,1.56],[s*.7,.535,2.19]);
    line('#1d102b',.039,[s*.18,.784,1.2],[s*.32,.784,1.2]);
  }

  // Cabin, smoked side windows, windscreen and louvered rear glass
  const top=panel(-.84,1.205,.674,.106,1.21,.657);
  face(steel,panel(-2.14,.84,.97,-.84,1.205,.674),rose);
  for(const s of [-1,1]){
    const frame:XYZ[]=[[s*.98,.845,-1.94],[s*.675,1.205,-.84],[s*.657,1.21,.11],[s*.95,.8,1]];
    face(paint,frame,ivory);
    face(tint(1.2,.8,'#735889','#292043','#0d1029','#2d1744'),
      [[s*.865,.855,-1.3],[s*.68,1.16,-.77],[s*.68,1.16,.05],[s*.87,.82,.864]],cyan);
    // Reflected marquee bulbs recede along the side glass.
    if(shot.flash!==undefined && s===near) {
      for(let j=0;j<9;j++) {
        const z=-.77+j*.114;
        line('#ffca788a',.019,[s*.735,1.075,z],[s*.742,1.063,z+.038]);
      }
    }
    line('#615c95',.023,[s*.696,1.18,-.565],[s*.846,.844,-.51]);
  }
  if(end<0) {
    face(glaze,panel(-1.93,.897,.76,-.83,1.185,.605),black);
    for(let i=0;i<7;i++){
      const z=-.94-i*.154, y=1.163-i*.04, w=.626+i*.022;
      face('#180e2a',panel(z,y,w,z-.108,y-.004,w+.009),'#712448');
      line(i===0?cyan:'#e75783',.009,[-w,y,z-.108],[w,y,z-.108]);
    }
  }else{
    face('#130d26',panel(.1,1.2,.673,1.018,.794,.867),black);
    face(glaze,panel(.132,1.19,.65,.97,.818,.839),cyan);
    face('#fcafca52',[[-.5,1.186,.15],[-.12,1.186,.15],[-.31,.831,.945],[-.75,.831,.945]]);
    face('#fff1c631',[[.03,1.186,.15],[.135,1.186,.15],[-.08,.831,.945],[-.215,.831,.945]]);
    line('#322648',.022,[-.64,.835,.94],[-.15,.86,.9]);
  }
  face(gradient(c,px(-.65,1.21,-.25),px(.65,1.21,-.25),'#fd6c94','#ffc1af','#ff829a','#ad315d'),top,ivory);
  for(const s of [-1,1]) {
    if (s!==near && Math.abs(b)>.43)continue;
    line(black,.038,[s*.914,.8,.67],[s*1.067,.86,.63]);
    face('#fa496e',[[s*1.115,.839,.6],[s*.97,.842,.6],[s*.99,.924,.625],[s*1.094,.92,.62]],black);
  }

  function bar(z:number,x1:number,x2:number,y1:number,y2:number,ink:Ink,border?:Ink){
    face(ink,[[x1,y1,z],[x2,y1,z],[x2,y2,z],[x1,y2,z]],border);
  }
  if (Math.abs(a)>.18){
    if(end<0){
      bar(-2.18,-.995,.995,.188,.836,steel,black);
      bar(-2.19,-.991,.991,.45,.77,black,rose);
      bar(-2.19,-.986,.986,.272,.37,'#100b21',black);
      for(let k=0;k<28;k++){
        const l=-.94+k*.068;
        bar(-2.194,l,l+.027,.284,.356,'#36243f');
      }
      line('#ffbc8a',.012,[-.96,.399,-2.194],[.96,.399,-2.194]);
      line(cyan,.009,[-.95,.181,-2.196],[.95,.181,-2.196]);
      for(const s of [-1,1]){
        for(let k=0;k<2;k++){
          line('#2a1a31',.064,[s*(.55+k*.114),.73,-2.14],[s*(.55+k*.114),.988,-2.14]);
          const center=px(s*(.63+k*.126),.203,-2.2);
          c.beginPath(); c.ellipse(...center,.068*u*Math.abs(a),.056*u,0,0,PI*2);
          c.fillStyle=black;c.fill();c.strokeStyle='#a6839a';c.lineWidth=u*.012;c.stroke();
        }
        for(let i=0;i<3;i++){
          const l=.394+i*.187;
          bar(-2.213,s*l,s*(l+.158),.505,.703,brake>.5?'#ffe7b8':i===2?'#ff8149':'#ff144c','#ff8893');
          line('#fff0d6',.017,[s*l,.667,-2.22],[s*(l+.158),.667,-2.22]);
        }
      }
      bar(-2.215,-.302,.302,.451,.704,ivory,'#ef894b');
      const p=px(-.302,.568,-2.217), q=px(.302,.568,-2.217);
      c.save();
      c.translate(...p); c.rotate(Math.atan2(q[1]-p[1],q[0]-p[0]));
      c.scale(Math.hypot(q[0]-p[0],q[1]-p[1])/65,u*.012);
      c.fillStyle='#421842'; c.font='900 14px monospace'; c.fillText('VEL·84',7,6);
      c.restore();
      // High wing with a neon edge
      face('#421532',panel(-2.24,.984,1.032,-1.934,1.01,1.032),rose);
      line(shine>0?cyan:ivory,.017,[-1.03,.99,-2.24],[1.03,.99,-2.24]);
    } else {
      bar(2.234,-.964,.964,.16,.544,steel,black);
      bar(2.238,-.9,.9,.301,.51,black,ivory);
      for(let i=0;i<4;i++)line('#574061',.013,[-.44,.337+i*.041,2.245],[.44,.337+i*.041,2.245]);
      for(const s of [-1,1]){
        bar(2.245,s*.5,s*.89,.35,.47,'#ffca73');
        bar(2.247,s*.54,s*.881,.365,.445,'#fffade');
        // Raised headlamp pods
        bar(1.81,s*.55,s*.879,.663,.824,black,'#fc8c8c');
        bar(1.817,s*.57,s*.844,.687,.798,ivory);
      }
      line(cyan,.022,[-1,.145,2.27],[1,.145,2.27]);
    }
  }
  c.globalCompositeOperation='lighter';
  for(const s of [-1,1]){
    const [hx,hy]=end<0?px(s*.67,.6,-2.238):px(s*.7,.74,1.83);
    if(Math.abs(a)>.18){
      halo(c,hx,hy,u*(.64+.3*brake),.23*u,end<0?'#fa082b':'#ffe897');
      halo(c,hx,hy,u*1.1,.024*u,end<0?'#fd2c5c':'#ffd6a2');
    }
    const [sx,sy]=px(s*.93,.79,shine*2);
    halo(c,sx,sy,.59*u,.119*u,shine>0?'#36b2ed':'#fa2261');
  }
  const [rimX,rimY]=px(near*.66,1.2,-.28+shine*.36);
  glint(c,rimX,rimY,u*(.026+.071*Math.max(0,shine)**4),'#ffd49d');
  if(flash>0){
    c.globalAlpha*=flash;
    const [x1,y1]=px(near*.47,1.12,.29);
    halo(c,x1,y1,1.34*u,.42*u,'#76c6ff');
    glint(c,x1,y1,.24*u,'#defdff');
    line('#f3feff',.035,[near*.98,.84,-1.41],[near*.96,.81,.87],[near*.98,.75,1.56]);
    glint(c,...px(near*.99,.73,-.58),u*.14,'#ceffff');
  }
  c.restore();
}
