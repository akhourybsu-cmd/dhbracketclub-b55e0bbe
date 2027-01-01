import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Rewind, Clapperboard, ChevronRight, Feather, MessagesSquare, Focus as Spotlight, Users, ScanEye, MapPin, BookOpen } from 'lucide-react';
import { atTable, chapterTurn, partName, turnText, type Table, type Turn } from './table';
import { Portrait } from './Art';
import { Evidence } from './Gallery';
import { freshReveal, released, turnFace } from './shots';
import { canScreen } from './playback';
import { StagePicture, type Cut } from './Camera';
import { locationArt } from './reel';
import { latestBeat, spotlight } from './spotlight';
import type { DraftShelf } from './drafts';
import type { Panel } from './ActionSheet';

export type View = 'home' | 'scene' | 'cast' | 'file' | 'book';

const labels: Record<Turn['kind'],string> = {
  player:'Says', character_action:'Acts', npc_dialogue:'Says', gm_narration:'Narration', ooc:'Table talk',
  clue_discovered:'Revealed', scene_card:'Scene', chapter_transition:'Published',
};

function Line({turn,table,read,showQuestion}: {turn:Turn;table:Table; read:(n:number)=>void; showQuestion:boolean}) {
  const special=turn.kind==='scene_card' ? <MapPin/> : turn.kind==='chapter_transition' ? <BookOpen/> :
    turn.kind==='clue_discovered' || turn.card ? <ScanEye/> : null;
  const item=released(turn,table);
  return <li className={'fp-turn fp-'+turn.kind} data-part={turn.part}>
    {special ? <span className="fp-token" aria-hidden="true">{special}</span> : <Portrait who={turnFace(turn)}/>}
    <div><b>{turn.speaker}</b><span>{turn.card?'Revealed':labels[turn.kind]}</span>
      {table.mine==='gm'&&table.continuity&&turn.kind!=='ooc'&&<small className="fp-source">T{turn.seq}</small>}
      <time dateTime={turn.at} title={new Date(turn.at).toLocaleString()}>{new Date(turn.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</time>
    </div>
    {turn.number ? <button onClick={()=>read(turn.number!)}>{turn.body} <ArrowRight/></button> :
      <p>{turnText(turn)}</p>}
    {showQuestion && turn.question && <strong>{turn.question}</strong>}
    {item && <Evidence id={item} compact/>}
  </li>;
}

export function Scene({table:t,open,go,read,club,drafts,acknowledge,recap,unread,retryReel,project,quiet=false}:{
  table: Table; open:(p:Panel)=>void; go:(view:View)=>void; read:(n:number)=>void; club:string; drafts?:DraftShelf;
  acknowledge?:()=>void; recap?:()=>void; retryReel?:()=>void; unread?:number;
  project?:(cut:Cut)=>void;quiet?:boolean;
}) {
  const {scene,mine}=t;
  const turn=spotlight(t);
  const resume=drafts?.read('reply');
  const beat=latestBeat(t);
  const moved=!!beat;
  const prior=useRef(t);
  const canPublish=chapterTurn(t.messages,t.through) || t.story?.canPublish;
  const [older,setOlder]=useState<Turn[]>([]);
  const [hasMore,setHasMore]=useState(t.earlier);
  const [fetching,setFetching]=useState(false);
  const [error,setError]=useState('');
  const [away,setAway]=useState(false);
  const scroller=useRef<HTMLDivElement>(null);
  const former=useRef<Turn[]>([]);
  const sticky=useRef(true);
  const savedHeight=useRef<number>();
  const last=t.messages.at(-1)?.seq;
  const messages=[...older,...t.messages];
  const gm=mine==='gm';
  const currentScene=scene.seq ?? 0;
  useEffect(()=>{
    const id=freshReveal(prior.current,t);
    prior.current=t;
    if(id && !quiet && !away && !resume && canScreen() && !document.querySelector('dialog[open]')){
      project?.({id,seq:t.revision});
    }
  },[t,quiet,away,resume,project]);
  // A long new turn should start at its first line. Short replies still show the next prompt.
  function showLatest() {
    const el=scroller.current;
    if(!el)return;
    const line=el.querySelector('ol li.fp-turn:last-child');
    const bottom=el.scrollHeight-el.clientHeight;
    const start=line ? el.scrollTop+line.getBoundingClientRect().top-el.getBoundingClientRect().top : bottom;
    // Avoid stranding the last row of controls just below the "Latest" threshold.
    el.scrollTop=bottom-start<50 ? bottom : start;
  }

  useLayoutEffect(()=>{
    const el=scroller.current;
    if(!el || !last || typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(()=>{
      if(savedHeight.current!=null)return;
      if(sticky.current)showLatest();
      else if(el.scrollHeight-el.scrollTop-el.clientHeight<50)el.scrollTop=el.scrollHeight;
      const remaining=el.scrollHeight-el.scrollTop-el.clientHeight;
      sticky.current=remaining<50;
      setAway(!sticky.current);
    });
    // The keyboard, a rotation, or the recap button arriving can all
    // resize the transcript without generating a scroll event.
    observer.observe(el);
    return ()=>observer.disconnect();
  },[last]);

  // Retain the previous page boundary when a new turn bumps a line off the first page.
  useLayoutEffect(()=>{
    const previous=former.current;
    const first=t.messages[0]?.seq;
    if (first && previous.length && first>previous[0].seq) {
      if(previous.at(-1)!.seq < first-1) {
        setOlder([]);setHasMore(t.earlier);
      } else {
        setOlder(rows=>[...rows,...previous.filter(r=>r.seq<first)]);
      }
    }
    former.current=t.messages;
  },[t.messages,t.earlier]);
  useLayoutEffect(()=>{
    const el=scroller.current;
    if(!el) return;
    if(savedHeight.current!=null){
      el.scrollTop+=el.scrollHeight-savedHeight.current;
      savedHeight.current=undefined;
    } else if(sticky.current && last) showLatest();
  },[last,older]);
  useEffect(()=>{if (older.length===0) setHasMore(t.earlier);},[t.earlier,older.length]);

  useEffect(()=>{
    if (!acknowledge || away) return;
    // Only a visible, settled live scene counts. Title, history, writing and
    // scrolling through older pages must not consume unread changes.
    let timer:number;
    function schedule() {
      window.clearTimeout(timer);
      if (!document.hidden) timer=window.setTimeout(()=>{
        const el=scroller.current;
        if (el && el.scrollHeight-el.scrollTop-el.clientHeight<50 && !document.hidden) acknowledge?.();
      },2000);
    }
    schedule();
    document.addEventListener('visibilitychange',schedule);
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);};
  },[acknowledge,away,t.revision]);

  async function earlier() {
    if (fetching || !messages.length) return;
    setError(''); setFetching(true);
    try {
      const page=await atTable('fp_view',club,{p_before:messages[0].seq});
      savedHeight.current=scroller.current?.scrollHeight;
      setOlder(rows=>[...page.messages,...rows]);
      setHasMore(page.earlier);
    } catch { setError('Couldn’t get earlier moves. Try again.'); }
    finally { setFetching(false); }
  }
  return <section className="fp-stage" data-playing={!!last}>
    <div className="fp-establish">
      <div key={currentScene} className="fp-stage-art" data-location={locationArt(scene.place)}
        data-long={scene.place.length>24 || undefined}>
        <StagePicture table={t} beat={beat} quiet={quiet||away||!!resume}/>
        {(recap || retryReel) && <button className="fp-rewind" data-fresh={!!unread}
          aria-label={retryReel?'Retry recap':'Story so far'} onClick={retryReel??recap}>
          <Rewind/>{retryReel?'Retry':unread?unread+' new':'Recap'}
        </button>}
      </div>
      <button className="fp-cast-strip" onClick={()=>go('cast')} aria-label={'See cast · '+scene.cast.map(id=>partName(t,id)).join(', ')}>
        {scene.cast.map(id=><span key={id} data-part={id} data-lit={scene.focus===id || scene.focus==='all'}>
          <Portrait who={id}/><span>{partName(t,id)}<small>{t.seats[id]||'Open seat'}</small></span>
        </span>)}
        <ChevronRight/>
      </button>
    </div>
    <div ref={scroller} className="fp-scroll" onScroll={e=>{
      const el=e.currentTarget;
      sticky.current=el.scrollHeight-el.scrollTop-el.clientHeight<50;
      setAway(!sticky.current);
    }}>
      <div className="fp-bound fp-story">
        {!scene.seq && <div className="fp-setup">
          <p>Klassic wants Catalina’s studio. He’s offered Tony a share. A guard stands by the door.</p>
          <blockquote>{scene.opening.split('\n\n').map((line,i)=>
            <span key={i}>{i>0 && '\n\n'}{line}</span>)}</blockquote>
        </div>}
        <ol aria-label="Scene transcript" aria-live="polite" aria-relevant="additions">
          {hasMore && <li><button className="fp-btn" onClick={earlier} disabled={fetching}>{fetching?'Loading…':'Earlier moves'}</button></li>}
          {messages.map(turn=><Line key={turn.seq} table={t} turn={turn} read={read} showQuestion={turn.seq!==currentScene || moved}/>)}
        </ol>
        {error && <p role="alert">{error}</p>}
        <div id="fp-next" className="fp-question" data-mine={turn.invited} data-vacant={turn.vacant}
          tabIndex={-1} aria-label="What to do next">
          {moved ?
            <details key={currentScene}>
              <summary>Scene question</summary><h3>{scene.question}</h3>
            </details> :
            <><span className="fp-over"><Spotlight/>Scene question</span><h3>{scene.question}</h3></>}
          <p>{turn.hint}</p>
        </div>
        {gm && <div className="fp-direction">
          <button className="fp-btn" onClick={()=>open({kind:'focus'})}><Spotlight/>Pass spotlight</button>
          <button className="fp-btn" onClick={()=>open({kind:'scene'})}><Clapperboard/>{drafts?.read('scene')?'Resume scene':'New scene'}</button>
          {canPublish && <button className="fp-btn" onClick={()=>open({kind:'chapter'})}><Feather/>{drafts?.read('chapter')?'Resume':'Write'} chapter {t.chapters.length+1}</button>}
        </div>}
      </div>
    </div>
    <div className="fp-dock">
      <button className={'fp-btn '+(turn.invited || !mine || resume?'fp-primary':'fp-optional')} onClick={()=>mine?open({kind:'reply'}):go('cast')}>
        {mine?<MessagesSquare/>:<Users/>}
        {resume?'Resume reply':turn.action}
        <ArrowRight/>
      </button>
      {last && away && <button className="fp-jump" aria-label="Latest" title="Latest" onClick={()=>{if(scroller.current)scroller.current.scrollTop=scroller.current.scrollHeight;}}>
        <span>Latest</span><ArrowDown/></button>}
    </div>
  </section>;
}
