import type { PublicSnap } from "./filmData";

export type FilmCue =
  | "snap" | "kick" | "pass" | "catch" | "loose" | "tackle" | "sack"
  | "whistle" | "flag" | "timeout" | "period" | "final"
  | "firstDown" | "turnover" | "score" | "touchdown";

interface Beat { at: number; cue: FilmCue }

// Times are fractions of the recorded play, never wall time. Results stay silent
// until the scoreboard changes at the whistle, including on a return for six.
export function filmBeats(snap: PublicSnap): Beat[] {
  const beats: Beat[] = [];
  const add = (at: number, cue: FilmCue) => beats.push({ at, cue });
  const { outcome, penalty, ball, credits, participants } = snap;
  const final = snap.after.phase === "final";
  if (outcome === "gameEnd") return [{ at: 1, cue: "final" }];
  if (outcome === "periodEnd") {
    // A huddle can run out the clock just before the *actual* period change.
    if (snap.after.period !== snap.before.period) add(1, "period");
    return beats;
  }
  if (outcome === "timeout" || outcome === "twoMinute") return [{ at: 1, cue: "timeout" }];
  if (outcome === "penalty" || (penalty && penalty.disposition !== "declined")) {
    return [{ at: 1, cue: "flag" }];
  }

  if (snap.actors.length) {
    const control = ball.control ?? [];
    const fromTee = snap.before.phase === "kickoff" || snap.before.phase === "freeKick";
    if (!fromTee) add(0, "snap");
    for (const [i, record] of control.entries()) {
      const previous = control[i - 1];
      if (record.kind === "flight") add(record.t, participants.kicker || fromTee ? "kick" : "pass");
      if (record.kind === "loose") add(record.t, "loose");
      if (record.kind === "held" && record.holder && previous?.kind === "flight") add(record.t, "catch");
    }
    // A participant can be assigned to pursue the runner without making contact.
    // Follow the scorer's tackle credit, respecting sideline stops and kneels.
    if (!snap.geometry?.exit && outcome !== "kneel" && outcome !== "fumble") {
      const credited = (stat: string) => credits.some((credit) => credit.stat === stat && credit.value > 0);
      if (credited("sacks")) add(0.96, "sack");
      else if (credited("tackles")) add(0.96, "tackle");
    }
  }
  add(1, final ? "final" : penalty ? "flag" : "whistle");
  if (snap.points > 0) add(1, snap.points === 6 ? "touchdown" : "score");
  else if (snap.turnover) add(1, "turnover");
  else if (credits.some((credit) => credit.stat === "firstDowns" && credit.value > 0)) add(1, "firstDown");
  return beats;
}

// A reduced-motion player only sees a few keyframes. Avoid stacking a whole
// series of earlier exchanges on their next still or on a delayed browser frame.
export function crossedBeats(beats: Beat[], previous: number, frame: number): FilmCue[] {
  if (frame <= previous) return [];
  const crossed = beats.filter(({ at }) => at > previous && at <= frame);
  if (frame - previous <= 0.25) return crossed.map(({ cue }) => cue);
  return crossed.filter(({ at }) => at === frame || (frame < 1 && at === crossed[crossed.length - 1].at))
    .map(({ cue }) => cue);
}
