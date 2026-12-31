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

// Each lamp colour is painted once per screening. A single sprite can
// serve a point source, a streak and its long reflection on the asphalt.
const glows=new WeakMap<Brush,Map<string,HTMLCanvasElement>>();
export function halo(c:Brush,x:number,y:number,rx:number,ry:number,color:string) {
  if(rx<=0 || ry<=0)return;
  let palette=glows.get(c);
  if(!palette){palette=new Map();glows.set(c,palette);}
  let sprite=palette.get(color);
  if(!sprite){
    sprite=document.createElement('canvas');
    sprite.width=sprite.height=96;
    const brush=sprite.getContext('2d')!;
    const g=brush.createRadialGradient(48,48,0,48,48,48);
    g.addColorStop(0,color+'ce');
    g.addColorStop(.24,color+'67');
    g.addColorStop(1,color+'00');
    brush.fillStyle=g;
    brush.fillRect(0,0,96,96);
    palette.set(color,sprite);
  }
  c.drawImage(sprite,x-rx,y-ry,rx*2,ry*2);
}

// Fixed scatter for grain, spray and foliage. Seeking to a shot or resizing
// renders the same frame regardless of refresh rate.
export function scatter(i:number) {
  const n=sin(i*312.81+34.719)*45231.789;
  return n-Math.floor(n);
}

// Small highlights on polished brass, glass and chrome. The long axis is
// the same horizontal lens streak on the road and at the club.
export function glint(c:Brush,x:number,y:number,r:number,ink='#ffe199'){
  if(r<.5)return;
  halo(c,x,y,r*1.55,r*1.18,ink);
  halo(c,x,y,r*3.2,r*.085,ink);
  path(c,[[x-r,y],[x-r*.095,y-r*.078],[x,y-r*1.14],[x+r*.095,y-r*.078],
    [x+r,y],[x+r*.095,y+r*.078],[x,y+r*1.14],[x-r*.095,y+r*.078]],'#fffee7');
}
