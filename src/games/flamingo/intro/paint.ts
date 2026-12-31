export type Brush = CanvasRenderingContext2D;
export type Point = [number, number];
export type Ink = string | CanvasGradient;
export const {sin, cos, PI} = Math;
export const clamp = (x:number) => Math.min(1,Math.max(0,x));
export const ramp = (t:number, start:number, end:number) => clamp((t-start)/(end-start));
export function ease(t:number, start:number, end:number) {
  const x=ramp(t,start,end);
  return x*x*(3-2*x);
}
export function gradient(c:Brush, a:Point, b:Point, ...palette:string[]) {
  const g=c.createLinearGradient(...a,...b);
  palette.forEach((color,i)=>g.addColorStop(i/(palette.length-1),color));
  return g;
}

export function path(c:Brush, p:Point[], fill:Ink|null, stroke?:Ink, width=1) {
  c.beginPath();
  c.moveTo(...p[0]);
  for(let i=1;i<p.length;i++) c.lineTo(...p[i]);
  if(fill) { c.closePath(); c.fillStyle=fill; c.fill(); }
  if(stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(); }
}

export function halo(c:Brush,x:number,y:number,rx:number,ry:number,color:string) {
  c.save();
  c.translate(x,y);
  c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color+'ce');
  g.addColorStop(.24,color+'67');
  g.addColorStop(1,color+'00');
  c.fillStyle=g;
  c.fillRect(-1,-1,2,2);
  c.restore();
}

// Fixed scatter for grain, spray and foliage. Seeking to a shot or resizing
// renders the same frame regardless of refresh rate.
export function scatter(i:number) {
  const n=sin(i*312.81+34.719)*45231.789;
  return n-Math.floor(n);
}
