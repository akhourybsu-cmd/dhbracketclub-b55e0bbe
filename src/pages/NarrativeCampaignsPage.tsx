import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, CircleHelp, Clapperboard, FolderOpen, RefreshCw, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { ActionSheet, type Panel } from '@/games/flamingo/ActionSheet';
import { draftShelf, type Draft } from '@/games/flamingo/drafts';
import { StoryReel } from '@/games/flamingo/StoryReel';
import { useReel, type Reel } from '@/games/flamingo/reel';
import { spotlight } from '@/games/flamingo/spotlight';
import { Portrait } from '@/games/flamingo/Art';
import { Gallery } from '@/games/flamingo/Gallery';
import { canScreen } from '@/games/flamingo/playback';
import { RevealCut, type Cut } from '@/games/flamingo/Camera';
import { freshReveal } from '@/games/flamingo/shots';
import { bookmark } from '@/games/flamingo/bookmark';
import { Book, Reader } from '@/games/flamingo/Book';
import { Cast, File } from '@/games/flamingo/Dossier';
import { Scene, type View } from '@/games/flamingo/Scene';
import { lostAccess, useTable, type Action } from '@/games/flamingo/table';
import { discSelectionKey } from '@/lib/gameLibraries';
import { useOpening } from '@/games/flamingo/intro/useOpening';
import { Marquee } from '@/games/flamingo/intro/Marquee';
import art from '@/assets/club/narrative-rpg.webp';
import '@/games/flamingo/flamingo.css';
import '@/games/flamingo/reel.css';
import '@/games/flamingo/camera.css';
import '@/games/flamingo/intro/intro.css';

const views = [
  ['scene','Scene',Clapperboard], ['cast','Cast',Users], ['file','Case file',FolderOpen], ['book','Book',BookOpen],
] as const;

export default function NarrativeCampaignsPage() {
  const { user } = useAuth();
  const { club } = useClub();
  return <main className="fp-game">
    {club?.id && user?.id ? <Game key={club.id+':'+user.id} club={club.id} user={user.id}/> :
      <Link className="fp-btn" to="/dh-games"><ArrowLeft/> Back to DH Games</Link>}
  </main>;
}

function Game({club,user}: {club:string; user:string}) {
  const {query,send,busy}=useTable(club,user);
  const [params,setParams]=useSearchParams();
  const [panel,open]=useState<Panel|null>(null);
  const [announcement,announce]=useState('');
  const view:View=views.find(([key])=>key===params.get('view'))?.[0] ?? 'home';
  const currentTable=query.data;
  const {reel,failed,retry,acknowledge}=useReel(club,user,lostAccess(query.error)?undefined:currentTable);
  const t=useMemo(()=>currentTable?.earlier && reel
    ? {...currentTable,story:{recent:reel.turns,canPublish:!!reel.canPublish}}
    : currentTable,[currentTable,reel]);
  const seat=t?.mine ?? null;
  const tableId=t?.id ?? null;
  const drafts=useMemo(()=>draftShelf(club,user,tableId,seat),[club,user,tableId,seat]);
  const [recap,setRecap]=useState<Reel|null>(null);
  const [cut,project]=useState<Cut>();
  const pendingCut=useRef<Cut>();
  const stop=useCallback(()=>project(undefined),[]);
  useEffect(()=>{
    if(cut && (view!=='scene' || panel || recap || t?.revision!==cut.seq || query.error))stop();
    // The table receipt and router can commit in either order. Wait until
    // both the live scene and the new revision have reached the screen.
    const next=pendingCut.current;
    if(!next)return;
    if(query.error || (t && t.revision>next.seq) || seat!=='boilon'){
      pendingCut.current=undefined;
    } else if(view==='scene' && t?.revision===next.seq){
      pendingCut.current=undefined;
      if(!panel && !recap && canScreen())project(next);
    }
  },[view,panel,recap,t,seat,cut,query.error,stop]);
  const arrival=useRef(true);
  const previous=useRef(drafts);
  useEffect(()=>{
    if(previous.current!==drafts || lostAccess(query.error)) {
      previous.current.clear();
      previous.current=drafts;
      setRecap(null);
      open(null);
    }
  },[drafts,query.error]);
  useEffect(()=>{
    const resume=()=>{ if (document.hidden) arrival.current=true; };
    document.addEventListener('visibilitychange',resume);
    return ()=>document.removeEventListener('visibilitychange',resume);
  },[]);
  useEffect(()=>{
    if (view!=='scene' || !t || !arrival.current || document.hidden || query.isFetching) return;
    if (t.id && !reel && !failed) return;
    arrival.current=false;
    // Never interrupt a writer or show a recap just for changing tabs.
    if (!panel && !drafts.read('reply') && reel && (reel.unread || (t.mine && reel.seen===null && reel.turns.length))) {
      setRecap(reel);
    }
  },[t,view,panel,reel,failed,query.isFetching,drafts]);
  const turn=t && !lostAccess(query.error) ? spotlight(t) : null;
  const returnToScene=()=>{
    if(view!=='scene') go('scene');
    else {
      const step=document.getElementById('fp-next');
      step?.focus({preventScroll:true});
      step?.scrollIntoView({block:'nearest'});
    }
  };
  const home=view==='home';
  const showError=query.error && (!t || lostAccess(query.error));
  const intro=useOpening(home && !showError,discSelectionKey(club,user));
  const mark='dh:fp:book:1:'+club+':'+user;
  const current=bookmark(mark,t?.chapters.length||0);
  const chapter=view==='book'?t?.chapters.find(c=>c.number===Number(params.get('chapter'))):undefined;
  function go(screen:View) {
    if (screen==='home') arrival.current=true;
    if (screen==='scene' && view!=='home') arrival.current=false;
    setRecap(null);
    open(null);
    setParams(screen==='home'?{}:{view:screen},{replace:true});
  }
  function read(n:number) { setRecap(null); setParams({view:'book',chapter:String(n)},{replace:true}); }
  async function apply(action:Action,revision:number,remaining?:Draft) {
    const updated=await send(action,revision);
    if(panel)drafts.save(panel.kind,remaining);
    if(action.op!=='release' && action.op!=='claim') void acknowledge(Math.min(revision+1,updated.revision));
    open(null);
    if(action.op==='claim') {
      announce('Your seat is saved. Your private brief is in Cast.');
      go('cast');
    } else if(action.op==='release') {
      announce('Seat released.');
    } else if(action.op==='chapter') {
      read(updated.chapters.length);
    } else {
      announce(action.op==='narrate'?'Narration saved to the scene and Story in progress.':'Sent to the table.');
      if(action.op==='share' && canScreen() && !drafts.read('reply')){
        const id=freshReveal(t,updated);
        if(id)pendingCut.current={id,seq:updated.revision};
      }
      go('scene');
    }
  }
  if(t && chapter && !lostAccess(query.error)) return <Gallery club={club} table={t} user={user}>
    <Reader key={chapter.number} chapter={chapter} count={t.chapters.length}
      club={club} mark={mark} read={read} close={()=>go('book')} play={()=>go('scene')}/></Gallery>;
  return <><div ref={intro.cover} className={home?'fp-cover':'fp-room'} data-screening={intro.running || undefined}>
    {home && <img className="fp-poster" src={art} alt="" decoding="async"/>}
    <header className="fp-top">
      {home ? <Link className="fp-icon" to="/dh-games" aria-label="Back to DH Games"><ArrowLeft/></Link> :
        <button className="fp-icon" onClick={()=>go('home')} aria-label="Back to title"><ChevronLeft/></button>}
      {home ? <span className="fp-stamp">Velvetaine · 1984</span> : turn ?
        <button className="fp-now" data-mine={turn.invited} data-vacant={turn.vacant}
          aria-label={turn.heading+' · '+turn.who+'. '+(view==='scene'?'See what to do next':'Return to scene')}
          onClick={returnToScene}>
          {turn.focus==='all'?<Users/>:<Portrait who={turn.focus}/>}
          <span role="status" aria-atomic="true">
            <small>{turn.heading}</small><b title={turn.who}>{turn.who}</b>
          </span>
        </button> : <span className="fp-wordmark">The Flamingo <b>Protocol</b></span>}
      {home && !showError && intro.controls}
      {!home && <button className="fp-icon" onClick={()=>void query.refetch()} aria-label="Refresh table" disabled={query.isFetching}>
        <RefreshCw className={query.isFetching?'fp-spin':''}/></button>}
      <button className="fp-icon" onClick={()=>open({kind:'help'})} aria-label="How to play" disabled={!t}><CircleHelp/></button>
    </header>
    {(!t || showError) ? <div className="fp-load" role="status">
      <h2>The Flamingo Protocol</h2>
      <p>{query.error?.message || 'Opening the Gilded Horn…'}</p>
      {query.error && <button className="fp-btn" onClick={()=>void query.refetch()}>Try again</button>}
    </div> : <Gallery club={club} table={t} user={user}>
      {query.error && <button className="fp-retry" onClick={()=>void query.refetch()}>Connection lost · Reconnect</button>}
      {home ? <div className="fp-billing">
        <Marquee/>
        <p>{t.mine && turn ? <><strong>{turn.heading}</strong> · {turn.who}</> :
          'Three friends. A tape. One very expensive dinner.'}
          {t.mine && <small className="fp-return">{t.scene.place}
            {!!reel?.unread && <b> · {reel.unread} new {reel.unread===1?'move':'moves'}</b>}</small>}</p>
        <button className="fp-btn fp-primary" onClick={()=>go('scene')}>
          <Clapperboard/>{t.mine?'Return to the table':'Enter the scene'}<ArrowRight/></button>
        <button className="fp-btn" onClick={()=>current?read(current):go('book')}>
          <BookOpen/>{current?'Continue chapter '+current:'Read the book'}<ArrowRight/></button>
        <button className="fp-link" onClick={()=>go('cast')}><span className="fp-stack">{t.parts.map(p=><Portrait key={p.id} who={p.id}/>)}</span>
          {t.mine?'Your part':'Meet the cast'} · {Object.keys(t.seats).length}/4 seated</button>
      </div> : <>
        <div key={view} className="fp-content">
          {view==='scene' && <Scene table={t} drafts={drafts} open={open} go={go} read={read} club={club}
            project={project} quiet={!!(panel || recap || cut || query.error)}
            unread={reel?.unread} recap={reel?()=>setRecap(reel):undefined}
            acknowledge={reel && !recap && !cut && !panel && reel.seen!==t.revision?acknowledge:undefined}
            retryReel={failed?()=>void retry():undefined}/>}
          {view==='cast' && <Cast table={t} open={open} play={()=>go('scene')}/>}
          {view==='file' && <File table={t} open={open}/>}
          {view==='book' && <Book club={club} table={t} mark={mark} read={read}/>}
        </div>
        <nav aria-label="Campaign" className="fp-tabs">
          {views.map(([id,label,Icon])=><button key={id} aria-current={id===view?'page':undefined} onClick={()=>go(id)}>
            <Icon/>{label}
          </button>)}
        </nav>
      </>}
      {recap && view==='scene' && !panel && <StoryReel club={club} table={t} reel={recap}
        draft={!!drafts.read('reply')} read={read} close={()=>setRecap(null)}
        revisit={t.mine==='gm' && !drafts.read('scene') ? move=>{
          setRecap(null);
          open({kind:'scene',from:move});
        } : undefined}
        live={revision=>{setRecap(null);returnToScene();void acknowledge(revision);}}
        act={()=>{
          setRecap(null);
          void acknowledge();
          if(t.mine) open({kind:'reply'}); else go('cast');
        }}/>}
      <span role="status" className="sr-only">{announcement}</span>
      {cut && cut.seq===t.revision && view==='scene' && !panel && !recap && !query.error &&
        <RevealCut id={cut.id} place={t.scene.place} close={stop}/>}
      {panel && (t.mine || panel.kind==='help' || panel.kind==='profile' || panel.kind==='claim' || (panel.kind==='release' && t.admin)) && <ActionSheet club={club} key={panel.kind+':'+(t.mine??'watch')} table={t} panel={panel} drafts={drafts} close={()=>open(null)} apply={apply} busy={busy} refresh={()=>query.refetch()}/>}
    </Gallery>}
  </div>{intro.movie}</>;
}
