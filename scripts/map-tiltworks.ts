// node --import tsx scripts/map-tiltworks.ts [--csv]   (no browser or database)
import { createGame, tickGame } from "../src/lib/tiltworks/game";
import type { Controls, Game, Side } from "../src/lib/tiltworks/types";

const options = { left: false, right: false, nudge: 0, launch: 0, charge: 0 } as const;
function trial(start: Game, side: Side, delay: number) {
  const g = {
    ...start,
    balls: structuredClone(start.balls),
    bats: structuredClone(start.bats),
    contacts: [],
    events: [],
  } as Game;
  const c: Controls = { ...options };
  const b = g.balls[0];
  let impact = 0,
    location = 0,
    speed = 0,
    angle = 0,
    mouth = "",
    outcome = "miss";
  const end = delay + 420;
  for (let t = 0; t < end; t++) {
    c[side] = t >= delay;
    tickGame(g, c);
    if (g.phase !== "play") break;
    if (!impact) {
      const contact = g.contacts.find((x) => x.id === side && x.tick >= start.tick + delay + 1);
      if (contact) {
        impact = t + 1;
        location = contact.offset;
      }
    }
    if (!speed && b.y < 740 && impact) {
      speed = Math.hypot(b.vx, b.vy);
      angle = (Math.atan2(b.vx, -b.vy) * 180) / Math.PI;
    }
    if (!mouth && b.where !== "field") mouth = b.where;
    // Reject bank shots and subsequent rebounds off posts or other devices.
    if (
      g.contacts.some((c) => c.tick > start.tick + impact && c.speed > 100 && c.id !== side && impact > 0)
    )
      break;
    if (g.ramps || g.orbits || b.where === "station") {
      outcome = g.ramps ? "Trestle" : g.orbits ? "Express" : "Station";
      break;
    }
    if (speed && b.where === "field" && b.vy > 0) break;
  }
  return {
    delay,
    impact,
    offsetMm: location.toFixed(1),
    exitMmPerSec: speed.toFixed(0),
    angleDeg: angle.toFixed(2),
    mouth,
    switches: g.events
      .filter((e) =>
        ["ramp", "fork", "orbit", "station", "spinner", "target", "sling", "pop", "drain"].includes(e.type),
      )
      .map((e) => e.type + (e.id ? ":" + e.id : "") + "@" + (e.tick - start.tick))
      .join(">"),
    outcome,
  };
}
if (process.argv.includes("--csv"))
  console.log("side,setup,delay,impact,offsetMm,exitMmPerSec,angleDeg,mouth,switches,outcome");
for (const side of ["left", "right"] as const) {
  const game = createGame(side);
  game.diagnostics = true;
  for (const setup of ["feed", "cradle"]) {
    if (setup === "cradle") for (let i = 0; i < 1200; i++) tickGame(game, { ...options, [side]: true });
    let last = "",
      begin = 0;
    const windows = [];
    const count = setup === "feed" ? 401 : 245;
    for (let d = 0; d <= count; d++) {
      const result = trial(game, side, d);
      if (process.argv.includes("--csv")) console.log([side, setup, ...Object.values(result)].join(","));
      if (result.outcome === last && d < count) continue;
      if (last && last !== "miss")
        windows.push(
          last + " " + begin + "–" + (d - 1) + " (" + (((d - begin) * 1000) / 240).toFixed(1) + " ms)",
        );
      last = result.outcome;
      begin = d;
    }
    console.error(side, setup, windows.join(", "));
  }
}
