import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, CircleHelp, Clapperboard, FolderOpen, RefreshCw, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { ActionSheet, type Panel } from '@/games/flamingo/ActionSheet';
import { draftShelf } from '@/games/flamingo/drafts';
import { spotlight } from '@/games/flamingo/spotlight';
import { Portrait } from '@/games/flamingo/Art';
import { bookmark } from '@/games/flamingo/bookmark';
import { Book, Reader } from '@/games/flamingo/Book';
import { Cast, File } from '@/games/flamingo/Dossier';
import { Scene, type View } from '@/games/flamingo/Scene';
import { lostAccess, useTable, type Action } from '@/games/flamingo/table';
import art from '@/assets/club/narrative-rpg.webp';
import '@/games/flamingo/flamingo.css';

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
  const t=query.data;
  const seat=t?.mine ?? null;
  const tableId=t?.id ?? null;
  const drafts=useMemo(()=>draftShelf(club,user,tableId,seat),[club,user,tableId,seat]);
  const previous=useRef(drafts);
  useEffect(()=>{
    if(previous.current!==drafts || lostAccess(query.error)) {
      previous.current.clear();
      previous.current=drafts;
      open(null);
    }
  },[drafts,query.error]);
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
  const mark='dh:fp:book:1:'+club+':'+user;
  const current=bookmark(mark,t?.chapters.length||0);
  const chapter=view==='book'?t?.chapters.find(c=>c.number===Number(params.get('chapter'))):undefined;
  function go(screen:View) {
    open(null);
    setParams(screen==='home'?{}:{view:screen},{replace:true});
  }
  function read(n:number) { setParams({view:'book',chapter:String(n)},{replace:true}); }
  async function apply(action:Action,revision:number) {
    const updated=await send(action,revision);
    if(panel)drafts.save(panel.kind);
    open(null);
    if(action.op==='claim') {
      announce('Your seat is saved. Your private brief is in Cast.');
      go('cast');
    } else if(action.op==='release') {
      announce('Seat released.');
    } else if(action.op==='chapter') {
      read(updated.chapters.length);
    } else {
      announce('Sent to the table.');
      go('scene');
    }
  }
  if(t && chapter && !lostAccess(query.error)) return <Reader key={chapter.number} chapter={chapter} count={t.chapters.length}
    club={club} mark={mark} read={read} close={()=>go('book')} play={()=>go('scene')}/>;
  const showError=query.error && (!t || lostAccess(query.error));
  return <div className={home?'fp-cover':'fp-room'}>
    {home && <img className="fp-poster" src={art} alt="" fetchPriority="high"/>}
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
      {!home && <button className="fp-icon" onClick={()=>void query.refetch()} aria-label="Refresh table" disabled={query.isFetching}>
        <RefreshCw className={query.isFetching?'fp-spin':''}/></button>}
      <button className="fp-icon" onClick={()=>open({kind:'help'})} aria-label="How to play" disabled={!t}><CircleHelp/></button>
    </header>
    {(!t || showError) ? <div className="fp-load" role="status">
      <h2>The Flamingo Protocol</h2>
      <p>{query.error?.message || 'Opening the Gilded Horn…'}</p>
      {query.error && <button className="fp-btn" onClick={()=>void query.refetch()}>Try again</button>}
    </div> : <>
      {query.error && <button className="fp-retry" onClick={()=>void query.refetch()}>Connection lost · Reconnect</button>}
      {home ? <div className="fp-billing">
        <h1><span>The </span>Flamingo <b>Protocol</b></h1>
        <p>{t.mine && turn ? <><strong>{turn.heading}</strong> · {turn.who}</> :
          'Three friends. A tape. One very expensive dinner.'}</p>
        <button className="fp-btn fp-primary" onClick={()=>go('scene')}>
          <Clapperboard/>{t.mine?'Return to the table':'Enter the scene'}<ArrowRight/></button>
        <button className="fp-btn" onClick={()=>current?read(current):go('book')}>
          <BookOpen/>{current?'Continue chapter '+current:'Read the book'}<ArrowRight/></button>
        <button className="fp-link" onClick={()=>go('cast')}><span className="fp-stack">{t.parts.map(p=><Portrait key={p.id} who={p.id}/>)}</span>
          {t.mine?'Your part':'Meet the cast'} · {Object.keys(t.seats).length}/4 seated</button>
      </div> : <>
        <div key={view} className="fp-content">
          {view==='scene' && <Scene table={t} drafts={drafts} open={open} go={go} read={read} club={club}/>}
          {view==='cast' && <Cast table={t} open={open} play={()=>go('scene')}/>}
          {view==='file' && <File table={t} open={open}/>}
          {view==='book' && <Book table={t} mark={mark} read={read}/>}
        </div>
        <nav aria-label="Campaign" className="fp-tabs">
          {views.map(([id,label,Icon])=><button key={id} aria-current={id===view?'page':undefined} onClick={()=>go(id)}>
            <Icon/>{label}
          </button>)}
        </nav>
      </>}
      <span role="status" className="sr-only">{announcement}</span>
      {panel && (t.mine || panel.kind==='help' || panel.kind==='profile' || panel.kind==='claim' || (panel.kind==='release' && t.admin)) && <ActionSheet key={panel.kind+':'+(t.mine??'watch')} table={t} panel={panel} drafts={drafts} close={()=>open(null)} apply={apply} busy={busy}/>}
    </>}
  </div>;
}
