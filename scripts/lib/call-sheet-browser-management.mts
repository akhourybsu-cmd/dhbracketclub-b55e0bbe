import { expect, type Locator, type Page } from "@playwright/test";
import assert from "node:assert/strict";
import type { LeagueState } from "../../src/lib/callSheet/api";

function activate(control: Locator, width: number) {
  return width < 500 ? control.tap() : control.press("Enter");
}

export async function checkCallCategories(page: Page, width: number) {
  const categories = page.getByRole("group", { name: "Call categories" });
  for (const name of ["Run", "Pass", "Defense"]) {
    const option = categories.getByRole("button", { name, exact: true });
    await activate(option, width);
    await expect(option).toHaveAttribute("aria-pressed", "true");
    await expect(categories.locator('[aria-pressed="true"]')).toHaveCount(1);
    const labelFits = await option.evaluate((button, label) => {
      const node = Array.from(button.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim() === label);
      if (!node) return false;
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getClientRects().length === 1 && button.scrollWidth <= button.clientWidth + 1;
    }, name);
    assert.ok(labelFits, `${name} must fit on one line at ${width}px`);
  }
}

export async function checkRosterDirectory(
  page: Page,
  read: () => Promise<LeagueState>,
  width: number,
  capture: (name: string) => Promise<unknown>,
  contrast: (ink: string, paper: string) => number,
) {
  const roster = (await read()).roster!;
  const played = roster.data.find((athlete) => roster.profileLocks?.[athlete.id] === "played");
  const unused = roster.data.find((athlete) => !athlete.active && !roster.profileLocks?.[athlete.id]);
  assert.ok(played && unused, "The completed game supplies an official participant and an unused reserve");
  const directory = page.getByRole("region", { name: "Team roster" });
  const rows = directory.getByRole("button", { name: /^Open .+, .+, number \d+$/ });
  const open = (athlete: typeof played) =>
    directory.getByRole("button", { name: `Open ${athlete.name}, ${athlete.position}, number ${athlete.number}`, exact: true });
  const search = directory.getByRole("searchbox", { name: "Search roster" });
  await expect(rows).toHaveCount(53);
  await expect(directory.getByRole("textbox")).toHaveCount(0);
  await expect(directory.getByRole("spinbutton")).toHaveCount(0);
  await expect(directory.getByRole("combobox")).toHaveCount(0);
  const units = directory.getByRole("group", { name: "Roster units" });
  for (const [name, positions] of [
    ["Offense", ["QB", "RB", "WR", "TE", "OL"]],
    ["Defense", ["DL", "LB", "DB"]],
    ["Special teams", ["K", "P", "LS"]],
  ] as const) {
    await activate(units.getByRole("button", { name, exact: true }), width);
    await expect(rows).toHaveCount(roster.data.filter((athlete) => positions.some((pos) => pos === athlete.position)).length);
  }
  await activate(units.getByRole("button", { name: "All", exact: true }), width);
  await search.scrollIntoViewIfNeeded();
  await capture("roster");
  await search.fill(played.name);
  await activate(open(played), width);
  const veteran = page.getByRole("dialog", { name: played.name, exact: true });
  await expect(veteran.getByText(/official appearance/i)).toBeVisible();
  await expect(veteran.getByRole("button", { name: "Edit player", exact: true })).toHaveCount(0);
  await expect(veteran.getByRole("button", { name: "Set lineup", exact: true })).toBeEnabled();
  const surface = await veteran.evaluate(async (dialog) => {
    const overlay = dialog.previousElementSibling;
    const transitions = [...dialog.getAnimations(), ...(overlay?.getAnimations() ?? [])];
    await Promise.allSettled(transitions.map((animation) => animation.finished));
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const style = getComputedStyle(dialog);
    return { ink: style.color, paper: style.backgroundColor, opacity: style.opacity };
  });
  assert.equal(surface.opacity, "1");
  assert.match(surface.paper, /^rgb\(/, "The player card needs an opaque background");
  assert.ok(contrast(surface.ink, surface.paper) >= 4.5, "Player card text must be readable against its surface");
  await capture("played-athlete");
  await activate(veteran.locator("summary").filter({hasText:"Player stats"}), width);
  const reveal = veteran.getByRole("button", { name:"Show season results" });
  await expect(reveal).toBeVisible();
  await activate(reveal, width);
  const stats = veteran.getByRole("article", {name:played.name + " statistics"});
  await expect(stats).toContainText("1 played").catch(async (error) => { await capture("locker-history-failure"); throw error; });
  await activate(stats.getByRole("button", { name: "Advanced", exact: true }),width);
  await stats.evaluate(element => element.scrollIntoView({block:"start",behavior:"instant"}));
  await capture("locker-advanced");
  assert.ok(await veteran.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.keyboard.press("Escape");
  await expect(open(played)).toBeFocused();
  await activate(page.getByRole("button", { name:"Game menu", exact:true }),width);
  await activate(page.getByRole("button", { name:"Hide results", exact:true }),width);
  await page.keyboard.press("Escape");

  await search.fill(unused.name);
  await activate(open(unused), width);
  const reserve = page.getByRole("dialog", { name: unused.name, exact: true });
  await activate(reserve.getByRole("button", { name: "Edit player", exact: true }), width);
  const profile = page.getByRole("dialog");
  const name = profile.getByRole("textbox", { name: "Player name", exact: true });
  const apply = profile.getByRole("button", { name: "Apply changes", exact: true });
  await name.fill(played.name.toUpperCase());
  await expect(apply).toBeDisabled();
  expect((await read()).roster?.data.find((athlete) => athlete.id === unused.id)?.name).toBe(unused.name);
  const newName = width === 360 ? "August Rivers" : width === 393 ? "Nico Rivers" : "Leon Rivers";
  await name.fill(newName);
  await activate(apply, width);
  await expect.poll(async () => (await read()).roster?.data.find((athlete) => athlete.id === unused.id)?.name, {
    timeout: 15000,
  }).toBe(newName);
  if (await page.getByRole("dialog").isVisible()) await page.keyboard.press("Escape");
  await search.fill(newName);
  await expect(open({ ...unused, name: newName })).toBeVisible();
  await search.fill("");
  await expect(rows).toHaveCount(53);
}
