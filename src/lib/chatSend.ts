import { supabase } from "@/integrations/supabase/client";
import { memberData, MemberDataError } from "@/lib/memberData";

type SendPayload = {
  club_id: string;
  channel_id: string;
  user_id: string;
  content: string;
  reply_to_id: string | null;
};
type SendIntent = SendPayload & { id: string };
const selectMessage = "*, profiles:user_id(display_name, avatar_url)";

function roomKey(payload: SendPayload) {
  return `dh_chat_send_v1:${payload.club_id}:${payload.user_id}:${payload.channel_id}`;
}

function samePayload(a: SendPayload, b: SendPayload) {
  return a.club_id === b.club_id && a.channel_id === b.channel_id &&
    a.user_id === b.user_id && a.content === b.content &&
    (a.reply_to_id ?? null) === b.reply_to_id;
}

/** One unconfirmed send per conversation and browser tab. A retry keeps its
 * database primary key, including after a refresh that lost the response. */
export class ChatSendIntents {
  private pending = new Map<string, SendIntent>();

  begin(payload: SendPayload): SendIntent {
    const key = roomKey(payload);
    let previous = this.pending.get(key);
    if (!previous) {
      try {
        const saved = sessionStorage.getItem(key);
        if (saved) previous = JSON.parse(saved);
      } catch { /* Browser storage may be disabled. */ }
    }
    if (previous && typeof previous.id === "string" && samePayload(previous, payload)) return previous;
    const intent = { ...payload, id: crypto.randomUUID() };
    this.pending.set(key, intent);
    try { sessionStorage.setItem(key, JSON.stringify(intent)); } catch { /* Keep the in-memory receipt. */ }
    return intent;
  }

  complete(intent: SendIntent) {
    const key = roomKey(intent);
    if (this.pending.get(key)?.id === intent.id) this.pending.delete(key);
    try {
      const saved = sessionStorage.getItem(key);
      if (saved && JSON.parse(saved)?.id === intent.id) sessionStorage.removeItem(key);
    } catch { /* Browser storage may be disabled. */ }
  }
}

export async function sendChatMessage(intent: SendIntent) {
  try {
    const message = await memberData(
      supabase.from("messages").insert(intent).select(selectMessage).single(),
      "Send message",
    );
    return { message, inserted: true };
  } catch (error) {
    if (!(error instanceof MemberDataError) || error.code !== "23505") throw error;

    // Verify the conflicting row using authorized reads. The message content
    // stays out of the PostgREST request URL.
    const saved = await memberData(
      supabase.from("messages").select(selectMessage)
        .eq("id", intent.id).eq("club_id", intent.club_id)
        .eq("channel_id", intent.channel_id).eq("user_id", intent.user_id).maybeSingle(),
      "Confirm sent message",
    );
    if (!saved || !samePayload(saved, intent)) throw error;
    return { message: saved, inserted: false };
  }
}
