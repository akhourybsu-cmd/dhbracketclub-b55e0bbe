import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Clapperboard, FastForward, MessageCircle, Rewind, X } from 'lucide-react';
import { Portrait } from './Art';
import { Evidence, Still } from './Gallery';
import { released, turnFace, turnShot } from './shots';
import { highlights, loadReel, locationArt, milestone, type Reel, type StoryTurn } from './reel';
import { spotlight } from './spotlight';
import { turnText, type Table } from './table';

const verbs: Record<StoryTurn['kind'],string>={
  player:'Says', character_action:'Action', npc_dialogue:'Says', gm_narration:'Narration',
  scene_card:'New scene', chapter_transition:'Published', clue_discovered:'Revealed', ooc:'Table talk',
};

function Face({line}:{line:StoryTurn}) {
  if(line.number) return <BookOpen/>;
  if(line.kind==='scene_card') return <Clapperboard/>;
  return <Portrait who={turnFace(line)}/>;
}

export function StoryReel({club,table,reel,close,live,act,read,draft,revisit}:{
  club:string; table:Table; reel:Reel; close:()=>void; live:(revision:number)=>void;
  act:()=>void; read:(chapter:number)=>void; draft:boolean; revisit?:(move:StoryTurn)=>void;
}) {
  // Pin the cut the member opened. New turns can never shift the frame under their finger.
  const [shot]=useState(()=>({page:reel,revision:table.revision,chapter:milestone(table),place:table.scene.place}));
  const [page,setPage]=useState(shot.page);
  const [line,setLine]=useState<StoryTurn>();
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const turn=spotlight(table);
  const {unread,talk,seen}=shot.page;
  const changed=shot.revision!==table.revision;
  const index=page.turns.findIndex(x=>x.seq===line?.seq);
  const prev=page.earlier || index>0;
  const next=page.later || index<page.turns.length-1;
  const place=line?.place || shot.place;
  const count=unread+' new '+(unread===1?'move':'moves');
  const moves=highlights(shot.page);
  const highlight=line??moves.find(m=>released(m,table))??moves.at(-1);
  const image=turnShot(highlight,table);
  const item=line && released(line,table);

  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useLayoutEffect(()=>{if(body.current) body.current.scrollTop=0;},[line]);

  function overview() {
    setPage(shot.page); setLine(undefined); setError('');
  }
  async function step(direction:'first'|'back'|'forward') {
    if (loading || !table.id) return;
    const back=direction==='back';
    const local=direction==='first' ? page.turns.find(x=>x.seq>(seen??0)) : page.turns[index+(back?-1:1)];
    setError('');
    if(local && (direction!=='first' || page.turns.length>=unread)) {
      setLine(local);
      return;
    }
    setLoading(true);
    try {
      const segment=await loadReel({p_club:club,p_campaign:table.id,p_revision:shot.revision},
        back?{p_before:line!.seq}:{p_after:direction==='first'?seen??0:line!.seq});
      const item=back?segment.turns.at(-1):segment.turns[0];
      if(!item) throw Error();
      setPage(segment);
      setLine(item);
    } catch {
      setError('Couldn’t load that move. Try again.');
    } finally { setLoading(false); }
  }
  useEffect(()=>{
    function keys(e:KeyboardEvent) {
      if(!line || e.ctrlKey || e.metaKey || e.altKey || dialog.current?.querySelector('dialog[open]'))return;
      if(e.key==='ArrowLeft' && prev) { e.preventDefault(); void step('back'); }
      if(e.key==='ArrowRight' && next) { e.preventDefault(); void step('forward'); }
    }
    const el=dialog.current!;
    el.addEventListener('keydown',keys);
    return ()=>el.removeEventListener('keydown',keys);
  });
  return <dialog className="fp-sheet fp-reel" aria-labelledby="fp-reel-title" ref={dialog}
    onCancel={e=>{e.preventDefault(); if(line && !loading)overview();else close();}}>
    <header className="fp-sheet-head">
      {line && <button className="fp-icon" aria-label="Back to recap" disabled={loading} onClick={overview}><ArrowLeft/></button>}
      <div className="fp-sheet-name">
        <small className="fp-over">{line?'Only you can see this':unread ? count : 'The Flamingo Protocol'}</small>
        <h2 id="fp-reel-title">{line?'In replay':unread?'While you were away':'Story so far'}</h2>
      </div>
      <button className="fp-icon" aria-label="Close recap" onClick={close}><X/></button>
    </header>
    <div className="fp-reel-body fp-scroll" ref={body}>
      <div className="fp-stage-art" data-location={locationArt(place)}>
        <Still id={image} place={place}/>
        <div className="fp-slate"><div className="fp-over">{line?new Date(line.at).toLocaleString():shot.chapter}</div><h3>{place}</h3></div>
      </div>
      {line ? <article key={line.seq} className="fp-frame-copy" aria-live="polite" aria-atomic="true">
        <div className="fp-by"><Face line={line}/><b>{line.speaker}</b><small>{line.card?'Revealed':verbs[line.kind]}</small></div>
        <p>{turnText(line)}</p>
        {item && <Evidence id={item} compact/>}
        {line.number && <button className="fp-btn" onClick={()=>read(line.number!)}><BookOpen/>Read chapter {line.number}</button>}
        {line.question && <div className="fp-reel-question"><div className="fp-over">Scene question</div>{line.question}</div>}
        {revisit && next && !changed && !line.number && <button className="fp-btn fp-revisit" disabled={loading}
          onClick={()=>revisit(line)}><Clapperboard/>New scene from here</button>}
      </article> : <div className="fp-recap-copy">
        <div className="fp-recap-list">
          {moves.map(item=><button key={item.seq} disabled={loading} className="fp-recap-cut" onClick={()=>setLine(item)}>
            <Face line={item}/><span><b>{item.speaker}</b><span>{turnText(item)}</span></span><ChevronRight/>
          </button>)}
          {!moves.length && <p className="fp-empty-cut">{table.scene.opening}</p>}
          {moves.length>0 && <div className="fp-steps">
            <button disabled={loading} onClick={()=>unread?step('first'):setLine(shot.page.turns.at(-1))}>
              <Rewind/>{unread?'First new move':'Replay moves'}</button>
            {talk>0 && <small><MessageCircle/>{talk} in table talk</small>}
          </div>}
          {!moves.length && talk>0 && <p>{talk} in table talk</p>}
        </div>
        <div className="fp-reel-question">
          <div className="fp-over">Now · {turn.heading} · {turn.who}</div>
          <strong>{table.scene.question}</strong>
          <p>{turn.hint}</p>
        </div>
      </div>}
    </div>
    <footer className="fp-sheet-foot">
      {error && <p role="alert">{error}</p>}
      {changed && <p role="status">The table moved on. Return to see the latest.</p>}
      {line && <div className="fp-steps">
        <button disabled={!prev || loading} onClick={()=>step('back')}><ArrowLeft/>Earlier</button>
        <button disabled={loading} onClick={()=>next?step('forward'):overview()}>
          {loading?'Loading…':next?'Next move':'Recap'}<ArrowRight/></button>
      </div>}
      <div className="fp-reel-actions">
        <button className={'fp-btn'+(line || changed?' fp-primary':'')} onClick={()=>live(shot.revision)}><FastForward/>Live scene</button>
        {!line && !changed && <button className="fp-btn fp-primary" onClick={act}>
          {draft?'Resume reply':turn.action}<ArrowRight/></button>}
      </div>
    </footer>
  </dialog>;
}
