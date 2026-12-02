import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RosterRecruitment } from "@/components/callSheet/RosterRecruitment";
import { generatePlayerPreview, playerNameKey, rosterNameConflicts, scoutVacancies } from "@/lib/callSheet/recruitment";
import {
  generateRoster,
  ratingCost,
  validateRoster,
  validateRosterDraft,
  type Player,
} from "../../supabase/functions/_shared/call-sheet/book";

afterEach(cleanup);
const team = "harbor";
const base = generateRoster(team);
const scouted = scoutVacancies(team, []);
function workspace(initial: Player[] = [], locked = false) {
  const signed = vi.fn();
  function Desk() {
    const [roster, setRoster] = useState(initial);
    return (
      <RosterRecruitment
        teamId={team}
        roster={roster}
        savedRoster={roster}
        locked={locked}
        seasonStarted={false}
        onChange={(next) => {
          signed(next);
          setRoster(next);
        }}
      />
    );
  }
  render(<Desk />);
  return signed;
}

describe("founding recruitment", () => {
  it("opens a blank locker and keeps browsed and dismissed scouting offers out of the roster", async () => {
    const sign = workspace();
    expect(screen.getByRole("progressbar", { name: "Signed players" })).toHaveAttribute("value", "0");
    fireEvent.click(screen.getByRole("button", { name: "Scout players" }));
    const board = within(screen.getByRole("dialog", { name: "Scouting board" }));
    expect(board.getByText(scouted[0].name)).toBeVisible();
    fireEvent.click(board.getByText(scouted[0].name));
    expect(within(board.getByText(scouted[0].name).closest("details")!).getByText("power")).toBeVisible();
    expect(sign).not.toHaveBeenCalled();
    fireEvent.click(board.getByRole("button", { name: "Review remaining players" }));
    expect(screen.getByRole("dialog", { name: "Review remaining players" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sign).not.toHaveBeenCalled();
  });
  it("can sign one named player, catches duplicate jerseys, and fills the remaining class only on confirmation", async () => {
    const sign = workspace();
    fireEvent.click(screen.getByRole("button", { name: "Create player" }));
    expect(screen.getByRole("button", { name: "Sign player" })).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "New player name" }), {
      target: { value: "Jo Bell" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Position" }), { target: { value: "LB" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Position" }), { target: { value: "QB" } });
    expect(screen.getByRole("textbox", { name: "New player name" })).toHaveValue("Jo Bell");
    fireEvent.change(screen.getByRole("textbox", { name: "Jersey number" }), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Technician" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign player" }));
    expect(sign.mock.calls[0][0][0]).toMatchObject({
      name: "Jo Bell",
      position: "QB",
      number: 2,
      archetype: "Technician",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Create player" }));
    fireEvent.change(screen.getByRole("textbox", { name: "New player name" }), {
      target: { value: "Ben Swift" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Jersey number" }), { target: { value: "2" } });
    expect(screen.getByRole("button", { name: "Sign player" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Scout players" }));
    fireEvent.click(screen.getByRole("button", { name: "Review remaining players" }));
    expect(sign).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Sign 52 players" }));
    const full: Player[] = sign.mock.calls[1][0];
    expect(full[0]).toEqual(sign.mock.calls[0][0][0]);
    expect(validateRoster(full, team)).toEqual([]);
  });
  it("allows a single scouted signing in the chosen position and prevents changes while locked", async () => {
    const sign = workspace();
    fireEvent.click(screen.getByRole("button", { name: "Scout players" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Position" }), { target: { value: "WR" } });
    const wr = scouted.find((p) => p.position === "WR")!;
    fireEvent.click(screen.getByRole("button", { name: `Sign ${wr.name} as WR 1` }));
    expect(sign).toHaveBeenCalledWith([wr]);
    cleanup();
    workspace([], true);
    expect(screen.getByRole("button", { name: "Create player" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Generate player" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Scout players" })).toBeDisabled();
  });
  it("lets a coach roll, dismiss, edit, then explicitly sign a single generated player", async () => {
    const signed = workspace([base[0]]);
    const open = () => fireEvent.click(screen.getByRole("button", { name: "Generate player" }));
    const playerName = () => screen.getByRole<HTMLInputElement>("textbox", { name: "New player name" });
    open();
    const originalName = playerName().value;
    expect(originalName).not.toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Generate again" }));
    expect(playerName().value).not.toBe(originalName);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(signed).not.toHaveBeenCalled();
    open();
    fireEvent.change(screen.getByRole("combobox", { name: "Position" }), { target: { value: "P" } });
    fireEvent.change(playerName(), { target: { value: "Arden Fox" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Jersey number" }), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Balanced" }));
    fireEvent.click(screen.getByText("Edit ratings"));
    const power = screen.getByRole("spinbutton", { name: "power" });
    fireEvent.change(power, { target: { value: "95" } });
    expect(screen.getByText(/Free up .* talent points/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Sign player" })).toBeDisabled();
    fireEvent.change(power, { target: { value: "82" } });
    expect(signed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sign player" }));
    expect(signed).toHaveBeenCalledTimes(1);
    expect(signed.mock.calls[0][0]).toEqual([
      base[0],
      expect.objectContaining({
        name: "Arden Fox",
        number: 10,
        position: "P",
        role: "Punter",
        archetype: "Custom",
        ratings: expect.objectContaining({ power: 82 }),
      }),
    ]);
    expect(validateRosterDraft(signed.mock.calls[0][0], team)).toEqual([]);
  });
  it("generates a full legal class without consuming a signing slot or upgrading its talent budget on rerolls", () => {
    const signed: Player[] = [];
    // Both ends of the draw range exercise every position, even when the preferred jerseys are taken.
    for (const founder of base) {
      const vacancy = scoutVacancies(team, signed).find((p) => p.id === founder.id)!;
      const first = generatePlayerPreview(vacancy, signed, "", () => 0);
      const next = generatePlayerPreview(vacancy, signed, first.name, () => 0.99999);
      expect(next.name).not.toBe(first.name);
      expect(next.id).toBe(vacancy.id);
      expect(next.athleteId).toBeUndefined();
      expect(ratingCost(next.ratings)).toBeLessThanOrEqual(ratingCost(founder.ratings));
      signed.push(next);
      expect(validateRosterDraft(signed, team)).toEqual([]);
    }
    expect(validateRoster(signed, team)).toEqual([]);
    expect(new Set(signed.map((p) => playerNameKey(p.name))).size).toBe(53);
    expect(new Set(signed.filter((p) => p.position === "OL").map((p) => p.role))).toEqual(
      new Set(["Left tackle", "Left guard", "Center", "Right guard", "Right tackle"]),
    );
  });
  it("keeps individual offers stable across signings, resolving a coach-authored name collision on the board", () => {
    const authored = { ...scouted[0], name: scouted[4].name.toUpperCase().replace(" ", "   ") };
    const remaining = scoutVacancies(team, [authored]);
    const full = [authored, ...remaining];
    expect(new Set(full.map((p) => playerNameKey(p.name))).size).toBe(53);
    expect(remaining.find((p) => p.id === scouted[4].id)?.name).not.toBe(scouted[4].name);
    expect(scoutVacancies(team, [authored, remaining[0]])).toEqual(remaining.slice(1));
    expect(remaining.slice(4)).toEqual(scouted.slice(5));
    expect(validateRoster(full, team)).toEqual([]);
  });
  it("gives each roster a varied signing class without changing founding slots or budgets", () => {
    const all = new Set<string>();
    for (let teamIndex = 0; teamIndex < 20; teamIndex++) {
      const id = "franchise-" + teamIndex;
      const offers = scoutVacancies(id, []);
      expect(new Set(offers.map((p) => p.name.split(" ")[0])).size).toBe(53);
      expect(new Set(offers.map((p) => p.name.slice(p.name.indexOf(" ") + 1))).size).toBe(53);
      expect(offers.map((p) => ({ ...p, name: "" }))).toEqual(generateRoster(id).map((p) => ({ ...p, name: "" })));
      for (const offer of offers) all.add(offer.name);
    }
    expect(all.size).toBeGreaterThan(900);
  });
  it("catches duplicate names while creating or editing a generated prospect", async () => {
    const sign = workspace([{ ...base[0], name: "Jules Mac Lane" }]);
    for (const action of ["Create player", "Generate player"]) {
      fireEvent.click(screen.getByRole("button", { name: action }));
      const field = screen.getByRole("textbox", { name: "New player name" });
      fireEvent.change(field, { target: { value: "  jULES  mac  lane " } });
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByRole("button", { name: "Sign player" })).toBeDisabled();
      fireEvent.change(field, { target: { value: "Jules Turner" } });
      expect(screen.getByRole("button", { name: "Sign player" })).toBeEnabled();
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
    expect(sign).not.toHaveBeenCalled();
  });
  it("allows an existing pair of namesakes to stay on the same slots and rejects a new namesake", () => {
    const saved = base.slice(0, 3).map((p, i) => ({ ...p, name: i < 2 ? "Casey Ward" : "Ari Rhodes" }));
    expect(rosterNameConflicts(saved, saved)).toEqual([]);
    expect(rosterNameConflicts([{ ...saved[0], athleteId: "new signing" }, ...saved.slice(1)], saved)).toHaveLength(1);
    expect(rosterNameConflicts([saved[1], { ...saved[2], name: " CASEY  WARD " }], saved)).toHaveLength(1);
    expect(rosterNameConflicts([{ ...saved[0], name: "Casey Dean" }, saved[1], saved[2]], saved)).toEqual([]);
  });
  it("shows the final signing as a draft until the saved roster arrives and keeps keyboard focus", async () => {
    const first52 = base.slice(0, 52);
    const onChange = vi.fn();
    const desk = (roster: Player[], savedRoster: Player[]) => (
      <RosterRecruitment
        teamId={team}
        roster={roster}
        savedRoster={savedRoster}
        locked={false}
        seasonStarted={false}
        onChange={onChange}
      />
    );
    const { rerender } = render(desk(first52, first52));
    fireEvent.click(screen.getByRole("button", { name: "Scout players" }));
    const prospect = scoutVacancies(team, first52)[0];
    const sign = screen.getByRole("button", {
      name: `Sign ${prospect.name} as ${prospect.position} ${prospect.depth}`,
    });
    fireEvent.click(sign);
    fireEvent.click(sign);
    expect(onChange).toHaveBeenCalledTimes(1);
    const full = onChange.mock.calls[0][0] as Player[];
    rerender(desk(full, first52));
    const receipt = screen.getByRole("status", { name: "Signing update" });
    expect(receipt).toHaveTextContent(prospect.name + " in roster draft");
    expect(receipt).toHaveAttribute("data-state", "draft");
    expect(screen.queryByRole("button", { name: "Scout players" })).toBeNull();
    await waitFor(() => expect(receipt).toHaveFocus());
    rerender(desk(full, full));
    expect(receipt).toHaveTextContent(`${prospect.name} signed · ${prospect.position}`);
    expect(receipt).toHaveAttribute("data-state", "signed");
    expect(receipt).toHaveFocus();
  });
  it("keeps room caps, jersey uniqueness and talent budgets enforced for incomplete drafts", () => {
    expect(validateRosterDraft([], team)).toEqual([]);
    expect(validateRosterDraft([base[0]], team)).toEqual([]);
    expect(validateRoster([base[0]], team)).not.toEqual([]);
    const tooManyDressed = base.map((p) => ({ ...p, active: true }));
    expect(validateRosterDraft(tooManyDressed, team)).toEqual([]);
    expect(validateRoster(tooManyDressed, team)).toContain("Dress exactly 48 players.");
    expect(validateRosterDraft([base[0], { ...base[1], number: base[0].number }], team)).not.toEqual([]);
    expect(validateRosterDraft([base[0], { ...base[1], depth: base[0].depth }], team)).not.toEqual([]);
    expect(
      validateRosterDraft(
        [{ ...base[0], ratings: { power: 95, speed: 95, technique: 95, vision: 95 } }],
        team,
      ),
    ).not.toEqual([]);
    expect(validateRosterDraft([{ ...base[0], position: "DB" }], team)).not.toEqual([]);
    const reserve = { ...base[0], active: false, number: 48, depth: 3 };
    const full = [reserve, ...scoutVacancies(team, [reserve])];
    expect(validateRoster(full, team)).toEqual([]);
    expect(scoutVacancies(team, base)).toEqual([]);
  });
});
