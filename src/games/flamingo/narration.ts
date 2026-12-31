import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { withTimeout } from '@/lib/asyncGuards';
import type { Focus, Table } from './table';

const reference=z.object({label:z.string().min(1),text:z.string().min(1)});
const suggestion=z.object({
  intent:z.string().trim().min(1).max(420),
  draft:z.string().trim().max(2500),
  clarify:z.string().trim().max(420),
  corrections:z.array(z.object({from:z.string(),to:z.string()})),
  issues:z.array(z.object({message:z.string().min(1),source:reference})).max(6),
  evidence:z.array(reference).min(1).max(4),
  limited:z.boolean(),
  shot:z.string().max(32).optional(),
}).refine(v=>Boolean(v.clarify)!==Boolean(v.draft));

export type Narration = z.infer<typeof suggestion>;
export type NarrationResult = {review:Narration} | {failure:string;refresh?:boolean} | {changed:true};

export async function refineNarration(table:Table, focus:Focus, draft:string, signal:AbortSignal):Promise<NarrationResult> {
  if(table.mine!=='gm' || !table.id || focus==='gm' || (focus!=='all' && !table.scene.cast.includes(focus))){
    return {failure:'Only the game master can narrate. Check the cast and next turn.',refresh:true};
  }
  const {revision}=table;
  try {
    const {data,error}=await withTimeout(supabase.functions.invoke('narrative-ai',{
      body:{campaign_id:table.id,tool:'fp_narrate',flamingo:{revision,mode:'narrate',focus},draft},
      signal,
    }),32000,'Narration review');
    if(error?.context?.status===409)return {changed:true};
    if(error?.context?.status===403)return {failure:'Narration assistance is unavailable for this seat.',refresh:true};
    if(error?.context?.status===429)return {failure:'The writer is busy. Try again in a minute.'};
    if(!error && data?.revision===revision && data.mode==='narrate' && data.focus===focus){
      const parsed=suggestion.safeParse(data.review);
      if(parsed.success)return {review:parsed.data};
    }
  } catch { /* A failed review must never submit the direction. */ }
  return {failure:'The writer couldn’t check this narration. Your original is still here.'};
}
