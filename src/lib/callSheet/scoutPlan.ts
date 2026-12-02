import {
  scoutSituations,
  setProtection,
  type Play,
  type Playbook,
  type WeeklyPlan,
} from "../../../supabase/functions/_shared/call-sheet/book";

/** A recommendation writes the same situation that supplied the report's sample. */
export function scoutPlanPatch(
  kind: keyof typeof scoutSituations,
  book: Playbook,
  plan: WeeklyPlan,
): { plan: WeeklyPlan; book?: Playbook } {
  const situation = scoutSituations[kind];
  const unit = kind === "protection" ? "offense" : "defense";
  const rules = plan.rules.filter((rule) => rule.unit !== unit || rule.situation !== situation);
  if (rules.filter((rule) => rule.unit === unit).length >= 5) {
    throw new Error(`Remove one ${unit} priority rule from your call sheet to make room.`);
  }
  const withRule = (play: Play): WeeklyPlan => ({
    ...plan,
    rules: [{ situation, unit, playId: play.id }, ...rules],
  });
  if (kind === "coverage") {
    const calls = book.plays.filter((play) => play.unit === "defense");
    const frontStrength = (play: Play) =>
      play.assignments.reduce((n, a) => n + (a.task === "fit" ? 2 : Number(a.task === "rush" || a.task === "contain")), 0);
    const front = calls.find((p) => p.templateId === "bear") ??
      calls.reduce<Play | undefined>((best, play) =>
        !best || frontStrength(play) > frontStrength(best) ? play : best, undefined);
    if (!front) throw new Error("Create or add a defensive call in your playbook first.");
    return { plan: withRule(front) };
  }
  const base = book.plays.find((p) => p.id === "quick-outs" && p.kind === "pass") ??
    book.plays.find((p) => p.kind === "pass");
  if (!base) throw new Error("Create or add a pass in your playbook first.");
  if (base.protection === 6) return { plan: withRule(base) };
  const protectedPlay = setProtection(base, 6);
  const existing = book.plays.find((p) =>
    /^scout-protection(?:-\d+)?$/.test(p.id) && p.kind === "pass" &&
    p.protection === 6 && p.templateId === base.templateId &&
    p.formation === base.formation && p.direction === base.direction &&
    p.motion === protectedPlay.motion &&
    JSON.stringify(p.assignments) === JSON.stringify(protectedPlay.assignments),
  );
  if (existing) return { plan: withRule(existing) };
  if (book.plays.length >= 64) throw new Error("Make room for a six-protector pass in your playbook first.");
  let id = "scout-protection";
  for (let i = 2; book.plays.some(play => play.id === id); i++) id = `scout-protection-${i}`;
  const play = { ...protectedPlay, id, name: base.name.slice(0, 32) + " · six protect", revision: 1 };
  return { book: { ...book, plays: [...book.plays, play] }, plan: withRule(play) };
}
