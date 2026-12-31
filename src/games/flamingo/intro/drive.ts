import music from '../art/velvetaine.mp3';

const soundKey='dh:fp:muted';
const sessionKey=(scope:string)=>'dh:fp:intro:1:'+scope;

export function shouldScreen(scope:string) {
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
    (navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData) return false;
  try {return sessionStorage.getItem(sessionKey(scope))!=='seen';} catch {return true;}
}
export function markSeen(scope:string) {
  try {sessionStorage.setItem(sessionKey(scope),'seen');} catch { /* replayable without storage */ }
}
export function mutedByDefault() {
  try {return localStorage.getItem(soundKey)==='1' || localStorage.getItem('dh-games:mute')==='1';}
  catch {return false;}
}
export function rememberMute(muted:boolean) {
  try {localStorage.setItem(soundKey,muted?'1':'0');} catch { /* applies to this screening */ }
}

// One premixed stereo track. Always seek to the film clock, even if the
// download finishes late, or a viewer turns on the sound during the drift.
export class Soundtrack {
  private readonly context=new AudioContext();
  private readonly cancel=new AbortController();
  readonly track:Promise<AudioBuffer|null>;
  private source?:AudioBufferSourceNode;
  private gain?:GainNode;
  private revision=0;

  constructor() {
    this.resume();
    this.track=fetch(music,{signal:this.cancel.signal})
      .then(r=>{if(!r.ok)throw Error(); return r.arrayBuffer();})
      .then(bytes=>this.context.decodeAudioData(bytes)).catch(()=>null);
  }
  resume() {
    if(this.context.state!=='running')void this.context.resume().catch(()=>undefined);
  }
  stop() {
    this.revision++;
    if(this.source && this.gain) {
      const at=this.context.currentTime;
      this.source.onended=null;
      this.gain.gain.setTargetAtTime(0,at,.016);
      this.source.stop(at+.09);
      this.source=undefined;
    }
  }
  play(time:()=>number,done:()=>void) {
    this.stop();
    const key=this.revision;
    const ctx=this.context;
    void this.track.then(track=>{
      if(key!==this.revision)return;
      if(!track || ctx.state!=='running')return done();
      const offset=time();
      if(offset>=track.duration) return done();
      const source=this.source=ctx.createBufferSource();
      source.buffer=track;
      const gain=this.gain=ctx.createGain();
      gain.gain.setValueAtTime(0,ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1,ctx.currentTime+.055);
      source.connect(gain).connect(ctx.destination);
      source.onended=()=>{
        if(key!==this.revision)return;
        this.source=undefined;
        done();
      };
      source.start(0,offset);
    }).catch(()=>{if(key===this.revision)done();});
  }
  dispose() {
    this.stop();
    this.cancel.abort();
    window.setTimeout(()=>void this.context.close().catch(()=>undefined),120);
  }
}

export function audio() {
  try {return new Soundtrack();}catch {return null;}
}

// Preserve the user activation from Play across the DH1 disc animation.
// No sound plays until the campaign opens. Expire unused handoffs.
let next:{scope:string; sound:Soundtrack|null; muted:boolean}|undefined;
export function primeDrive(scope:string,muted:boolean) {
  if(!shouldScreen(scope))return;
  next?.sound?.dispose();
  const off=muted || mutedByDefault();
  const ticket=next={scope,muted:off,sound:off?null:audio()};
  window.setTimeout(()=>{
    if(next===ticket) { ticket.sound?.dispose(); next=undefined; }
  },15000);
}
export function hasDrive(scope:string) {return next?.scope===scope;}
export function takeDrive(scope:string) {
  if(!hasDrive(scope))return;
  const ticket=next;
  next=undefined;
  return ticket;
}
