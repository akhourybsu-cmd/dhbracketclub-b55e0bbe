import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PrivatePractice } from "@/components/callSheet/PrivatePractice";
import { PlayDiagram } from "@/components/callSheet/PlayDiagram";
import { assignmentPath, defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
afterEach(cleanup);
describe("private install field", () => {
  it("replays a seeded rehearsal and opens all 22 actors on the real film field", async () => {
    const props = { book: starterBook(), roster: generateRoster("home"), plan: defaultPlan() };
    render(<PrivatePractice {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Run install" }));
    await screen.findByRole("button", { name: "Inspect first rep" });
    const first = screen.getByRole("status").textContent;
    fireEvent.click(screen.getByRole("button", { name: "Run install" }));
    await screen.findByText(/Previous ·/);
    expect(screen.getByRole("status").textContent).toContain(first);
    fireEvent.click(screen.getByRole("button", { name: "Inspect first rep" }));
    const call = screen.getByRole("group", { name: "Calls at the line" });
    expect(call).toHaveTextContent("Your offense");
    expect(call).toHaveTextContent(props.book.plays.find((p) => p.id === "quick-outs")!.name);
    expect(call).toHaveTextContent("REF defense");
    const field = screen.getByRole("img", { name: /field\./ });
    expect(field.querySelectorAll("title")).toHaveLength(22);
    expect(screen.getByRole("group", { name: "Practice rep film" }).querySelectorAll("button")).toHaveLength(12);
    fireEvent.click(screen.getByRole("button", { name: /Watch rep 12 ·/ }));
    expect(screen.getByRole("button", { name: /Watch rep 12 ·/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Camera" }));
    expect(screen.getByRole("img", { name: /All-22/ })).toBeInTheDocument();
  });
  it("previews a route at its authored timing and restarts the runners on a second trace", () => {
    const play = starterBook().plays.find((p) => p.id === "quick-outs")!;
    const receiver = play.assignments.find((a) => a.read === 1)!;
    const { container, rerender } = render(<PlayDiagram play={play} selected={receiver.slot} />);
    expect(container.querySelector(".cs-trace-runner")).toBeNull();
    rerender(<PlayDiagram play={play} selected={receiver.slot} preview={1} />);
    const runner = container.querySelector(".cs-trace-landmark")!.parentElement!.querySelector("animateTransform")!;
    const times = assignmentPath(receiver).map(([time]) => time);
    expect(runner.getAttribute("keyTimes")).toEqual(times.join(";"));
    expect(runner.getAttribute("values")!.split(";")).toHaveLength(times.length);
    rerender(<PlayDiagram play={play} selected={receiver.slot} preview={2} />);
    expect(runner.isConnected).toBe(false);
    expect(container.querySelector(".cs-trace-landmark")).toBeInTheDocument();
    rerender(<PlayDiagram play={play} selected={receiver.slot} />);
    expect(container.querySelector(".cs-trace-runner")).toBeNull();
    expect(container.querySelector(".cs-route-line")).toBeVisible();
  });
  it("moves the route by the captured finger's displacement and ignores taps, other fingers and cancelled drags", () => {
    const play = starterBook().plays.find((p) => p.id === "mesh")!;
    const moves: number[][] = [];
    const { container } = render(<PlayDiagram play={play} selected="S" onMove={(d, x) => moves.push([d, x])} />);
    const svg = container.querySelector("svg")!,
      handle = container.querySelector("circle[aria-hidden]")!;
    Object.defineProperty(svg, "getScreenCTM", { value: () => ({ inverse: () => ({}) }) });
    Object.defineProperty(handle, "setPointerCapture", { value: () => {} });
    const oldPoint = globalThis.DOMPoint;
    class Point {
      constructor(
        public x: number,
        public y: number,
      ) {}
      matrixTransform() {
        return this;
      }
    }
    Object.defineProperty(globalThis, "DOMPoint", { configurable: true, value: Point });
    try {
      function pointer(type: string, id: number, x: number, y: number) {
        const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
        Object.defineProperty(event, "pointerId", { value: id });
        fireEvent(handle, event);
      }
      pointer("pointerdown", 1, 115, 114);
      pointer("pointerup", 1, 115, 114);
      pointer("pointerdown", 2, 115, 114);
      pointer("pointercancel", 2, 120, 110);
      pointer("pointerup", 2, 120, 110);
      pointer("pointerdown", 3, 115, 114);
      pointer("pointerdown", 4, 220, 150);
      pointer("pointerup", 4, 200, 110);
      expect(moves).toEqual([]);
      pointer("pointermove", 3, 125.3, 114);
      pointer("pointerup", 3, 125.3, 114);
      const slot = play.assignments.find((a) => a.slot === "S")!;
      expect(moves).toEqual([[slot.depth, slot.breakX + 2]]);
    } finally {
      Object.defineProperty(globalThis, "DOMPoint", { configurable: true, value: oldPoint });
    }
  });
});
