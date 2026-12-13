import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { PlayDiagram } from "@/components/callSheet/PlayDiagram";
import { assignmentPath, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
afterEach(cleanup);
describe("playbook route previews", () => {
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
