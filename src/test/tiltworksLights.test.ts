import { describe, expect, it } from "vitest";
import { createGame, tickGame } from "@/lib/tiltworks/game";
import { BallTrace, lightProgram } from "@/lib/tiltworks/lightShow";
import { HZ, type Game } from "@/lib/tiltworks/types";

const blank = { left:false, right:false, launch:0, nudge:0, charge:0 } as const;
const read = (g: Game, quiet=false) => lightProgram(g,g.tick/HZ,quiet,g.charge);

describe("Switchyard lighting", () => {
  it("follows spring tension and the launch switch without awarding a point", () => {
    const game=createGame();
    const idle=read(game);
    tickGame(game,{...blank,charge:.8});
    expect(read(game).power).toBeGreaterThan(idle.power);
    tickGame(game,{...blank,launch:.8});
    expect(read(game).surge).toBeGreaterThan(0);
    expect(read(game,true).surge).toBe(0);
    expect(game.score).toBe(0);
    const launch=read(game);
    expect(read(game,true).power).toBeLessThan(launch.power);
    expect(read(game)).toEqual(launch);
  });

  it("changes to Midnight in the two-ball drill and cuts the show on tilt", () => {
    const game=createGame("multi");
    expect(read(game).midnight).toBe(true);
    expect(read(game,true).midnight).toBe(true);
    for(let i=0;i<3;i++) tickGame(game,{...blank,nudge:1});
    expect(game.tilted).toBe(true);
    expect(read(game)).toMatchObject({midnight:false, surge:0, power:0, flash:0});
  });

  it("reserves the finale for the Super after both route jackpots", () => {
    const g=createGame("multi");
    for (let t=0;t<4600;t++) {
      tickGame(g,{...blank,
        right:t<1200 || t>=1408,
        left:t<1700 || (t>=1908 && t<4300) || t>=4460,
      });
    }
    expect(g.events.some(e=>e.type==="super")).toBe(true);
    expect(read(g).flash).toBeGreaterThan(0);
    expect(read(g,true).flash).toBe(0);
    for(let t=0;t<HZ;t++) tickGame(g,blank);
    expect(read(g).flash).toBe(0);
  });

  it("keeps the trail bounded and erases it across gaps, held balls and restarts", () => {
    const trail=new BallTrace();
    const g=createGame("left");
    const b=g.balls[0];
    for(let i=0;i<60;i++) {
      tickGame(g,blank);
      trail.sample(g,b);
    }
    expect(trail.count).toBe(16);
    g.tick+=2;
    trail.sample(g,b);
    expect(trail.count).toBe(1);
    g.tick++;
    b.x+=200;
    trail.sample(g,b);
    expect(trail.count).toBe(1);
    g.tick++;
    b.where="pending";
    trail.sample(g,b);
    expect(trail.count).toBe(0);
    const other=createGame("multi");
    trail.sample(other,other.balls[1]);
    expect(trail.count).toBe(1);
  });
});
