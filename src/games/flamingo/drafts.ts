import { z } from 'zod';
import type { Seat } from './table';

const part = z.enum(['klassic','taco','boilon']);
const draft = z.object({
  revision: z.number().int().nonnegative(),
  mode: z.enum(['say','act','ooc','narrate','npc']),
  body: z.string().max(16000),
  title: z.string().max(100),
  place: z.string().max(90),
  question: z.string().max(400),
  cast: z.array(part).max(3),
  focus: z.union([part,z.literal('all'),z.literal('gm')]),
  speaker: z.string().max(100),
  cursor: z.number().int().nonnegative().optional(),
});
export type Draft = z.infer<typeof draft>;
export type DraftKind = 'reply' | 'scene' | 'chapter';
export const isWriting = (kind: string): kind is DraftKind =>
  kind === 'reply' || kind === 'scene' || kind === 'chapter';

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
