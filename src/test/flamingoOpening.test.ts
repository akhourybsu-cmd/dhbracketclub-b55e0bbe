import { afterEach, expect, it, vi } from 'vitest';
import { hasDrive, markSeen, mutedByDefault, primeDrive, rememberMute, shouldScreen, Soundtrack, takeDrive } from '@/games/flamingo/intro/drive';

afterEach(()=>{
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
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
