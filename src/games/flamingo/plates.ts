import { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { withTimeout } from '@/lib/asyncGuards';
import { carrying, isActor, visible, type Actor, type Prop } from './shots';
import type { Table } from './table';

export type View={club:string;user:string;table:Table};
export const Scope=createContext<View|null>(null);

async function fetchPlate(club:string,id:Prop|Actor) {
  const request=isActor(id)?supabase.rpc('fp_portrait',{p_club:club,p_actor:id}):
    supabase.rpc('fp_illustration',{p_club:club,p_still:id});
  const result=await withTimeout(request,8500,'Case file');
  const data=result.data;
  if(result.error || !data || typeof data!=='object' || Array.isArray(data) ||
    typeof data.webp!=='string' || !data.webp.startsWith('UklGR'))throw Error('Image unavailable');
  return {
    src:'data:image/webp;base64,'+data.webp,
    front:typeof data.front==='string'?data.front:undefined,
    back:typeof data.back==='string'?data.back:undefined,
  };
}

// Never share even short-lived in-memory entries between players or sides.
// A failed download leaves a text-only card and never holds up a move.
export function usePlate(id:Prop|Actor){
  const view=useContext(Scope);
  const table=view?.table;
  const cast=isActor(id);
  const allowed=!!table && (cast || visible(table,id));
  return useQuery({
    queryKey:['fp-illustration',view?.club,view?.user,table?.id,table?.mine,table&&carrying(table),id,allowed],
    enabled:allowed,retry:false,staleTime:60000,gcTime:cast?60000:0,networkMode:'always',
    queryFn:()=>fetchPlate(view!.club,id),
  });
}
