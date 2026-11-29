import { useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoreRunDetails } from "@/components/nexus/core/CoreRunDetails";
import { emptyMetrics } from "@/lib/nexus/core/systems";

afterEach(cleanup);

describe("Nexus run details", () => {
  it("ranks weapons by damage, including ability damage, and compares each to the run total", () => {
    const metrics = emptyMetrics(40);
    Object.assign(metrics.damage, { pulse: 20, nova: 70, thorns: 10 });
    Object.assign(metrics.kills, { pulse: 1, nova: 3 });
    metrics.energySpent = 16;
    render(
      <CoreRunDetails
        metrics={metrics}
        energy={24}
        open
        onOpenChange={vi.fn()}
      />,
    );
    const dialog = within(screen.getByRole("dialog", { name: "Run details" }));
    const output = within(
      dialog.getByRole("region", { name: "Weapon damage" }),
    );
    expect(output.getByText("100 total")).toBeVisible();
    const rows = output.getAllByRole("listitem");
    expect(
      rows.map((row) => within(row).getByRole("heading").textContent),
    ).toEqual(["Nova burst", "Pulse cannon", "Retaliation grid"]);
    expect(rows[0]).toHaveTextContent("Share of damage 70%");
    expect(rows[0]).toHaveTextContent("70 damage · 3 kills");
    expect(rows[1]).toHaveTextContent("20 damage · 1 kill");
    expect(rows[2]).toHaveTextContent("10 damage · 0 kills");
    const energy = within(dialog.getByRole("region", { name: "Energy" }));
    expect(energy.getAllByRole("term").map((term) => term.textContent)).toEqual(
      ["Earned", "Spent", "Remaining"],
    );
    expect(
      energy.getAllByRole("definition").map((value) => value.textContent),
    ).toEqual(["40", "16", "24"]);
  });

  it("keeps very small damage visible beside a dominant weapon", () => {
    const metrics = emptyMetrics();
    Object.assign(metrics.damage, { rail: 500, pulse: 0.03 });
    render(
      <CoreRunDetails
        metrics={metrics}
        energy={0}
        open
        onOpenChange={vi.fn()}
      />,
    );
    const [rail, pulse] = screen.getAllByRole("listitem");
    expect(rail).toHaveTextContent(">99.9%");
    expect(pulse).toHaveTextContent("<0.1%");
    expect(pulse).toHaveTextContent("<0.1 damage");
  });

  it("shows an empty damage report and returns focus after closing", async () => {
    function ReportFromButton() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Run details</button>
          <CoreRunDetails
            metrics={emptyMetrics(12)}
            energy={12}
            open={open}
            onOpenChange={setOpen}
          />
        </>
      );
    }
    render(<ReportFromButton />);
    const opener = screen.getByRole("button", { name: "Run details" });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByText("No weapon damage recorded.")).toBeVisible();
    expect(screen.queryByRole("list")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
