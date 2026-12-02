import { publicSnap } from "../../../supabase/functions/_shared/call-sheet/state";
import type { SnapEvent } from "../../../supabase/functions/_shared/call-sheet/engineTypes";
import type { Playbook } from "../../../supabase/functions/_shared/call-sheet/book";
import type { FilmGame, FilmOverlay } from "./filmData";

export interface LocalFilm {
  game: FilmGame;
  ownerTeamId?: string;
  overlay: FilmOverlay[];
}

/** A local rehearsal exposes the same single-coach view as an official film packet. */
export function projectLocalFilm(header: Omit<FilmGame, "events">, events: SnapEvent[], ownBook?: Playbook): LocalFilm {
  const overlay = ownBook ? events.map((e) => ({ seq: e.seq, trace: e.privateTrace.home })) : [];
  const used = new Set(overlay.map((row) => row.trace?.callId));
  const designs = Object.fromEntries((ownBook?.plays ?? [])
    .filter((p) => used.has(p.id))
    .map((p) => [p.id, p]));
  return {
    game: { ...header, events: events.map(publicSnap), designs },
    ownerTeamId: ownBook ? header.home.id : undefined,
    overlay,
  };
}
