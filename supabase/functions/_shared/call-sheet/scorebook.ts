// The worker can reduce its compact source stream without ball or player tracks.
import type { PublicSnap, Side, SnapEvent, StatBook } from "./engineTypes.ts";
type ScoredEvent = Pick<SnapEvent, "before" | "scoringSide" | "points" | "credits">;
type CreditedSnap = Pick<SnapEvent, "credits">;

/** A red-zone opportunity requires an official snap from the opponent's 20 or closer. */
export function isRedZoneSnap(snap: Pick<SnapEvent, "before" | "counted">): boolean {
  return snap.counted && snap.before.phase === "snap" && snap.before.yard >= 80;
}

export function snapCredit(snap: CreditedSnap, side: Side, stat: string): number {
  return snap.credits.reduce((sum, c) => sum + (c.side === side && c.stat === stat ? c.value : 0), 0);
}

/** The turnover flag alone also covers downs. A runner can even recover
 * his own fumble and still turn the ball over on fourth down. */
export function giveawaySide(s: PublicSnap): Side | undefined {
  // The receiver on a muffed punt is on the other side from the snap offense.
  if (!s.counted) return;
  if (s.outcome === "interception") return s.before.offense;
  return s.credits.find((c) => c.stat === "fumblesLost" && c.value > 0)?.side;
}

export function isTakeaway(s: PublicSnap) {
  return giveawaySide(s) !== undefined;
}

export function changedOnDowns(s: PublicSnap) {
  return s.before.phase === "snap" && s.before.down === 4 && !s.points && !isTakeaway(s) &&
    (s.turnover || (s.before.offense !== s.after.offense && snapCredit(s, s.before.offense, "fourthDownAttempts") > 0));
}

// An offensive teammate's legal advance after a fumble belongs to the offense
// without inflating the original runner's gain or the passer's completion.
export function teamNetYards(team: Record<string, number>): number {
  return (team.rushYards ?? 0) + (team.passYards ?? 0) + (team.fumbleRecoveryYards ?? 0) - (team.sackYards ?? 0);
}

export function netScrimmageYards(snap: CreditedSnap, side: Side): number {
  return teamNetYards({
    rushYards: snapCredit(snap, side, "rushYards"),
    passYards: snapCredit(snap, side, "passYards"),
    fumbleRecoveryYards: snapCredit(snap, side, "fumbleRecoveryYards"),
    sackYards: snapCredit(snap, side, "sackYards"),
  });
}

export function scorebook(events: readonly ScoredEvent[], frozenPlayerIds: readonly string[] = []): StatBook {
  const book: StatBook = {
    score: { home: 0, away: 0 },
    quarters: [],
    teams: { home: {}, away: {} },
    players: {},
  };
  for (const event of events) {
    const quarter = event.before.period - 1;
    if (!Number.isInteger(quarter) || quarter < 0) throw new Error("Invalid scoring period");
    while (book.quarters.length <= quarter) book.quarters.push({ home: 0, away: 0 });
    if (event.points) {
      if (!event.scoringSide || !Number.isInteger(event.points) || event.points < 0)
        throw new Error("Invalid scoring credit");
      book.score[event.scoringSide] += event.points;
      book.quarters[quarter][event.scoringSide] += event.points;
    }
    for (const credit of event.credits) {
      const team = book.teams[credit.side];
      team[credit.stat] = (team[credit.stat] ?? 0) + credit.value;
      if (credit.player !== null) {
        const player = book.players[credit.player] ?? (book.players[credit.player] = {});
        player[credit.stat] = (player[credit.stat] ?? 0) + credit.value;
      }
    }
  }
  for (const id of frozenPlayerIds) book.players[id] ??= { snaps: 0 };
  return book;
}
