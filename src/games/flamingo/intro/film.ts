import reporters from '../art/reporters.webp';
import cameras from '../art/cameras.webp';
import party from '../art/party.webp';
import reactions from '../art/reactions.webp';
import coast from '../art/velvetaine.webp';
import bar from '../art/horn.webp';
import portrait from '../art/horn-portrait.webp';
import dining from '../art/supper-club.webp';
import { portraitShot } from './premiere';
import { arrival } from './arrival';
import { boulevard } from './boulevard';
import { ease, halo, ramp } from './paint';

export const titleHit=10;
export const end=12.4;

function plate(url:string) {
  const image=new Image();
  image.src=url;
  return image;
}

// Fetch one entrance composition per orientation. A rotation can keep using
// the current painting until the replacement has decoded.
// A stalled image request must never strand someone outside the game.
export function film(canvas:HTMLCanvasElement,cover:HTMLDivElement) {
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)return null;
  const sky=plate(coast);
  const entrance=(w:number,h:number)=>portraitShot(w,h)?portrait:bar;
  const room=plate(dining);
  const crowd={reporters:plate(reporters),cameras:plate(cameras),party:plate(party),reactions:plate(reactions)};
  let source=entrance(canvas.clientWidth,canvas.clientHeight);
  let horn=plate(source);
  let lastTime=0;
  let pixelLimit=Infinity;
  let samples=0, elapsed=0;
  const drive=boulevard();
  const loaded=Promise.allSettled([sky,horn,room,...Object.values(crowd)].map(image=>image.decode()));
  const show=(t:number)=>{
    lastTime=t;
    const {width:w,height:h}=canvas;
    if(t<4.45)drive(ctx,sky,t);
    else if(t<titleHit)arrival(ctx,horn,room,crowd,t);
    if(t>4.13 && t<4.76){
      const k=ramp(t,4.13,4.76);
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=Math.sin(Math.PI*k)**3;
      halo(ctx,w*(1.7-2.4*k),h*.55,w*1.6,h*.45,'#ff683e');
      halo(ctx,w*(1.75-2.5*k),h*.55,w*2,h*.016,'#ffeea6');
      ctx.restore();
    }
    canvas.style.opacity=String(1-ease(t,9.47,10.12));
    if(t<9.6)return;
    const sign=cover.querySelector('h1');
    if(!sign)return;
    // Move the actual menu sign into place. Re-measure only during the
    // reveal so a rotation or a late-arriving recap cannot displace it.
    const rect=sign.getBoundingClientRect();
    if(!rect.width)return;
    const hold=1-ease(t,11.48,end);
    const x=(innerWidth/2-rect.left-rect.width/2)*hold;
    const y=(innerHeight*.46-rect.top-rect.height/2)*hold;
    const scale=1+hold*(Math.min(innerWidth*.9,innerHeight*1.41,835)/rect.width-1);
    sign.style.setProperty('--reframe','translate('+x+'px,'+y+'px) scale('+scale+')');
    sign.style.setProperty('--letters',ramp(t,9.94,11.08)*100+'%');
    sign.style.setProperty('--voltage',String(ease(t,10.89,11.17)));
    cover.style.setProperty('--light',String(ease(t,11.86,end)));
  };
  const resize=(t:number)=>{
    const box=canvas.getBoundingClientRect();
    samples=elapsed=0;
    const scale=Math.min(window.devicePixelRatio||1,2,1720/Math.max(1,box.width,box.height),
      Math.sqrt(pixelLimit/Math.max(1,box.width*box.height)));
    canvas.width=Math.max(1,Math.round(box.width*scale));
    canvas.height=Math.max(1,Math.round(box.height*scale));
    const next=entrance(canvas.width,canvas.height);
    if(source!==next){
      source=next;
      const replacement=plate(next);
      void replacement.decode().then(()=>{
        if(source!==next)return;
        horn=replacement;
        // Rotation during pause has no animation frame to do the repaint.
        if(canvas.isConnected && lastTime>=4.45 && lastTime<titleHit)show(lastTime);
      }).catch(()=>undefined);
    }
    show(t);
  };
  // Sample only continuous playback. Ignore startup, a single long stall
  // or a pause. On a slow renderer trade extra canvas pixels for motion
  // once per screening. The CSS layout, film clock and title stay intact.
  const play=(t:number)=>{
    const gap=t-lastTime;
    if(!Number.isFinite(pixelLimit) && canvas.width*canvas.height>640000 && t>.35 && t<7.1){
      if(gap<=0 || gap>.25)samples=elapsed=0;
      else {
        elapsed+=Math.min(gap,.08);
        if(++samples===12){
          if(elapsed>12/26){
            pixelLimit=960*540;
            resize(t);
            return;
          }
          samples=elapsed=0;
        }
      }
    }
    show(t);
  };
  return {loaded,resize,show,play};
}
