import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { loadReel } from './reel';
import type { Table } from './table';

// Read the existing public record. No parallel copy of a turn or AI notes.
// The chapter receipt moves "through" forward without rewriting any history.
export function StoryLog({table,club}:{table:Table;club:string}) {
  const [open,setOpen]=useState(false);
  const {revision,id,through}=table;
  const available=id && (table.messages.some(m=>m.seq>through && !['chapter_transition','ooc'].includes(m.kind))
    || (table.earlier && table.messages[0]?.seq>through+1));
  const {data,isError,isFetching,fetchNextPage,hasNextPage,refetch}=useInfiniteQuery({
    queryKey:['fp-progress',club,id,revision,through],
    enabled:!!available && open, retry:1, gcTime:0, refetchOnWindowFocus:false,
    initialPageParam:revision+1,
    queryFn:({pageParam})=>loadReel({p_club:club,p_campaign:id!,p_revision:revision},{p_before:pageParam}),
    getNextPageParam:page=>page.earlier && page.turns[0]?.seq>through+1?page.turns[0].seq:undefined,
  });
  if(!available)return null;
  const turns=data?.pages.slice().reverse().flatMap(page=>page.turns).filter(t=>
    t.seq>through && t.kind!=='ooc' && t.kind!=='chapter_transition');
  return <details className="fp-progress" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Story in progress</summary>
    <p>Public turns since chapter {table.chapters.length}, in story order. The game master publishes the finished chapter.</p>
    {isError ? <button onClick={()=>void (data?fetchNextPage():refetch())}>Retry story</button>
      : isFetching ? <p role="status">Reading the story…</p>
      : hasNextPage && <button onClick={()=>void fetchNextPage()}>Earlier turns</button>}
    {turns?.map(t=><article key={t.seq}>
      <b>{t.kind==='gm_narration'?'Narrator':t.speaker}</b>
      <p>{t.kind==='npc_dialogue' || t.kind==='player'?'“'+t.body+'”':t.body}</p>
      {t.kind==='scene_card' && t.question && <em>{t.question}</em>}
    </article>)}
    {turns?.length===0 && !hasNextPage && <p>There are no new story turns yet.</p>}
  </details>;
}
