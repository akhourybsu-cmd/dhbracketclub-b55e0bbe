import type { CoachPatch } from "./CoachDesk";
import type { RosterProfileLocks } from "@/lib/callSheet/api";
import type { Player } from "../../../supabase/functions/_shared/call-sheet/book";

type Field = keyof CoachPatch;
type Revision = string | number;
export interface DeskDraft {
  patch: CoachPatch;
  bases: Partial<Record<Field, Revision>>;
}
const fields: Field[] = ["book", "plan", "roster"];
const empty = (): DeskDraft => ({ patch: {}, bases: {} });
const oldPrefix = "csf.draft.";
const prefix = "csf.desk-v2.";
const journalKey = (week: string, franchise?: string) =>
  prefix + (franchise ? "franchise." + franchise : "week." + week);
export function fieldRevision(field: Field, token?: Revision): Revision | undefined {
  if (typeof token === "string" && /^\d+\/\d+\/\d+$/.test(token)) return token.split("/")[fields.indexOf(field)];
  return token;
}
function oldKeys(week: string, franchise?: string): string[] {
  if (!franchise || !week.startsWith(franchise + ":")) return [oldPrefix + week];
  const start = oldPrefix + franchise + ":",
    current = week.slice(franchise.length + 1);
  if (!/^\d+$/.test(current)) return [oldPrefix + week];
  const keys: string[] = [];
  for (let i = 0; i < sessionStorage.length; i++) {
    const key = sessionStorage.key(i);
    if (!key?.startsWith(start)) continue;
    const n = key.slice(start.length);
    if (/^\d+$/.test(n) && Number(n) <= Number(current)) keys.push(key);
  }
  return keys.sort((a, b) => Number(a.slice(start.length)) - Number(b.slice(start.length)));
}
function decode(key: string) {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}
function readField(result: DeskDraft, field: Field, value: unknown, base: unknown) {
  const obj = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  if (!obj) return;
  if (field === "roster") {
    if (!Array.isArray(value)) return;
    result.patch.roster = value as CoachPatch["roster"];
  }
  if (field === "book") {
    if (obj.version !== 1 || !Array.isArray(obj.plays)) return;
    result.patch.book = value as CoachPatch["book"];
  }
  if (field === "plan") {
    if (!Array.isArray(obj.rules) || !Array.isArray(obj.openingScript) || !obj.practice) return;
    result.patch.plan = value as CoachPatch["plan"];
  }
  if (typeof base === "number" || typeof base === "string") result.bases[field] = base;
  else delete result.bases[field]; // Unknown provenance requires an explicit conflict resolution before save.
}
export function restoreDeskDraft(week?: string, franchise?: string): DeskDraft {
  const result = empty();
  if (!week) return result;
  try {
    const journal = decode(journalKey(week, franchise));
    if (journal?.version === 2) {
      for (const field of fields) {
        if (field === "plan" && journal.week !== week) continue;
        readField(result, field, journal.patch?.[field], journal.bases?.[field]);
      }
      return result;
    }
    for (const key of oldKeys(week, franchise)) {
      const old = decode(key);
      if (!old?.patch) continue;
      for (const field of fields) {
        if (field === "plan" && key !== oldPrefix + week) continue;
        readField(result, field, old.patch[field], fieldRevision(field, old.revision));
      }
    }
  } catch {
    /* Storage can be unavailable in privacy mode. */
  }
  return result;
}
export function storeDeskDraft(draft: DeskDraft, week?: string, franchise?: string) {
  if (!week) return;
  try {
    const key = journalKey(week, franchise);
    if (Object.keys(draft.patch).length)
      sessionStorage.setItem(key, JSON.stringify({ version: 2, week, ...draft }));
    // A successful write precedes cleanup. On quota failure the prior journal stays recoverable.
    for (const old of oldKeys(week, franchise)) sessionStorage.removeItem(old);
    if (!Object.keys(draft.patch).length) sessionStorage.removeItem(key);
  } catch {
    /* Server saving remains available if the tab cannot journal. */
  }
}
export function conflicted(patch: CoachPatch, bases: DeskDraft["bases"], revision?: Revision): boolean {
  if (revision === undefined) return false;
  return fields.some((field) => patch[field] !== undefined && bases[field] !== fieldRevision(field, revision));
}
export function stageDeskDraft(draft: DeskDraft, update: CoachPatch, revision?: Revision): DeskDraft {
  const bases = { ...draft.bases };
  for (const field of fields)
    if (update[field] !== undefined && draft.patch[field] === undefined)
      bases[field] = fieldRevision(field, revision);
  return { patch: { ...draft.patch, ...update }, bases };
}
export function releaseDeskFields(draft: DeskDraft, handled: CoachPatch): DeskDraft {
  const next = { patch: { ...draft.patch }, bases: { ...draft.bases } };
  for (const field of fields)
    if (handled[field] !== undefined && handled[field] === next.patch[field]) {
      delete next.patch[field];
      delete next.bases[field];
    }
  return next;
}

function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b))
    return false;
  const left = a as Record<string, unknown>,
    right = b as Record<string, unknown>,
    keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((k) => Object.prototype.hasOwnProperty.call(right, k) && sameJson(left[k], right[k]))
  );
}

/** A local edit can outlive the game in which the athlete earned their first snap. */
export function restorePlayedProfiles(draft: DeskDraft, saved: Player[], locks?: RosterProfileLocks): DeskDraft {
  const proposed = draft.patch.roster;
  if (!proposed || !locks) return draft;
  const recorded = new Map(saved.filter((p) => locks[p.id] === "played").map((p) => [p.id, p]));
  if (!recorded.size) return draft;
  let changed = false;
  const roster = proposed.map((p) => {
    const athlete = recorded.get(p.id);
    if (!athlete) return p;
    recorded.delete(p.id);
    const current = athlete.athleteId === p.athleteId
      ? { ...athlete, active: p.active, depth: p.depth, role: p.role }
      : athlete;
    if (sameJson(current, p)) return p;
    changed = true;
    return current;
  });
  if (!changed && !recorded.size) return draft;
  roster.push(...recorded.values());
  if (sameJson(roster, saved)) return releaseDeskFields(draft, { roster: proposed });
  return { ...draft, patch: { ...draft.patch, roster } };
}
/** A save acknowledged after unmount may already be present under a newer server revision. */
export function acknowledgedFields(draft: DeskDraft, server: CoachPatch, revision?: Revision): CoachPatch {
  const matched: CoachPatch = {};
  for (const field of fields) {
    if (
      draft.patch[field] !== undefined &&
      draft.bases[field] !== fieldRevision(field, revision) &&
      sameJson(draft.patch[field], server[field])
    )
      Object.assign(matched, { [field]: draft.patch[field] });
  }
  return matched;
}
