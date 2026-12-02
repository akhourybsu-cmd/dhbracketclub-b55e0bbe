import { describe, expect, it } from "vitest";
import { restorePlayedProfiles, type DeskDraft } from "@/components/callSheet/deskDraft";
import { defaultPlan, generateRoster } from "../../supabase/functions/_shared/call-sheet/book";

const [starter, reserve] = generateRoster("harbor");
const plan = defaultPlan();

describe("restoring a roster draft after game day", () => {
  it("restores a credited player's details and keeps the coach’s lineup, new player edits and weekly plan", () => {
    const pending = { ...reserve, name: "Ellis Ward" };
    const draft: DeskDraft = {
      patch: { roster: [{ ...starter, name: "Old draft", number: 99, active: false }, pending], plan },
      bases: { roster: 1, plan: 4 },
    };
    const result = restorePlayedProfiles(draft, [starter, reserve], { [starter.id]: "played" });
    expect(result.patch.roster).toEqual([{ ...starter, active: false }, pending]);
    expect(result.patch.plan).toBe(plan);
    expect(result.bases).toEqual(draft.bases);
    expect(restorePlayedProfiles(result, [starter, reserve], { [starter.id]: "played" })).toBe(result);
  });

  it("clears the roster draft when only the superseded name was edited, keeping other work", () => {
    const draft: DeskDraft = {
      patch: { roster: [{ ...starter, name: "Old draft" }], plan },
      bases: { roster: 1, plan: 4 },
    };
    expect(restorePlayedProfiles(draft, [starter], { [starter.id]: "played" })).toEqual({
      patch: { plan }, bases: { plan: 4 },
    });
    expect(restorePlayedProfiles(draft, [starter], { [starter.id]: "frozen" })).toBe(draft);
  });

  it("keeps a waiver replacement's own lineup and reinstates any missing official player", () => {
    const replacement = { ...starter, athleteId: "waiver-pick", name: "Jay Rivers" };
    const draft: DeskDraft = { patch: { roster: [{ ...starter, active: !starter.active }] }, bases: { roster: 1 } };
    expect(restorePlayedProfiles(draft, [replacement, reserve], {
      [starter.id]: "played", [reserve.id]: "played",
    })).toEqual({ patch: {}, bases: {} });
  });
});
