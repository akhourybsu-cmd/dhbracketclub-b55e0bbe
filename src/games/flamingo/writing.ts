import { supabase } from '@/integrations/supabase/client';
import { withTimeout } from '@/lib/asyncGuards';
import type { Draft } from './drafts';

type WritingMode = Exclude<Draft['mode'],'ooc'> | 'scene' | 'chapter';
type Conflict={message:string;source:{label:string;text:string}};
export type Edit = {cleaned:string;issues?:Conflict[]} | {failure:string; refresh?:boolean} | {changed:true};

// Keep selection and trailing text intact, even when several final phrases
// are delivered together. No partial words when a dictation exceeds the cap.
export function addSpeech(text:string,start:number,end:number,phrase:string,max:number) {
  const left=text.slice(0,start);
  const right=text.slice(end);
  const lead=left && !/[\s([“]$/.test(left) && !/^[,.?!…]/.test(phrase) ? ' ' : '';
  const gap=right && !/^[\s.,!?;:…)”\]]/.test(right) ? ' ' : '';
  const inserted=left+lead+phrase;
  const body=inserted+gap+right;
  return body.length>max ? null : {body,cursor:inserted.length};
}

export async function requestEdit(campaign:string, revision:number, mode:WritingMode, draft:string, signal:AbortSignal):Promise<Edit> {
  try {
    const {data,error}=await withTimeout(supabase.functions.invoke('narrative-ai',{
      body:{campaign_id:campaign,tool:'fp_polish',flamingo:{revision,mode},draft}, signal,
    }),mode==='chapter'?26000:16000,'Copy edit');
    if (error?.context?.status===409) return {changed:true};
    if (error?.context?.status===429) return {failure:'Too many edits. Try again in a minute or send your original.'};
    if (error?.context?.status===403) return {failure:'AI editing is unavailable at this table.',refresh:true};
    if (!error && data?.revision===revision && data?.mode===mode && typeof data.draft==='string'
        && data.draft.trim() && data.draft.length<=(mode==='chapter'?16000:2500)) {
      const issues:Conflict[]=Array.isArray(data.issues)?data.issues.filter((item:Conflict)=>
        typeof item?.message==='string'&&typeof item.source?.label==='string'&&typeof item.source?.text==='string').slice(0,5):[];
      return {cleaned:data.draft.trim(),...(issues.length?{issues}:{})};
    }
  } catch { /* Keep the original available on timeout, abort or network loss. */ }
  return {failure:'Couldn’t check this draft. Your words are safe.'};
}
