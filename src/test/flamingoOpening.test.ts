import { afterEach, expect, it, vi } from 'vitest';
import { hasDrive, markSeen, mutedByDefault, primeDrive, rememberMute, shouldScreen, Soundtrack, takeDrive } from '@/games/flamingo/intro/drive';
import { framing, portraitShot } from '@/games/flamingo/intro/premiere';

afterEach(()=>{
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([[360,800],[393,852],[320,568],[768,1024],[800,800],[667,320],[1280,720],[1680,720]])(
  'frames the marquee, press and opening doors at %i × %i', (w,h)=>{
    const portrait=portraitShot(w,h);
    const signHalfWidth=portrait?259:256;
    for(const t of [4.45,5.3,6.2,7.14]){
      const {v,left,top,sx,sy,curb}=framing(w,h,t);
      const center=left+v.center*sx;
      expect(left).toBeLessThanOrEqual(.5);
      expect(left+v.width*sx).toBeGreaterThanOrEqual(w-.5);
      expect(top).toBeLessThanOrEqual(.5);
      expect(center-signHalfWidth*sx).toBeGreaterThan(0);
      expect(center+signHalfWidth*sx).toBeLessThan(w);
      expect(top+(v.bulbs-89)*sy).toBeGreaterThan(0);
      const cameras=v.press.map(([x])=>left+sx*x).filter(x=>x>0 && x<w);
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
