// The lamps read the same switches as the scorekeeper. No extra timers or
// effects in the simulation, so pauses and slow playback hold the whole show.
import { HZ, type Ball, type Game, type GameEvent } from './types';
import { circle, cream, green, line, navy, TAU, type Brush } from './enamel';
import { cherry, gold, ice, pink, violet, type Lamp, type Lighting } from './locomotive';

const unit = (v: number) => Math.max(0,Math.min(1,v));
const pulse = (u: number) => u<0 || u>=1 ? 0 : (1-u)*(1-u)*Math.min(1,u*13);

export function lightProgram(g: Game, time: number, quiet: boolean, charge: number): Lighting {
  const demo = g.phase==='attract';
  const midnight = !g.tilted && (g.starting || g.multiball || (demo && !quiet && time%6>=4));
  const tint = g.tilted ? cherry : midnight ? pink : g.digits===3 ? green : gold;
  let surge=0, flash=0;
  if (!quiet && !g.tilted) {
    for (let i=g.events.length-1; i>=0; i--) {
      const e=g.events[i], elapsed=(g.tick-e.tick)/HZ;
      switch (e.type) {
        case 'multiball': case 'super': case 'jackpot': case 'lit': case 'combo':
          surge=Math.max(surge,unit(1-elapsed));
          flash=Math.max(flash,pulse(elapsed/.9));
          break;
        case 'skill': case 'orbit': case 'ramp': case 'station': case 'plunge': case 'save':
          surge=Math.max(surge,.78*unit(1-elapsed/.69));
          break;
        case 'target': case 'pop': case 'sling':
          surge=Math.max(surge,.36*pulse(elapsed/.44));
      }
    }
  }
  const idle = demo ? .68 : midnight ? .89 : g.digits===3 ? .6 : .22;
  const power = g.tilted ? 0 : quiet ? .2 : Math.min(1,idle + charge*.65 + surge*.7);
  return { time, quiet, midnight, power, surge, flash, tint };
}

// One history per ball, recorded at physics ticks rather than browser frames.
// A missed frame can then show a true rebound instead of cutting a corner
// through a rail. A new serve, station capture or discontinuity erases it.
const length=16;
export class BallTrace {
  private x=new Float32Array(length);
  private y=new Float32Array(length);
  private scene?: Game;
  private tick=-1;
  count=0;

  sample(g: Game, ball: Ball) {
    if (ball.where!=='field' && ball.where!=='ramp' && ball.where!=='left' &&
        ball.where!=='right' && ball.where!=='orbit') { this.count=0; return; }
    const prev=this.tick & (length-1);
    if (this.scene!==g || g.tick!==this.tick+1 || Math.abs(this.x[prev]-ball.x)>22 ||
        Math.abs(this.y[prev]-ball.y)>22) this.count=0;
    this.scene=g; this.tick=g.tick;
    const p=g.tick & (length-1);
    this.x[p]=ball.x; this.y[p]=ball.y;
    this.count=Math.min(length,this.count+1);
  }

  draw(c: Brush, g: Game, b: Ball, lamp: Lamp, show: Lighting) {
    if (this.count<3 || g!==this.scene || this.tick!==g.tick || show.quiet || g.tilted) return;
    const start=(g.tick-this.count+1)&(length-1);
    const distance=Math.hypot(b.x-this.x[start],b.y-this.y[start]);
    const speed=unit((distance-17)/36);
    if (!speed) return;
    const color=show.midnight ? b.id ? pink : ice : b.where==='ramp' || !b.launched ? gold : ice;
    // Taper the wake in four bands. Stop at the silver, never ahead of it.
    const end=this.count-1;
    for (let i=0;i<end;i+=4) {
      const k=(i+g.tick-end)&(length-1);
      const u=Math.min(1,(i+4)/end);
      c.beginPath();
      c.moveTo(this.x[k],this.y[k]);
      for(let j=1;j<=4 && i+j<=end;j++){
        const nn=(k+j)&(length-1);
        c.lineTo(this.x[nn],this.y[nn]);
      }
      c.globalAlpha=speed*u*.45;
      c.strokeStyle=color; c.lineWidth=3+u*13; c.stroke();
      c.globalAlpha=speed*u*.8;
      c.strokeStyle='#d3fbff'; c.lineWidth=1.2+u*3; c.stroke();
    }
    c.globalAlpha=1;
    lamp(c,b.x,b.y,31,color,speed*.61);
  }
}

function chase(t: number) {
  const v=t-Math.floor(t);
  return Math.max(0,1-Math.min(v,1-v)*6);
}

// Bulbs on the cabinet rails and apron. Normal play sends a narrow chase up
// the rails from each flipper, Midnight reverses the chase like a level crossing.
export function borderLights(c: Brush, g: Game, lamp: Lamp, show: Lighting) {
  const {power,time,quiet,midnight,surge,tint}=show;
  for (let side=0;side<2;side++) {
    const x=side?490:10;
    const rgb=g.tilted?cherry:midnight?side?ice:pink:side?green:gold;
    const clock = time*(midnight?-.85:.56);
    const bright = quiet ? .22 : .28+power*.42;
    c.globalAlpha=bright;
    line(c,x,199,x,866,rgb,2.6);
    c.globalAlpha=1;
    // Only the moving highlights need their own sprite. Batch the rest.
    c.beginPath();
    for (let i=0;i<28;i++) {
      const y=868-i*24.5;
      c.moveTo(x,y-3); c.lineTo(x,y+3);
    }
    c.strokeStyle=rgb; c.lineWidth=3.2; c.stroke();
    for (let i=0;i<28;i++) {
      const y=868-i*24.5;
      const ride = quiet || g.tilted ? .16 : Math.max(surge,chase(i/17-clock+side*.08));
      if (ride<.05) continue;
      const active = .2+.7*ride;
      lamp(c,x,y,12+ride*12,rgb,active*bright*1.6);
      if (ride>.69) line(c,x,y-3,x,y+3,cream,5);
    }
    // Behind the slingshot rubbers, phosphor spill lights the inlane.
    const s=side?-1:1;
    lamp(c,x+s*95,759,93,midnight?tint:cherry,.14+power*.27);
    for (let i=0;i<10;i++) {
      const amount = quiet || g.tilted ? .4 : Math.max(surge,chase(i/11+clock));
      const ax=x+s*(8+14*i), ay=904+i*9.2;
      lamp(c,ax,ay,17,rgb,amount*.9);
      circle(c,ax,ay,3.2,amount>.7?cream:rgb,navy,.8);
    }
    if (midnight) {
      lamp(c,x+s*69,295,285,side?ice:violet,.32+surge*.2);
      lamp(c,x+s*47,720,215,side?violet:pink,.32+surge*.13);
    }
  }
}

// Nine arrow inserts are wired to the actual spring and then the shooter ball.
// Short plunges visibly fall back rather than playing a successful launch.
export function runway(c: Brush, g: Game, lamp: Lamp, show: Lighting, charge: number) {
  const launched=g.balls.find(b=>b.where==='field' && !b.launched && b.x>=496);
  if (!launched && g.phase!=='ready' && g.phase!=='attract') return;
  for(let i=0;i<9;i++) {
    const y=783-69*i, x=516;
    const near=launched ? unit(1-Math.abs(y-launched.y)/162) : 0;
    const fill=charge*9-i;
    const guide=show.quiet || launched || charge ? 0 : .69*chase(i/11-show.time*.69);
    const level = Math.max(near, guide, unit(fill));
    if (!level) continue;
    const color=i<4?green:i<7?gold:cherry;
    lamp(c,x,y-5,34,color,level*.88);
    c.globalAlpha=level;
    line(c,x-10,y-1,x,y-11,color,6);
    line(c,x,y-11,x+10,y-1,color,6);
    line(c,x-6,y-5,x,y-9,cream,1.6);
    line(c,x,y-9,x+6,y-5,cream,1.6);
    c.globalAlpha=1;
  }
}

function sparks(c: Brush, e: GameEvent, elapsed: number, count: number, color: string) {
  const u=elapsed/.32;
  if (u>=1) return;
  c.globalAlpha=Math.min(1,1.35-1.35*u);
  for (let i=0;i<count;i++) {
    const angle=i*TAU/count+e.seq*1.72;
    const x=Math.cos(angle), y=Math.sin(angle);
    const distance=(i%3+3)*(3+14*u*(1-u*.45));
    const tail=distance-11*(1-u);
    const start=e.y+u*u*25;
    line(c,e.x+x*tail,start+y*tail,e.x+x*distance,start+y*distance,i%2?color:cream,2.7-u);
  }
  c.globalAlpha=1;
}

// Use the recorded event origin rather than the current position of a ball
// which may already have reached a different switch by the next paint.
export function impacts(c: Brush, g: Game, lamp: Lamp, show: Lighting) {
  if (show.quiet || g.tilted || g.phase!=='play') return;
  let sparksLeft=5, scoreLeft=1;
  for (let i=g.events.length-1; i>=0; i--) {
    const e=g.events[i], age=(g.tick-e.tick)/HZ;
    if (age>=.55) break;
    const hit=e.type==='target' || e.type==='pop' || e.type==='sling';
    const big=e.type==='super' || e.type==='skill' || e.type==='jackpot' || e.type==='station';
    if (!hit && !big && !(e.type==='hit' && e.value>690 && e.y<850)) continue;
    const color = big ? gold : e.type==='pop' ? cherry : show.midnight ? pink : ice;
    if (age<.32 && sparksLeft>0) {
      sparksLeft--;
      sparks(c,e,age,big ? 15 : hit ? 8 : 4,color);
      lamp(c,e.x,e.y,big?91:47,color,pulse(age/.32)*.83);
    }
    if (hit && scoreLeft && age<.47) {
      scoreLeft--;
      const x=e.x<250 ? e.x+37 : e.x-37;
      const y=e.y-21-30*Math.sqrt(age/.47);
      c.globalAlpha=unit((.47-age)*7);
      c.font='900 20px Arial, sans-serif'; c.fillStyle=cream;
      c.textAlign='center'; c.textBaseline='middle';
      c.strokeStyle=navy; c.lineWidth=5;
      c.strokeText('+'+e.value,x,y,74);
      c.fillText('+'+e.value,x,y,74);
      c.globalAlpha=1;
    }
  }
}

export function kickArc(c: Brush, g: Game, side: number, lamp: Lamp, show: Lighting) {
  if (g.tilted || show.quiet) return;
  const b=g.bats[side];
  if (!b.held) return;
  let event: GameEvent | undefined;
  for(let i=g.events.length-1;i>=0;i--) {
    const e=g.events[i];
    if (g.tick-e.tick>HZ*.15) break;
    if (e.id===b.side && (e.type==='flip' || e.type==='release')) {
      if (e.type==='flip') event=e;
      break;
    }
  }
  const color=show.midnight ? side?ice:pink : gold;
  lamp(c,b.x,b.y,42,color,.42);
  if (!event) return;
  const decay=unit(1-(g.tick-event.tick)/(HZ*.15));
  c.save(); c.translate(b.x,b.y);
  if (side) c.scale(-1,1);
  const angle=side?Math.PI-b.angle:b.angle;
  for(let i=0;i<3;i++) {
    c.beginPath();
    c.arc(0,0,b.length-i*10,angle,.5);
    c.strokeStyle=i===0?cream:color;
    c.lineWidth=i===0?3:7;
    c.globalAlpha=decay*(.64-.14*i);
    c.stroke();
  }
  c.restore();
}

// Three pop caps with illuminated skirts. The red center stays fixed while
// the segmented lamp ring spins out and coasts to a stop after a strike.
export function popRing(c: Brush, x: number, y: number, radius: number, age: number,
  lamp: Lamp, show: Lighting) {
  const u = show.quiet ? 1 : unit(age/.37);
  const strike=1-u;
  const spin = show.quiet ? 0 : (show.midnight ? show.time*1.9 : show.time*.58)+x*.012 + (1-strike*strike)*TAU/3;
  const color = show.midnight ? x===250 ? pink : ice : cherry;
  lamp(c,x,y,radius*2.25,color,.28+show.power*.22+strike*.31);
  c.lineWidth=2.9+strike*2;
  for (let i=0;i<6;i++) {
    c.beginPath();
    const a=spin+i*TAU/6;
    c.arc(x,y,radius+2+strike*6,a,a+.66);
    c.strokeStyle=i%2 ? strike>.35?cream:gold : color;
    c.stroke();
  }
  if (strike>0) {
    c.globalAlpha=strike;
    c.beginPath(); c.arc(x,y,radius+31*(1-strike*strike),0,TAU);
    c.strokeStyle=color; c.lineWidth=strike*4; c.stroke();
    c.globalAlpha=1;
  }
}

// An expanding pair of lamp waves ripples out from the Station scoop.
// Only the backboard light changes. No camera shake or full-screen flash.
export function wavefront(c: Brush, g: Game, show: Lighting) {
  if (show.quiet || g.tilted) return;
  for(let i=g.events.length-1;i>=0;i--) {
    const e=g.events[i];
    if (!['super','multiball','jackpot','combo','skill','lit','save'].includes(e.type)) continue;
    const origin=e.type==='save' ? 961 : e.type==='skill' ? 180 : 400;
    const age=(g.tick-e.tick)/HZ;
    const main=e.type==='super' || e.type==='multiball';
    const color=main ? pink : e.type==='save' || e.type==='lit' ? green : gold;
    for (let j=0;j<(main?3:1);j++) {
      const t=(age-j*.14)/.72;
      if (t<0 || t>=1) continue;
      const radius=22+t*(main?615:350);
      c.beginPath(); c.arc(250,origin,radius,0,TAU);
      c.strokeStyle=j===1 ? ice : color;
      c.globalAlpha=.17*(1-t);
      c.lineWidth=19+15*t; c.stroke();
      c.globalAlpha=.62*(1-t);
      c.lineWidth=3.5; c.stroke();
    }
    c.globalAlpha=1;
    return;
  }
}

// A pair of gold spark fountains climbs from the signal boxes for Super.
// Keep this finale on the sides and well clear of both flipper approaches.
export function finale(c: Brush, lamp: Lamp, elapsed: number) {
  for (const s of [-1,1]) {
    const x=250+139*s;
    lamp(c,x,581,82,gold,pulse(elapsed/.85));
    for (let i=0;i<16;i++) {
      const u=(elapsed-(i%5)*.074)/.68;
      if (u<0 || u>=1) continue;
      const vx=s*(i%2?-1:1)*(19+i*6);
      const vy=275+(i*73)%315;
      const a=x+vx*u, b=581-vy*u+320*u*u;
      const size=unit((1-u)*2);
      c.globalAlpha=size;
      line(c,a,b,a-.039*vx,b+.039*(vy-640*u),i%3===0?cream:gold,2.5);
      circle(c,a,b,2,cream);
    }
    c.globalAlpha=1;
  }
}
