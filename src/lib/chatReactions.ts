import type { Message, ReactionMemberRow } from "@/components/chat/types";

export type ReactionEvent = Partial<ReactionMemberRow> & { message_id?: string };
export const pendingReactionKey = (messageId: string, emoji: string) => `pending:${messageId}:${emoji}`;

// A deleted row UUID is never reused by a subsequent like, including one
// from another device. Keep recent receipts to ignore delayed INSERT echoes.
export function rememberReactionRemoval(signals: Set<string>, id: string) {
  signals.add("removed:" + id);
  if (signals.size <= 512) return;
  for (const key of signals) {
    if (key.startsWith("removed:")) {
      signals.delete(key);
      break;
    }
  }
}

function changeCount(message: Message, emoji: string, delta: number, mine?: boolean): Message {
  const reactions = message.reactions ?? [];
  const existing = reactions.find(item => item.emoji === emoji);
  const count = Math.max(0, (existing?.count ?? 0) + delta);
  const chip = { emoji, count, user_reacted: mine ?? existing?.user_reacted ?? false };
  if (existing?.count === count && existing.user_reacted === chip.user_reacted) return message;
  if (!existing && !count) return message;
  return { ...message, reactions: !count ? reactions.filter(item => item !== existing)
    : existing ? reactions.map(item => item === existing ? chip : item) : [...reactions, chip] };
}

export function withOwnReaction(message: Message, emoji: string, present: boolean): Message {
  const current = !!message.reactions?.find(item => item.emoji === emoji)?.user_reacted;
  return current === present ? message : changeCount(message, emoji, present ? 1 : -1, present);
}

/** Apply row identity separately from the optimistic chip. DELETE payloads
 * under RLS can carry just the primary key, including during reconnects. */
export function applyReactionEvent(
  messages: Message[], event: ReactionEvent, present: boolean, userId: string, signals: ReadonlySet<string>,
): Message[] {
  if (present && event.id && signals.has("removed:" + event.id)) return messages;
  const index = event.message_id
    ? messages.findIndex(message => message.id === event.message_id)
    : messages.findIndex(message => event.id && message.reactionRows?.some(row => row.id === event.id));
  if (index < 0) return messages;
  const message = messages[index];
  const rows = message.reactionRows || [];
  const prior = rows.find(row => event.id && row.id === event.id) ??
    rows.find(row => event.emoji === row.emoji && event.user_id === row.user_id);
  if (!present && (!prior || (event.id && prior.id && event.id !== prior.id))) return messages;

  const emoji = event.emoji ?? prior?.emoji;
  const actor = event.user_id ?? prior?.user_id;
  if (!emoji || !actor) return messages;
  const own = userId === actor;
  const localPending = own && signals.has(pendingReactionKey(message.id, emoji));
  let next = message;
  if (own && !localPending) next = withOwnReaction(message, emoji, present);
  if (!own && present !== !!prior) next = changeCount(message, emoji, present ? 1 : -1);
  if (present && (!prior || (event.id && prior.id !== event.id))) {
    const row: ReactionMemberRow = { id: event.id, emoji, user_id: actor };
    next = { ...next, reactionRows: prior ? rows.map(item => item === prior ? row : item) : [...rows, row] };
  } else if (!present) {
    next = { ...next, reactionRows: rows.filter(row => row !== prior) };
  }
  if (next === message) return messages;
  const updated = messages.slice();
  updated[index] = next;
  return updated;
}
