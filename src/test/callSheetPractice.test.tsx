import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PrivatePractice } from "@/components/callSheet/PrivatePractice";
import { PlayDiagram } from "@/components/callSheet/PlayDiagram";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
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
    const field = screen.getByRole("img", { name: /field\./ });
    expect(field.querySelectorAll("title")).toHaveLength(22);
    expect(screen.getByRole("group", { name: "Practice rep film" }).querySelectorAll("button")).toHaveLength(12);
    fireEvent.click(screen.getByRole("button", { name: /Watch rep 12 ·/ }));
    expect(screen.getByRole("button", { name: /Watch rep 12 ·/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Camera" }));
    expect(screen.getByRole("img", { name: /All-22/ })).toBeInTheDocument();
  });
  it("translates pointer release on the touch board to the same legal keypad grid", () => {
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
      fireEvent.pointerDown(handle, { pointerId: 1 });
      const up = new MouseEvent("pointerup", { bubbles: true, clientX: 120, clientY: 110 });
      Object.defineProperty(up, "pointerId", { value: 1 });
      fireEvent(handle, up);
      expect(moves).toHaveLength(1);
      expect(moves[0].every(Number.isInteger)).toBe(true);
      expect(moves[0][1]).toBeGreaterThan(-12);
    } finally {
      Object.defineProperty(globalThis, "DOMPoint", { configurable: true, value: oldPoint });
    }
  });
});
