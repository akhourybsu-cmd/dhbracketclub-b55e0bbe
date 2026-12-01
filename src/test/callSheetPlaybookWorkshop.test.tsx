import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoachDesk, type CoachPatch } from "@/components/callSheet/CoachDesk";
import { restoreDeskDraft, storeDeskDraft } from "@/components/callSheet/deskDraft";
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
    fireEvent.click(screen.getByRole("button", { name: "Template library" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Preview Quick outs" }));
    expect(dialog.getByRole("button", { name: "Add to playbook" })).toBeDisabled();
  });

  it("restores a deliberately emptied book after a reload and safely opens practice", () => {
    storeDeskDraft({ patch: { book: empty }, bases: { book: 1 } }, "week", "franchise");
    expect(restoreDeskDraft("week", "franchise").patch.book).toEqual(empty);
    desk();
    fireEvent.click(screen.getByRole("button", { name: "Practice" }));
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
