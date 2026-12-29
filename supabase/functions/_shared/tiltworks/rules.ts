import type { Game } from "./types.ts";
export const awards = {
  skill: 25000,
  spinner: 100,
  sling: 250,
  pop: 1000,
  target: 2500,
  station: 5000,
  route: 15000,
  combo: 30000,
  lit: 50000,
  jackpot: 75000,
  super: 250000,
  bonus: 5000,
} as const;
export const timing = {
  save: 8,
  combo: 5,
  choice: 0.7,
  lock: 0.115,
  rescue: 5,
  kick: 0.41,
  failed: 3,
  bonus: 1.8,
  search: 4.5,
};
const k = (n: number) => (n >= 1000 && n % 1000 === 0 ? n / 1000 + "K" : n.toLocaleString("en-US"));
export const rules = [
  {
    title: "Skill shot",
    text: `Pull the spring or hold Space. Ease off for the right lane, pull harder for the left. Roll through the lit lane for ${k(awards.skill)}. One ${timing.save}s save per ball.`,
  },
  {
    title: "1 · Trestle",
    text: `Shoot the left ramp with the right bat. Clear the crest for ${k(awards.route)}. Tap a bat at the brass fork to choose your return. Left sets up Express.`,
  },
  {
    title: "3 · Express",
    text: `Send the ball up the right spinner lane and round the arch for ${k(awards.route)}. It feeds left. Make the other route within ${timing.combo}s of a return for ${k(awards.combo)} extra.`,
  },
  {
    title: "13 · Midnight",
    text: `Get 1 and 3 in either order. They stay lit between balls. Shoot the center tunnel for ${k(awards.lit)} and two balls with one ${timing.rescue}s rescue. Unlit pays ${k(awards.station)}.`,
  },
  {
    title: "Super Jackpot",
    text: `In multiball, each route pays one ${k(awards.jackpot)} jackpot. Collect both, then shoot 13 for ${k(awards.super)}. Repeat while both balls stay in play.`,
  },
  {
    title: "Yard bonus",
    text: `Hit D and H to raise your multiplier up to 5×. Each route adds ${k(awards.bonus)} before the multiplier. Three quick nudges tilt the table and forfeit your bonus and save.`,
  },
  {
    title: "Switches",
    text: `Spinner ${k(awards.spinner)} per turn · slings ${k(awards.sling)} · bumpers ${k(awards.pop)} · D and H ${k(awards.target)} each. Three balls per game.`,
  },
];
export function objective(g: Game) {
  if (g.tilted) return "Tilt · flippers off";
  if (g.phase === "bonus") return "Ball " + g.turn + " bonus";
  if (g.phase === "ready") {
    if (g.serveReason === "recovery") return "Ball recovered · launch again";
    if (g.serveReason === "saved") return "Ball saved · launch again";
    if (g.serveReason === "short") {
      const power = g.skillOpen ? ["100%", "75%", "50%"][g.skill] : "50% or more";
      return "Too soft · hold to " + power;
    }
    return "Pull or hold · " + ["Full for left lane", "¾ for middle lane", "½ for right lane"][g.skill];
  }
  if (g.balls.some((b) => b.search)) return "Ball search · stand by";
  if (g.forkBall >= 0 && g.tick < g.forkUntil) return "Tap left or right to choose return";
  if (g.starting) return "Midnight · second ball launching";
  if (g.multiball)
    return [
      "Shoot either route for Jackpot",
      "Right orbit for Jackpot",
      "Left ramp for Jackpot",
      "Shoot 13 for Super",
    ][g.jackpots];
  if (!g.multiball && g.balls.some((b) => b.where === "pending")) return "Ball saved · returning to plunger";
  if (g.skillOpen) return "Aim for the " + ["left", "middle", "right"][g.skill] + " lane";
  return [
    "Light 1 or 3 · ramp or orbit",
    "Shoot the right orbit",
    "Shoot the left ramp",
    "Station 13 is lit · shoot center",
  ][g.digits];
}
