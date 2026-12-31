import { gradient, halo, path, PI, sin, type Brush, type Point } from './paint';

// A painted, lit overhead sign. Build it once, then project it into the
// same row of palms and light standards as the rest of the bridge.
export function wayfinder() {
  const panel=document.createElement('canvas');
  panel.width=1120;
  panel.height=232;
  const c=panel.getContext('2d')!;
  c.lineJoin='round';
  c.lineCap='round';
  const outline:Point[]=[[29,47],[102,47],[117,27],[924,27],[942,47],[1044,47],[1094,116],
    [1044,185],[942,185],[924,205],[117,205],[102,185],[29,185],[29,47]];
  c.shadowBlur=20;c.shadowColor='#ff1062';
  path(c,outline,gradient(c,[0,27],[0,204],'#270d27','#851338','#330e2e','#150c24'),'#fa2263',14);
  path(c,outline,null,'#ffd5af',4);
  c.fillStyle='#fff6c0';
  for(let i=0;i<45;i++){
    for(const y of [45,187]){
      c.beginPath();c.arc(131+i*17.7,y,3,0,PI*2);c.fill();
    }
  }
  c.shadowColor='#ff7732';
  c.shadowBlur=13;
  c.font='600 88px sans-serif';
  c.textAlign='center';
  c.fillText('THE GILDED HORN',560,149,704);
  // Gold longhorn motif from the stained glass above the entrance.
  for(const s of [-1,1]){
    c.save();c.translate(117,115);c.scale(s,1);
    path(c,[[0,40],[13,38],[29,-3],[56,-11],[66,-38],[44,-23],[25,-22],[12,-15],[0,-18]],
      null,'#ffc768',7);
    path(c,[[11,10],[20,6]],null,'#fff3bf',5);
    c.restore();
  }
  c.shadowColor='#49f9ff';
  path(c,[[946,116],[1038,116]],null,'#89fff4',11);
  path(c,[[1003,81],[1038,116],[1003,151]],null,'#affff6',11);
  return panel;
}

export function overpass(c:Brush,panel:HTMLCanvasElement,[x,y]:Point,u:number) {
  c.save();c.translate(x,y);c.scale(u,u);
  for(const s of [-1,1]){
    c.fillStyle='#21112d';
    c.fillRect(s*6.92-.17,-8.3,.34,8.3);
    c.fillStyle='#d47654';
    c.fillRect(s*6.92-.09,-8.3,.08,8.3);
    path(c,[[s*6.92,-5.6],[s*5.5,-7.2],[0,-7.2]],null,'#2e0d26',.21);
    halo(c,s*5.08,-6.5,2.4,.43,'#fa436f');
  }
  c.drawImage(panel,-7.24,-8.65,14.48,3);
  c.restore();
}

// Moving beams fan out above the waterfront in the direction of the turn.
export function searchlights(c:Brush,x:number,y:number,span:number,t:number) {
  c.save();
  c.globalCompositeOperation='lighter';
  c.globalAlpha=.53;
  for(const s of [-1,1]){
    for(let i=0;i<2;i++){
      const base=x+s*span*(.22+i*.105);
      const top=base+s*span*(sin(t*(.93+i*.16)+i*2+s*.3)*.92-.14);
      const tint=gradient(c,[base,y],[top,y-span],'#ffeaae92','#ffe2cd41','#ffe7fa00');
      path(c,[[base-1,y],[base+1,y],[top+span*.104,y-span],[top-span*.104,y-span]],tint);
    }
  }
  c.restore();
}
