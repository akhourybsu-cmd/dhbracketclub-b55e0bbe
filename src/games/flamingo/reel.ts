import { useCallback, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { chapterTurn, type Table, type Turn } from './table';

export type StoryTurn = Turn & { place?: string };
export interface Reel {
  turns: StoryTurn[];
  earlier: boolean;
  later: boolean;
  seen: number | null;
  unread: number;
  talk: number;
}
type Edge = { p_before:number } | { p_after:number };
export type FrameRequest = { p_club:string; p_campaign:string; p_revision:number };

export async function loadReel(frame:FrameRequest, edge?:Edge) {
  const {data,error}=await withTimeout(supabase.rpc('fp_reel',{...frame,...edge}),QUERY_TIMEOUT_MS,'Story so far');
  if (error || !data) throw Error('Couldn’t load the story. Try again.');
  return data as unknown as Reel;
}

export function highlights(page:Reel) {
  const fresh=page.seen!==null && page.unread>0 ? page.turns.filter(t=>t.seq>page.seen!) : page.turns;
  if (fresh.length <= 3) return fresh;
  // Keep the last thing said, a change in the story, and the lead-in to the reply.
  const last=fresh.slice(-2);
  const previous=fresh.slice(0,-2);
  const milestone=[...previous].reverse().find(t=>t.number || t.card || t.kind==='scene_card' || t.kind==='clue_discovered');
  return [milestone ?? previous.at(-1)!,...last];
}

export function milestone(t:Table) {
  const chapter=t.chapters.at(-1);
  return chapter ? 'After chapter '+chapter.number+' · '+chapter.title : 'Opening scene';
}

export function locationArt(place:string) {
  if (/\bdrive[ -]?in\b/i.test(place)) return 'drive';
  if (/\bgilded horn\b/i.test(place)) return 'horn';
  return 'city';
}

// Use the transcript and the chat-free recap together. If both pages are
// just scene changes and cues, check older turns up to the chapter receipt.
export async function chapterReady(table:Table,head:Reel,frame:FrameRequest) {
  if(table.mine!=='gm')return false;
  if(chapterTurn(table.messages,table.through))return true;
  let page=head;
  let before=frame.p_revision+1;
  for(;;) {
    if(chapterTurn(page.turns,table.through))return true;
    const first=page.turns[0]?.seq;
    if(!page.earlier || !first || first<=table.through+1 || first>=before)return false;
    before=first;
    page=await loadReel(frame,{p_before:before});
  }
}

export function useReel(club:string,user:string,table:Table | undefined) {
  const id=table?.id;
  const rev=table?.revision;
  const cache=useQueryClient();
  const key=['fp-reel',club,user,id,rev] as const;
  const query=useQuery({
    queryKey:key, enabled:!!id, gcTime:0, retry:1, networkMode:'always',
    queryFn:async()=>{
      const frame={p_club:club,p_campaign:id!,p_revision:rev!};
      const head=await loadReel(frame);
      return {...head,canPublish:table?.earlier && await chapterReady(table,head,frame)};
    },
    refetchOnWindowFocus:'always',
  });
  const seen=useRef(-1);
  const pending=useRef(-1);
  useEffect(()=>{ seen.current=-1; pending.current=-1; },[id]);
  const acknowledge=useCallback(async(revision=rev)=>{
    if (!id || !revision || seen.current>=revision || pending.current>=revision) return;
    pending.current=revision;
    const queryKey=['fp-reel',club,user,id,revision];
    try {
      const {error,data}=await withTimeout(supabase.rpc('fp_mark_read',{
        p_club:club,p_campaign:id,p_revision:revision,
      }),QUERY_TIMEOUT_MS,'Reading position');
      if (error || data==null) throw Error('Reading position unavailable.');
      seen.current=Math.max(seen.current,data);
      cache.setQueryData<Reel>(queryKey,current=>current && {...current,seen:data,unread:0,talk:0});
    } catch {
      // Never advance the cursor locally on failure. Reopening will offer the missed turns again.
      void cache.invalidateQueries({queryKey,refetchType:'none'});
    } finally {
      if (pending.current===revision) pending.current=-1;
    }
  },[id,rev,cache,club,user]);
  return {reel:query.data,failed:query.isError,retry:query.refetch,acknowledge};
}
