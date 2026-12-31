import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronsRight, Film, ScanEye, Volume2, VolumeX } from 'lucide-react';
import { Still } from './Gallery';
import { usePlate } from './plates';
import { isActor, shotNames, turnShot, type Prop } from './shots';
import { locationArt } from './reel';
import { mutedByDefault, rememberMute } from './intro/drive';
import { canScreen, cutsEnabled, preference } from './playback';
import type { Table, Turn } from './table';
import click from './art/horn/catch.mp3';

export function PlaybackSettings(){
  const [cuts,toggle]=useState(cutsEnabled);
  const [mute,setMute]=useState(mutedByDefault);
  return <div className="fp-playback">
    <label className="fp-check"><input type="checkbox" checked={cuts} onChange={e=>{
      toggle(e.target.checked);
      try{localStorage.setItem(preference,e.target.checked?'on':'off');}catch{/* Browser storage blocked. */}
    }}/>Play short evidence reveals</label>
    <label className="fp-check"><input type="checkbox" checked={mute} onChange={e=>{
      rememberMute(e.target.checked);setMute(e.target.checked);
    }}/>Mute scene sounds and intro</label>
    <p>Reduced motion and data saving skip automatic cuts. Inspect an item in the scene or Case file at any time.</p>
  </div>;
}

// The saved speaker stays on screen until the next player gets the reverse
// angle. This changes only the picture, never the prompt or whose turn it is.
export function StagePicture({table,beat,quiet}:{table:Table;beat?:Turn;quiet:boolean}){
  const [reverse,setReverse]=useState<number>();
  const chosen=turnShot(beat,table);
  const {focus,place}=table.scene;
  const target=beat?.part==='gm' && beat.focus===focus && isActor(focus) &&
    table.scene.cast.includes(focus) && locationArt(place)==='horn' && chosen!=='room' ? focus : undefined;
  const seq=beat?.seq;
  useEffect(()=>{
    if(!target || quiet || !canScreen())return;
    const timer=window.setTimeout(()=>setReverse(seq),2700);
    return ()=>window.clearTimeout(timer);
  },[target,seq,quiet]);
  const id=target && reverse===seq ? target : chosen;
  const headline=id==='room'||place.length>24 ? place : shotNames[id];
  return <>
    <Still key={id} id={id} place={place}/>
    {target && target!==id && !quiet && canScreen() && <span hidden><Still id={target}/></span>}
    <div className="fp-slate">
      <div className="fp-over"><Film/>{headline===place?'After chapter '+(table.chapters.length||8):place}</div>
      <h2 title={place}>{headline}</h2>
    </div>
  </>;
}

export type Cut={id:Prop;seq:number};
export function RevealCut({id,place,close}:{id:Prop;place:string;close:()=>void}){
  const {data,isError}=usePlate(id);
  // Load both inserts together. If the first is slow, cut straight to
  // the item so a network delay cannot leave an empty frame.
  const initial=usePlate(id==='palm'?'ring':id);
  const speaker=usePlate(locationArt(place)==='horn'?'boilon':id);
  const [ready,start]=useState(false);
  useEffect(()=>{
    if(isError || !canScreen() || document.querySelector('dialog[open]:not(.fp-cut)')) {close();return;}
    if(ready)return;
    const timeout=window.setTimeout(close,1450);
    return ()=>window.clearTimeout(timeout);
  },[isError,ready,close]);
  if(!ready)return data?<img hidden alt="" src={data.src} onLoad={()=>start(true)} onError={close}/>:null;
  if(!data || !canScreen() || document.querySelector('dialog[open]:not(.fp-cut)'))return null;
  return <Screening id={id} place={place} close={close} hasRing={!!initial.data} hasSpeaker={!!speaker.data}/>;
}

function Screening({id,place,close,hasRing,hasSpeaker}:{
  id:Prop;place:string;close:()=>void;hasRing:boolean;hasSpeaker:boolean;
}){
  const ref=useRef<HTMLDialogElement>(null);
  const sound=useRef<HTMLAudioElement>(null);
  const started=useRef(performance.now());
  const [muted,mute]=useState(mutedByDefault);
  const [ring]=useState(id==='palm' && hasRing);
  const [booth]=useState(locationArt(place)==='horn' && hasSpeaker);
  const [step,show]=useState(booth?0:ring?1:2);
  useLayoutEffect(()=>{
    const el=ref.current!;
    el.showModal();
    const track=sound.current;
    const hide=()=>{if(document.hidden)close();};
    const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const timers=[
      window.setTimeout(()=>show(ring?1:2),550),
      window.setTimeout(()=>show(2),1130),
      window.setTimeout(close,ring?3750:3100),
    ];
    document.addEventListener('visibilitychange',hide);
    motion?.addEventListener('change',close);
    return ()=>{
      timers.forEach(n=>window.clearTimeout(n));
      document.removeEventListener('visibilitychange',hide);
      motion?.removeEventListener('change',close);
      track?.pause();el.close();
    };
  },[close,ring]);
  useEffect(()=>{
    const track=sound.current;
    if(!track)return;
    track.muted=muted;
    if(!muted && track.paused){
      track.currentTime=(performance.now()-started.current)/1000;
      void track.play().catch(()=>mute(true));
    }
  },[muted]);
  return <dialog className="fp-cut" aria-label={'Evidence revealed · '+shotNames[id]} ref={ref}
    onCancel={e=>{e.preventDefault();close();}}>
    <div className="fp-cut-bar">
      <b className="fp-over"><Film/>{place}</b>
      {ring && <><audio src={click} ref={sound} preload="auto"/>
        <button className="fp-icon" aria-label={muted?'Enable sound':'Mute sound'} onClick={()=>{
          rememberMute(!muted);mute(!muted);
        }}>{muted?<VolumeX/>:<Volume2/>}</button></>}
      <button onClick={close} aria-label="Skip reveal">Skip <ChevronsRight/></button>
    </div>
    <div className="fp-insert" data-step={step}>
      {booth && <Still id="boilon"/>}
      {ring && <Still id="ring"/>}
      <Still id={id}/>
    </div>
    <div className="fp-cut-caption" key={step===2?'shown':'before'}>
      <div className="fp-over"><ScanEye/>{step===2?'Shown to the room':'Boilón'}</div>
      <h2>{step===2?shotNames[id]:id==='palm'?'The ring':'The photograph'}</h2>
    </div>
  </dialog>;
}
