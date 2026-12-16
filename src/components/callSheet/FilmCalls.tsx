import { memo } from "react";
import { clockLabel, downLabel, fieldPosition, keyMatchup, otherSide, periodName, readable } from "./filmData";
import type { FilmGame, FilmOverlay, PublicSnap, Side } from "./filmData";

/** Older recordings can carry a stock scrimmage family on a clock play. */
function publicCalls(snap: PublicSnap) {
  switch (snap.outcome) {
    case "timeout": return { stoppage: "Team timeout" };
    case "twoMinute": return { stoppage: "Two-minute warning" };
    case "periodEnd": return { stoppage: "End of " + periodName(snap.before.period) };
    case "gameEnd": return { stoppage: "End of game" };
    case "kneel": return { offense: "Quarterback kneel", defense: "Victory defense" };
    case "spike": return { offense: "Clock spike", defense: "Clock defense" };
    case "kickoff": return { offense: "Kickoff", defense: "Kick return" };
    case "freeKick": return { offense: "Free kick", defense: "Kick return" };
    case "onside": return { offense: "Declared onside kick", defense: "Hands team" };
    case "extraPoint": return { offense: "Extra-point kick", defense: "Goal line" };
    case "twoPoint": return { offense: snap.offenseConcept === "Try kneel" ? "Try kneel" : "Two-point try", defense: "Goal line" };
    case "punt": return { offense: "Punt", defense: "Kick pressure" };
    case "fieldGoal":
    case "missedFieldGoal": return { offense: "Field goal", defense: "Kick pressure" };
    case "blockedKick":
      return snap.credits.some((c) => c.stat === "punts" && c.value > 0)
        ? { offense: "Punt", defense: "Kick pressure" }
        : { offense: "Field goal", defense: "Kick pressure" };
    case "penalty":
      if (snap.penalty?.contactAt == null &&
          /^(false start|delay of game|offside|neutral zone infraction|encroachment)$/i.test(snap.penalty?.name ?? ""))
        return { stoppage: "Before the snap" };
  }
  return { offense: readable(snap.offenseConcept || "Offense"), defense: readable(snap.defenseConcept || "Defense") };
}

export const FilmCalls = memo(function FilmCalls({ game, snap, owner, trace }: {
  game: FilmGame;
  snap: PublicSnap;
  owner?: Side;
  trace?: FilmOverlay["trace"];
}) {
  const calls = publicCalls(snap);
  const offense = snap.before.offense;
  const first = owner ?? offense;
  const reason = trace?.reason.startsWith("rule: ")
    ? "Rule · " + trace.reason.slice(6)
    : trace?.reason === "situation weights" ? "Situational play mix" : trace?.reason && readable(trace.reason);
  return (
    <div className="csf-line-calls" role="group" aria-label="Calls at the line" aria-live="polite" aria-atomic="true">
      {calls.stoppage ? (
        <div className="csf-line-call">
          <span>Stoppage</span><strong>{calls.stoppage}</strong>
        </div>
      ) : [first, otherSide(first)].map((side) => {
        const unit = side === offense ? "offense" : "defense";
        const own = side === owner;
        return (
          <div className="csf-line-call" key={side}>
            <span>{own ? "Your" : game[side].abbreviation} {unit}</span>
            <strong>{own && trace ? trace.label : calls[unit]}</strong>
            {own && trace && unit === "offense" && (game.rulesVersion ?? 1) >= 5 &&
              <small>{calls.offense}{snap.protectors > 5 && " · " + snap.protectors + " protect"}</small>}
            {own && reason && <small>{reason}{trace?.decisionClock != null && " · " + clockLabel(trace.decisionClock)}</small>}
          </div>
        );
      })}
    </div>
  );
});

export const SnapBreakdown = memo(function SnapBreakdown({ game, snap }: { game: FilmGame; snap: PublicSnap }) {
  const board = snap.after;
  const duel = keyMatchup(snap);
  function player(side: Side, id: string) {
    const actor = snap.actors.find((a) => a.id === id && a.side === side);
    const name = game[side].players?.[id] ?? actor?.position;
    if (!name) return null;
    return actor ? `#${actor.number} ${name}` : name;
  }
  const receiver = duel?.kind === "coverage" && player(snap.before.offense, duel.attack);
  const cover = duel?.kind === "coverage" && player(otherSide(snap.before.offense), duel.defense);
  const clock = snap.clock;
  const restart = clock && clock.restart !== "end" && (snap.penalty || snap.outcome === "fumble" || clock.reason.includes("Injury"))
    ? { running: "Clock running", snap: "Clock starts on snap", ready: "Clock starts on ready" }[clock.restart]
    : null;
  const next = snap.points || board.phase === "final"
    ? `${game.away.abbreviation} ${board.score.away} · ${game.home.abbreviation} ${board.score.home}`
    : `${game[board.offense].abbreviation} · ${downLabel(board)} · ${fieldPosition(board)}`;
  return (
    <div className="csf-film-call" role="status" aria-label="Snap breakdown" aria-atomic="true">
      <span className="csf-film-tag">{next}</span>
      <strong>{snap.commentary}</strong>
      {receiver && cover && <p>Target · {receiver} / Coverage · {cover}</p>}
      {snap.evidence[0] && <p>{snap.evidence[0]}</p>}
      {restart && <p>{restart} · {clock.playClock}s play clock</p>}
    </div>
  );
});
