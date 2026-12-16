// Freeze the adjudicated contact points even for a headless worker run.
// Positions in this record are fixed stadium coordinates. Display frames
// interpolate to these positions, never the reverse.
import type { PassFlight, SnapEvent, SnapGeometry } from "./engineTypes.ts";
import { hashY } from "./spatialGeometry.ts";
import { clamp, type SnapDecision } from "./state.ts";

const round = (n: number) => Math.round(n * 100) / 100;

export function passTiming(pass: PassFlight | undefined, throwTime: number | undefined, airYards: number) {
  const released = clamp(0.3 + (pass?.releasedAt ?? throwTime ?? 2.45) * 0.055, 0.37, 0.57);
  const flight = pass ? (pass.touchedAt - pass.releasedAt) * 0.19 : 0.13 + Math.max(0, airYards) * 0.005;
  const caught = clamp(released + flight, released + 0.1, 0.81);
  return { released, caught };
}

export function prepareContacts(e: SnapEvent, call: SnapDecision, throwTime?: number, aimY?: number) {
  if (!e.counted) return;
  const b = e.before, p = e.participants;
  const hash = hashY(b);
  const fixed = (yard: number, y: number) => ({
    x: round(clamp(b.direction === 1 ? yard : 100 - yard, 0, 100)),
    y: round(clamp(y, 0, 53.3)),
  });
  if (call.defensiveTryReturn) {
    (e.geometry ??= {}).dead = fixed(0, hash + 4 * b.direction);
    return;
  }
  if (["kickoff", "freeKick", "onside", "punt", "blockedKick"].includes(e.outcome)) {
    const arrival = call.touchback ? 100 : b.yard + e.yards;
    const lateral = e.outcome === "onside" ? -12 : p.muffer ? 1 : Math.min(4, e.returnYards / 5);
    (e.geometry ??= {}).dead = fixed(arrival - e.returnYards, (aimY ?? hash) + lateral * b.direction);
    return;
  }
  const pass = e.geometry?.pass;
  if (e.outcome === "fumble" && e.geometry?.dead) {
    const loose = pass?.direction === "backward" && p.runner === p.qb
      ? pass.touch : [
        clamp(call.yards ?? 0, -b.yard, 100 - b.yard),
        round((e.geometry.dead.y - hash) * b.direction - (call.lost ? Math.min(3, e.returnYards / 6) : 0)),
      ] as [number, number];
    e.geometry.loose = loose;
  }
  const contacts: NonNullable<SnapGeometry["contacts"]> = [];
  for (const { player, stat } of e.credits) {
    if (!player) continue;
    if (stat === "passBreakups" && pass) {
      const { caught } = passTiming(pass, throwTime, e.airYards);
      const touch = fixed(b.yard + pass.touch[0], hash + pass.touch[1] * b.direction);
      contacts.push({ player, kind: "deflection", at: [round(caught), touch.x, touch.y] });
    }
    if ((stat === "tackles" || stat === "assists") && e.geometry?.dead) {
      // A strip-sack can credit the defender with both the tackle and the
      // ensuing return. The contact is at the strip, not at the return goal.
      const strip = e.outcome === "fumble" && call.basis === "sack" && p.runner === p.qb;
      const spot = strip ? fixed(b.yard + (call.yards ?? 0), hash) : e.geometry.dead;
      contacts.push({ player, kind: stat === "tackles" ? "tackle" : "assist",
        at: [strip ? 0.68 : 0.96, spot.x, spot.y] });
    }
  }
  if (contacts.length) (e.geometry ??= {}).contacts = contacts;
}
