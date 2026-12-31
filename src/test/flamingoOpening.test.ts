import { afterEach, expect, it, vi } from 'vitest';
import { hasDrive, markSeen, mutedByDefault, primeDrive, rememberMute, shouldScreen, Soundtrack, takeDrive } from '@/games/flamingo/intro/drive';
import { slide } from '@/games/flamingo/intro/arrival';
import * as road from '@/games/flamingo/intro/boulevard';
import { guestPose } from '@/games/flamingo/intro/crowd';
import { film } from '@/games/flamingo/intro/film';
import { pressPose, tallPress, widePress } from '@/games/flamingo/intro/press';
import { framing, portraitShot } from '@/games/flamingo/intro/premiere';

afterEach(()=>{
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('reduces the canvas only after sustained slow playback and resets on replay',()=>{
  vi.stubGlobal('devicePixelRatio',1);
  vi.stubGlobal('Image',class { decode(){return Promise.resolve();} });
  vi.spyOn(road,'boulevard').mockReturnValue(()=>{});
  const canvas=document.createElement('canvas');
  vi.spyOn(canvas,'getContext').mockReturnValue({} as CanvasRenderingContext2D);
  vi.spyOn(canvas,'getBoundingClientRect').mockReturnValue({width:1280,height:720} as DOMRect);
  const cover=document.createElement('div');
  const first=film(canvas,cover)!;
  let t=.5;
  first.resize(t);
  for(let i=0;i<24;i++)first.play(t+=1/60);
  for(let i=0;i<11;i++)first.play(t+=1/30);
  first.play(t+=.14);
  expect(canvas.width).toBe(1280);
  for(let i=0;i<12;i++)first.play(t+=1/18);
  expect([canvas.width,canvas.height]).toEqual([960,540]);
  first.resize(t);
  expect(canvas.width).toBe(960);
  film(canvas,cover)!.resize(0);
  expect(canvas.width).toBe(1280);
});

it.each([[360,800],[393,852],[320,568],[768,1024],[800,800],[667,320],[1280,720],[1680,720]])(
  'frames the marquee, press and opening doors at %i × %i', (w,h)=>{
    const portrait=portraitShot(w,h);
    const signHalfWidth=portrait?259:256;
    for(const t of [4.45,5.3,6.2,7.14]){
      const {v,left,top,sx,sy,curb,zoom}=framing(w,h,t);
      const center=left+v.center*sx;
      expect(left).toBeLessThanOrEqual(.5);
      expect(left+v.width*sx).toBeGreaterThanOrEqual(w-.5);
      expect(top).toBeLessThanOrEqual(.5);
      expect(center-signHalfWidth*sx).toBeGreaterThan(0);
      expect(center+signHalfWidth*sx).toBeLessThan(w);
      expect(top+(v.bulbs-89)*sy).toBeGreaterThan(0);
      const carX=v.center+slide(t).offset*w*zoom/sx;
      const cameras=v.press.map(seat=>left+sx*pressPose(seat,t,v.width,carX).strobe[0])
        .filter(x=>x>0 && x<w);
      expect(cameras.some(x=>x<center)).toBe(true);
      expect(cameras.some(x=>x>center)).toBe(true);
      expect(curb).toBeLessThan(h*.71);
    }
    // At the cut to the interior even the foreshortened door edges have
    // cleared the frame. Replaying or resizing must use the same camera.
    const {v,left,top,sx,sy}=framing(w,h,9.38);
    expect(left+(v.center-.76*v.door)*sx).toBeLessThan(0);
    expect(left+(v.center+.76*v.door)*sx).toBeGreaterThan(w);
    expect(top+v.top*sy).toBeLessThan(0);
    expect(top+v.sill*sy).toBeGreaterThan(h);
  }
);

it('raises and lowers each camera, with a single strobe at a time on both layouts',()=>{
  for(const press of [tallPress,widePress]){
    const width=press===tallPress?941:1774;
    const times=press.flatMap(seat=>seat.shots).sort((a,b)=>a-b);
    expect(times).toHaveLength(7);
    times.slice(1).forEach((t,i)=>expect(t-times[i]).toBeGreaterThan(.39));
    for(const seat of press){
      const sample=(t:number)=>pressPose(seat,t,width,width*(.5+slide(t).offset));
      const poses=Array.from({length:70},(_,i)=>sample(4.45+i*.05));
      expect(Math.min(...poses.map(p=>p.lift))).toBeLessThan(.1);
      for(const t of seat.shots){
        const raised=sample(t+.04);
        expect(raised.lift).toBe(1);
        expect(raised.flash).toBeGreaterThan(.98);
        expect(raised.strobe[1]).toBeLessThan(seat.belt-.7*seat.size);
        expect(raised.leftHand[1]).toBeLessThan(320);
        expect(raised.rightHand[1]).toBeLessThan(320);
        expect(sample(t+.32).flash).toBe(0);
        expect(sample(t+.04)).toEqual(raised);
      }
    }
  }
});

it.each([[800,800],[820,1024],[1180,1000]])(
  'keeps the first six shutter cues in frame on a cropped %i × %i screen',(w,h)=>{
    const calls=framing(w,h,5).v.press.flatMap(s=>s.shots).sort((a,b)=>a-b);
    expect(calls).toHaveLength(7);
    for(const shot of calls.slice(0,6)){
      const t=shot+.04;
      const {v,left,sx,zoom}=framing(w,h,t);
      const carX=v.center+slide(t).offset*w*zoom/sx;
      const camera=v.press.find(s=>s.shots.includes(shot))!;
      const x=left+sx*pressPose(camera,t,v.width,carX).strobe[0];
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(w);
    }
  }
);

it('pans toward the coupe and lets the near guests react first',()=>{
  const seat=widePress[0];
  const aimingLeft=pressPose(seat,5.74,1774,-300);
  const aimingRight=pressPose(seat,5.74,1774,1600);
  expect(aimingLeft.strobe[0]).toBeLessThan(aimingRight.strobe[0]-40);
  expect(aimingLeft.tilt).toBeLessThan(aimingRight.tilt);
  const near=(t:number)=>guestPose(t,4.67,6.13);
  const far=(t:number)=>guestPose(t,5.31,6.45);
  expect([4.45,4.9,5.8,6.2].map(t=>near(t).pose)).toEqual([0,1,2,3]);
  expect([4.45,4.9,5.8,6.2,6.7].map(t=>far(t).pose)).toEqual([0,0,1,2,3]);
});

it('screens once per club and member, with motion and data saving bypasses',()=>{
  vi.stubGlobal('matchMedia',()=>({matches:false}));
  expect(shouldScreen('club:one')).toBe(true);
  markSeen('club:one');
  expect(shouldScreen('club:one')).toBe(false);
  expect(shouldScreen('club:two')).toBe(true);
  expect(shouldScreen('away:one')).toBe(true);
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  expect(shouldScreen('away:one')).toBe(false);
  vi.stubGlobal('matchMedia',()=>({matches:false}));
  vi.stubGlobal('navigator',{connection:{saveData:true}});
  expect(shouldScreen('away:one')).toBe(false);
});

it('hands off a silent launch once without warming sound, and expires a cancelled insertion',()=>{
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia',()=>({matches:false}));
  const fetch=vi.fn();
  vi.stubGlobal('fetch',fetch);
  rememberMute(true);
  primeDrive('club:one',false);
  expect(takeDrive('other:one')).toBeUndefined();
  expect(takeDrive('club:one')).toMatchObject({muted:true,sound:null});
  expect(hasDrive('club:one')).toBe(false);
  rememberMute(false);
  localStorage.setItem('dh-games:mute','1');
  expect(mutedByDefault()).toBe(true);
  primeDrive('club:two',true);
  expect(hasDrive('club:two')).toBe(true);
  vi.advanceTimersByTime(15000);
  expect(hasDrive('club:two')).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

it('never starts a stale cue after skip or mute and joins a late download at film time',async()=>{
  vi.useFakeTimers();
  const start=vi.fn(),stop=vi.fn(),close=vi.fn(async()=>undefined);
  vi.stubGlobal('AudioContext',class {
    state='running';
    currentTime=0;
    close=close;
    decodeAudioData=async()=>({duration:38});
    createBufferSource=()=>({start,stop,connect:()=>({connect:vi.fn()})});
    createGain=()=>({gain:{setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),setTargetAtTime:vi.fn()}});
  });
  vi.stubGlobal('fetch',async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}));
  const done=vi.fn();
  const player=new Soundtrack();
  player.play(()=>0,done);
  player.stop();
  let now=1;
  player.play(()=>now,done);
  now=5.4;
  await player.track;
  expect(start).toHaveBeenCalledWith(0,5.4);
  player.play(()=>8,done);
  player.dispose();
  await vi.runAllTimersAsync();
  expect(start).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(close).toHaveBeenCalledTimes(1);
  expect(done).not.toHaveBeenCalled();
});
