// Exercise the coaching statistics screen against records returned by the member RPCs.
import assert from "node:assert/strict";
import { expect, type Page } from "@playwright/test";
import type { LeagueState, PlayerRecord } from "../../src/lib/callSheet/api";

type Read = (name: string, args: Record<string, unknown>) => Promise<any>;

function officeStats(page: Page) {
  return page.locator("details").filter({ has: page.locator("summary").filter({hasText: /^Franchise statistics$/}) }).first();
}

async function openStats(page: Page) {
  const entry = page.locator("summary").filter({hasText: /^Franchise statistics$/});
  await entry.click();
  const section = officeStats(page);
  await expect(section).toHaveAttribute("open", "");
  return section;
}

export async function checkSeasonStatistics(
  page: Page, club: string, season: string, teamId: string, read: Read,
  capture: (name: string) => Promise<unknown>,
) {
  const panel = await openStats(page);
  const team = await read("csf_team_statistics", { p_club: club, p_season: season, p_team: teamId });
  const members: PlayerRecord[] = await read("csf_player_records", {p_club: club, p_season: season, p_team: teamId, p_career: false});
  assert.equal(team.teamId, teamId);
  assert.equal(team.seasonId, season);
  assert.equal(members.length, 53);
  assert.equal(team.games.length, 1);
  const game = team.games[0];
  const seasonSelect = panel.getByRole("combobox", { name: "Statistics season" });
  const teamSelect = panel.getByRole("combobox", { name: "Statistics franchise" });
  await expect(seasonSelect).toHaveValue(season);
  await expect(teamSelect).toHaveValue(teamId);
  const comparison = panel.getByRole("table", {name:"Team comparison"});
  await expect(comparison).toBeVisible();
  const opponent = game.opponentId;
  await teamSelect.selectOption(opponent);
  await expect(teamSelect).toHaveValue(opponent);
  await teamSelect.selectOption(teamId);
  await expect(comparison).toBeVisible();
  await capture("franchise-team");
  const log = panel.getByRole("region", {name:"Game log"});
  const week = log.locator("summary").filter({hasText:/Week 1/i});
  await week.click();
  await expect(log).toContainText(String(game.pointsFor));
  await expect(log).toContainText(String(game.pointsAgainst));

  // Toggling spoilers after loading a report also conceals its cached results.
  await page.getByRole("button", {name:"Game menu", exact:true}).click();
  await page.getByRole("button", {name:"Hide results", exact:true}).click();
  await page.keyboard.press("Escape");
  await expect(comparison).toBeHidden();
  await expect(log).toBeHidden();
  await page.getByRole("button", {name:"Game menu", exact:true}).click();
  await page.getByRole("button", {name:"Show results", exact:true}).click();
  await page.keyboard.press("Escape");
  await panel.getByRole("button", {name:"Players",exact:true}).click();
  const rosterRows = panel.getByRole("list").getByRole("button");
  await expect(rosterRows).toHaveCount(members.length);
  const rows = await rosterRows.allTextContents();
  for (const player of members)
    assert.ok(rows.some((label) => label.includes(player.name)), "Missing roster entry: " + player.name);
  const lineman = members.find((p) => p.position === "OL" && p.regular.stats.passBlockSnaps > 0)!;
  const reserve = members.find((p) => !p.regular.gamesDressed)!;
  assert.ok(lineman && reserve, "The game must include a starting lineman and an unused reserve");
  const athlete = (record: PlayerRecord) => panel.getByRole("button").filter({hasText: record.name}).first();
  await athlete(lineman).click();
  const card = panel.getByRole("article", {name: lineman.name + " statistics", exact:true});
  await expect(card.getByText("Pass-blocking snaps", {exact:true}).locator("+ dd")).toHaveText(String(lineman.regular.stats.passBlockSnaps));
  await card.locator("summary").filter({hasText:"Rates & opportunities"}).click();
  await expect(card).toContainText("1 played");
  const focusCard = () => card.evaluate((element) => element.scrollIntoView({block:"start",behavior:"instant"}));
  await focusCard();
  await capture("franchise-player");
  await card.getByRole("button",{name:"Game log", exact:true}).click();
  const match = card.locator(".csf-stat-game");
  const tracker = card.getByRole("combobox", { name: "Track stat" });
  await expect(tracker).toBeVisible();
  assert.ok(await tracker.evaluate(el => el.closest("label")!.clientHeight < 100), "Stat selector stays compact above the log");
  await expect(match).toHaveCount(1);
  await match.locator("summary").first().click();
  await expect(match.getByText("Pass-blocking snaps", {exact:true}).locator("+ dd")).toHaveText(String(lineman.regular.stats.passBlockSnaps));
  await focusCard();
  await capture("player-log");
  await card.getByRole("button",{name:"Career", exact:true}).click();
  await expect(card.getByRole("table", {name:"Franchise career"})).toBeVisible();
  await card.getByRole("button",{name:"Efficiency", exact:true}).click();
  await expect(card.getByRole("table")).toContainText("%");
  await focusCard();
  await capture("player-career");
  await card.getByRole("button",{name:"By stat", exact:true}).click();
  await card.getByRole("combobox", {name:"Compare", exact:true}).selectOption("passBlockSnaps");
  await expect(card.locator("tfoot td").last()).toHaveText(String(lineman.regular.stats.passBlockSnaps));
  await athlete(reserve).click();
  await expect(panel.getByRole("article", {name: reserve.name + " statistics"})).toContainText("0 played");
  await panel.getByRole("button", { name:"Postseason", exact:true }).click();
  await panel.getByRole("button", { name:"Regular season", exact:true }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
}

// Play out the published schedule. A tied series may need a decider.
export async function returnForNextSeason(
  season: string, coaches: readonly string[], club: string,
  member: (user: string, name: string, args: Record<string, unknown>) => Promise<any>,
  runMatch: () => Promise<void>,
) {
  const state = (user: string) => member(user, "csf_state", {p_club:club,p_season:season}) as Promise<LeagueState>;
  const act = (user: string, name:string, data: Record<string,unknown>) =>
    member(user, "csf_action", {p_club:club,p_action:name,p_data:data});
  const regularWeeks = (await state(coaches[0])).season!.regularWeeks;
  for (let week = 0; week < regularWeeks + 3; week++) {
    if ((await state(coaches[0])).season?.status === "archived") break;
    for (const coach of coaches) {
      const desk = await state(coach);
      assert.ok(desk.plan && "fixtureId" in desk.plan && desk.book && desk.roster);
      await act(coach, "lock", {
        fixtureId: desk.plan.fixtureId, data: desk.plan.data, revision: desk.plan.revision,
        rosterRevision: desk.roster.revision, bookRevision: desk.book.revision,
      });
    }
    await runMatch();
  }
  assert.equal((await state(coaches[0])).season?.status, "archived");
  const {seasonId} = await act(coaches[0], "createSeason", {name:"Return Cup"});
  for (const coach of coaches) await act(coach, "join", {seasonId});
  return seasonId as string;
}

export async function checkHistoricalSeason(
  page: Page, fixtureUrl: string, club: string, teamId: string,
  former: string, current: string, read: Read,
) {
  await page.goto(fixtureUrl + "?theme=dark&view=office");
  const panel = await openStats(page);
  await page.getByRole("button", {name:"Game menu", exact:true}).click();
  const reveal = page.getByRole("button", {name:"Show results",exact:true});
  if (await reveal.count()) await reveal.click();
  await page.keyboard.press("Escape");
  const season = panel.getByRole("combobox", {name:"Statistics season"});
  const team = panel.getByRole("combobox", {name:"Statistics franchise"});
  await expect(season).toHaveValue(current);
  await expect(team).toHaveValue(teamId);
  const fresh: PlayerRecord[] = await read("csf_player_records", {p_club:club,p_season:current,p_team:teamId,p_career:false});
  assert.equal(fresh.length, 53);
  assert.ok(fresh.every((p) => p.regular.gamesPlayed === 0));
  await panel.getByRole("button", {name:"Players",exact:true}).click();
  const first = fresh.find((p) => p.position === "QB")!;
  await panel.getByRole("button").filter({hasText:first.name}).first().click();
  const card = panel.getByRole("article", {name:first.name + " statistics"});
  await expect(card).toContainText(/No published regular season games/i);
  await card.getByRole("button", { name:"Career", exact:true }).click();
  await expect(card.getByRole("table", {name:"Franchise career"}).locator("tbody tr")).toHaveCount(2);
  await card.getByRole("table").locator("tbody tr").last().getByRole("button").click();
  await expect(card.getByLabel("Game log season")).toHaveValue(former);
  await expect(card.locator(".csf-stat-game").first()).toBeVisible();
  await season.selectOption(former);
  await expect(season).toHaveValue(former);
  await expect(team).toHaveValue(teamId);
  await panel.getByRole("button", {name:"Team",exact:true}).click();
  const past = await read("csf_team_statistics", {p_club:club,p_season:former,p_team:teamId});
  const archived: LeagueState = await read("csf_state", { p_club: club, p_season: former });
  const fixtures = archived.fixtures.filter((f) =>
    f.stage === "regular" && f.status === "final" && (f.homeId === teamId || f.awayId === teamId),
  );
  assert.ok(fixtures.length > 1);
  assert.equal(past.regular.played, fixtures.filter((f) => !f.forfeit).length);
  const regularGames = panel.getByRole("region", {name:"Game log"});
  const gameRows = regularGames.locator(".csf-stat-game > summary");
  await expect(gameRows).toHaveCount(fixtures.length);
  for (const fixture of fixtures) await expect(gameRows.getByText(`Week ${fixture.week}`, { exact: true })).toBeVisible();
  await season.selectOption(current);
  await expect(panel.getByText("No published regular season results yet.")).toBeVisible();
  await expect(regularGames).toHaveCount(0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
}
