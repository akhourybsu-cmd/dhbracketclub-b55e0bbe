// Switchyard 13 • the fixed ink, wood, rails and cabinet hardware.
// Distances are playfield mm. Paint at the same transform as the mechanism.
import type { Cabinet, Point, Rail, Track } from './types';

export type Brush = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;
export const TAU = Math.PI * 2;
export const navy = '#081422';
export const cream = '#fee8b0';
export const amber = '#ffb43b';
export const green = '#5aefbf';
export const red = '#db472e';
const steel = ['#182638', '#d8d8be', '#7b9caa', '#304a5e', '#0c1d30', '#658390'];
const brass = ['#643826', '#f9d889', '#d38a49', '#803f24', '#e6ab59'];
export function grad(c: Brush, x: number, y: number, ex: number, ey: number, colors: string[]) {
  const g = c.createLinearGradient(x, y, ex, ey);
  colors.forEach((v,i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}
export function circle(c: Brush, x: number, y: number, radius: number, fill: Ink, edge?: Ink, width = 1) {
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  c.fillStyle = fill;
  c.fill();
  if (edge) {
    c.strokeStyle = edge; c.lineWidth = width; c.stroke();
  }
}
export function line(c: Brush, x: number, y: number, ex: number, ey: number, ink: Ink, width: number) {
  c.beginPath(); c.moveTo(x,y); c.lineTo(ex,ey);
  c.strokeStyle = ink; c.lineWidth = width; c.stroke();
}
export function panel(c: Brush, x: number, y: number, w: number, h: number, r: number, ink: Ink, edge?: Ink, width = 1) {
  c.beginPath(); c.roundRect(x,y,w,h,r); c.fillStyle = ink; c.fill();
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(); }
}
export function print(c: Brush, text: string, x: number, y: number, size: number, ink: Ink, width = 500, weight = 900) {
  c.font = weight + ' ' + size + 'px Arial, sans-serif';
  c.fillStyle = ink;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text,x,y,width);
}
function sign(c: Brush, d: string, fill: Ink, edge?: Ink, width = 1) {
  const shape = new Path2D(d);
  c.fillStyle = fill; c.fill(shape);
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(shape); }
}
export function trace(c: Brush, path: Path2D, ink: Ink, width: number) {
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke(path);
}

export function bolt(c: Brush, x: number, y: number, r: number) {
  circle(c, x+1, y+1, r+1, '#000815');
  circle(c, x,y,r, grad(c,x-r,y-r,x+r,y+r,steel));
  line(c,x-r*.48,y+r*.48,x+r*.48,y-r*.48,'#081b28',r*.41);
}
function timber(c: Brush) {
  const wash = c.createRadialGradient(250,520,10,250,510,520);
  wash.addColorStop(0,'#18455b');
  wash.addColorStop(.62,'#122d43');
  wash.addColorStop(1,'#071327');
  c.fillStyle = wash;
  c.fillRect(0,0,540,1000);
  // A fixed screen-print grain. Rebuilding on rotation preserves every mark.
  let seed = 271;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  // One patch of varnish keeps the first phone paint cheap at high DPI.
  const tile = document.createElement('canvas');
  tile.width=180; tile.height=250;
  const grain = tile.getContext('2d')!;
  for (let i=0; i<270; i++) {
    const x=random()*180, y=random()*250, w=.35+random()*1.6, h=random()*93;
    grain.fillStyle = i % 2 ? '#0c102812' : '#b9d49e0c';
    grain.fillRect(x,y,w,h);
    if (y+h>250) grain.fillRect(x,y-250,w,h);
  }
  for (let i=0; i<565; i++) {
    grain.fillStyle = i % 3 ? '#091a2c4a' : '#fbd38f2b';
    grain.fillRect(random()*180,random()*250,1.2,.45+random()*1.8);
  }
  c.fillStyle = c.createPattern(tile,'repeat')!;
  c.fillRect(0,0,540,1000);
}
// The train runs between two tunnel mouths below the raised Express arch.
// Keep the skyline in cool half tones, behind the bright mechanical lamps.
function nightDepot(c: Brush) {
  c.save();
  c.clip(new Path2D('M40 155V95Q72 0 234 0H310Q444 0 470 150L450 158H40Z'));
  c.fillStyle=grad(c,0,30,0,127,['#091a30','#22516a','#9d6852']);
  c.fillRect(40,0,430,160);
  circle(c,315,87,20,'#f1b96c');
  sign(c,'M50 126L96 90 136 97 154 83 192 91 228 71 260 97 287 86 328 98 368 78 425 94 470 96V142H50Z','#26445b');
  sign(c,'M92 121L151 101 176 109 206 84 234 100 277 108 306 97 332 108 401 90 433 132Z','#172e43');
  // Water tower, whistle stacks and a lit roundhouse.
  sign(c,'M136 98V90L151 80 166 90V108H136ZM139 108V127H145V108H157V127H163V108Z',navy);
  line(c,137,91,165,91,'#7c7461',2);
  for (const x of [149,152,155]) line(c,x,94,x,104,'#254057',1);
  for (const x of [187,196,344,384]) {
    line(c,x,89,x,116,navy,5);
    line(c,x-3,89,x+3,89,'#101e2e',3);
  }
  sign(c,'M170 128V106L185 98 199 106 214 98V128ZM315 128V112L337 102 355 106 371 96 401 106V128Z','#0a1b2b');
  c.fillStyle='#cf8e4a';
  for (const x of [176,181,199,204,333,338,346,363,368,373]) c.fillRect(x,110,3,5);
  c.fillStyle=navy; c.fillRect(40,127,435,35);
  for (const x of [99,389]) {
    panel(c,x,82,12,51,2,'#131d2f','#573931',2);
    for (let y=85;y<129;y+=8) line(c,x,y,x+12,y,'#754f36',2);
    line(c,x-1,81,x+13,81,'#ad7c4d',3);
  }
  for (let y=128;y<150;y+=5) line(c,90,y,410,y,'#392f2c',2);
  line(c,90,127,410,127,'#be865c',2);
  for (let x=123;x<381;x+=17) line(c,x,146,x+13,130,'#835438',3);
  panel(c,169,129,162,20,4,'#081827','#ac7746',1.5);
  print(c,'DH  •  NIGHT DEPOT',250,140,14,'#eeba6f',147);
  c.restore();
}

// The body and coaches share one small transparent sprite. Wheels and
// connecting rod move independently with the distance travelled.
export function engineSprite() {
  const sprite=document.createElement('canvas');
  sprite.width=320; sprite.height=80;
  const c=sprite.getContext('2d')!;
  c.scale(2,2);
  c.lineCap='round'; c.lineJoin='round';
  for (const x of [3,39]) {
    panel(c,x,19,33,16,2,'#662f2a',navy,2);
    line(c,x,19,x+33,19,'#c2824f',2);
    for(let j=0;j<5;j++) {
      c.fillStyle=j===2?'#9f6e48':'#edb664';
      c.fillRect(x+2+j*6,22,4,6);
    }
    for(const offset of [6,26]) circle(c,x+offset,36,3,navy,'#6f705d',1);
  }
  line(c,5,32,83,32,'#d5944e',2);
  line(c,5,35,141,35,navy,3);
  line(c,109,13,109,25,navy,8);
  sign(c,'M128 21V13L123 7V4H139V8L135 13V22Z',navy);
  line(c,123,5,139,5,'#b47a48',2);
  panel(c,83,16,60,15,6,grad(c,0,16,0,31,['#142637','#366276','#1d3b4a','#071724']),navy,2);
  line(c,98,20,140,20,'#7d9586',1.4);
  panel(c,75,10,24,21,1,'#9e3b29',navy,2);
  line(c,72,10,101,10,navy,4);
  panel(c,78,13,9,10,1,'#f8c169',navy,1.5);
  panel(c,89,13,7,10,1,'#f8c169',navy,1.5);
  sign(c,'M74 26H98L108 22H139V28L107 29 98 32H74Z','#d76031','#f1b855',1.5);
  sign(c,'M141 27L156 38H139Z','#c3532a',navy,2);
  line(c,140,17,140,27,'#d89552',3);
  return sprite;
}
function silkScreen(c: Brush, table: Cabinet) {
  timber(c);
  nightDepot(c);
  const oldGold = '#eeba6f';
  // Two diverging track diagrams. Their sleepers recede toward the shot mouths.
  for (let mirror = 0; mirror < 2; mirror++) {
    c.save();
    if (mirror) { c.translate(500,0); c.scale(-1,1); }
    sign(c,'M6 557H97L206 788H152L45 690H6Z', '#12273e');
    sign(c,'M6 602L79 637 148 695 97 686 44 665 6 664Z', '#1d4455');
    sign(c,'M9 872 177 988 180 1000H0Z','#763223');
    sign(c,'M0 890 157 1000H0Z','#172b3d');
    for (let j = 0; j < 3; j++) line(c,7,901 + j*9,130 - j*13,989,oldGold, j === 0 ? 3 : 1);
    bolt(c,23,962,6);
    line(c,24,243,24,559,'#45616c',1.5);
    for (let i = 0; i < 2; i++) {
      const ribbon = new Path2D('M105 454C147 591 229 665 229 872');
      c.save(); c.translate(i ? 18 : -18,0);
      trace(c,ribbon,'#e6b4772b',2);
      c.restore();
    }
    const ties = new Path2D('M105 454C147 591 229 665 229 872');
    c.setLineDash([3,14]); trace(c, ties,'#a4c6bc17',45); c.setLineDash([]);
    sign(c,'M170 842 209 872 205 882 170 867Z','#a98a5e');
    sign(c,'M174 850 204 872 199 873Z','#d69e42');
    sign(c,'M18 786V848H10v-62Z','#713630');
    sign(c,'M33 784V846H26V784Z','#713630');
    sign(c,'M10 852L33 852 22 866Z','#c18956');
    // The signal box roof, girder braces and weathered trim.
    sign(c,'M5 191 112 203 89 363 6 385Z','#0d1c32','#4e6774',2);
    for (let y = 217; y < 337; y += 33) {
      line(c,12,y,93,y + 32,'#663d35',6);
      line(c,93,y,12,y + 32,'#60382b',6);
    }
    c.restore();
  }
  // A small railway herald painted into the playfield. No raised rim or light
  // in the ball's aiming area, where both chrome and its shadow need contrast.
  c.save();
  c.globalAlpha = .71;
  sign(c, 'M165 605L250 573 335 605 312 638 250 670 188 638Z','#11283e','#cd9c62',3);
  sign(c, 'M119 600 228 613 250 642 272 613 381 600 369 617 290 626 278 645 222 645 210 626 131 617Z','#cf9d60');
  for (let i=0;i<2;i++) {
    line(c,134+i*9,608+i*18,220,619+i*15, i ? '#cf9d60' : '#11283e',5);
    line(c,366-i*9,608+i*18,280,619+i*15, i ? '#cf9d60' : '#11283e',5);
  }
  circle(c,250,618,44,'#112a40','#ddaf68',3);
  circle(c,250,618,38,'#7b3832','#cd9c62',1.5);
  print(c,'13',249,621,54,'#e8bd74',63);
  print(c,'S W I T C H Y A R D',250,690,20,'#e9be79',218);
  line(c,202,708,298,708,'#b6b597',2);
  c.restore();
  // Signal masts and the three horizontal flutes of the boiler.
  for (const x of [23, 477]) {
    panel(c,x-11,483,22,187,8,'#101e2f','#865130',2);
    for (let y=501;y<664;y+=27) {
      line(c,x-8,y,x+8,y-11,'#8c5337',5);
      line(c,x+8,y,x-8,y-11,'#442c2a',4);
    }
    for (const sign of [-1,1]) {
      line(c,x+10*sign,499,x+10*sign,662,'#b77d42',2);
      line(c,x+7*sign,499,x+7*sign,662,'#2b2a2f',2);
    }
    bolt(c,x,492,5); bolt(c,x,661,5);
  }
  for(const x of [111,389]) {
    panel(c,x-24,580,48,84,6,'#060e1d','#050d1a',2);
    panel(c,x-24,576,48,84,6,grad(c,x-24,0,x+24,0,['#4b584d','#192737','#0f1d2d','#333a3a']),grad(c,x,576,x,660,brass),2);
    for(let i=0;i<3;i++) {
      const y = 592+i*25;
      panel(c,x-16,y-12,32,18,9,'#050c1f','#836539',1);
      circle(c,x,y,11,'#050f1b','#977045',1.7);
      circle(c,x,y,8,i===0?'#702b25':i===1?'#9f5127':'#15443f');
      line(c,x-4,y-4,x+2,y-4,'#c2b08777',2);
    }
    for (let j=0;j<3;j++) {
      const dir=x===111?-1:1;
      line(c,x+dir*17,602+j*11,x+dir*(28-j*2),602+j*11,'#ac8258',4);
    }
  }
  const chute = grad(c,498,0,536,0,['#182332','#050e1e','#244055','#060c17']);
  c.fillStyle = chute; c.fillRect(497,184,39,785);
  for (let y=231; y<820; y+=69) {
    sign(c,`M506 ${y}l10-11 10 11v7l-10-8-10 8Z`,'#c99444');
  }
  for (let y=865; y<940; y+=7) {
    line(c,502,y,y%2?509:506,y,'#daa753',1);
    line(c,530,y,y%2?523:526,y,'#daa753',1);
  }
  // Viaduct spanning the rollover switches.
  panel(c,121,150,260,51,12,'#081627','#c78848',3);
  for (const lane of table.lanes) {
    const x = lane.x-22;
    panel(c,x,152,43,49,9,'#1b3648','#6d5952',2);
    line(c,x+7,159,x+7,193,'#476878',2);
    line(c,x+36,159,x+36,193,'#476878',2);
  }
  panel(c,177,969,146,31,8,'#050c16','#764a34',4);
  for(let x=189;x<322;x+=15) line(c,x-6,991,x+3,975,'#1b2e3a',6);
}
function railPath(rail: Rail) {
  const p = new Path2D();
  p.moveTo(rail.a.x,rail.a.y);
  p.lineTo(rail.b.x,rail.b.y);
  return p;
}
function bumper(c: Brush, x: number, y: number, r: number) {
  circle(c,x+2,y+4,r+5,'#00061199');
  circle(c,x,y,r+3,'#881c13','#050a11',2);
  circle(c,x,y,r,grad(c,x-r,y-r,x+r,y+r,brass));
  circle(c,x,y,r-4,grad(c,x,y-r,x,y+r,['#e87637','#bf3928','#5d1e21']),'#ffcd77',1.6);
  circle(c,x,y,r*.57,'#942a21','#f0a35c',2);
  for (let i=0;i<6;i++) {
    const a = i * TAU / 6;
    circle(c, x + Math.cos(a) * (r-8), y + Math.sin(a) * (r-8), 1.4,'#ffe39d');
  }
  c.save(); c.translate(x,y); c.scale(r/27,r/27);
  sign(c,'M-13 0h26l-8 4h-10Zm2-6h22L6-2H-6ZM-8 6H8L0 11Z','#ffe39d');
  c.restore();
}
function plastic(c: Brush, rail: Rail) {
  const x = rail.a.x;
  const s = x < 250 ? 1 : -1;
  c.save(); c.translate(x,rail.a.y); c.scale(s,1);
  sign(c,'M0 0 -15 74 45 119Z',grad(c,-11,36,36,70,['#ab291fb0','#ec542aa0','#8c2425da']),'#76151f',4);
  sign(c,'M2 28 -6 68 30 98Z','#9f2726','#f6d182',3);
  sign(c,'M1 44 3 65 10 64 20 81 9 75 7 82 -2 65Z','#fdd783');
  line(c,-2,22,-11,68,'#ffb274',1.5);
  line(c,-11,71,23,99,'#f65425',2);
  for (let j=0;j<3;j++) line(c,-6+j*6,77+j*4,-3+j*6,75+j*4,'#ec8942',1.8);
  c.restore();
}
function hardware(c: Brush, table: Cabinet) {
  for (const l of table.rails) {
    if (l.kind === 'sling') plastic(c,l);
    if (l.kind === 'gate' || l.id === 'plunger') continue;
    const path = railPath(l);
    if (l.id === 'arch') {
      trace(c,path,'#516c7d',l.r*2);
      trace(c,path,'#b3c2be',l.r*.67);
      continue;
    }
    const w = l.r * 2;
    const metal = l.kind === 'rail';
    const target = l.kind === 'target';
    const paint = metal ? '#718c98' : target ? '#b87734' : '#b03027';
    c.save(); c.translate(2,4);
    trace(c,path,'#020b16b0',w+4);
    c.restore();
    trace(c,path,metal ? '#263748' : '#641e26',w);
    c.save(); c.translate(-.6,-.8);
    trace(c,path,paint,w*.75);
    c.translate(-.4,-.8);
    trace(c,path,metal ? '#ebebd6' : target ? '#ffe3a4' : '#ff8c5a',w*.24);
    c.restore();
    if (l.id.endsWith('-feed') || l.id.startsWith('divider')) {
      bolt(c,l.a.x,l.a.y,4); bolt(c,l.b.x,l.b.y,4);
    }
  }
  for (const p of table.posts) {
    if (p.kind === 'pop') { bumper(c,p.x,p.y,p.r); continue; }
    circle(c,p.x,p.y,p.r,'#6b2724','#faf0bd',1.5);
    bolt(c,p.x,p.y,p.r*.72);
  }
}
function station(c: Brush, center: Point) {
  c.save(); c.translate(center.x,center.y);
  const tunnel = 'M-28 19V-6Q-28-32 0-32Q28-32 28-6V19Z';
  sign(c,tunnel,'#020b16','#915029',5);
  sign(c,tunnel,'#020918','#f9cb75',2);
  sign(c,'M-30-6L-39-18V-35L-30-42H30L39-35V-18L30-6Z',grad(c,0,-44,0,-7,brass),navy,3);
  panel(c,-34,-39,68,30,5,'#081826');
  for (let i=0;i<4;i++) line(c,-20-i,5+i*4,20+i,5+i*4,'#344a55',2.5);
  line(c,-13,-10,-19,18,'#739294',3);
  line(c,13,-10,19,18,'#739294',3);
  c.restore();
}

// Parallel wires follow the physical track sample points, with one continuous
// curved handrail on either side. A raised rail remains open between ties.
export interface Wire {
  id: string;
  length: number;
  path: Path2D;
  edges: Path2D;
  bridge: Path2D;
  ties: Path2D;
  lamps: Array<Point & { s: number }>;
}
export function makeWire(track: Track, clearance: number): Wire {
  const path = new Path2D(), edges = new Path2D(), ties = new Path2D(), bridge = new Path2D();
  const lamps: Wire['lamps'] = [];
  const nodes = track.points;
  const gap = track.id === 'ramp' ? 19 : 16;
  const entry = track.id === 'ramp' || track.id === 'orbit';
  let next = 10;
  for (const sign of [-1,1]) {
    for (let i=0; i<nodes.length; i++) {
      const p = nodes[i];
      const a = nodes[Math.max(i-1,0)], b = nodes[Math.min(i+1,nodes.length-1)];
      const length = Math.hypot(b.x-a.x,b.y-a.y);
      if (!length) continue;
      const u = entry ? Math.min(p.s/85,1) : 1;
      const spread = (1-u*u*(3-2*u)) * (51-gap);
      const x = (a.y-b.y) / length * gap + spread, y = (b.x-a.x) / length * gap * u;
      const ex = p.x + sign*x, ey = p.y + sign*y;
      if (!i) edges.moveTo(ex,ey);
      else edges.lineTo(ex,ey);
      if (p.z >= clearance) {
        if (!i || a.z < clearance) bridge.moveTo(ex,ey);
        else bridge.lineTo(ex,ey);
      }
      if (sign < 0) continue;
      if (!i) path.moveTo(p.x,p.y); else path.lineTo(p.x,p.y);
      if (p.s > next) {
        next = p.s + 23;
        ties.moveTo(p.x-x,p.y-y); ties.lineTo(p.x+x,p.y+y);
        lamps.push({x:p.x+x,y:p.y+y,s:p.s});
      }
    }
  }
  return {id:track.id,length:track.length,path,edges,ties,lamps,bridge};
}
function wireform(c: Brush, wire: Wire) {
  const trestle = wire.id === 'ramp';
  const express = wire.id === 'orbit';
  c.save();
  c.translate(3,6);
  trace(c,wire.edges,'#00061369',6);
  c.restore();
  if (trestle || express) {
    c.lineCap='butt';
    trace(c,wire.path,trestle ? '#853625bc' : '#0b4c51be',trestle ? 38 : 32);
    c.setLineDash([3,12]); trace(c,wire.path,trestle ? '#ce6947' : '#1d6768',28); c.setLineDash([]);
    trace(c,wire.path,'#0b182d55',16);
    c.lineCap='round';
  }
  trace(c,wire.ties,navy,4);
  trace(c,wire.ties,'#997553',2);
  trace(c,wire.edges,'#101625',7);
  trace(c,wire.edges,trestle ? '#d18445' : express ? '#51a999' : '#7294a4',4.7);
  c.save(); c.translate(-.6,-.8);
  trace(c,wire.edges,trestle ? '#f9d089' : express ? '#98d0b5' : '#c6d4cd',1.4);
  c.restore();
  for (const p of wire.lamps) {
    circle(c,p.x,p.y,3.1,'#122338','#70513a',1);
  }
}
export function layTable(c: Brush, table: Cabinet, wires: Wire[]) {
  c.lineCap='round'; c.lineJoin='round';
  silkScreen(c,table);
  hardware(c,table);
  station(c,table.station);
  for (const id of ['ramp','orbit'] as const) {
    const mouth=table.tracks[id].points[0];
    const x=mouth.x;
    const dx=id==='ramp'?-22:22;
    c.save(); c.translate(x,mouth.y);
    sign(c,`M-51 0L${dx-16}-80H${dx+16}L51 0Z`,id==='ramp'?'#672e23a6':'#174746a6');
    for(const dir of [-1,1]) line(c,dir*48,0,dir*8,0,id==='ramp'?'#c19154':'#568e7e',3);
    c.restore();
  }
  for (const w of wires) wireform(c,w);
}
