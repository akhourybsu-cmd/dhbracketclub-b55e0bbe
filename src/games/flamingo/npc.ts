import { supabase } from '@/integrations/supabase/client';
import { withTimeout } from '@/lib/asyncGuards';
import type { Card, Table } from './table';

export async function requestLine(table:Table,card:Card,signal:AbortSignal) {
  if (table.mine!=='gm' || !table.id || card.kind!=='Person' || card.stage==='hold') {
    throw Error('Choose a speaker at the table.');
  }
  const {data,error}=await withTimeout(supabase.functions.invoke('narrative-ai',{
    body:{campaign_id:table.id,tool:'npc_response',flamingo:{revision:table.revision,speaker:card.id}},
    signal,
  }),26000,'NPC reply');
  if (error?.context?.status===429) throw Error('Give it a minute, then try again.');
  if (error?.context?.status===409) throw Error('The scene changed. Check the latest turn first.');
  if (error?.context?.status===403) throw Error('AI replies are unavailable at this table. You can still write the line.');
  if (error || data?.revision!==table.revision || data?.speaker!==card.id ||
    typeof data.draft!=='string' || !data.draft.trim() || data.draft.length>800) {
    throw Error('No reply came through. Try again or write your own.');
  }
  return {
    line:data.draft.trim() as string,
    anchor:typeof data.anchor==='string' && data.anchor.length<=160 ? data.anchor as string : '',
  };
}
