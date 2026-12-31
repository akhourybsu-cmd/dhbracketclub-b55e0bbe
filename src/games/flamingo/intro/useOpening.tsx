import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronsRight, Clapperboard, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { audio, hasDrive, markSeen, mutedByDefault, rememberMute, shouldScreen, takeDrive, type Soundtrack } from './drive';
import { end, film, titleHit } from './film';

type Phase='ready'|'playing'|'title';

// One monotonic clock for the road, sound, doors and the sign. No React
// updates on the frame path. Hidden tabs and manual pauses stop the clock.
class Projection {
  sound:Soundtrack|null=null;
  muted:boolean;
  private since:number|null=null;
  private offset=0;
  constructor(private scope:string,private onSound:(enabled:boolean)=>void) {
    this.muted=mutedByDefault();
  }
  prepare(gesture=false) {
    const ticket=takeDrive(this.scope);
    if(ticket){
      this.sound=ticket.sound;
      this.muted=ticket.muted;
    }
    if(!this.muted && (gesture || ticket))this.unlock();
    this.onSound(!this.muted);
  }
  private unlock() {
    this.sound??=audio();
    this.sound?.resume();
  }
  time=()=>this.offset+(this.since===null?0:(performance.now()-this.since)/1000);
  private listen() {
    if(!this.sound) {
      this.muted=true;
      this.onSound(false);
      return;
    }
    this.sound.play(this.time,()=>{
      // A missing track or an interrupted audio context must never reset
      // the film clock. Release just the mix so the speaker can retry.
      this.onSound(false);
      this.muted=true;
      this.sound?.dispose();
      this.sound=null;
    });
  }
  resume() {
    if(this.since!==null || document.hidden)return;
    this.since=performance.now();
    if(!this.muted){
      this.sound?.resume();
      this.listen();
    }
  }
  pause() {
    this.offset=this.time();
    this.since=null;
    this.sound?.stop();
  }
  toggle(onTitle:boolean,wasPlaying:boolean) {
    this.muted=wasPlaying;
    rememberMute(this.muted);
    this.onSound(!this.muted);
    if(this.muted)this.sound?.stop();
    else {
      this.unlock();
      if(onTitle){
        this.offset=titleHit;
        this.since=performance.now();
      }
      if(this.since!==null)this.listen();
    }
  }
  reset() {
    this.pause();
    this.offset=0;
  }
  dispose() {
    this.reset();
    this.sound?.dispose();
    this.sound=null;
  }
}

export function useOpening(home:boolean,scope:string) {
  const cover=useRef<HTMLDivElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const [phase,setPhase]=useState<Phase>(()=>!home || !shouldScreen(scope)?'title':hasDrive(scope)?'playing':'ready');
  const [sound,setSound]=useState(false);
  const [clock]=useState(()=>new Projection(scope,setSound));
  const [paused,setPaused]=useState(false);
  const [ready,setReady]=useState(false);
  const [hidden,setHidden]=useState(document.hidden);
  const running=home && phase!=='title';
  const stopped=paused || hidden;
  const projector=useRef<ReturnType<typeof film>>(null);
  const complete=useCallback((skip:boolean)=>{
    markSeen(scope);
    if(skip){
      clock.dispose();
      setSound(false);
    }
    setPaused(false);
    setReady(false);
    setPhase('title');
  },[clock,scope]);

  useEffect(()=>{
    if(!home) {
      setPhase('title');
      setSound(false);
      setPaused(false);
      setReady(false);
      return;
    }
    const visibility=()=>{
      if(document.hidden)clock.pause();
      setHidden(document.hidden);
    };
    visibility();
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      document.removeEventListener('visibilitychange',visibility);
      clock.dispose();
    };
  },[clock,home]);

  useLayoutEffect(()=>{
    const menu=cover.current;
    const screen=canvas.current;
    if(!running || !screen || !menu)return;
    const shot=projector.current=film(screen,menu);
    if(!shot){complete(true);return;}
    menu.scrollTop=0;
    menu.inert=true;
    let alive=true;
    const refresh=()=>shot.resize(clock.time());
    refresh();
    clock.prepare();
    const observer=new ResizeObserver(refresh);
    observer.observe(screen);
    const timer=window.setTimeout(()=>setReady(true),2200);
    void shot.loaded.then(()=>{
      if(alive){window.clearTimeout(timer);refresh();setReady(true);}
    });
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')complete(true);};
    window.addEventListener('keydown',key);
    return ()=>{
      alive=false;
      menu.inert=false;
      projector.current=null;
      observer.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener('keydown',key);
      menu.style.removeProperty('--light');
      const sign=menu.querySelector('h1');
      for(const key of ['--reframe','--letters','--voltage'])sign?.style.removeProperty(key);
    };
  },[clock,complete,running]);

  useEffect(()=>{
    if(!home)return;
    if(stopped){ clock.pause();return; }
    if(phase==='title'){
      if(clock.time()>=titleHit)clock.resume();
      return;
    }
    if(phase==='ready' || !ready)return;
    let frame=0;
    const draw=()=>{
      const t=clock.time();
      if(t>=end){complete(false);return;}
      projector.current?.show(t);
      frame=requestAnimationFrame(draw);
    };
    // Keep the first downbeat even on a cold direct launch. On a slow
    // connection proceed in silence and join at the correct sample later.
    let waiting=true;
    const start=()=>{
      if(!waiting)return;
      waiting=false;
      clock.resume();
      frame=requestAnimationFrame(draw);
    };
    const timer=window.setTimeout(start,1200);
    if(clock.muted || !clock.sound || clock.time()>0)start();
    else void clock.sound.track.then(start);
    return ()=>{
      waiting=false;
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  },[clock,complete,home,phase,ready,stopped]);

  function start() {
    clock.reset();
    if(phase==='title')clock.muted=mutedByDefault();
    clock.prepare(true);
    setPhase('playing');
  }
  const toggle=<button className="fp-icon" aria-label={sound?'Mute soundtrack':'Play soundtrack'}
    title={sound?'Mute soundtrack':'Play soundtrack'} onClick={()=>clock.toggle(phase==='title',sound)}>
    {sound?<Volume2/>:<VolumeX/>}
  </button>;
  const controls=<>
    <button className="fp-icon fp-replay" aria-label="Replay intro" title="Replay intro" onClick={start}>
      <Clapperboard/><span>Replay intro</span>
    </button>
    {toggle}
  </>;
  const movie=running && <section className="fp-film" aria-label="The Flamingo Protocol opening">
    <canvas ref={canvas} aria-hidden="true"/>
    <div className="fp-transport">
      <Link className="fp-icon" to="/dh-games" aria-label="Back to DH Games"><ArrowLeft/></Link>
      {phase==='playing' && <button className="fp-icon" onClick={()=>{
        if(paused)clock.sound?.resume();
        setPaused(!paused);
      }} aria-label={paused?'Resume intro':'Pause intro'}>{paused?<Play/>:<Pause/>}</button>}
      {toggle}
      <button className="fp-skip" onClick={()=>complete(true)}>Skip intro <ChevronsRight/></button>
    </div>
    {phase==='ready' && <div className="fp-ignition">
      <small>Velvetaine · 1984</small>
      <button onClick={start} className="fp-btn fp-primary">Start engine <Play fill="currentColor"/></button>
    </div>}
    {phase==='playing' && !ready && <div className="fp-warmup" role="status">Starting engine…</div>}
    <span className="sr-only">A red sports car races toward the Gilded Horn. Photographers raise their cameras and guests turn to cheer as the car drifts up to the red carpet. Flashes reflect off the wet street. Brass doors swing open onto a crowded room under a crystal chandelier.</span>
  </section>;
  return {cover,running,movie,controls};
}
