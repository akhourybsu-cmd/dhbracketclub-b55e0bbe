import { boilerPlate, locomotive, lampAtlas, ice, gold, pink, type Lamp } from './locomotive';
import { BallTrace, borderLights, finale, impacts, kickArc, lightProgram, popRing, runway, wavefront } from './lightShow';
import type { Ball, Bat, Cue, Game, Point } from './types';
import { HZ } from './types';
import { timing } from './rules';
import { cabinet } from './table';
import {
  amber, bolt, circle, cream, engineSprite, grad, green, layTable, line, makeWire, navy, panel, print,
  red, TAU, trace, type Brush, type Wire,
} from './enamel';

interface View {
  attract?: boolean; reduced?: boolean; subdued?: boolean; contrast?: boolean;
  charge?: number; time?: number; debug?: boolean;
}
const limit = (n: number) => Math.min(1, Math.max(0, n));
function stencil(d: string) {
  let shape: Path2D;
  return () => shape ??= new Path2D(d);
}
const arrows = stencil('M-14 4L0-9 14 4V10L0-1-14 10Z');
const star = stencil('M0-14 4-5 14-4 7 3 9 13 0 8-9 13-7 3-14-4-4-5Z');
const paddle = stencil('M-3-3v-16l-5-7 8-9 8 9-5 7V-3Z');
const platform = stencil('M111 72H389V127H111Z');
const lightCone = stencil('M146 19L210 8V38L146 24Z');
const throat = stencil('M-6 1L-46 123Q0 156 46 123L6 1Z');
const crossingSeconds = 2.8;
function age(g: Game, type: Cue, id?: string) {
  for (let i = g.events.length - 1; i >= 0; --i) {
    const e = g.events[i];
    if (e.type === type && (id === undefined || id === e.id)) return (g.tick - e.tick) / HZ;
  }
  return Infinity;
}
function halo(c: Brush, x: number, y: number, r: number, color: string, brightness = .5) {
  const glow = c.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,color); glow.addColorStop(1,color+'00');
  const alpha = c.globalAlpha;
  c.globalAlpha *= brightness;
  c.fillStyle = glow; c.fillRect(x-r,y-r,2*r,2*r);
  c.globalAlpha = alpha;
}
// At rest, the engine waits at Night Depot. On the Midnight whistle one train
// departs and the next rolls into the exact same berth. All movement follows
// the cabinet clock, so pausing also freezes the flywheels and steam.
function departure(c: Brush, engine: HTMLCanvasElement, elapsed: number, t: number, lit: boolean, quiet: boolean) {
  const progress = quiet ? 0 : limit(elapsed/crossingSeconds);
  const moving = progress > 0 && progress < 1;
  const offset = moving ? (1 - Math.cos(Math.PI * progress))*225 : 0;
  c.save();
  c.clip(platform());
  for (let x = 170 + offset; x + 212 >= 111; x-=450) {
    if (x > 389) continue;
    c.save();
    c.translate(x,87);
    if ((lit || moving) && !quiet) {
      for (let j=0;j<4;j++) {
        const rise=(t*1.25+j/4)%1;
        circle(c,131-rise*(moving?52:23),5-rise*20,3+rise*8,'#c3dddb7a');
      }
    }
    c.drawImage(engine,0,0,160,40);
    for (let j=0;j<4;j++) circle(c,84+15*j,33,6,navy,'#c49051',1.6);
    const angle=offset*12*TAU/450;
    const px=84+3*Math.cos(angle), py=33+3*Math.sin(angle);
    line(c,px,py,px+45,py,'#e8bd73',2.3);
    if (lit || moving) {
      c.fillStyle='#ffb4494d'; c.fill(lightCone());
      halo(c,145,21,21,amber,.52);
    }
    circle(c,145,21,3.8,lit || moving ? cream : '#bb7640','#7b5033',1.2);
    c.restore();
  }
  c.restore();
}
// Convex hull of the two rubber circles, including both external tangents.
// A dark shadow sits behind the physical contact edge.
function bat(c: Brush, b: Bat, debug: boolean, quiet: boolean) {
  const bearing = Math.acos((b.heel - b.tip) / b.length);
  function coat(inset: number, fill: string | CanvasGradient) {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(0,0,b.heel-inset,bearing,TAU-bearing);
    c.arc(b.length,0,b.tip-inset,-bearing,bearing);
    c.closePath(); c.fill();
  }
  c.save(); c.translate(b.x+2,b.y+6); c.rotate(b.angle);
  coat(-1,'#020714bb'); c.restore();
  c.save(); c.translate(b.x,b.y+2); c.rotate(b.angle);
  coat(0,'#681423'); c.restore();
  c.save(); c.translate(b.x,b.y); c.rotate(b.angle);
  // Mirror the material along the bat axis so both have a lit top edge.
  const up=b.side==='left'?-1:1;
  const raised=b.held && !quiet;
  coat(0,grad(c,0,10*up,0,-8*up,['#ffb88e','#ef5136','#ca271b','#872024']));
  if (debug) { c.strokeStyle = '#7effef'; c.lineWidth=2; c.stroke(); }
  coat(2.8,'#8c2820');
  coat(3.8,grad(c,0,7*up,0,-7*up,[raised?'#fffde9':cream,'#ffeed2','#f1c073']));
  line(c,8,4*up,b.length-5,2*up,'#fff3d2',1.3);
  line(c,25,0,b.length-9,0,raised?'#d23017':'#813222',2.6);
  for(const x of [11,17]) line(c,x,-2,x+3,2,'#96271d',2.4);
  bolt(c,0,0,b.heel*.50);
  if (raised) circle(c,0,0,3.7,green,navy,1.5);
  c.restore();
}
function ballSprite() {
  const ball = document.createElement('canvas');
  ball.width = ball.height = 96;
  const c = ball.getContext('2d')!;
  c.translate(48,48);
  const silver = c.createRadialGradient(-10,-13,3,0,0,46);
  silver.addColorStop(0,'#ffffff'); silver.addColorStop(.27,'#e3f4ff');
  silver.addColorStop(.58,'#89adcb'); silver.addColorStop(.86,'#294e74');
  silver.addColorStop(1,'#071827');
  circle(c,0,0,45,silver,'#000a17',4);
  c.fillStyle = '#1b3452';
  c.fill(new Path2D('M-40 4Q-19-15 17 3L31-2 41-2Q38 19 23 28Q9 10-8 14L-14 20Q-30 22-40 4Z'));
  c.fillStyle = '#9dcee9';
  c.fill(new Path2D('M-30 15Q-16 11 21 25L31 15Q20 43-3 40Q-25 33-30 15Z'));
  c.fillStyle = '#fff1bd';
  c.fill(new Path2D('M-26 1L-16 0-3 6-14 9ZM18 3L33 2 28 10 20 12Z'));
  c.fillStyle = '#fff';
  c.fill(new Path2D('M-36-8Q-34-37 5-41L9-24Q-24-23-29-8Z'));
  c.fill(new Path2D('M10 31Q29 28 36 7Q28 34 10 36Z'));
  c.beginPath(); c.arc(0,0,41,Math.PI*.72,Math.PI*2.1); c.strokeStyle='#c4ebff'; c.lineWidth=3; c.stroke();
  circle(c,-18,-21,8,'#fff');
  return ball;
}
function chrome(c: Brush, b: Ball, sprite: HTMLCanvasElement, radius: number, contrast: boolean) {
  const r = radius + .7;
  circle(c,b.x+2+b.z*.095,b.y+4+b.z*.14,r+b.z*.05,b.z>25 ? '#02061379' : '#000611be');
  if (contrast) circle(c,b.x,b.y,r+1,'#fff','#030714',3);
  else circle(c,b.x,b.y,r,'#030714','#000414eb',1.8);
  c.drawImage(sprite,b.x-r,b.y-r,2*r,2*r);
}
function lead(c: Brush, color: string, on: boolean, intensity: number, contrast: boolean) {
  if (on) halo(c,0,0,23,color,.6*intensity);
  c.fillStyle = on ? color : contrast ? '#a3aca4' : '#767d70';
  c.fill(arrows());
}
function legend(c: Brush, point: Point, id: 1 | 3, lit: boolean, intensity: number, contrast: boolean, jackpot: boolean) {
  const color = id===1 ? amber : green;
  const x = point.x + (id===1 ? 11 : -11);
  c.save(); c.translate(x,point.y+55);
  if (lit) halo(c,0,0,46,color,.57*intensity);
  circle(c,0,0,23,navy,'#726457',1.5);
  circle(c,0,0,19,lit ? color : '#1b3948',color,2);
  print(c,String(id),0,1,31,lit ? navy : cream);
  c.save(); c.translate(-.34*(x-point.x),-35); c.rotate(id===1 ? -.33 : .33);
  lead(c,color,lit,intensity,contrast);
  c.restore();
  panel(c,-53,27,106,25,4,navy,lit ? color : '#506167',1.6);
  print(c,jackpot ? 'JACKPOT' : id===1 ? 'TRESTLE' : 'EXPRESS',0,41,20,lit ? color : cream,96);
  c.restore();
}
function gateAndShooter(c: Brush, g: Game, charge: number) {
  for (const l of g.table.rails) if (l.kind==='gate') {
    const swing = limit(1-age(g,'gate')/.23);
    c.save(); c.translate(l.a.x,l.a.y); c.rotate(-.99*swing);
    line(c,0,0,l.b.x-l.a.x,l.b.y-l.a.y,'#ac7f4c',l.r*2);
    line(c,0,-1,l.b.x-l.a.x,l.b.y-l.a.y-1,'#ffe4a2',1.4);
    bolt(c,0,0,4);
    c.restore();
  }
  const { x, y } = g.table.shooter;
  const start = y+g.table.physics.radius + charge*28;
  c.beginPath(); c.moveTo(x,start);
  for (let i=0; i<=12; i++) c.lineTo(x+(i%2 ? 10 : -10),start+(997-start)*i/12);
  c.strokeStyle='#728a9b'; c.lineWidth = 2.5; c.stroke();
  panel(c,x-15,start,30,9,3,'#a4332a','#f3bb65',2);
  if (charge>0) {
    line(c,x-15,start-1,x-15,start-100*charge,amber,3);
    line(c,x+15,start-1,x+15,start-100*charge,amber,3);
  }
}
function drainSignal(c: Brush, g: Game) {
  if (!g.tilted && g.tick>=g.saveUntil) return;
  const color=g.tilted ? '#ff8f70' : green;
  const label=g.tilted ? 'TILT' : g.multiball ? 'RESCUE' : 'SAVE';
  panel(c,200,945,100,23,6,navy,color,2);
  print(c,label,250,958,19,color,90);
  if (g.tilted) return;
  // One illuminated tie per second remaining on the drain sensor.
  const remaining=Math.ceil((g.saveUntil-g.tick)/HZ);
  const count=g.multiball ? timing.rescue : timing.save;
  panel(c,181,973,138,23,5,'#050c16');
  for (let i=0;i<count;i++) {
    const x=250+(i-(count-1)/2)*15;
    line(c,x-4,989,x+4,977,i<remaining ? green : '#1b2e3a',5);
  }
}
function station(c: Brush, g: Game, digits: number, active: boolean, t: number, opts: View) {
  const reduced = opts.reduced || opts.subdued;
  const {x,y} = g.table.station;
  const glow = opts.subdued ? .28 : .76;
  const sinceLit = opts.attract ? t % 6 - 4 : age(g,g.multiball ? 'jackpot' : 'lit');
  const lift = active ? reduced ? 1 : limit(sinceLit*3.5) : 0;
  c.save(); c.translate(x,y);
  // Warm the track in front of the station only when the scoop is qualified.
  if (lift) {
    c.fillStyle=grad(c,0,0,0,136,[reduced?'#ffbe452e':'#ffbf6163','#ffbc3656','#ffbc3600']);
    c.globalAlpha=lift;
    c.fill(throat());
    c.globalAlpha=1;
  }
  for (let i=0;i<2;i++) {
    const sign = i ? 1 : -1;
    const on = !!(digits & (1<<i));
    c.save();
    c.translate(sign*16,-24);
    if (on && !reduced) {
      // A repeated route still scores, but an already lit plate stays put.
      const sinceFlip = opts.attract ? t % 6 - (i ? 4 : 2)
        : age(g,g.multiball ? 'jackpot' : 'plate',i ? 'orbit' : 'ramp');
      const flip = limit(sinceFlip * 5);
      c.scale(1, Math.max(.08,Math.abs(Math.cos(flip * Math.PI))));
    }
    panel(c,-14,-13,28,26,3,on ? i?green:amber : '#263c4d',on ? cream : '#937758',1.5);
    print(c,i ? '3' : '1',0,1,25,on ? navy : '#b4b6ad');
    c.restore();
    c.save(); c.translate(sign*44,-29); c.scale(sign,1);
    c.rotate(.12-.93*lift);
    panel(c,0,-4,37,9,1,active ? green : red,navy,2);
    line(c,26,-3,26,4,cream,4);
    bolt(c,0,0,5);
    c.restore();
  }
  circle(c,0,-3,7,active?lift<.6?amber:'#fff6d1':'#422521','#cba461',2);
  if (active) halo(c,0,-3,34,amber,glow*lift);
  panel(c,-50,37,100,24,4,navy,active ? amber : '#957047',2);
  print(c,g.multiball && active ? 'SUPER' : 'STATION',0,50,19,active ? amber : cream,91);
  for (let i=0;i<3;i++) {
    c.save(); c.translate(0,83+i*20);
    const wave = reduced || opts.subdued ? 1 : .5+.5*Math.sin(i*1.2+t*6);
    lead(c,amber,active,wave,!!opts.contrast);
    c.restore();
  }
  c.restore();
}
// The destination board rolls down from the engine. All amounts come
// directly from scored events. Ball, flipper and sensor art stay on top.
function awardSign(c: Brush, g: Game, quiet: boolean) {
  if ((g.phase!=='play' && !(g.phase==='ready' && g.serveReason==='saved')) || g.tilted) return;
  for (let i=g.events.length-1;i>=0;i--) {
    const e=g.events[i];
    const elapsed=(g.tick-e.tick)/HZ;
    if (elapsed>=1) break;
    const extra = e.type==='super' || e.type==='jackpot';
    const mode = e.type==='multiball' || e.type==='save';
    if (!extra && !mode && e.type!=='combo' && e.type!=='skill' && e.type!=='station' &&
        e.type!=='ramp' && e.type!=='orbit') continue;
    const color=extra ? amber : mode ? ice : green;
    const points=e.value%1000===0 ? e.value/1000+'K' : String(e.value);
    const label=e.type==='super' ? 'SUPER JACKPOT' : e.type==='multiball' ? 'MIDNIGHT MULTIBALL' :
      e.type==='save' ? 'BALL SAVED' : e.type==='ramp' ? 'TRESTLE' :
      e.type==='orbit' ? 'EXPRESS' : e.type.toUpperCase();
    c.save(); c.translate(250,690);
    if (!quiet) c.scale(1,.15+.85*Math.sin(limit(elapsed*10)*Math.PI*.5));
    const wide = extra || mode;
    const half = wide ? 124 : 105;
    panel(c,-half,-21,2*half,42,7,extra?'#310f21':navy,color,2.6);
    // Two rows of festoon lamps run out from the center as the sign drops.
    for (const sign of [-1,1]) {
      for(let j=-9;j<=9;j++) {
        const lit = quiet || (Math.floor(elapsed*16)-Math.abs(j)+12)%4===0;
        circle(c,half*j*.102,sign*16,1.7,lit?cream:extra?'#b86327':'#306267');
      }
    }
    print(c,mode?label:label+'  +'+points,0,1,23,extra?cream:color,2*half-12);
    c.restore();
    return;
  }
  // A combo belongs to one ball. Avoid implying a shared timer in multiball
  // or replacing the call to shoot a qualified Station 13.
  if (g.starting || g.multiball || g.digits===3) return;
  const ball=g.balls.find(b=>b.combo && b.comboUntil>g.tick && b.where!=='trough' && b.where!=='pending');
  if (!ball) return;
  const left=ball.combo===2;
  const color=left?amber:green;
  const seconds=(ball.comboUntil-g.tick)/HZ;
  const remaining=(quiet ? Math.ceil(seconds) : seconds)/timing.combo;
  panel(c,143,674,214,32,5,navy,color,1.8);
  print(c,'COMBO  '+Math.ceil(seconds)+'s',220,691,21,cream,134);
  panel(c,293,678,58,24,3,color);
  print(c,left ? '← 1' : '3 →',322,691,22,navy,52);
  c.beginPath();
  c.arc(250,618,43,-Math.PI/2,-Math.PI/2+TAU*remaining);
  c.lineWidth=5;
  c.strokeStyle=color;
  c.stroke();
}
function wireLights(c: Brush, w: Wire, level: number, color: string, position: number, lamp: Lamp) {
  if (level <= 0) return;
  c.globalAlpha = .23*level;
  trace(c,w.edges,color,14);
  c.globalAlpha = .58*level;
  trace(c,w.edges,color,7);
  c.globalAlpha = level;
  c.fillStyle=color;
  c.fill(w.bulbs);
  if (position >= 0) for (const p of w.lamps) {
    if (Math.abs(p.s-position) >= 44) continue;
    lamp(c,p.x,p.y,26,color,.94);
    circle(c,p.x,p.y,4.2,'#fff8b4');
  }
  c.globalAlpha = 1;
}
function switchPoints(c: Brush, g: Game, lit: boolean, opts: View) {
  const {x,y} = g.table.tracks.left.points[0];
  const side = g.forkBall>=0 && g.forkSide === 'right' ? 1 : -1;
  // Ignore repeated selections and the release clack. Once the stop opens,
  // the lever is locked to this side until the actual return sensor fires.
  let moved = 1;
  if (!opts.reduced && g.forkBall>=0 && g.balls[g.forkBall].where==='fork') {
    let previous = 'left';
    for (const e of g.events) {
      if (e.type==='fork') { previous='left'; moved=1; }
      if (e.type==='switch' && previous!==e.id) {
        previous=e.id;
        moved=limit((g.tick-e.tick)*14/HZ);
      }
    }
  }
  c.save(); c.translate(x,y);
  circle(c,0,0,21,'#372931','#e1ac5d',3);
  c.save(); c.rotate(side * (.64*(2*moved-1)));
  c.fillStyle = '#ffdb7f'; c.strokeStyle = '#643621'; c.lineWidth = 2;
  c.fill(paddle()); c.stroke(paddle());
  bolt(c,0,0,7);
  c.restore();
  if (lit) for (let i=-1;i<=1;i+=2) {
    const selected = side===i;
    circle(c,i*30,12,14,selected ? amber : navy,'#ffdb7f',2);
    print(c,i===-1?'L':'R',i*30,12,20,selected ? navy : cream);
  }
  if (lit && !opts.reduced && !opts.subdued) {
    const remaining=limit((g.forkUntil-g.tick)/(timing.choice*HZ));
    c.beginPath();
    c.arc(0,0,19,-Math.PI/2,-Math.PI/2+TAU*remaining);
    c.strokeStyle=cream; c.lineWidth=3; c.stroke();
  }
  c.restore();
}
function overlays(c: Brush, g: Game) {
  c.save();
  for (const l of g.table.rails) {
    line(c,l.a.x,l.a.y,l.b.x,l.b.y,'#7affff',2*l.r);
    line(c,l.a.x,l.a.y,l.b.x,l.b.y,navy,1);
  }
  for (const p of g.table.posts) circle(c,p.x,p.y,p.r,'#f439c450','#fa6ed5',1.5);
  for (const s of g.table.sensors) {
    line(c,s.a.x,s.a.y,s.b.x,s.b.y,'#79ff93',3);
    const x=(s.a.x+s.b.x)/2, y=(s.a.y+s.b.y)/2;
    panel(c,x-31,y-17,62,17,3,navy); print(c,s.id,x,y-8,15,'#79ff93',56);
  }
  for (const b of g.balls) {
    if (b.where==='trough' || b.where==='pending') continue;
    circle(c,b.x,b.y,g.table.physics.radius,'#ffffff05','#fff',1.5);
    line(c,b.x,b.y,b.x+b.vx*.065,b.y+b.vy*.065,'#fff',2);
    const y = b.y > 52 ? b.y-40 : b.y+22;
    const x = Math.min(411,Math.max(129,b.x));
    panel(c,x-127,y,254,20,2,navy);
    print(c,`${b.where} · ${b.vx|0} / ${b.vy|0} · ω ${b.spin.toFixed(1)}`,x,y+11,16,'#e9ddd2',247);
  }
  for (const b of g.bats) {
    line(c,b.x,b.y,b.x+Math.cos(b.angle)*b.length,b.y+Math.sin(b.angle)*b.length,'#7effef',2);
    panel(c,b.x-80,b.y-60,160,21,2,navy);
    print(c,`${(b.angle*180/Math.PI).toFixed(1)}°  ω ${b.omega.toFixed(2)}`,b.x,b.y-48,17,'#7effef');
  }
  for(const contact of g.contacts) {
    if (g.tick-contact.tick > HZ*.7) continue;
    const {x,y,nx,ny}=contact;
    circle(c,x,y,4,'#f47730',navy);
    line(c,x,y,x+nx*37,y+ny*37,'#ff6d31',3);
  }
  c.restore();
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d', {alpha:false})!;
  const base = document.createElement('canvas');
  const sprite = ballSprite();
  const engine = engineSprite();
  const lamp = lampAtlas();
  const plate = boilerPlate();
  const wakes = [new BallTrace(),new BallTrace()];
  function sample(g: Game) {
    for (const ball of g.balls) wakes[ball.id].sample(g,ball);
  }
  const tracks = cabinet.tracks;
  const clearance = cabinet.physics.radius * 2;
  const ramp = makeWire(tracks.ramp,clearance), orbit = makeWire(tracks.orbit,clearance);
  const left = makeWire(tracks.left,clearance), right = makeWire(tracks.right,clearance);
  const wires = [orbit,ramp,right,left];
  const {width,height} = cabinet;
  const spinner = tracks.orbit.points[3];
  let scale = 0;
  let disposed = false;
  let last: Game | undefined;
  let options: View = {};
  let attractStart = 0;
  let lastDeparture = -Infinity;

  function fit() {
    // Fit by height in landscape, width in portrait. Never resize physics.
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2,window.devicePixelRatio || 1, 1660/h, 1660/w);
    const pixelsX=Math.max(1,Math.round(w*ratio)), pixelsY=Math.max(1,Math.round(h*ratio));
    if (pixelsX===canvas.width && pixelsY===canvas.height && scale>0) return;
    canvas.width = pixelsX; canvas.height = pixelsY;
    scale = Math.min(pixelsX/width,pixelsY/height);
    const layer = base.getContext('2d',{alpha:false})!;
    base.width = Math.ceil(width*scale); base.height = Math.ceil(height*scale);
    layer.fillStyle=navy; layer.fillRect(0,0,base.width,base.height);
    layer.scale(scale,scale);
    layTable(layer,cabinet,wires);
    c.setTransform(1,0,0,1,Math.floor((pixelsX-base.width)/2),Math.floor((pixelsY-base.height)/2));
    c.fillStyle=navy; c.fillRect(-pixelsX,-pixelsY,pixelsX*2,pixelsY*2);
    // Never accumulate light beyond the cached wood on a letterboxed screen.
    // Resizing the canvas above clears both this clip and the transform.
    c.beginPath(); c.rect(0,0,base.width,base.height); c.clip();
    c.lineCap = 'round'; c.lineJoin = 'round';
  }
  function draw(g: Game, opts: View={}) {
    if (disposed) return;
    // Each visit starts with Trestle, no matter how long DH1 has been open.
    if (last!==g) lastDeparture=-Infinity;
    if (opts.attract && (last!==g || !options.attract)) attractStart=opts.time ?? 0;
    last=g; options=opts;
    if (!scale) return;
    const quiet = !!(opts.subdued || opts.reduced);
    const demoTime = quiet ? 0 : Math.max(0,(opts.time ?? 0)-attractStart)*.001;
    const t = opts.attract ? demoTime : g.tick/HZ;
    const wave = opts.reduced || opts.subdued ? .85 : .7 + .3*Math.sin(t * 4);
    const chase = t % 6;
    const attract = !!opts.attract;
    const digits = attract ? quiet ? 3 : chase<2 ? 0 : chase<4 ? 1 : 3
      : g.starting ? 3 : g.multiball ? g.jackpots : g.digits;
    const lit = digits===3 && !g.tilted;
    const show = lightProgram(g,t,quiet,opts.charge ?? 0);
    const choose = g.forkBall>=0 && g.tick<g.forkUntil;
    // Exact pixels avoid accumulating a fractional last scanline on WebKit.
    c.drawImage(base,0,0);
    c.save();
    c.scale(scale,scale);
    borderLights(c,g,lamp,show);
    wavefront(c,g,show);
    if (!quiet && !g.tilted && age(g,'super')<1) finale(c,lamp,age(g,'super'));
    locomotive(c,plate,lamp,show);
    runway(c,g,lamp,show,opts.charge ?? 0);
    const whistle = Math.min(age(g,'multiball'),age(g,'super'));
    const departedAt=t-whistle;
    if (whistle<1 && departedAt-lastDeparture>=crossingSeconds) lastDeparture=departedAt;
    // In attract mode the last two seconds of the lamp chase show Midnight.
    const trainAge=attract ? (chase-4)*crossingSeconds/2 : t-lastDeparture;
    departure(c,engine,trainAge,t,lit || g.multiball,!!quiet);
    const route1 = !g.tilted && (attract ? quiet || chase<2 : !(digits&1));
    const route3 = !g.tilted && (attract ? quiet || (chase>=2 && chase<4) : !(digits&2));
    const second = limit(1-age(g,'multiball'));
    const run = !g.tilted && (g.starting || !!second);
    for (const x of [111,389]) {
      const done = !!(digits & (x === 111 ? 1 : 2));
      const color=g.tilted ? red : done ? green : amber;
      const y=g.tilted ? 592 : done ? 642 : 617;
      circle(c,x,y,7.5,color);
      halo(c,x,y,23,color,quiet ? .28 : wave);
      // Three recessed signals carry each jackpot home, from the
      // corresponding mast along the wing badge to the station.
      if (g.multiball && !quiet) {
        const elapsed = age(g,'jackpot',x===111 ? 'ramp' : 'orbit');
        for (let i=0;i<3;i++) {
          const energy = limit(1-Math.abs(elapsed*6-i-1));
          if (!energy) continue;
          const u=(i+1)/4;
          const p=x+(250-x)*u, q=605+18*u;
          halo(c,p,q,22,amber,.7*energy);
          circle(c,p,q,4*energy,amber);
        }
      }
    }
    for (const w of wires) {
      const select = w.id===g.forkSide;
      const next = w===ramp ? route1 : w===orbit ? route3 : false;
      const rail = w===left || w===right;
      const passing = rail && select && g.forkBall>=0;
      // Track the ball in millimetres, including a weak shot rolling back.
      // The idle lamp chase only runs while the track is unoccupied.
      const riding = g.balls[0].where===w.id ? g.balls[0] : g.balls[1].where===w.id ? g.balls[1] : undefined;
      if (g.tilted || (!riding && !run && !next && !passing && !(rail&&choose))) continue;
      const power = passing || riding ? 1 : choose && rail ? .48 : run ? .8 : wave;
      const progress = attract ? (chase%2)/2 : second ? 1-second : (t*.69)%1;
      const cool = w===orbit || (rail && !select);
      wireLights(c,w,power,show.midnight ? cool?ice:pink : cool?green:gold,
        quiet ? -1 : riding ? riding.distance : w.length*progress,lamp);
    }
    for (let i=0;i<g.table.lanes.length;i++) {
      const p=g.table.lanes[i];
      const on = !g.tilted && (attract ? quiet || Math.floor(chase)%3===i : g.skill===i && g.skillOpen);
      c.save(); c.translate(p.x,p.y-7);
      circle(c,0,0,16,on ? '#ffc456' : '#0c1d30',on ? cream : '#6e7975',2);
      if (on) halo(c,0,0,33,amber,wave*.74);
      c.fillStyle=on?navy:'#8f8871'; c.fill(star());
      c.restore();
    }
    if (!quiet) {
      const made = age(g,'skill');
      if (made<.46) {
        const lane=g.table.lanes[g.skill];
        halo(c,lane.x,lane.y-7,51,amber,1-made/.46);
      }
    }
    for (const p of g.table.posts) if (p.kind==='pop') {
      const since = age(g,'pop',p.id);
      if (!g.tilted) popRing(c,p.x,p.y,p.r,since,lamp,show);
      const impact = limit(1-since*5);
      if (impact && !quiet) {
        halo(c,p.x,p.y,p.r*1.8,amber,.85*impact);
        // Spring-loaded skirt drops then settles back inside the fixed cap.
        const stroke=Math.sin(impact*Math.PI)*impact;
        c.globalAlpha=impact;
        circle(c,p.x,p.y+stroke*3,p.r*(.82-stroke*.24),'#ffdd9344',cream,3.4);
        c.globalAlpha=1;
      }
    }
    for (const l of g.table.rails) {
      if (l.kind==='sling' && !quiet) {
        const impact = limit(1-age(g,'sling',l.id)*6);
        if (impact) {
          const sign=l.a.x<250 ? 1 : -1;
          halo(c,l.a.x+sign*7,l.a.y+68,43,amber,impact*.78);
          c.globalAlpha = impact;
          line(c,l.a.x,l.a.y,l.b.x,l.b.y,cream,l.r*1.3);
          c.globalAlpha = 1;
        }
      } else if (l.kind==='target') {
        const on = !!(g.targets & (l.id==='D'?1:2)) || (!quiet && age(g,'target',l.id)<.16);
        const x=(l.a.x+l.b.x)/2,y=(l.a.y+l.b.y)/2-28;
        panel(c,x-12,y-13,24,26,4,on?amber:navy,'#be8656',2);
        print(c,l.id,x,y+1,20,on?navy:cream);
      }
    }
    c.save(); c.translate(spinner.x,spinner.y); c.rotate(.32);
    const face=opts.reduced ? 1 : Math.cos(g.spinner);
    line(c,-24,0,24,0,navy,5);
    line(c,-24,-1,24,-1,'#afc2b4',2);
    c.scale(1,Math.max(.12,Math.abs(face)));
    panel(c,-20,-10,40,20,2,face<0 ? '#943529' : '#c73a28','#ffe4a4',2);
    for (let x=-14;x<=10;x+=8) line(c,x,-6,x+5,6,'#f7e5bd',3);
    c.restore();
    legend(c,tracks.ramp.points[0],1,!!route1,wave,!!opts.contrast,g.multiball && !!route1);
    legend(c,tracks.orbit.points[0],3,!!route3,wave,!!opts.contrast,g.multiball && !!route3);
    station(c,g,digits,lit,t,opts);
    awardSign(c,g,!!quiet);
    switchPoints(c,g,choose,opts);
    gateAndShooter(c,g,opts.charge || 0);
    impacts(c,g,lamp,show);
    for (let i=0;i<g.bats.length;i++) {
      kickArc(c,g,i,lamp,show);
      bat(c,g.bats[i],import.meta.env.DEV && !!opts.debug,quiet);
    }
    if (g.multiplier>1) {
      panel(c,224,720,52,27,10,navy,amber,2);
      print(c,g.multiplier+'×',250,735,21,cream,46);
    }
    drainSignal(c,g);
    // The cabinet has two balls. Draw the higher one last without sorting
    // the physics inventory. Only full-clearance wireforms cross a low ball.
    if (!opts.contrast) for (const ball of g.balls) wakes[ball.id].draw(c,g,ball,lamp,show);
    const reverse = g.balls[0].z > g.balls[1].z;
    for (let i=0;i<2;i++) {
      const ball = g.balls[reverse ? 1-i : i];
      if (ball.where==='pending' || ball.where==='trough') continue;
      const r=g.table.physics.radius;
      chrome(c,ball,sprite,r,!!opts.contrast);
      if (!ball.z && ball.y<727 && !opts.contrast && (ball.x<128 || ball.x>370 || ball.y<290)) {
        c.save(); c.beginPath(); c.arc(ball.x,ball.y,r+1,0,TAU); c.clip();
        for (const wire of wires) trace(c,wire.bridge,'#0a244c62',2.7);
        c.restore();
      }
    }
    if (import.meta.env.DEV && opts.debug) overlays(c,g);
    c.restore();
  }
  function resize() {
    if (disposed) return;
    fit();
    if (last) draw(last,options);
  }
  const observer = typeof ResizeObserver!=='undefined' ? new ResizeObserver(resize) : undefined;
  observer?.observe(canvas);
  fit();
  return {
    draw, sample,
    dispose() {
      disposed=true;
      observer?.disconnect();
      base.width=base.height=sprite.width=sprite.height=engine.width=engine.height=plate.width=plate.height=0;
      last=undefined;
    },
  };
}
