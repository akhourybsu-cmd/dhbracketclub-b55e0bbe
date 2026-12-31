import { useEffect, useRef, useState } from 'react';
import { Check, Clapperboard, LockKeyhole, X } from 'lucide-react';
import { partName, type Action, type Focus, type Part, type Seat, type Table } from './table';

export type Panel =
  | { kind:'claim' | 'release'; id:Seat }
  | { kind:'cue' | 'share'; id:string }
  | { kind:'help' | 'reply' | 'scene' | 'focus' | 'chapter' };

const headings = {
  help:'How to play', claim:'Take a part', release:'Free this seat?', cue:'Release a cue',
  share:'Show the room', reply:'Your move', scene:'Change the scene', focus:'Pass the spotlight', chapter:'Write the next chapter',
};

function Help() {
  return <div className="fp-help">
    <h3>1. Catch up</h3>
    <p>Eight chapters bring three friends to Tony’s table. Read them at your pace, or go straight to the scene. You can watch without taking a seat.</p>
    <h3>2. Pick one side</h3>
    <p>Take a character to see their private brief. One more member can be game master and play the people they meet.</p>
    <h3>3. Speak or act</h3>
    <p>The spotlight invites someone to answer first. Anyone present can speak up. Say what you try. Let the game master tell you what it costs.</p>
    <h3>4. Pick up later</h3>
    <p>Everyone in the club can read your moves. Table talk stays out of character. The game master can move the scene and turn your play into the next chapter.</p>
  </div>;
}

type Mode = 'say'|'act'|'ooc'|'narrate'|'npc';
const modes: Record<Mode,string>={say:'Say',act:'Act',ooc:'Table talk',narrate:'Narrate',npc:'Dialogue'};
const hints: Record<Mode,string>={
  say:'What do you say?',act:'What do you try?',ooc:'Talk to the players out of character…',
  narrate:'What happens next?',npc:'What do they say?',
};

export function ActionSheet({table:t,panel,close,apply,busy}:{
  table:Table; panel:Panel; close:()=>void; apply:(action:Action,revision:number)=>Promise<void>; busy:boolean;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [revision,setRevision]=useState(t.revision);
  const [error,setError]=useState('');
  const gm=t.mine==='gm';
  const present=t.mine && t.mine!=='gm' && t.scene.cast.includes(t.mine);
  const options:Mode[]=gm?['narrate','npc','ooc']:present?['say','act','ooc']:['ooc'];
  const [mode,setMode]=useState(options[0]);
  const [body,setBody]=useState('');
  const [place,setPlace]=useState('');
  const [question,setQuestion]=useState('');
  const [title,setTitle]=useState('');
  const [speaker,setSpeaker]=useState('tony');
  const [cast,setCast]=useState<Part[]>(t.scene.cast);
  const [focus,setFocus]=useState<Focus>(panel.kind==='focus'?t.scene.focus:'all');
  const [confirmed,setConfirmed]=useState(false);
  const stale=revision!==t.revision;
  const latest=t.messages.at(-1);
  const [reviewing,setReviewing]=useState(false);
  const cue=panel.kind==='cue'?t.cards.find(c=>c.id===panel.id):null;
  const shown=panel.kind==='share'?t.cards.find(c=>c.id===panel.id)?.name ?? 'The airstrip Polaroid':'';
  const max=panel.kind==='chapter'?16000:2500;
  const needText=['scene','chapter','reply'].includes(panel.kind);
  const passing=panel.kind==='focus'||panel.kind==='scene'||(panel.kind==='reply' && gm && mode!=='ooc');

  useEffect(()=>{
    const node=ref.current!;
    node.showModal();
    const viewport=window.visualViewport;
    const fit=()=>{
      const obscured=viewport ? window.innerHeight-viewport.height : 0;
      if (!viewport || viewport.scale!==1 || obscured<80) {
        delete node.dataset.keyboard;
        return;
      }
      node.dataset.keyboard='true';
      node.style.setProperty('--fp-y',viewport.offsetTop+'px');
      node.style.setProperty('--fp-space',viewport.height+'px');
      node.style.setProperty('--fp-inset',Math.max(0,obscured-viewport.offsetTop)+'px');
    };
    fit();
    viewport?.addEventListener('resize',fit);
    viewport?.addEventListener('scroll',fit);
    return ()=>{
      viewport?.removeEventListener('resize',fit);
      viewport?.removeEventListener('scroll',fit);
      node.close();
    };
  },[]);
  function action():Action {
    switch(panel.kind) {
      case 'claim': case 'release': return {op:panel.kind,part:panel.id};
      case 'cue': return {op:'cue',card:panel.id,confirmed:true};
      case 'share': return {op:'share',card:panel.id};
      case 'focus': return {op:'focus',part:focus};
      case 'scene': return {op:'scene',body,place,question,cast,part:focus};
      case 'chapter': return {op:'chapter',title,body};
      default: return mode==='npc'||mode==='narrate'?{op:mode,body,part:focus,card:speaker}:{op:mode,body};
    }
  }
  async function submit() {
    if (busy || stale) return;
    setError('');
    try { await apply(action(), revision); } catch(err) {
      setError(err instanceof Error?err.message:'Couldn’t send. Try again.');
    }
  }
  const disabled= busy || (needText && !body.trim()) ||
    (panel.kind==='scene' && (!place.trim() || !question.trim() || !cast.length)) ||
    (panel.kind==='chapter' && !title.trim()) ||
    (panel.kind==='focus' && focus===t.scene.focus) ||
    (panel.kind==='cue' && (!confirmed || cue?.stage!=='hold'));
  const label={claim:'Take this part',release:'Free seat',share:'Show everyone',cue:'Release cue',
    focus:'Pass spotlight',scene:'Open scene',chapter:'Publish chapter',reply:'Send to table',help:'Got it'}[panel.kind];
  return <dialog ref={ref} className="fp-sheet" aria-labelledby="fp-sheet-title" onCancel={e=>{e.preventDefault(); if(!busy)close();}}>
    <div className="fp-sheet-head">
      <h2 id="fp-sheet-title">{headings[panel.kind]}</h2>
      <button className="fp-icon" aria-label="Close" disabled={busy} onClick={close}><X/></button>
    </div>
    <div className="fp-fields">
      {reviewing && <div className="fp-review" role="status">
        <b>{latest?.speaker ?? t.scene.place}</b>
        <p>{latest?.body ?? t.scene.opening}</p>
        {latest?.question && <p>{latest.question}</p>}
      </div>}
      {panel.kind==='help' && <Help/>}
      {(panel.kind==='claim'||panel.kind==='release') && <>
        <h3>{partName(t,panel.id)}</h3>
        <p>{panel.kind==='release'?'Someone else can take this part. Previous moves stay in the story.':
          panel.id==='gm'?'Play Tony and the other people in town. Decide how the world answers the players, when to release cues, and what goes into the book.':
            t.parts.find(p=>p.id===panel.id)?.about}</p>
        <p className="fp-note"><LockKeyhole/>You can only take one part in this campaign, even if you leave your seat.</p>
      </>}
      {panel.kind==='cue' && cue && <>
        <h3>{cue.name}</h3><p>{cue.text}</p>
        <label className="fp-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
          <span>{cue.when} I’m ready to show this to the table.</span></label>
      </>}
      {panel.kind==='share' && <><h3>{shown}</h3>
        <p>{panel.id==='polaroid'?'The room will see the man beside Catalina and the initials E.L.':
          panel.id==='ring'?'You’ll show the cassette. Nobody knows yet what it plays.':'Everyone present will see the photograph.'}</p>
        <p>Once shown, it stays in the club’s record.</p></>}
      {panel.kind==='reply' && <>
        <div className="fp-options" role="group" aria-label="Move type">
          {options.map(m=><button key={m} aria-pressed={m===mode} onClick={()=>setMode(m)}>{modes[m]}</button>)}
        </div>
        {mode==='npc' && <div className="fp-options" role="group" aria-label="Speaker">{t.cards.filter(c=>c.kind==='Person').map(c=>
          <button key={c.id} aria-pressed={speaker===c.id} onClick={()=>setSpeaker(c.id)}>{c.name}</button>)}</div>}
        <p>{mode==='ooc'?'Everyone at the table can read this. It stays outside the story.':t.scene.question}</p>
      </>}
      {panel.kind==='scene' && <>
        <label>Place<input maxLength={90} value={place} onChange={e=>setPlace(e.target.value)}/></label>
        <div className="fp-over">Who’s there?</div>
        <div className="fp-options">{t.parts.map(p=>
          <button key={p.id} aria-pressed={cast.includes(p.id)} onClick={()=>{
            setCast(prev=>prev.includes(p.id)?prev.filter(id=>id!==p.id):[...prev,p.id]);
            if(focus===p.id)setFocus('all');
          }}>{cast.includes(p.id)&&<Check/>}{p.name}</button>)}</div>
      </>}
      {panel.kind==='chapter' && <>
        <p>Write chapter {t.chapters.length+1} from the turns you’ve played. This adds a permanent chapter for the whole club. The transcript stays intact.</p>
        <label>Chapter title<input maxLength={100} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      </>}
      {needText && <label>
        {panel.kind==='chapter'?'Chapter text':panel.kind==='scene'?'Opening':mode==='npc'?'Dialogue':partName(t,t.mine!)}
        <textarea value={body} onChange={e=>setBody(e.target.value)} rows={panel.kind==='chapter'?8:4} maxLength={max}
          placeholder={panel.kind==='reply'?hints[mode]:undefined}/>
      </label>}
      {panel.kind==='scene' && <label>Question for the players<textarea value={question} rows={2} maxLength={400} onChange={e=>setQuestion(e.target.value)}/></label>}
      {passing && <>
        <div className="fp-over">Who answers next?</div>
        <div className="fp-options">{(['all',...cast] as Focus[]).map(id=>
          <button key={id} aria-pressed={focus===id} onClick={()=>setFocus(id)}>{partName(t,id)}</button>)}</div>
      </>}
    </div>
    <div className="fp-sheet-foot">
      {error && !stale && <p role="alert">{error}</p>}
      {stale && panel.kind!=='help' ?
        <><p role="status">The table changed. Check the latest move before sending.</p>
          {needText && options.includes(mode) ?
            <button className="fp-btn" onClick={()=>{
              setError('');setReviewing(true);setRevision(t.revision);
              if(panel.kind==='reply'){
                setCast(t.scene.cast);
                if(focus!=='all' && focus!=='gm' && !t.scene.cast.includes(focus))setFocus('all');
              }
              ref.current?.querySelector('.fp-fields')?.scrollTo(0,0);
            }}>Review latest turn</button> :
            <button className="fp-btn" onClick={close}>Back to table</button>}</>
        :<button className="fp-btn fp-primary" disabled={disabled} onClick={panel.kind==='help'?close:submit}>
          <Clapperboard/>{busy?'Sending…':label}</button>}
    </div>
  </dialog>;
}
