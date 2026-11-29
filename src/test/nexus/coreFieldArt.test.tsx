import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CoreArena } from "@/components/nexus/core/CoreArena";
import { EnemyPortrait } from "@/components/nexus/core/CoreFleetArt";
import { ENDLESS, ENEMIES } from "@/lib/nexus/core/catalog";
import { createRun } from "@/lib/nexus/core/engine";
import type { CoreEnemy, EnemyType } from "@/lib/nexus/core/types";

afterEach(cleanup);

describe("Nexus battlefield art", () => {
  it("uses the same six distinct hulls in combat and the guide and keeps contacts on their simulation coordinates", () => {
    const run = createRun(ENDLESS);
    const kinds = Object.keys(ENEMIES) as EnemyType[];
    run.enemies = kinds.map((kind, i): CoreEnemy => ({
      ...ENEMIES[kind], kind, id: i + 1, x: 80 + i * 10, y: -50, hp: 1,
      maxHp: 1, attackCd: 0, slowed: 0,
    }));
    const { container } = render(<><CoreArena run={run} scenario={ENDLESS} />
      {kinds.map(kind => <div key={kind} data-portrait={kind}><EnemyPortrait kind={kind} /></div>)}</>);
    const hulls = kinds.map((kind, i) => {
      const ship = container.querySelector(`[data-contact="${kind}"]`)!;
      expect(ship).toHaveAttribute("transform", `translate(${80 + i * 10} -50)`);
      const href = ship.querySelector("use")!.getAttribute("href")!;
      const hull = document.getElementById(href.slice(1))!.querySelector("path")!.getAttribute("d");
      expect(container.querySelector(`[data-portrait="${kind}"] path`)).toHaveAttribute("d", hull);
      return hull;
    });
    expect(new Set(hulls).size).toBe(kinds.length);
  });

  it("shows the remaining shield and changes the reactor signal when hull is critical", () => {
    const run = createRun(ENDLESS);
    const { container, rerender } = render(<CoreArena run={run} scenario={ENDLESS} />);
    const reactor = () => container.querySelector("[data-reactor]")!;
    expect(reactor()).toHaveAttribute("data-reactor", "online");
    expect(reactor().querySelector('circle[pathLength="100"]')).toBeInTheDocument();
    rerender(<CoreArena run={{ ...run, overdriveTime: 3 }} scenario={ENDLESS} />);
    expect(reactor()).toHaveAttribute("data-reactor", "overdrive");
    rerender(<CoreArena run={{ ...run, hp: 1, shield: 0, overdriveTime: 3 }} scenario={ENDLESS} />);
    expect(reactor()).toHaveAttribute("data-reactor", "critical");
    expect(reactor().querySelector('circle[pathLength="100"]')).toBeNull();
  });
});
