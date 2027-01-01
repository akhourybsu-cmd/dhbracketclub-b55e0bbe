import { z } from 'zod';
import type { Seat } from './table';

const part = z.enum(['klassic','taco','boilon']);
const eventDraft=z.object({
  kind:z.string().max(16),who:z.string().max(24).optional(),to:z.string().max(24).optional(),
  item:z.string().max(32).optional(),audience:z.array(z.string().max(24)).max(8).optional(),
  audible:z.boolean().optional(),device:z.string().max(16).optional(),detail:z.string().max(240).optional(),
  source:z.number().int().optional(),reason:z.string().max(200).optional(),
});
export type EventDraft=z.infer<typeof eventDraft>;
const fields = z.object({
  event:eventDraft.optional(),contact:z.enum(['here','phone']).optional(),
  recording:z.boolean().optional(),moment:z.number().int().min(0).max(9999999).optional(),
  revision: z.number().int().nonnegative(),
  mode: z.enum(['say','act','ooc','narrate','npc']),
  body: z.string().max(16000),
  title: z.string().max(100),
  place: z.string().max(90),
  question: z.string().max(400),
  cast: z.array(part).max(3),
  focus: z.union([part,z.literal('all'),z.literal('gm')]),
  speaker: z.string().max(100),
  shot: z.string().max(32).optional(),
  cursor: z.number().int().nonnegative().optional(),
});
const draft=fields.extend({other:z.array(fields.extend({body:z.string().max(2500)})).max(8).optional()});
export type ReplyDraft = z.infer<typeof fields>;
export type Draft = z.infer<typeof draft>;
export type DraftKind = 'reply' | 'scene' | 'chapter';
export const isWriting = (kind: string): kind is DraftKind =>
  kind === 'reply' || kind === 'scene' || kind === 'chapter';

// Say and Act share a player's line. Table talk, private narration and
// each town character have separate text, turn choices and cursors.
export function replyKey(mode:ReplyDraft['mode'],speaker:string) {
  if(mode==='npc')return 'npc:'+speaker;
  return mode==='say' || mode==='act' ? 'player' : mode;
}
export function savedReply(current:ReplyDraft | undefined, other:ReplyDraft[]):Draft | undefined {
  const [first,...rest]=current?.body ? [current,...other] : other;
  return rest.length ? {...first,other:rest} : first;
}

// Store only the member's own inputs, never the table, transcript or private brief.
// Each tab has its own scratch space. Sign-out clears sessionStorage in AuthContext.
export function draftShelf(club: string, user: string, table: string|null, seat: Seat|null) {
  const prefix = 'dh:fp:draft:1:' + [club,user,table,seat].join(':') + ':';
  const local = new Map<DraftKind,Draft>();
  function read(kind: string): Draft | undefined {
    if (!isWriting(kind) || !seat || !table) return;
    if (local.has(kind)) return local.get(kind);
    try {
      const raw = sessionStorage.getItem(prefix + kind);
      if (!raw) return;
      const value = draft.parse(JSON.parse(raw));
      if (kind !== 'chapter' && value.body.length > 2500) return;
      local.set(kind,value);
      return value;
    } catch { return; }
  }
  function save(kind: string, value?: Draft) {
    if (!isWriting(kind) || !seat || !table) return;
    if (value) local.set(kind,value);
    else local.delete(kind);
    try {
      if (value) sessionStorage.setItem(prefix + kind,JSON.stringify(value));
      else sessionStorage.removeItem(prefix + kind);
    } catch { /* Retain the in-memory copy when browser storage is unavailable. */ }
  }
  function clear() {
    for (const kind of ['reply','scene','chapter']) save(kind);
  }
  return {read,save,clear};
}

export type DraftShelf = ReturnType<typeof draftShelf>;
