import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoachDesk, type CoachPatch } from "@/components/callSheet/CoachDesk";
import { restoreDeskDraft, storeDeskDraft } from "@/components/callSheet/deskDraft";
import { generatePlay } from "@/lib/callSheet/playGenerator";
import {
  createAuthoredCall,
  defaultPlan,
  formations,
  mirrorPlay,
  setFormation,
  setProtection,
  starterBook,
  validateBook,
  validateBookDraft,
  validatePlay,
  type Play,
  type Playbook,
} from "../../supabase/functions/_shared/call-sheet/book";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.useRealTimers();
});
const empty: Playbook = { version: 1, plays: [] };

function desk(book = empty, locked = false) {
  const save = vi.fn(async (_patch: CoachPatch) => {});
  render(
    <CoachDesk
      book={book}
      plan={{ ...defaultPlan(), openingScript: [] }}
      roster={[]}
      teamId="club-team"
      onSave={save}
      canPlan={false}
      locked={locked}
    />,
  );
  return save;
}

describe("franchise playbook workshop", () => {
  it("lets a coach browse, search and trace templates without installing any of them", async () => {
    const save = desk();
    expect(screen.queryByLabelText("Play name")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Template library" }));
    const dialog = within(screen.getByRole("dialog", { name: "Template library" }));
    expect(dialog.getAllByRole("button", { name: /^Preview / })).toHaveLength(28);
    fireEvent.click(dialog.getByRole("button", { name: "Defense" }));
    fireEvent.change(dialog.getByRole("searchbox"), { target: { value: "press" } });
    fireEvent.click(dialog.getByRole("button", { name: "Preview Press one" }));
    expect(dialog.getByRole("heading", { name: "Press one" })).toHaveFocus();
    fireEvent.click(dialog.getByRole("button", { name: "Trace call" }));
    expect(dialog.getByRole("group", { name: "Press one assignments" })).toBeVisible();
    fireEvent.click(dialog.getByRole("button", { name: "All templates" }));
    expect(dialog.getByRole("button", { name: "Preview Press one" })).toHaveFocus();
    fireEvent.click(dialog.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(save).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Save now" })).toBeNull();
  });

  it("copies just the selected diagram, assigns a private ID, and saves an incomplete book", async () => {
    const save = desk();
    fireEvent.click(screen.getByRole("button", { name: "Template library" }));
    const gallery = within(screen.getByRole("dialog"));
    fireEvent.click(gallery.getByRole("button", { name: "Preview Quick outs" }));
    fireEvent.click(gallery.getByRole("button", { name: "Add to playbook" }));
    expect(screen.getByLabelText("Play name")).toHaveValue("Quick outs");
    fireEvent.change(screen.getByLabelText("Play name"), { target: { value: "Harbor switch" } });
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const book = save.mock.calls[0][0].book!;
    expect(book.plays).toHaveLength(1);
    expect(book.plays[0]).toMatchObject({ name: "Harbor switch", templateId: "quick-outs", kind: "pass" });
    expect(book.plays[0].id).not.toBe("quick-outs");
    expect(starterBook().plays.find((p) => p.id === "quick-outs")?.name).toBe("Quick outs");
    expect(validateBookDraft(book)).toEqual([]);
    expect(validateBook(book)).not.toEqual([]);
  });

  it("previews protection on the chalkboard, flags a missing first read and restores it", async () => {
    const play = starterBook().plays.find((p) => p.templateId === "screen")!;
    const save = desk({ version: 1, plays: [play] });
    const keys = within(screen.getByRole("group", { name: "Pass protection" }));
    const list = within(screen.getByRole("list", { name: "Quarterback progression" }));
    expect(list.getByRole("button", { name: "Read 1 · B screen" })).toBeVisible();
    fireEvent.click(keys.getByRole("button", { name: /6 protectors.*removes first read/ }));
    expect(screen.getByText(/First read removed.*Look to S first/)).toBeVisible();
    expect(list.getAllByRole("button")).toHaveLength(4);
    expect(list.getByRole("button", { name: "Read 1 · S cross" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(keys.getByRole("button", { name: /5 protectors/ }));
    expect(list.getAllByRole("button")).toHaveLength(5);
    expect(screen.queryByText(/First read removed/)).not.toBeInTheDocument();
    fireEvent.click(list.getByRole("button", { name: "Read 1 · B screen" }));
    expect(screen.getByLabelText("Route")).toHaveValue("screen");
    fireEvent.click(keys.getByRole("button", { name: /7 protectors/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(setProtection(save.mock.calls[0][0].book!.plays[0], 5).assignments).toEqual(play.assignments);
  });

  it("creates a named coverage from a formation and lets a coach draw a different responsibility", async () => {
    const save = desk();
    fireEvent.click(screen.getByRole("button", { name: "Create play" }));
    const form = within(screen.getByRole("dialog", { name: "Create play" }));
    expect(form.getByRole("button", { name: "Create call" })).toBeDisabled();
    fireEvent.click(form.getByRole("button", { name: "Defense" }));
    fireEvent.change(form.getByLabelText("Starting formation"), { target: { value: "Dime" } });
    fireEvent.change(form.getByLabelText("Call name"), { target: { value: "Dock wall" } });
    fireEvent.click(form.getByRole("button", { name: "Create call" }));
    fireEvent.change(screen.getByLabelText("Player"), { target: { value: "M" } });
    fireEvent.change(screen.getByLabelText("Responsibility"), { target: { value: "spy" } });
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const play = save.mock.calls[0][0].book!.plays[0];
    expect(play).toMatchObject({ name: "Dock wall", formation: "Dime", templateId: "custom-defense" });
    expect(play.assignments.find((a) => a.slot === "M")?.task).toBe("spy");
    expect(validatePlay(play)).toEqual([]);
  });

  it("keeps reference diagrams available on locked teams and prevents installing a call", () => {
    desk(empty, true);
    expect(screen.getByRole("button", { name: "Create play" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Generate play" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Template library" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Preview Quick outs" }));
    expect(dialog.getByRole("button", { name: "Add to playbook" })).toBeDisabled();
  });

  it("keeps scratch and random previews out of the book through edits, rerolls, dismissal and autosave", () => {
    vi.useFakeTimers();
    const save = desk();
    for (const title of ["Create play", "Generate play"]) {
      fireEvent.click(screen.getByRole("button", { name: title }));
      const form = within(screen.getByRole("dialog", { name: title }));
      fireEvent.change(form.getByLabelText("Call name"), { target: { value: "Try this call" } });
      if (title === "Generate play") {
        fireEvent.click(form.getByRole("button", { name: "Generate another" }));
        expect(form.getByLabelText("Call name")).not.toHaveValue("Try this call");
      }
      act(() => { vi.advanceTimersByTime(3000); });
      expect(save).not.toHaveBeenCalled();
      fireEvent.click(form.getByRole("button", { name: "Close" }));
      expect(screen.queryByLabelText("Play name")).toBeNull();
      expect(screen.queryByRole("button", { name: "Save now" })).toBeNull();
    }
    act(() => { vi.advanceTimersByTime(3000); });
    expect(save).not.toHaveBeenCalled();
  });

  it("fills the next missing play type and installs exactly the formation and routes accepted by the coach", async () => {
    const existingRun = createAuthoredCall("run", "own-run", "Wedge");
    const save = desk({ version: 1, plays: [existingRun] });
    fireEvent.click(screen.getByRole("button", { name: "Generate play" }));
    const form = within(screen.getByRole("dialog", { name: "Generate play" }));
    expect(form.getByRole("button", { name: "Pass" })).toHaveAttribute("aria-pressed", "true");
    const initialName = (form.getByLabelText("Call name") as HTMLInputElement).value;
    fireEvent.click(form.getByRole("button", { name: "Generate another" }));
    expect(form.getByLabelText("Call name")).not.toHaveValue(initialName);
    fireEvent.change(form.getByLabelText("Starting formation"), { target: { value: "Pistol" } });
    fireEvent.click(form.getByText("Edit assignment"));
    fireEvent.change(form.getByLabelText("Player"), { target: { value: "Z" } });
    fireEvent.change(form.getByLabelText("Route"), { target: { value: "corner" } });
    fireEvent.change(form.getByLabelText("Assignment depth"), { target: { value: "14" } });
    fireEvent.change(form.getByLabelText("Call name"), { target: { value: "Pier corner" } });
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(form.getByRole("button", { name: "Add to playbook" }));
    expect(screen.getByLabelText("Play name")).toHaveValue("Pier corner");
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [run, pass] = save.mock.calls[0][0].book!.plays;
    expect(run).toEqual(existingRun);
    expect(pass).toMatchObject({ kind: "pass", name: "Pier corner", formation: "Pistol" });
    expect(pass.assignments.find((a) => a.slot === "Z")).toMatchObject({ task: "corner", depth: 14 });
    expect(validatePlay(pass)).toEqual([]);
    expect(pass.id).not.toBe(pass.templateId);
  });

  it("generates legal, varied eleven-player assignments for every play family without mutating reference calls", () => {
    let seed = 920116;
    const draw = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    const library = starterBook().plays;
    for (const kind of ["run", "pass", "coverage"] as const) {
      const seen = new Set<string>(), alignments = new Set<string>(), plays = new Set<string>();
      let last: Play | undefined;
      for (let i = 0; i < 240; i++) {
        const generated = generatePlay(kind, "trial-" + i, last?.templateId, draw);
        expect(generated.templateId).not.toBe(last?.templateId);
        expect(validatePlay(generated)).toEqual([]);
        expect(generated.assignments).toHaveLength(11);
        const blueprint = library.find((p) => p.id === generated.templateId)!;
        expect(generated.assignments).not.toEqual(blueprint.assignments);
        seen.add(generated.templateId);
        alignments.add(generated.formation);
        plays.add(JSON.stringify(generated.assignments));
        last = generated;
      }
      expect(seen.size).toBe(library.filter((p) => p.kind === kind).length);
      expect(alignments.size).toBe(formations[kind === "coverage" ? "defense" : "offense"].length);
      expect(plays.size).toBeGreaterThan(200);
    }
    expect(starterBook().plays).toEqual(library);
  });

  it("restores a deliberately emptied book after a reload and safely opens practice", () => {
    storeDeskDraft({ patch: { book: empty }, bases: { book: 1 } }, "week", "franchise");
    expect(restoreDeskDraft("week", "franchise").patch.book).toEqual(empty);
    desk();
    fireEvent.click(screen.getByRole("button", { name: "Training" }));
    expect(screen.getByText("Add a call for offense in your playbook.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Sample another call" })).toBeDisabled();
  });

  it("keeps custom calls legal across each formation, protection and mirroring without adding them to the catalog", () => {
    const plays = (["run", "pass", "coverage"] as Play["kind"][]).map((kind) =>
      createAuthoredCall(kind, "own-" + kind, "Our " + kind),
    );
    expect(validateBook({ version: 1, plays })).toEqual([]);
    for (const play of plays) {
      expect(starterBook().plays.some((p) => p.id === play.templateId)).toBe(false);
      for (const form of formations[play.unit]) {
        const changed = setFormation(mirrorPlay(play), form);
        expect(changed.formation).toBe(form);
        expect(validatePlay(changed)).toEqual([]);
      }
      if (play.kind === "pass") {
        expect(validatePlay(setProtection(setProtection(play, 7), 5))).toEqual([]);
      }
    }
  });
});
