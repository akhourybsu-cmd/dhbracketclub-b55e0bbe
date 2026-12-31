import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Clapperboard, Quote, LockKeyhole, MessageCircle, PenLine, Send, X } from 'lucide-react';
import { focusName, latestBeat, spotlight } from './spotlight';
import { SceneReference, TurnPicker } from './TurnControls';
import type { StoryTurn } from './reel';
import { isWriting, type Draft, type DraftShelf } from './drafts';
import { useWritingSheet } from './useWritingSheet';
import { NpcButton, NpcWriter } from './NpcWriter';
import { Portrait } from './Art';
import { partName, type Action, type Focus, type Part, type Seat, type Table } from './table';

export type Panel =
  | { kind:'claim' | 'release' | 'profile'; id:Seat }
  | { kind:'cue' | 'share'; id:string }
  | { kind:'scene'; from?:StoryTurn }
  | { kind:'help' | 'reply' | 'focus' | 'chapter' };

const headings = {
  help:'How to play', profile:'Cast profile', claim:'Take a part', release:'Free this seat?', cue:'Release a cue',
  share:'Show the room', reply:'Your move', scene:'Change the scene', focus:'Pass the spotlight', chapter:'Write the next chapter',
};

function Help() {
  return <div className="fp-help">
    <h3>1. Catch up</h3>
    <p>Eight chapters bring three friends to Tony’s table. Read them at your pace, or go straight to the scene. You can watch without taking a seat.</p>
    <h3>2. Pick one side</h3>
    <p>Take a character to see their private brief. One more member can be game master and play the people they meet.</p>
    <h3>3. Speak or act</h3>
    <p>Look at the name up top. If it’s your turn, say a line or describe what you try. The game master answers next. You can chime in on someone else’s turn without moving the spotlight.</p>
    <h3>4. Catch the last few moves</h3>
    <p>Recap shows what changed while you were away. Tap a line to step back and forward. Only you see the replay. Live scene brings you back.</p>
    <h3>5. Direct a reply</h3>
    <p>As game master, choose Dialogue to write for someone in town. When club AI is on, AI reply drafts one line. Edit it, choose who answers next, then send.</p>
    <h3>6. At the table</h3>
    <p>An open floor means anyone in the scene can go first. Table talk is public and leaves the turn where it is. Tap the quote button while writing to reread the scene.</p>
  </div>;
}

type Mode = Draft['mode'];
// These names also satisfy the location checks on the director’s held cues.
const sets=[['horn','The Gilded Horn'],['drive','Sunrise Drive-In']] as const;
const modes: Record<Mode,string>={say:'Say',act:'Act',ooc:'Table talk',narrate:'Narrate',npc:'Dialogue'};
const hints: Record<Mode,string>={
  say:'What do you say?',act:'What do you try?',ooc:'Talk to the players out of character…',
  narrate:'What happens next?',npc:'What do they say?',
};

export function ActionSheet({table:t,panel,drafts,close,apply,busy}:{
  table:Table; panel:Panel; drafts:DraftShelf; close:()=>void; apply:(action:Action,revision:number)=>Promise<void>; busy:boolean;
}) {
  const from=panel.kind==='scene'?panel.from:undefined;
  const [draft]=useState(()=>drafts.read(panel.kind));
  const [look,setLook]=useState<'scene'|'next'|'speaker'|'ai'|null>(null);
  const turn=spotlight(t);
  const [revision,setRevision]=useState(draft?.revision ?? t.revision);
  const [error,setError]=useState('');
  const gm=t.mine==='gm';
  const present=t.mine && t.mine!=='gm' && t.scene.cast.includes(t.mine);
  const options:Mode[]=gm?['narrate','npc','ooc']:present?['say','act','ooc']:['ooc'];
  const [mode,setMode]=useState(draft?.mode ?? options[0]);
  const [body,setBody]=useState(draft?.body ?? '');
  const [place,setPlace]=useState(draft?.place ?? from?.place ?? '');
  const [question,setQuestion]=useState(draft?.question ?? from?.question ?? '');
  const [title,setTitle]=useState(draft?.title ?? '');
  const [speaker,setSpeaker]=useState(draft?.speaker ?? 'tony');
  const [cast,setCast]=useState<Part[]>(draft?.cast ?? t.scene.cast);
  const [focus,setFocus]=useState<Focus>(draft?.focus ?? (panel.kind==='focus'?t.scene.focus:'all'));
  const [confirmed,setConfirmed]=useState(false);
  const informative=panel.kind==='help'||panel.kind==='profile';
  const stale=revision!==t.revision && !informative;
  const beat=latestBeat(t);
  const {ref,editor,focusEditor}=useWritingSheet(body,draft?.cursor);
  const cue=panel.kind==='cue'?t.cards.find(c=>c.id===panel.id):null;
  const shown=panel.kind==='share'?t.cards.find(c=>c.id===panel.id)?.name ?? 'The airstrip Polaroid':'';
  const max=panel.kind==='chapter'?16000:2500;
  const needText=isWriting(panel.kind);
  const passing=panel.kind==='focus'||panel.kind==='scene'||(panel.kind==='reply' && gm && mode!=='ooc');

  const reply=panel.kind==='reply';
  const canWrite=!reply || options.includes(mode);
  const passes=mode!=='ooc' && (gm || turn.invited);
  const next=gm ? focus : 'gm';
  const handoff=passes ? next==='all' ? 'Open floor' : focusName(t,next)+(t.seats[next]?' next':' seat open')
    : mode==='ooc'?'Public · No turn change':'No turn change';
  const context=mode==='ooc' ? 'Everyone in the club can read table talk. It stays outside the story.'
    : beat ? beat.speaker+' · '+beat.body : t.scene.question;

  const saveDraft=useCallback(()=>{
    if (!isWriting(panel.kind)) return;
    if (from && !body && place===from.place && question===from.question) { drafts.save(panel.kind); return; }
    drafts.save(panel.kind, (body || title || place || question) ?
      {revision,mode,body,title,place,question,cast,focus,speaker,cursor:editor.current?.selectionStart} : undefined);
  },[drafts,panel.kind,from,revision,mode,body,title,place,question,cast,focus,speaker,editor]);

  useEffect(()=>{
    if (!needText || busy) return;
    const timer=window.setTimeout(saveDraft,180);
    const hide=()=>{ if(document.hidden) saveDraft(); };
    window.addEventListener('pagehide',saveDraft);
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener('pagehide',saveDraft);
      document.removeEventListener('visibilitychange',hide);
    };
  },[saveDraft,needText,busy]);

  function dismiss() {
    if(busy)return;
    saveDraft();
    close();
  }

  const returnToEditor=useRef(false);
  function resume() {
    setLook(null);
    returnToEditor.current=true;
  }
  useLayoutEffect(()=>{
    if (look) {
      ref.current?.querySelector<HTMLElement>('.fp-lookup')?.focus({preventScroll:true});
    } else if(returnToEditor.current) {
      returnToEditor.current=false;
      focusEditor();
    }
  },[look,focusEditor,ref]);

  function review() {
    if (stale) {
      setError('');
      setRevision(t.revision);
      if (reply) {
        setCast(t.scene.cast);
        if(focus!=='all' && (focus==='gm'||!t.scene.cast.includes(focus))) setFocus('all');
      }
    }
    resume();
  }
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
    if (disabled || stale || look || informative) return;
    setError('');
    try { await apply(action(), revision); } catch(err) {
      setError(err instanceof Error?err.message:'Couldn’t send. Try again.');
    }
  }
  const disabled= busy || !canWrite || (needText && !body.trim()) ||
    (panel.kind==='scene' && (!place.trim() || !question.trim() || !cast.length)) ||
    (panel.kind==='chapter' && !title.trim()) ||
    (panel.kind==='focus' && focus===t.scene.focus) ||
    (panel.kind==='cue' && (!confirmed || cue?.stage!=='hold'));
  const label={profile:'Back to cast',claim:'Take this part',release:'Free seat',share:'Show everyone',cue:'Release cue',
    focus:'Pass spotlight',scene:'Open scene',chapter:'Publish chapter',reply:'Send to table',help:'Got it'}[panel.kind];
  const author=mode==='npc'?t.cards.find(c=>c.id===speaker)?.name: t.mine?partName(t,t.mine):'';
  return <dialog ref={ref} className="fp-sheet" data-kind={panel.kind} aria-labelledby="fp-sheet-title"
    onCancel={e=>{e.preventDefault(); if(look)resume();else dismiss();}}>
    <div className="fp-sheet-head">
      {reply && t.mine && !look && <Portrait who={mode==='npc'?speaker==='tony'?'tony':'person':t.mine}/>}
      <div className="fp-sheet-name">
        {reply && !look && <small className="fp-draft">
          {draft?'Draft · ':''}{turn.heading}{turn.focus!=='all' && turn.focus!==t.mine?' · '+focusName(t,turn.focus):''}
        </small>}
        <h2 id="fp-sheet-title">{look==='ai'?'AI reply':look==='scene'?'The scene':look==='next'?'Who answers next?':look==='speaker'?'Who’s speaking?':reply?author:headings[panel.kind]}</h2>
      </div>
      {reply && !look && gm && !stale && !busy && <NpcButton open={()=>setLook('ai')}/>}
      {reply && !look && <button className="fp-icon" aria-label="Review scene" disabled={busy}
        onClick={()=>setLook('scene')}><Quote/></button>}
      <button className="fp-icon" aria-label="Close" disabled={busy} onClick={dismiss}><X/></button>
    </div>
    {look && <div className="fp-fields fp-lookup" tabIndex={-1}>
      {look==='ai' && gm ? <NpcWriter table={t} stale={stale} replace={!!body.trim()}
        acceptLine={(id,text)=>{setSpeaker(id);setMode('npc');setBody(text);setError('');resume();}}/> :
        look==='scene' ? <SceneReference table={t} changed={stale}/> :
        look==='speaker' ? <div className="fp-pick-turn" role="group" aria-label="Speaker">
          {t.cards.filter(c=>c.kind==='Person').map(c=>
            <button key={c.id} aria-pressed={mode==='npc' && speaker===c.id}
              onClick={()=>{setSpeaker(c.id);setMode('npc');resume();}}>
              <Portrait who={c.id==='tony'?'tony':'person'}/>{c.name}
            </button>)}
        </div> : <TurnPicker table={t} cast={cast} focus={focus} choose={id=>{setFocus(id);resume();}}/>}
    </div>}
    <fieldset className="fp-fields" hidden={!!look} disabled={busy}>
      {panel.kind==='help' && <Help/>}
      {(panel.kind==='claim'||panel.kind==='release'||panel.kind==='profile') && <>
        <div className="fp-profile" data-part={panel.id}>
          <Portrait who={panel.id}/><div><div className="fp-over">{t.seats[panel.id]||'Open seat'}</div>
          <h3>{partName(t,panel.id)}</h3></div>
        </div>
        <p>{panel.kind==='release'?'Someone else can take this part. Previous moves stay in the story.':
          panel.id==='gm'?'Play Tony and the other people in town. Decide how the world answers the players, when to release cues, and what goes into the book.':
            t.parts.find(p=>p.id===panel.id)?.about}</p>
        {panel.kind!=='profile' && <p className="fp-note"><LockKeyhole/>Each member can play only one part, even after leaving a seat.</p>}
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
        <div className="fp-options fp-modes" role="group" aria-label="Move type">
          {options.map(m=><button key={m} aria-pressed={m===mode} onMouseDown={e=>{if(document.activeElement===editor.current)e.preventDefault();}}
            onClick={()=>{
              if(m==='npc') setLook('speaker');
              else {setMode(m);focusEditor();}
            }}>{modes[m]}{m==='npc' && <ChevronDown/>}</button>)}
        </div>
        <p className="fp-context" id="fp-context">{context}</p>
      </>}
      {panel.kind==='scene' && <>
        {from && <div className="fp-pickup">
          <b>Picking up from {from.speaker}</b><p>{from.body}</p>
          Write a new opening and check the cast. Opening this scene brings everyone here. Past moves and clues stay on record.
        </div>}
        <div className="fp-sets" role="group" aria-label="Filming locations">
          {sets.map(([id,name])=><button key={id} data-location={id} aria-pressed={place===name}
            onClick={()=>setPlace(name)}>
            <span className="fp-location" aria-hidden="true"/><span>{name}</span>
          </button>)}
        </div>
        <label>Place<input placeholder="Pick a location or type your own" maxLength={90} value={place} onChange={e=>setPlace(e.target.value)}/></label>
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
      {needText && <label className="fp-writing">
        <span className="fp-writing-title">
          {mode==='say'||mode==='npc'?<MessageCircle/>:<PenLine/>}
          {panel.kind==='chapter'?'Chapter text':panel.kind==='scene'?'Opening':modes[mode]}
          <small aria-hidden="true">{body.length.toLocaleString()} / {max.toLocaleString()}</small>
        </span>
        <textarea ref={editor} value={body} readOnly={busy}
          data-reply={panel.kind==='reply'?'':undefined}
          aria-label={panel.kind==='reply'?modes[mode]+' · '+author:panel.kind==='chapter'?'Chapter text':'Opening'}
          aria-describedby={panel.kind==='reply'?'fp-context':undefined}
          onChange={e=>setBody(e.target.value)} rows={panel.kind==='chapter'?8:panel.kind==='scene'?4:2} maxLength={max}
          autoCapitalize="sentences" spellCheck
          onKeyDown={e=>{
            if(panel.kind==='reply' && e.key==='Enter' && (e.metaKey||e.ctrlKey) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if(!e.repeat)void submit();
            }
          }}
          placeholder={panel.kind==='reply'?hints[mode]:undefined}/>
      </label>}
      {panel.kind==='scene' && <label>Question for the players<textarea value={question} rows={2} maxLength={400} onChange={e=>setQuestion(e.target.value)}/></label>}
      {passing && !reply && <>
        <div className="fp-over">Who answers next?</div>
        <TurnPicker table={t} cast={cast} focus={focus} choose={setFocus}/>
      </>}
    </fieldset>
    <div className="fp-sheet-foot">
      {look ?
        <button className="fp-btn" onClick={look==='scene'?review:resume}><PenLine/>Back to writing</button>
        : stale ?
          <><p role="status">{needText?'The table changed. Your draft is safe.':'The table changed. Check the scene first.'}</p>
            {needText ? <button className="fp-btn" onClick={()=>setLook('scene')}>Review latest turn</button>
              : <button className="fp-btn" onClick={dismiss}>Back to table</button>}</>
        : <>
          {error && <p role="alert">{error}</p>}
          {!canWrite && <p role="status">You’re offstage. Keep this draft or choose Table talk to share it out of character.</p>}
          <div className="fp-submit">
            {passing && reply && <button className="fp-pass" aria-label={'Choose next turn · '+focusName(t,focus)}
              disabled={busy} onClick={()=>setLook('next')}>
              <span><small>{focus!=='all' && !t.seats[focus]?'Seat open':'Next'}</small>{focusName(t,focus)}</span><ChevronDown/>
            </button>}
            <button className="fp-btn fp-primary" disabled={disabled} aria-keyshortcuts={reply?'Control+Enter Meta+Enter':undefined}
              aria-label={reply?label:undefined} onClick={informative?dismiss:submit}>
              {reply?<Send/>:informative?<Check/>:<Clapperboard/>}
              <span>{busy?'Sending…':label}
                {reply && !passing && !busy && <small>{handoff}</small>}
              </span>
              {reply && !busy && <kbd aria-hidden="true">{/Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl'} ↵</kbd>}
            </button>
          </div>
        </>}
    </div>
  </dialog>;
}
