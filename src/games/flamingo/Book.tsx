import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bookmark, ChevronLeft, ChevronRight, Minus, Moon, Plus, Sun } from 'lucide-react';
import { atTable, type Chapter, type Table } from './table';

import { Frame } from './Art';
import { StoryLog } from './StoryLog';
import {bookmark,remember,stored} from './bookmark';

const pad = (n: number) => String(n).padStart(2,'0');
export function Book({table,mark,read,club}: {table: Table; mark: string; read:(n:number)=>void; club:string}) {
  const latest = bookmark(mark,table.chapters.length);
  return <section className="fp-scroll fp-book">
    <div className="fp-bound">
      <div className="fp-over">Velvetaine · 1984</div>
      <h2>The book</h2>
      <p>Read all three sides of the story. At the table, play what your character knows.</p>
      <StoryLog club={club} table={table}/>
      <ol>{table.chapters.map(ch =>
        <li key={ch.number}>
          {ch.number===9 && <div className="fp-over">From your table</div>}
          <button onClick={()=>read(ch.number)} aria-current={latest===ch.number?'page':undefined}>
            <Frame number={ch.number} shot={ch.shot}/><span>{pad(ch.number)}</span><strong>{ch.title}</strong>
            {latest===ch.number ? <Bookmark aria-label="Last read" fill="currentColor"/> : <ChevronRight/>}
          </button>
        </li>
      )}</ol>
    </div>
  </section>;
}

function Prose({text}: {text:string}) {
  // Preserve the manuscript’s breaks, emphasis and section dividers. No HTML.
  return <>{text.split(/\r?\n\r?\n/).map((block,i)=>
    block.trim()==='* * *' ? <hr key={i}/> :
    <p key={i}>{block.split(/(\*[^*]+\*)/g).map((span,j)=>j%2===1?<em key={j}>{span.slice(1,-1)}</em>:span)}</p>
  )}</>;
}

export function Reader({chapter,count,club,mark,read,close,play}: {
  chapter: Chapter; count: number; club:string; mark: string; read:(n:number)=>void; close:()=>void; play:()=>void;
}) {
  const n = chapter.number;
  const {data,error,refetch} = useQuery({
    queryKey:['flamingo-chapter',club,mark,n], retry:1, gcTime:0, networkMode:'always',
    queryFn:()=>atTable('fp_chapter',club,{p_number:n}),
    refetchOnWindowFocus:false,
  });
  const [size,setSize]=useState(()=>Math.min(26,Math.max(17,stored('fp-type')||20)));
  const [night,setNight]=useState(()=>!!stored('fp-night'));
  const scroll=useRef<HTMLDivElement>(null);
  const bar=useRef<HTMLDivElement>(null);
  const key=mark+':'+n;
  const measure=()=>{
    const el=scroll.current;
    if (!el || !data) return;
    const value=Math.min(1,Math.max(0,el.scrollTop / Math.max(1,el.scrollHeight-el.clientHeight)));
    if(bar.current) bar.current.style.transform='scaleX('+value+')';
    remember(key,value);
  };
  useLayoutEffect(()=>{
    const el=scroll.current;
    if (!el || !data) return;
    remember(mark,n);
    el.scrollTop=stored(key)*(el.scrollHeight-el.clientHeight);
    measure();
  },[data,key,mark,n,size]); // eslint-disable-line react-hooks/exhaustive-deps
  function resize(delta:number) {
    setSize(size+delta);
    remember('fp-type',size+delta);
  }
  return <section className="fp-reader" data-night={night}>
    <header>
      <button onClick={close}><ChevronLeft/>Chapters</button>
      <div className="fp-over">{pad(n)} / {pad(count)}</div>
      <button aria-label="Night reading" aria-pressed={night} onClick={()=>{
        setNight(!night);remember('fp-night',Number(!night));
      }}>{night?<Sun/>:<Moon/>}</button>
      <button aria-label="Smaller type" disabled={size<=17} onClick={()=>resize(-1)}><Minus/></button>
      <button aria-label="Larger type" disabled={size>=26} onClick={()=>resize(1)}><Plus/></button>
      <div ref={bar}/>
    </header>
    <div ref={scroll} className="fp-scroll" onScroll={measure} tabIndex={0} aria-label={chapter.title}>
      <article style={{fontSize:size}}>
        <div className="fp-chapter-art"><Frame number={n} shot={chapter.shot}/></div>
        <div className="fp-over">Chapter {pad(n)}</div><h2>{chapter.title}</h2>
        {error ? <button onClick={()=>void refetch()}>Try loading again</button> :
          data ? <><Prose text={data}/>
          <button className="fp-next" onClick={()=>n<count?read(n+1):play()}>
            {n<count?'Read chapter '+(n+1):'Join the scene'}<ArrowRight/>
          </button></> : <p role="status">Opening the book…</p>}
      </article>
    </div>
  </section>;
}
