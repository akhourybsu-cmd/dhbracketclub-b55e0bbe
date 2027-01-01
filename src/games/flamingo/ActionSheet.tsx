import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Clapperboard, Quote, LockKeyhole, MessageCircle, PenLine, Send, X } from 'lucide-react';
import { DictationButton } from '@/components/requests/DictationButton';
import { useClubAI } from '@/hooks/useClubAI';
import { isAiConfigured } from '@/lib/narrative/aiService';
import { addSpeech, requestEdit, type Edit } from './writing';
import { focusName, latestBeat, spotlight } from './spotlight';
import { SceneReference, TurnPicker } from './TurnControls';
import type { StoryTurn } from './reel';
import { isWriting, replyKey, savedReply, type Draft, type DraftShelf, type ReplyDraft } from './drafts';
import { useWritingSheet } from './useWritingSheet';
import { NpcButton, NpcWriter } from './NpcWriter';
import { ChangeEditor, Memory, StoryClock } from './Continuity';
import { changeNames } from './ledger';
import { NarratorReview } from './NarratorReview';
import { refineNarration, type NarrationResult } from './narration';
import { StoryLog } from './StoryLog';
import { Portrait } from './Art';
import { availableShots, isProp, isShot, townFace } from './shots';
import { Still } from './Gallery';
import { ShotPicker } from './ShotPicker';
import { PlaybackSettings } from './Camera';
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
    <h3>Scene playback</h3>
    <PlaybackSettings/>
    <h3>1. Catch up</h3>
    <p>Eight chapters bring three friends to Tony’s table. Read them at your pace, or go straight to the scene. You can watch without taking a seat.</p>
    <h3>2. Pick one side</h3>
    <p>Take a character to see their private brief. One more member can be game master and play the people they meet.</p>
    <h3>3. Speak or act</h3>
    <p>Look at the name up top. If it’s your turn, say a line or describe what you try. The game master answers next. You can chime in on someone else’s turn without moving the spotlight.</p>
    <h3>4. Catch the last few moves</h3>
    <p>Recap shows what changed while you were away. Tap a line to step back and forward. Only you see the replay. Live scene brings you back.</p>
    <h3>5. Direct a reply</h3>
    <p>As game master, type or dictate what should happen in Narrate. Choose who answers next. Refine narration checks names and continuity before you approve the public text. Only the version you send enters the scene and the Book’s Story in progress.</p>
    <p>Choose Dialogue to speak for someone in town. AI reply drafts one line in their voice.</p>
    <h3>Continuity</h3>
    <p>Open Case file for your character’s evidence history. A display, a report and a recording establish different things. Use Say for dialogue or a bluff. Use Act for something you try.</p>
    <p>In Narrate, open Record a story change to log listeners, transfer an item, confirm a fact, or track a private question. Keep each change with the turn that establishes it. The final text is checked again when sent.</p>
    <h3>6. In your own words</h3>
    <p>Table talk, narration and each town character keep separate drafts. Switching between Say and Act keeps the same line.</p>
    <p>Tap the mic to dictate, then stop to review. Your browser may process speech online. DH Club gets only text. You can also use the mic on your keyboard.</p>
    <p>With club AI on, other story drafts get a punctuation and spacing check. Review any changes or send the original. Table talk skips the check.</p>
    <h3>7. At the table</h3>
    <p>An open floor means anyone in the scene can go first. Table talk is public and leaves the turn where it is. Tap the quote button while writing to reread the scene.</p>
  </div>;
}

type Mode = Draft['mode'];
// These names also satisfy the location checks on the director’s held cues.
const sets=[['horn','The Gilded Horn'],['drive','Sunrise Drive-In']] as const;
const modes: Record<Mode,string>={say:'Say',act:'Act',ooc:'Table talk',narrate:'Narrate',npc:'Dialogue'};
const hints: Record<Mode,string>={
  say:'What do you say?',act:'What do you try?',ooc:'Talk to the players out of character…',
  narrate:'Describe what happens, who’s involved and what to leave open…',npc:'What do they say?',
};

export function ActionSheet({table:t,panel,drafts,close,apply,busy,refresh,club}:{
  club:string;
  table:Table; panel:Panel; drafts:DraftShelf; close:()=>void; refresh:()=>Promise<unknown>; apply:(action:Action,revision:number,remaining?:Draft)=>Promise<void>; busy:boolean;
}) {
  const from=panel.kind==='scene'?panel.from:undefined;
  const [draft]=useState(()=>drafts.read(panel.kind));
  const [look,setLook]=useState<'scene'|'next'|'speaker'|'ai'|'edit'|null>(null);
  const turn=spotlight(t);
  const [revision,setRevision]=useState(draft?.revision ?? t.revision);
  const [error,setError]=useState('');
  const gm=t.mine==='gm';
  const present=t.mine && t.mine!=='gm' && t.scene.cast.includes(t.mine);
  const options:Mode[]=gm?['narrate','npc','ooc']:present?['say','act','ooc']:['ooc'];
  const [mode,setMode]=useState(draft?.mode ?? options[0]);
  const [other,setOther]=useState<ReplyDraft[]>(()=>draft?.other ?? []);
  const [body,setBody]=useState(draft?.body ?? '');
  const [place,setPlace]=useState(draft?.place ?? from?.place ?? '');
  const [question,setQuestion]=useState(draft?.question ?? from?.question ?? '');
  const [title,setTitle]=useState(draft?.title ?? '');
  const [speaker,setSpeaker]=useState(draft?.speaker ?? 'tony');
  const [shot,setShot]=useState(draft?.shot ?? '');
  const [cast,setCast]=useState<Part[]>(draft?.cast ?? t.scene.cast);
  const keepTurn=panel.kind==='focus' || (gm && panel.kind==='reply' && t.scene.focus!=='gm');
  const [focus,setFocus]=useState<Focus>(draft?.focus ?? (keepTurn?t.scene.focus:'all'));
  const [change,setChange]=useState(draft?.event);
  const [contact,setContact]=useState(draft?.contact);
  const [recording,setRecording]=useState(!!draft?.recording);
  const [moment,setMoment]=useState(draft?.moment);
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
  const {aiEnabled,loading:loadingAI}=useClubAI(needText && isAiConfigured());
  const useAI=isAiConfigured() && aiEnabled;
  const storyMode=panel.kind==='chapter'||panel.kind==='scene'?panel.kind:reply && mode!=='ooc'?mode:null;
  const [listening,setListening]=useState(false);
  const speech=useRef({body,cursor:0,end:0});
  const [checking,setChecking]=useState(false);
  const narrating=gm && reply && mode==='narrate';
  const [edit,setEdit]=useState<Edit | NarrationResult | {manual:true}>();
  const [override,setOverride]=useState(false);
  const [original,setOriginal]=useState(false);
  const pending=useRef<AbortController>();
  const locked=busy || checking || listening;
  useLayoutEffect(()=>()=>{
    pending.current?.abort();
    pending.current=undefined;
  },[t.id,t.revision]);
  useLayoutEffect(()=>{
    if (!stale) return;
    setChecking(false);
    if (look==='edit') setLook(null);
  },[look,stale]);

  function listen(active:boolean) {
    const input=editor.current;
    if (active && input) {
      setError('');
      speech.current={body,cursor:input.selectionStart,end:input.selectionEnd};
      input.blur();
    }
    setListening(active);
  }
  function dictate(phrase:string) {
    const current=speech.current;
    const updated=addSpeech(current.body,current.cursor,current.end,phrase,max);
    if (!updated) {
      setError('That phrase won’t fit. Shorten your draft and dictate it again.');
      return;
    }
    speech.current={...updated,end:updated.cursor};
    setBody(updated.body);
  }
  useLayoutEffect(()=>{
    if (listening && editor.current) {
      const pos=speech.current.cursor;
      editor.current.setSelectionRange(pos,pos);
      if (pos===body.length) editor.current.scrollTop=editor.current.scrollHeight;
    }
  },[listening,body,editor]);

  const canWrite=!reply || options.includes(mode);
  const passes=mode!=='ooc' && (gm || turn.invited);
  const next=gm ? focus : 'gm';
  const handoff=passes ? next==='all' ? 'Open floor' : focusName(t,next)+(t.seats[next]?' next':' seat open')
    : mode==='ooc'?'Public · No turn change':'No turn change';
  const context=mode==='ooc' ? 'Everyone in the club can read table talk. It stays outside the story.'
    : beat ? beat.speaker+' · '+beat.body : t.scene.question;

  const fields=useCallback(():ReplyDraft=>({
    revision,mode,body,title,place,question,cast,focus,speaker,shot,
    event:change,contact,recording,moment,cursor:editor.current?.selectionStart,
  }),[revision,mode,body,title,place,question,cast,focus,speaker,shot,editor,change,contact,recording,moment]);
  const findReply=(next:Mode,id=speaker)=>other.find(d=>replyKey(d.mode,d.speaker)===replyKey(next,id));
  const nextCaret=useRef<number>();
  function switchTo(next:Mode,id=speaker,line?:string) {
    const key=replyKey(next,id);
    if(replyKey(mode,speaker)!==key) {
      const stored=findReply(next,id);
      const rest=other.filter(d=>replyKey(d.mode,d.speaker)!==key);
      setOther(body ? [fields(),...rest] : rest);
      setRevision(line!==undefined?t.revision:stored?.revision ?? t.revision);
      setBody(line ?? stored?.body ?? '');
      setChange(line!==undefined?undefined:stored?.event);
      setContact(line!==undefined?undefined:stored?.contact);
      setRecording(line===undefined&&!!stored?.recording);
      setShot(line!==undefined?'':stored?.shot??'');
      setCast(line!==undefined?t.scene.cast:stored?.cast ?? t.scene.cast);
      const fallback=t.scene.focus==='gm'?'all':t.scene.focus;
      setFocus(line!==undefined?focus:stored?.focus ?? (stale?fallback:focus));
      nextCaret.current=line?.length ?? stored?.cursor ?? stored?.body.length ?? 0;
    } else if(line!==undefined) {
      setRecording(false);setContact(undefined);
      setBody(line);
      nextCaret.current=line.length;
    }
    setSpeaker(id);
    setMode(next);
    setError('');
    if(look)resume();
    else focusEditor();
  }
  useLayoutEffect(()=>{
    if(look || nextCaret.current===undefined || !editor.current)return;
    editor.current.setSelectionRange(nextCaret.current,nextCaret.current);
    nextCaret.current=undefined;
  },[mode,speaker,body,look,editor]);

  const saveDraft=useCallback(()=>{
    if (!isWriting(panel.kind)) return;
    if (from && !body && place===from.place && question===from.question) { drafts.save(panel.kind); return; }
    drafts.save(panel.kind,reply?savedReply(fields(),other):(body || title || place || question)?fields():undefined);
  },[drafts,panel.kind,from,body,title,place,question,fields,other,reply]);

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
    pending.current?.abort();
    saveDraft();
    close();
  }

  const returnToEditor=useRef(false);
  function resume() {
    if (busy) return;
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
      setContact(undefined);setRecording(false);
      if (reply) {
        setCast(t.scene.cast);
        if(focus!=='all' && (focus==='gm'||!t.scene.cast.includes(focus))) setFocus('all');
      }
    }
    resume();
  }
  function action():Action {
    const framing=isShot(shot)&&availableShots(t,panel.kind==='chapter').includes(shot)?{shot}:{};
    switch(panel.kind) {
      case 'claim': case 'release': return {op:panel.kind,part:panel.id};
      case 'cue': return {op:'cue',card:panel.id,confirmed:true};
      case 'share': return {op:'share',card:panel.id};
      case 'focus': return {op:'focus',part:focus};
      case 'scene': return {op:'scene',body,place,question,cast,part:focus,moment};
      case 'chapter': return {op:'chapter',title,body,...framing};
      default: return mode==='npc'?{op:mode,body,part:focus,card:speaker,...framing,contact,recording}
        : mode==='narrate'?{op:mode,body,part:focus,...framing,event:change}:{op:mode,body};
    }
  }
  async function post(text=body) {
    if (disabled || stale || informative) return;
    const move=action();
    setError('');
    try { await apply('body' in move ? {...move,body:text} : move,revision,reply?savedReply(undefined,other):undefined); } catch(err) {
      setError(err instanceof Error?err.message:'Couldn’t send. Try again.');
    }
  }
  async function submit(retry=false) {
    if (disabled || stale || (look && !retry) || informative || pending.current) return;
    setOverride(false);
    setOriginal(false);
    if (narrating && (!useAI || !t.id)) {
      setEdit({manual:true}); setLook('edit');
      return;
    }
    if (!storyMode || !useAI || !t.id) return post();
    const job=new AbortController();
    pending.current=job;
    saveDraft();
    setChecking(true);
    setError('');
    if(retry)setLook(null);
    try {
      const result=narrating ? await refineNarration(t,focus,body,job.signal)
        : await requestEdit(t.id,revision,storyMode,body,job.signal);
      // A change of cast can remove writing permission before the revision
      // check. Refresh on that response too and keep the draft off the wire.
      if (!job.signal.aborted && 'failure' in result && result.refresh) await refresh();
      if (job.signal.aborted) return;
      if ('changed' in result) {
        setError('The scene changed. Check the latest turn first.');
        await refresh();
      } else if (!narrating && 'cleaned' in result && !result.issues?.length && result.cleaned===body.trim()) {
        await post();
      } else {
        setEdit(result);
        setLook('edit');
      }
    } finally {
      job.abort();
      if (pending.current===job) {
        pending.current=undefined;
        setChecking(false);
      }
    }
  }
  const disabled= locked || (storyMode && isAiConfigured() && loadingAI) || !canWrite || (needText && !body.trim()) ||
    (panel.kind==='scene' && (!place.trim() || !question.trim() || !cast.length)) ||
    (panel.kind==='chapter' && !title.trim()) ||
    (panel.kind==='focus' && focus===t.scene.focus) ||
    (panel.kind==='cue' && (!confirmed || cue?.stage!=='hold'));
  const label={profile:'Back to cast',claim:'Take this part',release:'Free seat',share:'Show everyone',cue:'Release cue',
    focus:'Pass spotlight',scene:'Open scene',chapter:'Publish chapter',
    reply:narrating?(useAI?'Refine narration':'Review narration'):'Send to table',help:'Got it'}[panel.kind];
  const preview=look==='edit' && edit && 'review' in edit ? edit.review : undefined;
  const showOriginal=original || !preview;
  const shots=gm && (panel.kind==='chapter'||(reply && (mode==='npc'||narrating))) &&
    <ShotPicker table={t} disabled={locked||stale} shot={shot} choose={setShot}
      suggestion={showOriginal?undefined:preview.shot} chapter={panel.kind==='chapter'}
      speaker={mode==='npc'?speaker:undefined}/>;
  const picker=<>{shots}
    {look==='edit'&&narrating&&change&&<p className="fp-prompt">Record with this turn · {changeNames[change.kind]}{change.detail?' · '+change.detail:''}</p>}
  </>;
  const author=mode==='npc'?t.cards.find(c=>c.id===speaker)?.name: t.mine?partName(t,t.mine):'';
  return <dialog ref={ref} className="fp-sheet" data-kind={panel.kind} aria-labelledby="fp-sheet-title"
    onCancel={e=>{e.preventDefault(); if(look)resume();else dismiss();}}>
    <div className="fp-sheet-head">
      {reply && t.mine && !look && <Portrait who={mode==='npc'?townFace(speaker):t.mine}/>}
      <div className="fp-sheet-name">
        {reply && !look && <small className="fp-draft">
          {draft?'Draft · ':''}{turn.heading}{turn.focus!=='all' && turn.focus!==t.mine?' · '+focusName(t,turn.focus):''}
        </small>}
        <h2 id="fp-sheet-title">{look==='edit'?(narrating?'Review narration':'Check your line'):look==='ai'?'AI reply':look==='scene'?'The scene':look==='next'?'Who answers next?':look==='speaker'?'Who’s speaking?':reply?author:headings[panel.kind]}</h2>
      </div>
      {reply && !look && gm && !stale && !locked && useAI && !loadingAI && <NpcButton open={()=>setLook('ai')}/>}
      {reply && !look && <button className="fp-icon" aria-label="Review scene" disabled={locked}
        onClick={()=>setLook('scene')}><Quote/></button>}
      <button className="fp-icon" aria-label="Close" disabled={busy} onClick={dismiss}><X/></button>
    </div>
    {look && <div className="fp-fields fp-lookup" tabIndex={-1}>
      {look==='edit' && edit && narrating ? preview && !showOriginal ?
        <NarratorReview review={preview} original={body} handoff={handoff} busy={busy}
          confirmed={override} confirm={setOverride} clarifyDirection={resume} retry={()=>void submit(true)}
          revise={text=>{setBody(text);resume();}} camera={picker}/> :
        <div className="fp-copy fp-narrator">
          {'failure' in edit && <p role="status">{edit.failure}</p>}
          <div className="fp-over">Your exact words</div>
          <p className="fp-edited">{body}</p>
          <p className="fp-edit-next">Your exact words will be checked against recorded events when you send.</p>
          <p>{handoff}</p>
          {picker}
          {'failure' in edit && <button disabled={busy} onClick={()=>void submit(true)}>Try again</button>}
        </div>
      : look==='edit' && edit ? <div className="fp-copy">
        <div className="fp-over">{reply?author:panel.kind==='chapter'?title:place}</div>
        {'cleaned' in edit ? <>
          {!!edit.issues?.length&&<div className="fp-concern" role="status">
            <strong>Check continuity</strong>
            {edit.issues.map(({message,source},i)=><div key={i}><p>{message}</p>
              <details><summary>{source.label}</summary><p>{source.text}</p></details></div>)}
            <label className="fp-check"><input type="checkbox" checked={override} onChange={e=>setOverride(e.target.checked)}/>
              I’ve checked the cited material. The server will verify recorded events when I send.
            </label>
          </div>}
          <p className="fp-edited">{edit.cleaned}</p>
          <details><summary>Compare original</summary><p>{body}</p></details>
          <button disabled={busy} onClick={()=>{setBody(edit.cleaned);resume();}}><PenLine/>Edit this version</button>
        </> : <>
          {'failure' in edit && <p role="status">{edit.failure}</p>}
          <p className="fp-edited">{body}</p>
        </>}
        <p className="fp-edit-next">{reply?handoff:label}</p>
        {picker}
      </div> : look==='ai' && gm ? <NpcWriter table={t} stale={stale}
        replace={id=>mode==='npc' && id===speaker?!!body.trim():!!findReply('npc',id)}
        acceptLine={(id,text)=>switchTo('npc',id,text)}/> :
        look==='scene' ? <SceneReference table={t} changed={stale}/> :
        look==='speaker' ? <div className="fp-pick-turn" role="group" aria-label="Speaker">
          {t.cards.filter(c=>c.kind==='Person' && c.stage!=='hold').map(c=>
            <button key={c.id} aria-pressed={mode==='npc' && speaker===c.id}
              onClick={()=>switchTo('npc',c.id)}>
              <Portrait who={townFace(c.id)}/>{c.name}
            </button>)}
        </div> : <TurnPicker table={t} cast={cast} focus={focus} choose={id=>{setFocus(id);resume();}}/>}
    </div>}
    <div className="fp-fields fp-compose" hidden={!!look}><fieldset className="fp-form" disabled={busy || checking}
      onChange={()=>{if(error)setError('');}}>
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
      {panel.kind==='share' && <>{isProp(panel.id) && <Still id={panel.id}/>}<h3>{shown}</h3>
        <p>{panel.id==='polaroid'?'The room will see the man beside Catalina and the initials E.L.':
          panel.id==='ring'?'You’ll show the cassette. Nobody knows yet what it plays.':'Everyone present will see the photograph.'}</p>
        <p>Once shown, it stays in the club’s record.</p></>}
      {panel.kind==='reply' && <>
        <div className="fp-options fp-modes" role="group" aria-label="Move type">
          {options.map(m=><button key={m} disabled={listening} aria-pressed={m===mode} onMouseDown={e=>{if(document.activeElement===editor.current)e.preventDefault();}}
            onClick={()=>{
              if(m==='npc') setLook('speaker');
              else switchTo(m);
            }}>{modes[m]}{m==='npc' && <ChevronDown/>}</button>)}
        </div>
        <p className="fp-context" id="fp-context">{context}</p>
        {mode==='npc'&&t.continuity&&speaker==='donnie'&&<label className="fp-check">
          <input type="checkbox" checked={recording} onChange={e=>setRecording(e.target.checked)}/>
          This is an excerpt from Donnie’s recording. It cannot answer the room.
        </label>}
        {mode==='npc'&&t.continuity?.contacts[speaker]==='away'&&<label className="fp-record-label">How do they join?
          <select className="fp-record-select" value={contact??''} onChange={e=>setContact(e.target.value==='here'?'here':e.target.value==='phone'?'phone':undefined)}>
            <option value="">Choose contact</option><option value="here">Arrive in the room</option><option value="phone">Call the room</option>
          </select></label>}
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
        <p>Chapter {t.chapters.length+1} becomes part of the club’s book. The original turns stay in the transcript.</p>
        <StoryLog table={t} club={club}/>
        <Memory table={t} chapter/>
        <label>Chapter title<input maxLength={100} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        {!look && picker}
      </>}
      {needText && <div className="fp-writing">
        <span className="fp-writing-title">
          {mode==='say'||mode==='npc'?<MessageCircle/>:<PenLine/>}
          {panel.kind==='chapter'?'Chapter text':panel.kind==='scene'?'Opening':modes[mode]}
          {storyMode && <span className="fp-ai-hint" id="fp-edit-hint">{loadingAI?'':useAI?(narrating?'Names & continuity':'AI checks on send'):'Story rules on'}</span>}
          <small aria-hidden="true">{body.length.toLocaleString()} / {max.toLocaleString()}</small>
        </span>
        <div className="fp-voice">
          <textarea ref={editor} value={body} readOnly={locked}
            data-reply={panel.kind==='reply'?'':undefined}
            aria-label={panel.kind==='reply'?modes[mode]+' · '+author:panel.kind==='chapter'?'Chapter text':'Opening'}
            aria-describedby={[reply?'fp-context':'',storyMode?'fp-edit-hint':''].join(' ').trim()}
            onChange={e=>setBody(e.target.value)} rows={panel.kind==='chapter'?8:panel.kind==='scene'?4:2} maxLength={max}
            autoCapitalize="sentences" spellCheck
            onKeyDown={e=>{
              if(panel.kind==='reply' && e.key==='Enter' && (e.metaKey||e.ctrlKey) && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if(!e.repeat)void submit();
              }
            }}
            placeholder={narrating && !useAI?'What happens next?':panel.kind==='reply'?hints[mode]:undefined}/>
          <DictationButton compact onTranscript={dictate} onListeningChange={listen} disabled={busy || checking || !!look}/>
        </div>
        {narrating && useAI && <p className="fp-narrator-help">Type or dictate rough directions. You’ll review the story text before anyone sees it.</p>}
      </div>}
      {reply && narrating && <ChangeEditor table={t} value={change} change={setChange}/>}
      {panel.kind==='scene' && t.continuity && <StoryClock moment={moment} change={setMoment}/>}
      {reply && !look && picker}
      {panel.kind==='scene' && <label>Question for the players<textarea value={question} rows={2} maxLength={400} onChange={e=>setQuestion(e.target.value)}/></label>}
      {passing && !reply && <>
        <div className="fp-over">Who answers next?</div>
        <TurnPicker table={t} cast={cast} focus={focus} choose={setFocus}/>
      </>}
    </fieldset></div>
    <div className="fp-sheet-foot">
      {look==='edit' && edit && narrating ? <>
        {error && <p role="alert">{error}</p>}
        <div className="fp-submit fp-copy-controls">
          <button className="fp-btn" disabled={busy} onClick={resume}>Back</button>
          {preview && <button className="fp-btn" disabled={busy} onClick={()=>{
            setOriginal(!original);setOverride(false);setError('');
            ref.current?.querySelector('.fp-lookup')?.scrollTo(0,0);
          }}>{original?'AI review':'Use original'}</button>}
          {showOriginal ? <button className="fp-btn fp-primary" disabled={disabled} onClick={()=>void post()}>Send original</button>
            : preview?.draft && <button className="fp-btn fp-primary"
              disabled={disabled || (!!preview.issues.length && !override)}
              onClick={()=>void post(preview.draft)}>Send narration</button>}
        </div>
      </> : look==='edit' && edit ? <>
        {error && <p role="alert">{error}</p>}
        <div className="fp-submit fp-copy-controls">
          <button className="fp-btn" disabled={busy} onClick={resume}>Back</button>
          <button className={'fp-btn'+('cleaned' in edit?'':' fp-primary')} disabled={disabled||('cleaned' in edit&&!!edit.issues?.length&&!override)} onClick={()=>void post()}>Send original</button>
          {'cleaned' in edit && <button className="fp-btn fp-primary" disabled={disabled||(!!edit.issues?.length&&!override)}
            onClick={()=>void post(edit.cleaned)}>Send edit</button>}
        </div>
      </> : look ?
        <button className="fp-btn" onClick={look==='scene'?review:resume}><PenLine/>Back to writing</button>
        : stale ?
          <><p role="status">{needText?'The table changed. Your draft is safe.':'The table changed. Check the scene first.'}</p>
            {needText ? <button className="fp-btn" onClick={()=>setLook('scene')}>Review latest turn</button>
              : <button className="fp-btn" onClick={dismiss}>Back to table</button>}</>
        : <>
          {error && <p role="alert">{error}</p>}
          {!canWrite && <p role="status">You’re offstage. Your draft is saved. Switch to Table talk to write a separate message.</p>}
          <div className="fp-submit">
            {passing && reply && <button className="fp-pass" aria-label={'Choose next turn · '+focusName(t,focus)}
              disabled={locked} onClick={()=>setLook('next')}>
              <span><small>{focus!=='all' && !t.seats[focus]?'Seat open':'Next'}</small>{focusName(t,focus)}</span><ChevronDown/>
            </button>}
            <button className="fp-btn fp-primary" disabled={disabled} aria-keyshortcuts={reply?'Control+Enter Meta+Enter':undefined}
              aria-label={reply?label:undefined} onClick={informative?dismiss:()=>void submit()}>
              {reply?<Send/>:informative?<Check/>:<Clapperboard/>}
              <span aria-live="polite">{checking && !busy?(narrating?'Checking story…':'Checking…'):busy?'Sending…':label}
                {reply && !passing && !busy && <small>{handoff}</small>}
              </span>
              {reply && !busy && <kbd aria-hidden="true">{/Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl'} ↵</kbd>}
            </button>
          </div>
        </>}
    </div>
  </dialog>;
}
