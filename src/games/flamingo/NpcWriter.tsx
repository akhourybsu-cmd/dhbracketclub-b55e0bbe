import { useEffect, useRef, useState } from 'react';
import { PenLine, RotateCw, Sparkles } from 'lucide-react';
import { requestLine } from './npc';
import { Portrait } from './Art';
import { townFace } from './shots';
import type { Card, Table } from './table';

export function NpcButton({open}:{open:()=>void}) {
  return <button className="fp-ask-ai" onClick={open}><Sparkles/>AI reply</button>;
}

const styles: Record<string,string> = {
  tony:'Quiet pressure', catalina:'Studio dealmaker', darla:'Dry wit', slick:'Fast talker', donnie:'Recorded warning',
};

export function NpcWriter({table,stale,replace,acceptLine}:{
  table:Table; stale:boolean; replace:(id:string)=>boolean; acceptLine:(id:string,text:string)=>void;
}) {
  const [speaker,choose]=useState<Card>();
  const [line,setLine]=useState('');
  const [anchor,setAnchor]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const pending=useRef<AbortController>();
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function ask(person:Card) {
    if (pending.current || stale) return;
    const job=new AbortController();
    pending.current=job;
    setError(''); setBusy(true); choose(person);
    try {
      const suggestion=await requestLine(table,person,job.signal);
      if (!job.signal.aborted) {setLine(suggestion.line);setAnchor(suggestion.anchor);}
    } catch(e) {
      if (!job.signal.aborted) setError(e instanceof Error && e.message.length<120 && !/timeout|timed out/i.test(e.message)
        ?e.message:'Couldn’t reach the writer. Try again or write your own.');
    } finally {
      job.abort();
      pending.current=undefined;
      setBusy(false);
    }
  }
  if (stale) return <p role="status">The scene changed. Go back to writing and review the latest turn.</p>;
  if (!speaker) return <>
    <p>Pick a voice. AI will draft one line from the public scene. You decide what gets sent.</p>
    <div className="fp-pick-turn">{table.cards.filter(c=>c.kind==='Person' && c.stage!=='hold').map(c=>
      <button key={c.id} onClick={()=>void ask(c)}>
        <Portrait who={townFace(c.id)}/><span>{c.name}<small aria-hidden="true">{styles[c.id]}</small></span>
      </button>)}</div>
  </>;
  return <div className="fp-npc-preview">
    <div className="fp-by"><Portrait who={townFace(speaker.id)}/>
      <b>{speaker.name}</b><small>AI draft</small></div>
    {line && anchor && <p className="fp-anchor">From the story · “{anchor}”</p>}
    {line && <p className="fp-npc-line">“{line}”</p>}
    {busy && <p role="status"><Sparkles/> Writing a reply…</p>}
    {error && <p role="alert">{error}</p>}
    {line && <button className="fp-btn fp-primary" disabled={busy} onClick={()=>acceptLine(speaker.id,line)}>
      <PenLine/>{replace(speaker.id)?'Replace my draft':'Use and edit'}</button>}
    {!busy && <div className="fp-steps">
      <button onClick={()=>{choose(undefined);setLine('');setError('');}}>Change voice</button>
      <button onClick={()=>void ask(speaker)}><RotateCw/>Try again</button>
    </div>}
  </div>;
}
