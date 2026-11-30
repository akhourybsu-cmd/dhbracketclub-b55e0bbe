import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { getDerivedDraftTurn } from '@/lib/draftTurn';

// Embedded counts are computed alongside the roster in the same database read.
// Count every saved Live pass and pick, including those beyond the API row limit.
const ROOM_FIELDS = 'id,topic,status,is_live,draft_format,clock_paused_at,num_rounds,current_pick_user_id,draft_participants(user_id,pick_order),draft_picks(count),draft_skips(count)';
const HOME_ROOM_LIMIT = 10;

interface Room {
  id: string;
  topic: string;
  status: string;
  is_live: boolean;
  draft_format: string;
  current_pick_user_id: string | null;
  clock_paused_at: string | null;
  num_rounds: number;
  draft_participants: { user_id: string; pick_order: number }[];
  draft_picks: { count: number }[];
  draft_skips: { count: number }[];
}

export function homeDraftRoom(room: Room) {
  const { id, topic, status, draft_format, is_live } = room;
  let picker: string | null = null;
  if (status === 'in_progress' && room.draft_participants.length && !(is_live && room.clock_paused_at)) {
    const picks = room.draft_picks[0]?.count;
    const passes = is_live ? room.draft_skips[0]?.count : 0;
    if (picks !== undefined && passes !== undefined) {
      const next = getDerivedDraftTurn(room, room.draft_participants, picks + passes).current_pick_user_id;
      if (draft_format !== 'lineup' || next === room.current_pick_user_id) picker = next;
    }
  }
  return { id, topic, status, draft_format, is_live, current_pick_user_id: picker };
}

export type HomeDraftRoom = ReturnType<typeof homeDraftRoom>;

export async function fetchHomeDraftRooms(clubId: string, userId: string): Promise<HomeDraftRoom[]> {
  const recent = await withTimeout(supabase.from('drafts').select(ROOM_FIELDS)
    .eq('club_id', clubId).in('status', ['in_progress', 'setup'])
    .order('created_at', { ascending: false }).order('id').limit(HOME_ROOM_LIMIT), QUERY_TIMEOUT_MS, 'Home draft rooms');
  if (recent.error) throw recent.error;
  const rooms = new Map((recent.data ?? []).map(room => [room.id, homeDraftRoom(room)]));
  if (rooms.size === HOME_ROOM_LIMIT) {
    // A busy club can fill the recent list with new lobbies. Include the member’s
    // own active rooms without downloading the complete club room history.
    const personal = await withTimeout(supabase.from('drafts').select(`${ROOM_FIELDS},seat:draft_participants!inner(user_id)`)
      .eq('club_id', clubId).eq('status', 'in_progress').eq('seat.user_id', userId)
      .order('created_at', { ascending: false }).order('id').limit(HOME_ROOM_LIMIT), QUERY_TIMEOUT_MS, 'Your active draft rooms');
    if (personal.error) throw personal.error;
    for (const room of personal.data ?? []) rooms.set(room.id, homeDraftRoom(room));
  }
  return [...rooms.values()];
}
