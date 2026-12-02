// The worker can reduce its compact source stream without ball or player tracks.
import type { Side, SnapEvent, StatBook } from "./engineTypes.ts";
type ScoredEvent = Pick<SnapEvent, "before" | "scoringSide" | "points" | "credits">;
type CreditedSnap = Pick<SnapEvent, "credits">;

export function snapCredit(snap: CreditedSnap, side: Side, stat: string): number {
  return snap.credits.reduce((sum, c) => sum + (c.side === side && c.stat === stat ? c.value : 0), 0);
}

export function netScrimmageYards(snap: CreditedSnap, side: Side): number {
  return snapCredit(snap, side, "rushYards") + snapCredit(snap, side, "passYards") - snapCredit(snap, side, "sackYards");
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
