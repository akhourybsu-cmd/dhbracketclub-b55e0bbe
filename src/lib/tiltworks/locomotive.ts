// Under-glass artwork at the heart of Switchyard. Only the lamps, exhaust
// and track bed move. The metalwork is printed once per cabinet.
import { amber, circle, cream, grad, line, navy, panel, print, TAU, type Brush } from './enamel';

export const gold = '#ffab34', cherry = '#ff3853', ice = '#3de7ff', violet = '#9463ff', pink = '#ff51b4';

// Small shared textures keep dozens of lit bulbs off the gradient hot path.
export function lampAtlas() {
  const lamps = new Map<string, HTMLCanvasElement>();
  return (c: Brush, x: number, y: number, radius: number, tint: string, level: number) => {
    if (level <= .005) return;
    let sprite = lamps.get(tint);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = 96;
      const ink = sprite.getContext('2d')!;
      const bloom = ink.createRadialGradient(48,48,0,48,48,48);
      bloom.addColorStop(0,tint);
      bloom.addColorStop(.23,tint+'a3');
      bloom.addColorStop(.55,tint+'38');
      bloom.addColorStop(1,tint+'00');
      ink.fillStyle = bloom;
      ink.fillRect(0,0,96,96);
      lamps.set(tint,sprite);
    }
    const alpha = c.globalAlpha;
    c.globalAlpha *= Math.min(1, level);
    c.drawImage(sprite,x-radius,y-radius,radius*2,radius*2);
    c.globalAlpha = alpha;
  };
}
export type Lamp = ReturnType<typeof lampAtlas>;

export function boilerPlate() {
  const image = document.createElement('canvas');
  image.width = 496;
  image.height = 352;
  const c = image.getContext('2d')!;
  c.scale(2,2);
  c.translate(124,88);
  c.lineJoin='round'; c.lineCap='round';
  const brass = grad(c,0,-54,0,55,['#fff5b0','#b35a29','#ffd979','#96421b','#ffbf53']);
  const metal = grad(c,-50,0,50,0,['#081623','#3c5674','#0c162a','#344665','#121728']);
  function silhouette(path: string, ink: string | CanvasGradient, edge: string | CanvasGradient=navy, width=2) {
    const p = new Path2D(path);
    c.fillStyle=ink; c.fill(p);
    c.strokeStyle=edge; c.lineWidth=width; c.stroke(p);
  }
  // The boiler occupies the same footprint as the original winged 13.
  silhouette('M-55 21V-43Q0-68 55-43V21Z',metal,brass);
  silhouette('M-64-40L-59-49Q0-71 59-49L64-40Q0-58-64-40Z','#b4352b',brass);
  for (const s of [-1,1]) {
    c.save();
    c.scale(s,1);
    panel(c,26,-39,24,27,3,navy,brass,2);
    for (let j=0;j<3;j++) panel(c,29+j*7,-36,5,22,1,grad(c,0,-36,0,-14,['#ffdc86','#ea6036','#73263a']));
    silhouette('M38-17L112-30L104-4L82 2L74 12L49 20L36 32Z',metal,brass,2.4);
    silhouette('M45-11L106-23L102-14L45-4Z','#a02b2e','#f88a4d',1.5);
    line(c,48,3,95,-6,'#e39041',4);
    line(c,51,11,74,5,'#b97845',3);
    panel(c,42,14,14,32,4,metal,brass,2);
    panel(c,28,31,41,13,4,'#a72a32',brass,2);
    circle(c,53,37,6,navy,'#f1b361',1.6);
    c.restore();
  }
  silhouette('M-46 46L-60 69L0 81L60 69L46 46Z','#0a1928',brass);
  for (let i=-5;i<=5;i++) line(c,i*8,49,i*10,76-Math.abs(i)*2,'#b65736',4);
  line(c,-52,46,52,46,brass,4);
  circle(c,0,0,45,'#041226',brass,3);
  circle(c,0,0,36,grad(c,0,-35,0,36,['#de4432','#98152c','#46182d']),'#c87836',2);
  circle(c,0,0,31,'#590f241c','#f8b240',1.2);
  for (let j=0;j<20;j++) {
    const angle=j*TAU/20;
    circle(c,40*Math.cos(angle),40*Math.sin(angle),2.6,'#98542d');
  }
  print(c,'13',0,5,49,'#4b1524',54);
  print(c,'13',0,2,49,'#ffe19b',54);
  panel(c,-10,-70,20,25,4,metal,brass,1.5);
  circle(c,0,-56,13,navy,brass,2.5);
  circle(c,0,-56,8,amber,'#ffecad',1.6);
  return image;
}

export interface Lighting {
  time: number;
  quiet: boolean;
  midnight: boolean;
  power: number;
  surge: number;
  flash: number;
  tint: string;
}

// Project light from the two pilot lamps into the flipper lanes. Keep the
// brightest parts in the lamp housings, well above the actual bats.
function beams(c: Brush, show: Lighting) {
  const {power, time, quiet, midnight, tint} = show;
  const spread = quiet ? .13 : .17 + Math.sin(time*2.6)*.12;
  const cone = c.createLinearGradient(0,0,0,226);
  cone.addColorStop(0,midnight?'#bbcaefab':'#ffe29cad');
  cone.addColorStop(1,tint+'00');
  c.save();
  c.globalAlpha = .2+power*.56;
  for (const s of [-1,1]) {
    c.save();
    c.translate(s*53,37);
    c.rotate(-s*spread);
    c.beginPath();
    c.moveTo(-4,0); c.lineTo(4,0); c.lineTo(44,226); c.lineTo(-44,226);
    c.fillStyle=cone;
    c.fill();
    c.restore();
  }
  c.restore();
}

export function locomotive(c: Brush, plate: HTMLCanvasElement, lamp: Lamp, show: Lighting) {
  const {quiet, midnight, power, time, surge, flash, tint} = show;
  c.save();
  c.translate(250,618);
  const pulse = quiet ? .7 : .5+.5*Math.sin(time*4);
  // Light through engraved sleepers gives the illusion of motion down
  // the rails while the playfield and every collision edge stay stationary.
  c.globalAlpha = .11+power*.22;
  for (const side of [-1,1]) {
    line(c,side*14,66,side*57,265,tint,2);
    line(c,side*20,66,side*66,261,tint,1.2);
  }
  for (let i=0;i<11;i++) {
    const f=(i+(quiet?0:(time*(midnight?6:2))%1))/11;
    const y=69+f*f*200, width=23+f*f*52;
    c.globalAlpha = (.08+.23*power)*(1-f*f);
    line(c,-width,y,width,y,tint,1+5*f);
  }
  c.globalAlpha=1;
  lamp(c,0,-6,172,tint,.13+.23*power);
  if (!quiet && power>.12) {
    for (const sign of [-1,1]) for(let i=0;i<6;i++) {
      const u=(time*(midnight?.9:.62)+i/6)%1;
      const x=sign*(46+53*u+4*Math.sin(i+u*7));
      c.globalAlpha = .28*power*(1-u);
      circle(c,x,-38-52*u,3+10*u,midnight?'#b8a7f3':'#ffe0ac');
    }
    c.globalAlpha=1;
  }
  beams(c,show);
  c.drawImage(plate,-124,-88,248,176);
  if (midnight) {
    circle(c,0,0,35,'#341052',pink,2);
    print(c,'13',0,2,49,'#ffda89',54);
  }
  const chase = quiet ? 0 : (time*(midnight?.88:.42))%1;
  for (let i=0;i<20;i++) {
    const a=i*TAU/20, x=40*Math.sin(a), y=-40*Math.cos(a);
    const strength = quiet ? .62 : Math.pow(.5+.5*Math.cos(2*a-TAU*chase*2),3);
    const on=Math.min(1,.22+.77*strength+flash*.55);
    lamp(c,x,y,12,tint,on*.78);
    circle(c,x,y,2.5,on>.72?cream:tint);
  }
  for (const side of [-1,1]) {
    for (let i=0;i<5;i++) {
      const x=side*(52+11*i), y=-9-i*2;
      const brightness = quiet ? .6 : Math.max(surge, .5+.5*Math.cos(TAU*chase*2-i*1.12));
      lamp(c,x,y,17,tint,brightness*.87);
      line(c,x-side*3,y+.5,x+side*3,y-.5,brightness>.5?'#fff3b0':tint,3.8);
    }
    lamp(c,53*side,37,24,tint,power*.77);
    circle(c,53*side,37,4,power>.3?cream:tint);
  }
  lamp(c,0,-56,51,tint,.46+power*.35+pulse*.14);
  circle(c,0,-56,6,'#fffad2');
  if (flash>0) {
    line(c,-52*flash,-56,52*flash,-56,'#ffe4a6',1.4);
    lamp(c,0,-56,85,tint,flash*.8);
  }
  c.restore();
}
