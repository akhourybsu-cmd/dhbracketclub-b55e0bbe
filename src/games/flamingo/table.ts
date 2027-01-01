import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';

export type Part = 'klassic' | 'taco' | 'boilon';
export type Seat = Part | 'gm';
export type Focus = Seat | 'all';
export type PartInfo = { id: Part; name: string; about: string };
export type Card = {
  id: string; kind: 'Person' | 'Item' | 'Event' | 'Scene'; name: string; text: string;
  stage: 'seen' | 'hold' | 'revealed'; note?: string; when?: string;
};
export type Chapter = { number: number; title: string; shot?: string };
export type Turn = {
  seq: number; at: string; speaker: string; body: string; part: Seat;
  kind: 'player' | 'character_action' | 'ooc' | 'npc_dialogue' | 'gm_narration' |
    'clue_discovered' | 'chapter_transition' | 'scene_card';
  question?: string; number?: number; card?: string;
  speakerId?: string; shot?: string; place?: string; focus?: Focus;
};
export type Contact='here'|'phone'|'away'|'archive';
export type Beat={
  seq:number; scene:number; kind:string; who?:string; item?:string; place:string; audience:string[];
  detail?:string; reason?:string; source?:number; replaced?:number; moment?:number; complete:boolean;
};
export interface Table {
  continuity?:{events:Beat[]; contacts:Record<string,Contact>};
  id: string | null; revision: number; admin: boolean; mine: Seat | null;
  reserved: Seat | null; common: string | null; aside: string | null;
  parts: PartInfo[]; seats: Partial<Record<Seat,string>>; cards: Card[]; reveals: string[];
  chapters: Chapter[]; through: number; messages: Turn[]; earlier: boolean;
  // A long run of table talk can bury every story turn on the live page.
  story?:{recent:Turn[];canPublish:boolean};
  scene: { place: string; cast: Part[]; focus: Focus; opening: string; question: string; seq?: number };
}
// The table and its Home preview use the same spotlight and seat rules.
export type TurnTable = Pick<Table, 'mine' | 'reserved' | 'seats'> & {
  parts: Pick<PartInfo, 'id' | 'name'>[];
  scene: Pick<Table['scene'], 'focus' | 'cast' | 'place' | 'question'>;
};

export type Action =
  | { op: 'claim' | 'release'; part: Seat }
  | { op: 'say' | 'act' | 'ooc'; body: string }
  | { op: 'narrate' | 'npc'; body: string; part: Focus; card?: string; shot?: string;
      event?:import('./drafts').EventDraft; contact?:'phone'|'here'; recording?:boolean }
  | { op: 'focus'; part: Focus }
  | { op: 'scene'; place: string; body: string; question: string; cast: Part[]; part: Focus; moment?:number }
  | { op: 'cue'; card: string; confirmed: true }
  | { op: 'share'; card: string }
  | { op: 'chapter'; title: string; body: string; shot?: string };

export const partName = (t: TurnTable, id: Focus) =>
  id === 'gm' ? 'Game master' : id === 'all' ? 'Everyone' : t.parts.find(p => p.id === id)?.name ?? id;

export function turnText({kind,body}:Pick<Turn,'kind'|'body'>) {
  if(kind!=='player' && kind!=='npc_dialogue')return body;
  const text=body.trim();
  return /^(?:"[\s\S]*"|“[\s\S]*”|«[\s\S]*»|‘[\s\S]*’)$/.test(text)?body:'“'+body+'”';
}

export function chapterTurn(turns:Turn[],through:number) {
  return turns.some(m=>m.seq>through && ['player','character_action','npc_dialogue','gm_narration'].includes(m.kind));
}

class TableError extends Error {
  constructor(message:string, readonly code:string) {
    super(message);
  }
}
export const lostAccess = (error:unknown) => error instanceof TableError && error.code==='42501';
export const seatAvailable = (t:TurnTable) => !t.mine && (t.reserved ? !t.seats[t.reserved] : Object.keys(t.seats).length<4);

type Command = {p_request:string; p_revision:number; p_action:Action};
type Page = {p_before?:number};

export function atTable(name:'fp_view', club:string, args:Page):Promise<Table>;
export function atTable(name:'fp_chapter', club:string, args:{p_number:number}):Promise<string>;
export function atTable(name:'fp_act', club:string, args:Command):Promise<Table>;
export async function atTable(...[name,club,args]:
  ['fp_view',string,Page] | ['fp_chapter',string,{p_number:number}] | ['fp_act',string,Command]) {
  const request = name==='fp_act' ? supabase.rpc(name,{p_club:club,...args})
    : name==='fp_view' ? supabase.rpc(name,{p_club:club,...args}) : supabase.rpc(name,{p_club:club,...args});
  const result = await withTimeout(request,QUERY_TIMEOUT_MS,'Flamingo Protocol');
  if (result.error || result.data == null) {
    const {code, message} = result.error ?? {};
    if (code === 'P0001' || code === '40001' || code === '42501') {
      throw new TableError(message || 'Check the table and try again.',code);
    }
    throw new Error('The table is out of reach. Check your connection and try again.');
  }
  return result.data as unknown as Table | string;
}

export function useTableChanges(scope: 'flamingo' | 'home-stories', club?: string, user?: string) {
  const cache = useQueryClient();
  useEffect(() => {
    if (!club || !user) return;
    const refresh = () => void cache.invalidateQueries({queryKey:[scope,club,user]});
    const channel = supabase.channel('flamingo:' + club + ':' + crypto.randomUUID())
      .on('postgres_changes',{event:'*',schema:'public',table:'narrative_campaigns',filter:'club_id=eq.'+club},refresh)
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  },[club,user,cache,scope]);
}

export function useTable(club: string, user: string) {
  const cache = useQueryClient();
  const key = ['flamingo', club, user] as const;
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const retry = useRef<{signature: string; request: string}>();
  const query = useQuery({
    queryKey: key, gcTime: 0, retry: (count,error) => !lostAccess(error) && count<1, networkMode: 'always',
    queryFn: () => atTable('fp_view',club,{}),
    refetchInterval: 30000, refetchOnWindowFocus: 'always',
  });
  useTableChanges('flamingo', club, user);

  async function send(action: Action, revision: number) {
    if (sending.current) throw new Error('Your last move is still sending.');
    sending.current = true;
    setBusy(true);
    const signature = JSON.stringify([revision,action]);
    if (retry.current?.signature !== signature) retry.current = {signature,request:crypto.randomUUID()};
    try {
      const command = {p_request: retry.current.request, p_revision: revision, p_action: action};
      const table = await atTable('fp_act',club,command).catch(error=>{
        // Reconcile a lost response against the very same server receipt.
        if (error instanceof TableError || !navigator.onLine) throw error;
        return atTable('fp_act',club,command);
      });
      retry.current = undefined;
      await cache.cancelQueries({queryKey:key});
      cache.setQueryData<Table>(key, current => current && current.revision > table.revision ? current : table);
      return table;
    } catch (error) {
      void query.refetch();
      throw error;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return { query, send, busy };
}
