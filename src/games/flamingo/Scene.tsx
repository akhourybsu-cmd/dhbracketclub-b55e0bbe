import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Clapperboard, Feather, Film, MessagesSquare, Focus as Spotlight, Users } from 'lucide-react';
import { atTable, partName, seatAvailable, type Table, type Turn } from './table';
import type { Panel } from './ActionSheet';

export type View = 'home' | 'scene' | 'cast' | 'file' | 'book';

const labels: Record<Turn['kind'],string> = {
  player:'Says', character_action:'Acts', npc_dialogue:'Says', gm_narration:'Narration', ooc:'Table talk',
  clue_discovered:'Revealed', scene_card:'Scene', chapter_transition:'Published',
};

function Line({turn,read}: {turn:Turn; read:(n:number)=>void}) {
  return <li className={'fp-turn fp-'+turn.kind} data-part={turn.part}>
    <div><b>{turn.speaker}</b><span>{labels[turn.kind]}</span>
      <time dateTime={turn.at} title={new Date(turn.at).toLocaleString()}>{new Date(turn.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</time>
    </div>
    {turn.number ? <button onClick={()=>read(turn.number!)}>{turn.body} <ArrowRight/></button> :
      <p>{turn.kind==='player'||turn.kind==='npc_dialogue' ? '“'+turn.body+'”' : turn.body}</p>}
    {turn.question && <strong>{turn.question}</strong>}
  </li>;
}

export function Scene({table:t,open,go,read,club}:{
  table: Table; open:(p:Panel)=>void; go:(view:View)=>void; read:(n:number)=>void; club:string;
}) {
  const {scene,mine}=t;
  const canJoin=seatAvailable(t);
  const canPublish=t.messages.some(turn=>turn.seq>t.through &&
    ['player','character_action','npc_dialogue','gm_narration'].includes(turn.kind)) ||
    (t.earlier && t.messages[0]?.seq>t.through);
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
  const onStage=mine==='gm'||(mine && scene.cast.includes(mine));
  const yourTurn=onStage && (mine===scene.focus || (scene.focus==='all' && mine!=='gm'));
  const focus=partName(t,scene.focus);
  const gm=mine==='gm';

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
    } else if(sticky.current && last) el.scrollTop=el.scrollHeight;
  },[last,older]);
  useEffect(()=>{if (older.length===0) setHasMore(t.earlier);},[t.earlier,older.length]);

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
  return <section className="fp-stage">
    <div ref={scroller} className="fp-scroll" onScroll={e=>{
      const el=e.currentTarget;
      sticky.current=el.scrollHeight-el.scrollTop-el.clientHeight<50;
      setAway(!sticky.current);
    }}>
      <div className="fp-stage-art"><div className="fp-bound">
        <div className="fp-over"><Film/> {scene.seq?'On location':'After chapter eight'}</div>
        <h2>{scene.place}</h2>
      </div></div>
      <div className="fp-bound fp-story">
        <div className="fp-cast-strip">
          <button onClick={()=>go('cast')}><Users/>{scene.cast.map(id=>partName(t,id)).join(' · ')}</button>
        </div>
        {!scene.seq && <div className="fp-setup">
          <p>Klassic wants Catalina’s studio. He’s offered Tony a share. A guard stands by the door.</p>
          <blockquote>{scene.opening}</blockquote>
        </div>}
        <ol aria-label="Scene transcript">
          {hasMore && <li><button className="fp-btn" onClick={earlier} disabled={fetching}>{fetching?'Loading…':'Earlier moves'}</button></li>}
          {messages.map(turn=><Line key={turn.seq} turn={turn} read={read}/>)}
        </ol>
        {error && <p role="alert">{error}</p>}
        <div className="fp-question">
          <span className="fp-over"><Spotlight/> {yourTurn?'Your spotlight':focus+' · in focus'}</span>
          <h3>{scene.question}</h3>
          {!mine && <p>{canJoin?'You’re watching. Take a part to join in.':'You’re watching. You can follow the scene until a seat opens.'}</p>}
          {mine && !onStage && <p>Your part is offstage. You can still use table talk.</p>}
          {mine && onStage && !yourTurn && !gm && <p>You can still speak or act while someone else has the spotlight.</p>}
        </div>
        {gm && <div className="fp-direction">
          <button className="fp-btn" onClick={()=>open({kind:'focus'})}><Spotlight/>Spotlight</button>
          <button className="fp-btn" onClick={()=>open({kind:'scene'})}><Clapperboard/>New scene</button>
          {canPublish && <button className="fp-btn" onClick={()=>open({kind:'chapter'})}><Feather/>Write chapter {t.chapters.length+1}</button>}
        </div>}
      </div>
    </div>
    <div className="fp-dock">
      {last && away && <button className="fp-jump" onClick={()=>{if(scroller.current)scroller.current.scrollTop=scroller.current.scrollHeight;}}>
        Latest <ArrowDown/></button>}
      <button className="fp-btn fp-primary" onClick={()=>mine?open({kind:'reply'}):go('cast')}>
        {mine?<MessagesSquare/>:<Users/>}
        {!mine?(canJoin?'Take a part':'View cast'):gm?'Answer the table':!onStage?'Table talk':'Play as '+partName(t,mine)}
        <ArrowRight/>
      </button>
    </div>
  </section>;
}
