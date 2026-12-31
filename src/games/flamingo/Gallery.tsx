import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Scope, usePlate, type View } from './plates';
import { Film, RotateCcw, ScanEye, ZoomIn, ZoomOut, X } from 'lucide-react';
import { locationArt } from './reel';
import { isActor, isProp, shotNames, visible, type Actor, type Prop, type Shot } from './shots';
import type { Table } from './table';

export function Gallery({club,user,table,children}:View & {children:ReactNode}){
  return <Scope.Provider value={{club,user,table}}>{children}</Scope.Provider>;
}

function Plate({id}:{id:Prop|Actor}){
  const {data}=usePlate(id);
  if(data)return <img src={data.src} alt=""/>;
  return isActor(id)?<i className="fp-location"/>:<Film/>;
}

export function Still({id,place,decorative=true}:{id:Shot;place?:string;decorative?:boolean}) {
  const scope=useContext(Scope);
  const location=id==='room'?locationArt(place??scope?.table.scene.place??''):id;
  return <span className="fp-still" data-shot={id} data-location={location}
    role={decorative?undefined:'img'} aria-label={decorative?undefined:shotNames[id]} aria-hidden={decorative||undefined}>
    {scope && (isActor(id)||isProp(id))?<Plate id={id}/>:<i className="fp-location"/>}
  </span>;
}

export function Evidence({id,compact=false}:{id:Prop;compact?:boolean}){
  const scope=useContext(Scope);
  const [open,setOpen]=useState(false);
  if(!scope || !visible(scope.table,id))return null;
  return <>
    <button className={'fp-evidence'+(compact?' fp-mini':'')} aria-label={'Inspect '+shotNames[id]} onClick={()=>setOpen(true)}>
      <Still id={id}/>
      <span><b>{shotNames[id]}</b><span><ScanEye/>Inspect</span></span>
    </button>
    {open && <Inspector key={id} id={id} table={scope.table} close={()=>setOpen(false)}/>}
  </>;
}

function Inspector({id,table,close}:{id:Prop;table:Table;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [back,flip]=useState(false);
  const [zoom,enlarge]=useState(false);
  const {data,isError,refetch}=usePlate(id);
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  const card=table.cards.find(c=>c.id===id);
  const caption=back && data?.back ? data.back : data?.front ?? (id==='palm'?'The cassette from Boilón’s ring.':
    id==='polaroid'?'A young Catalina beside a man who resembles Klassic. Signed E.L.':
    id==='warning'?'A warning in lipstick on a dinner napkin.':card?.text);
  return <dialog className="fp-sheet fp-inspection" aria-labelledby="fp-evidence-title" ref={dialog}
    onCancel={e=>{e.preventDefault();e.stopPropagation();close();}}>
    <header className="fp-sheet-head">
      <div className="fp-sheet-name"><small className="fp-over">Case file · Inspect</small>
        <h2 id="fp-evidence-title">{shotNames[id]}</h2></div>
      <button className="fp-icon" aria-label="Close inspection" onClick={close}><X/></button>
    </header>
    <div className="fp-scroll">
      {back && data?.back ? <div className="fp-reverse" data-paper={id}>{data.back}</div> :
        data ? <div className="fp-loupe" data-zoom={zoom} tabIndex={0}>
          <img src={data.src} alt={shotNames[id]}/></div> :
          isError ? <button className="fp-btn" onClick={()=>void refetch()}>Reload image</button> :
            <p role="status">Loading image…</p>}
      {(!back || !data?.back) && <p>{caption}</p>}
    </div>
    {data && <footer className="fp-sheet-foot"><div className="fp-steps">
      {!back && <button aria-pressed={zoom} onClick={()=>enlarge(!zoom)}>
        {zoom?<ZoomOut/>:<ZoomIn/>}{zoom?'Fit image':'Zoom in'}</button>}
      {data.back && <button onClick={()=>{flip(!back);enlarge(false);}}><RotateCcw/>{back?'Show front':'Turn over'}</button>}
    </div></footer>}
  </dialog>;
}
