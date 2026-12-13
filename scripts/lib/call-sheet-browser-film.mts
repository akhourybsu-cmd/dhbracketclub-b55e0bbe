// Film acceptance runs against the same page, projection and per-drive worker used by the league.
import assert from "node:assert/strict";
import { expect, type Browser, type Page } from "@playwright/test";
import { readable, type FilmOverlay, type FilmTeam, type PublicSnap } from "../../src/components/callSheet/filmData";

interface Packet {
  chunks: number;
  events: PublicSnap[];
  overlay: FilmOverlay[];
  home: FilmTeam;
  away: FilmTeam;
}
interface FilmAccess {
  browser: Browser;
  url: string;
  prepare: (page: Page, user: string) => Promise<void>;
  owner: string;
  spectator: string;
  read: (user: string, chunk: number) => Promise<Packet>;
}
const room = (page: Page) => page.getByRole("region", { name: "Game film" });
const calls = (page: Page) => room(page).getByRole("group", { name: "Calls at the line" });
const breakdown = (page: Page) => room(page).getByRole("status", { name: "Snap breakdown" });
const button = (page: Page, name: string) => room(page).getByRole("button", { name, exact: true });
const snapNumber = (page: Page) => room(page).locator(".csf-snap-counter");

async function visit(page: Page, url: string, seq: number) {
  await page.goto(url + "&snap=" + seq);
  await expect(snapNumber(page)).toHaveText("#" + seq, { timeout: 30000 });
}

export async function checkLiveEdge(
  { browser, url, prepare, owner, read }: FilmAccess,
  publishDrive: () => Promise<void>,
) {
  await publishDrive();
  const first = await read(owner, 0);
  assert.equal(first.chunks, 1);
  const lastSeq = first.events.at(-1)!.seq;
  // Open the same last published snap on two devices. Only one keeps following.
  const contexts = await Promise.all(
    [360, 1366].map((width) => browser.newContext({ viewport: { width, height: width === 360 ? 740 : 850 }, hasTouch: width === 360 })),
  );
  try {
    const pages = await Promise.all(contexts.map((context) => context.newPage()));
    await Promise.all(pages.map(async (page) => {
      await prepare(page, owner);
      await visit(page, url, lastSeq);
      await button(page, "Play").click();
      await expect(room(page)).toHaveAttribute("data-phase", "recap", { timeout: 10000 });
      await expect(breakdown(page)).toBeVisible();
      await expect(room(page)).toHaveAttribute("data-waiting", "true", { timeout: 10000 });
      await expect(snapNumber(page)).toHaveText("#" + lastSeq);
      await expect(button(page, "Pause")).toBeVisible();
    }));
    await button(pages[1], "Pause").click();
    await publishDrive();
    await expect(snapNumber(pages[0])).toHaveText("#" + (lastSeq + 1), { timeout: 18000 });
    await expect(button(pages[0], "Pause")).toBeVisible();
    // An enabled Next proves the second browser also has the new packet.
    await expect(button(pages[1], "Next snap")).toBeEnabled({ timeout: 18000 });
    await expect(snapNumber(pages[1])).toHaveText("#" + lastSeq);
    await expect(button(pages[1], "Play")).toBeVisible();
    await button(pages[1], "Play").click();
    await expect(snapNumber(pages[1])).toHaveText("#" + (lastSeq + 1));
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
}

export async function recordedSnaps(access: FilmAccess, teamId: string) {
  const first = await access.read(access.owner, 0);
  const ownerSide = first.home.id === teamId ? "home" : "away";
  const packets = [first];
  for (let i = 1; i < first.chunks; i++) packets.push(await access.read(access.owner, i));
  const snaps = packets.flatMap((packet) => packet.events);
  const traces = new Map(packets.flatMap((p) => p.overlay).map(({seq, trace}) => [seq, trace]));
  const hasOrdinaryCall = (s: PublicSnap) => ["run", "complete", "incomplete", "sack", "scramble"].includes(s.outcome)
    && !!traces.get(s.seq) && !s.penalty && s.points === 0 && !s.turnover && s.before.down < 4 && s.evidence.length > 0;
  const offense = snaps.find((s) => hasOrdinaryCall(s) && s.before.offense === ownerSide);
  const defense = snaps.find((s) => hasOrdinaryCall(s) && s.before.offense !== ownerSide);
  const decisive = snaps.find((s) => s.points > 0 || s.turnover);
  assert.ok(offense && defense && decisive, "Reference game must contain both teams' calls and a decisive play");
  return { offense, defense, decisive, traces };
}

async function timeSnap(page: Page, snap: PublicSnap, speed: 1 | 2 | 4, skipHuddles = false) {
  const transport = room(page);
  await expect(transport).toHaveAttribute("data-phase", "intro");
  await expect(breakdown(page)).toBeHidden();
  const call = await calls(page).innerText();
  for (let n = 1; n < speed; n *= 2) await button(page, "Playback speed").click();
  if (skipHuddles) {
    await transport.getByText("Viewing controls", { exact: true }).click();
    await button(page, "Skip huddles").click();
    await transport.getByText("Viewing controls", { exact: true }).click();
  }
  // Time the rendered transitions from the click, independent of the JS module's constants.
  // Playwright's polling interval and network latency cannot shorten the measured recap.
  const timing = transport.evaluate((element) => new Promise<number[]>((resolve, reject) => {
    const seq = element.querySelector(".csf-snap-counter")!.textContent;
    const phases = new Map<string, number>();
    const timer = setTimeout(() => { observer.disconnect(); reject(new Error("Film failed to advance")); }, 22000);
    element.addEventListener("click", () => phases.set("intro", performance.now()), { once: true, capture: true });
    const observer = new MutationObserver(() => {
      const phase = element.getAttribute("data-phase")!;
      if (element.querySelector(".csf-snap-counter")!.textContent !== seq) {
        clearTimeout(timer);
        observer.disconnect();
        const action = phases.get("action")!, recap = phases.get("recap")!;
        resolve([action - phases.get("intro")!, recap - action, performance.now() - recap]);
      } else if (!phases.has(phase)) phases.set(phase, performance.now());
    });
    observer.observe(element, { subtree: true, characterData: true, childList: true, attributes: true, attributeFilter: ["data-phase"] });
  }));
  void timing.catch(() => {});
  // Install the event observer before allowing a mobile or keyboard event to start the clock.
  await expect(transport).toHaveAttribute("data-phase", "intro");
  await button(page, "Play").click();
  {
    await expect(transport).toHaveAttribute("data-phase", "action");
    assert.equal(await calls(page).innerText(), call);
    await expect(breakdown(page)).toBeHidden();
    await expect(transport).toHaveAttribute("data-phase", "recap", { timeout: 7500 });
    await expect(breakdown(page)).toContainText(snap.commentary);
    await expect(calls(page)).toBeVisible();
  }
  const [intro, play, recap] = await timing;
  const hold = snap.points || snap.turnover || snap.before.down === 4 ? 5000 : 3500;
  expect(intro).toBeGreaterThanOrEqual((skipHuddles ? 300 : 1500) - 120);
  expect(intro).toBeLessThan((skipHuddles ? 300 : 1500) + 1100);
  expect(play).toBeGreaterThanOrEqual(3200 / speed - 150);
  expect(play).toBeLessThan(3200 / speed + 1100);
  expect(recap).toBeGreaterThanOrEqual(hold - 100);
  expect(recap).toBeLessThan(hold + 1250);
  console.log(`Film at ${page.viewportSize()!.width}px, ${speed}×: intro ${Math.round(intro)}ms, action ${Math.round(play)}ms, recap ${Math.round(recap)}ms`);
  await button(page, "Pause").click();
}

async function backgroundAndSkip(page: Page) {
  const transport = room(page);
  const counter = await snapNumber(page).innerText();
  await button(page, "Play").click();
  await expect(transport).toHaveAttribute("data-phase", "recap", { timeout: 10000 });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(button(page, "Play")).toBeVisible();
  // A hidden phone may stay away for longer than the full hold.
  await page.waitForTimeout(5100);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    Reflect.deleteProperty(document, "visibilityState");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(snapNumber(page)).toHaveText(counter);
  await expect(transport).toHaveAttribute("data-phase", "recap");
  await button(page, "Play").click();
  await expect(transport).toHaveAttribute("data-phase", "recap");
  await button(page, "Next snap").click();
  await expect(snapNumber(page)).not.toHaveText(counter);
  await expect(transport).toHaveAttribute("data-phase", "intro");
  await expect(breakdown(page)).toBeHidden();
}

export async function checkBroadcast(
  page: Page, access: FilmAccess, examples: Awaited<ReturnType<typeof recordedSnaps>>, width: number,
) {
  const {offense, defense, decisive, traces} = examples;
  // Both normal unit calls show the exact saved label from this coach's packet.
  for (const [unit, snap] of [["offense", offense], ["defense", defense]] as const) {
    await visit(page, access.url, snap.seq);
    await expect(calls(page)).toContainText("Your " + unit);
    await expect(calls(page)).toContainText(traces.get(snap.seq)!.label);
    await expect(calls(page)).toContainText(new RegExp(readable(unit === "offense" ? snap.defenseConcept : snap.offenseConcept), "i"));
    await expect(breakdown(page)).toBeHidden();
  }
  // The same player expands in place, preserving even a manually scrubbed frame.
  const normal = page.viewportSize()!;
  const scrub = room(page).getByRole("slider", { name: "Scrub this snap" });
  await scrub.focus();
  await page.keyboard.press("ArrowRight");
  const frame = await scrub.inputValue();
  await button(page, "Full view").click();
  await expect(page.locator(".csf-stations")).toHaveAttribute("inert", "");
  const full = button(page, "Exit full view");
  await expect(full).toBeInViewport();
  await expect(button(page, "Play")).toBeInViewport();
  if (width === 360) {
    await page.setViewportSize({ width: normal.height, height: normal.width });
    await expect(full).toBeInViewport();
    await expect(button(page, "Play")).toBeInViewport();
    await expect(room(page).locator("svg.csf-field")).toBeInViewport();
    await page.setViewportSize(normal);
  }
  if (width === 1366) await page.keyboard.press("Escape");
  else await full.tap();
  await expect(scrub).toHaveValue(frame);
  await expect(page.locator(".csf-stations")).not.toHaveAttribute("inert", "");
  await visit(page, access.url, defense.seq);
  await timeSnap(page, defense, width === 360 ? 1 : width === 393 ? 2 : 4);
  await visit(page, access.url, decisive.seq);
  if (width === 360) await timeSnap(page, decisive, 4, true);
  if (width === 393) await backgroundAndSkip(page);

  // The coach's exhibition uses local division-neutral film. Verify the coach desk to film flow.
  await page.getByRole("button", { name: "Coach desk", exact: true }).first().click();
  await page.locator("summary").filter({hasText: "Private exhibition"}).click();
  await page.getByRole("button", {name: "Run exhibition", exact: true}).click();
  await expect(room(page)).toBeVisible({ timeout: 15000 });
  await expect(room(page)).toContainText("Exhibition");
  await expect(calls(page)).toBeVisible();
  const privateReason = calls(page).locator("small");
  for (let n = 0; n < 12 && !await privateReason.count(); n++) {
    await button(page, "Next snap").click();
  }
  await expect(calls(page)).toContainText(/Your (offense|defense)/);
  await expect(privateReason).toBeVisible();
  await expect(calls(page).locator(".csf-line-call:has(small) strong")).not.toBeEmpty();
  await expect(breakdown(page)).toBeHidden();
  await expect(room(page).getByRole("button", {name:"Save clip"})).toHaveCount(0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

  const guest = await page.context().newPage();
  try {
    await access.prepare(guest, access.spectator);
    await visit(guest, access.url, offense.seq);
    await expect(calls(guest)).toContainText(new RegExp(readable(offense.offenseConcept), "i"));
    await expect(calls(guest)).toContainText(new RegExp(readable(offense.defenseConcept), "i"));
    await expect(calls(guest)).not.toContainText(/Your (offense|defense)|Harbor sweep|Grove cutback/);
    await expect(breakdown(guest)).toBeHidden();
    await expect(guest.getByRole("button", {name:"Build variation"})).toHaveCount(0);
    assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  } finally {
    await guest.close();
  }
}
