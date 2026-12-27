// Exercise the first season through the same member controls used in production.
// The caller supplies a fresh database and binds each page to its own member.
import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { join } from "node:path";
import type { LeagueState } from "../../src/lib/callSheet/api";

type Setup = {
  fixtureUrl: string;
  prepare: (page: Page, member: string) => Promise<void>;
  holdRosterWrite: (page: Page) => () => void;
  users: string[];
  directory: string;
  readFranchise: (user: string) => Promise<LeagueState>;
};

const action = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const workspace = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Coaching workspaces" }).getByRole("button", { name, exact: true });
const coachDesk = (page: Page) =>
  page.getByRole("navigation", { name: "Football destinations" }).getByRole("button", { name: "Coach desk" });

async function buildFranchise(
  page: Page,
  read: () => Promise<LeagueState>,
  holdRosterWrite: Setup["holdRosterWrite"],
  player: string,
  call: string,
) {
  const progress = page.getByRole("list", { name: "Season setup progress" });
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const activate = (control: Locator) => (touch ? control.tap() : control.press("Enter"));
  await expect(progress).toContainText("0/53 signed");
  await expect(progress).toContainText("0/3 types");
  await progress.getByRole("button", { name: "Open playbook" }).click();
  const state = await read();
  expect(state.manualSetup).toBe(true);
  expect(state.roster?.data).toEqual([]);
  expect(state.book?.data.plays).toEqual([]);
  const lock = action(page, "Lock sheet");
  await expect(lock).toHaveCount(0);
  expect(state.teams.find((t) => t.id === state.myTeamId)?.readiness?.ready).toBe(false);
  const library = page.getByRole("dialog", { name: "Template library" });
  await action(page, "Template library").click();
  const preview = library.getByRole("button", { name: "Preview Quick outs", exact: true });
  await preview.click();
  await expect(library.getByRole("heading", { name: "Quick outs" })).toBeFocused();
  await library.getByRole("button", { name: "All templates" }).press("Enter");
  await expect(preview).toBeFocused();
  await preview.press("Enter");
  await expect(library.getByRole("button", { name: "Add to playbook" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(library).not.toBeVisible();
  expect((await read()).book?.data.plays).toEqual([]);

  await action(page, "Create play").click();
  const creator = page.getByRole("dialog", { name: "Create play" });
  await creator.getByRole("button", { name: "Run", exact: true }).click();
  await creator.getByLabel("Call name").fill(call);
  await creator.getByRole("button", { name: "Create call" }).click();
  await expect
    .poll(async () => (await read()).book?.data.plays.map((p) => p.name), { timeout: 15000 })
    .toEqual([call]);

  const generatedCall = call + " relay";
  const generatePlay = action(page, "Generate play");
  const playDraft = page.getByRole("dialog", { name: "Generate play", exact: true });
  await activate(generatePlay);
  await activate(playDraft.getByRole("button", { name: "Pass", exact: true }));
  await activate(playDraft.getByRole("button", { name: "Generate another", exact: true }));
  await expect(playDraft.getByLabel("Call name")).not.toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(generatePlay).toBeFocused();
  expect((await read()).book?.data.plays.map((p) => p.name)).toEqual([call]);
  await activate(generatePlay);
  await activate(playDraft.getByRole("button", { name: "Pass", exact: true }));
  const formation = playDraft.getByLabel("Starting formation");
  const alternative = await formation.evaluate(
    (el: HTMLSelectElement) =>
      Array.from(el.options).find((option) => !option.disabled && option.value !== el.value)!.value,
  );
  await formation.selectOption(alternative);
  await playDraft.getByLabel("Call name").fill(generatedCall);
  expect((await read()).book?.data.plays).toHaveLength(1);
  await activate(playDraft.getByRole("button", { name: "Add to playbook", exact: true }));
  await expect
    .poll(async () => (await read()).book?.data.plays, { timeout: 15000 })
    .toMatchObject([
      { name: call, kind: "run" },
      { name: generatedCall, kind: "pass", formation: alternative },
    ]);

  await workspace(page, "Locker room").click();
  const roster = page.getByRole("region", { name: "Roster recruitment" });
  await roster.getByRole("button", { name: "Create player", exact: true }).click();
  await page.getByRole("textbox", { name: "New player name" }).fill(player);
  const release = holdRosterWrite(page);
  const receipt = roster.getByRole("status", { name: "Signing update" });
  try {
    await action(page, "Sign player").click();
    await expect(receipt).toHaveAttribute("data-state", "draft");
    await expect(receipt).toBeFocused();
    expect((await read()).roster?.data).toHaveLength(0);
  } finally {
    release();
  }
  await expect(receipt).toHaveAttribute("data-state", "signed");
  await expect(receipt).toContainText(player);
  await expect
    .poll(async () => (await read()).roster?.data.map((p) => p.name), { timeout: 15000 })
    .toEqual([player]);

  const generatedPlayer = player + " Jr.";
  const generatePlayer = roster.getByRole("button", { name: "Generate player", exact: true });
  const playerDraft = page.getByRole("dialog", { name: "Generate a player" });
  const generatedName = playerDraft.getByRole("textbox", { name: "New player name" });
  await activate(generatePlayer);
  await playerDraft.getByLabel("Position").selectOption("WR");
  await expect(generatedName).not.toHaveValue("");
  const initialName = await generatedName.inputValue();
  await activate(playerDraft.getByRole("button", { name: "Generate again", exact: true }));
  await expect(generatedName).not.toHaveValue(initialName);
  await page.keyboard.press("Escape");
  await expect(generatePlayer).toBeFocused();
  expect((await read()).roster?.data.map((p) => p.name)).toEqual([player]);
  await activate(generatePlayer);
  await playerDraft.getByLabel("Position").selectOption("WR");
  await generatedName.fill(player.toUpperCase());
  await expect(playerDraft.getByRole("button", { name: "Sign player", exact: true })).toBeDisabled();
  await generatedName.fill(generatedPlayer);
  const jersey = (await read()).roster!.data[0].number === 83 ? 84 : 83;
  await playerDraft.getByLabel("Jersey number").fill(String(jersey));
  expect((await read()).roster?.data).toHaveLength(1);
  await activate(playerDraft.getByRole("button", { name: "Sign player", exact: true }));
  await expect(receipt).toHaveAttribute("data-state", "signed");
  await expect(receipt).toContainText(generatedPlayer);
  await expect
    .poll(async () => (await read()).roster?.data, { timeout: 15000 })
    .toMatchObject([{ name: player }, { name: generatedPlayer, position: "WR", number: jersey }]);

  await page.reload();
  await expect(progress).toContainText("2/53 signed");
  await expect(progress).toContainText("2/3 types");
  expect((await read()).book?.data.plays.map((p) => p.name)).toEqual([call, generatedCall]);
  expect((await read()).roster?.data.map((p) => p.name)).toEqual([player, generatedPlayer]);
  await coachDesk(page).click();
  await workspace(page, "Playbook").click();
  await expect(page.getByRole("textbox", { name: "Play name", exact: true })).toHaveValue(call);
  for (const template of ["Quick outs", "One robber"]) {
    await action(page, "Template library").click();
    await library.getByRole("button", { name: "Preview " + template, exact: true }).click();
    await library.getByRole("button", { name: "Add to playbook", exact: true }).click();
    await expect(library).not.toBeVisible();
    await expect
      .poll(async () => (await read()).book?.data.plays.some((p) => p.name === template), { timeout: 15000 })
      .toBe(true);
  }
  expect((await read()).book?.data.plays.map((p) => p.name)).toEqual([
    call,
    generatedCall,
    "Quick outs",
    "One robber",
  ]);
  await workspace(page, "Locker room").click();
  await action(page, "Scout players").click();
  await action(page, "Review remaining players").click();
  expect((await read()).roster?.data).toHaveLength(2);
  await action(page, "Sign 51 players").click();
  await expect.poll(async () => (await read()).roster?.data.length, { timeout: 15000 }).toBe(53);
  await expect(receipt).toHaveAttribute("data-state", "signed");
  await expect(receipt).toBeFocused();
  expect((await read()).roster?.data.some((p) => p.name === player)).toBe(true);
  await expect(lock).toHaveCount(0);
  const complete = await read();
  const signed = complete.roster!.data;
  expect(new Set(signed.map((athlete) => athlete.name.trim().toLowerCase())).size).toBe(53);
  expect(new Set(signed.filter((athlete) => athlete.active).map((athlete) => athlete.position))).toEqual(
    new Set(["QB", "RB", "WR", "TE", "OL", "DL", "LB", "DB", "K", "P", "LS"]),
  );
  expect(complete.teams.find((team) => team.id === complete.myTeamId)?.readiness).toEqual({
    ready: true,
    rosterReady: true,
    bookReady: true,
  });
}

async function enroll(page: Page, team: { city: string; name: string; initials: string; crest: string }) {
  await page.getByRole("button", { name: "Create your franchise", exact: true }).click();
  const studio = page.getByRole("dialog", { name: "Create your franchise" });
  await studio.getByLabel("City or locality").fill(team.city);
  await studio.getByLabel("Team nickname").fill(team.name);
  await studio.getByLabel("Scoreboard initials").fill(team.initials);
  await studio.getByLabel("Home ground").fill("County Field");
  await studio.getByRole("button", { name: "Choose crest", exact: true }).click();
  await studio.getByRole("button", { name: team.crest + " crest", exact: true }).click();
  await studio.getByRole("button", { name: "Choose uniform", exact: true }).click();
  await studio.getByRole("group", { name: "End zone" }).getByRole("button", { name: "chevrons" }).click();
  const stripe = studio.getByRole("group", { name: "Helmet stripe" }).getByRole("button", { name: "double" });
  await stripe.press("Enter");
  await expect(studio.getByRole("img", { name: "Home uniform" })).toBeVisible();
  await expect(stripe).toBeFocused();
  await studio.getByRole("button", { name: "Enter franchise", exact: true }).click();
  await expect(studio).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your franchise is in" })).toBeVisible();
}

export async function coachFirstSeason(
  browser: Browser,
  { fixtureUrl, prepare, holdRosterWrite, users, directory, readFranchise }: Setup,
) {
  async function device(user: string, phone = false) {
    const context = await browser.newContext({
      viewport: phone ? { width: 393, height: 873 } : { width: 1280, height: 800 },
      hasTouch: phone,
      reducedMotion: phone ? "reduce" : "no-preference",
    });
    const page = await context.newPage();
    await prepare(page, user);
    // Remember even a short reduced-motion opening so skipped/returning paths
    // cannot falsely pass if the animation already finished before the assertion.
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        const receiver = document.querySelector(".cs-kickoff-runner");
        if (receiver) {
          document.documentElement.dataset.openingObserved = "yes";
          document.documentElement.dataset.receiverAnimation = getComputedStyle(receiver).animationName;
          observer.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true });
    });
    return page;
  }
  const phone = await device(users[1], true);
  const office = await device(users[0]);
  const noIntro = (page: Page) =>
    expect(page.locator("html")).not.toHaveAttribute("data-opening-observed", "yes");
  const lobby = fixtureUrl + "?theme=dark";

  // A deep link never spends the member's first launch, redirects to onboarding,
  // or presents another club's setup. Later a plain visit still receives the intro.
  await phone.goto(lobby + "&club=00000000-0000-4000-8000-000000000099");
  await expect(phone.getByText("This league belongs to another club.")).toBeVisible();
  await noIntro(phone);
  await phone.goto(lobby + "&view=film");
  await expect(phone.getByRole("heading", { name: "Film room", exact: true })).toBeVisible();
  await noIntro(phone);
  await phone.goto(lobby);
  await expect(phone.getByRole("heading", { name: "The season hasn’t opened yet" })).toBeVisible();
  await expect(phone.locator("html")).toHaveAttribute("data-opening-observed", "yes");
  await expect(phone.locator("html")).toHaveAttribute("data-receiver-animation", "none");
  await expect(phone.getByRole("button", { name: "Open a season", exact: true })).toHaveCount(0);
  await phone.reload();
  await expect(phone.getByRole("heading", { name: "The season hasn’t opened yet" })).toBeVisible();
  await noIntro(phone);

  // A WebKit screenshot can outlast the 2.05s opener. Pause only this
  // office's clock once the intro renders so Enter must actually dismiss it.
  await office.clock.install();
  await office.goto(fixtureUrl, { waitUntil: "domcontentloaded" });
  const skip = office.getByRole("button", { name: "Skip intro", exact: true });
  await expect(skip).toBeVisible();
  await office.clock.pauseAt(await office.evaluate(() => Date.now() + 150));
  await expect(office.locator("html")).toHaveAttribute("data-receiver-animation", "cs-kickoff-release");
  await office.screenshot({ path: join(directory, "kickoff-opening.png") });
  await skip.focus();
  await office.keyboard.press("Enter");
  await expect(skip).toHaveCount(0);
  await office.clock.resume();
  await expect(office.getByRole("heading", { name: "Start your club’s first season" })).toBeVisible();
  await office.getByRole("button", { name: "Open a season", exact: true }).click();
  await office.getByLabel("Season name").fill("North County League");
  await office.getByRole("button", { name: "Open enrollment", exact: true }).click();
  await enroll(office, { city: "Harbor", name: "Pilots", initials: "HBR", crest: "shield" });
  await office.reload();
  await expect(office.getByRole("heading", { name: "Your franchise is in" })).toBeVisible();
  await noIntro(office);

  await phone.reload();
  await expect(phone.getByRole("heading", { name: "Build your franchise" })).toBeVisible();
  await noIntro(phone);
  await phone.screenshot({ path: join(directory, "kickoff-phone-setup.png") });
  await enroll(phone, { city: "Grove", name: "Foxes", initials: "FOX", crest: "bolt" });
  await phone.getByRole("button", { name: "Franchises", exact: true }).tap();
  await phone.getByRole("button", { name: "Withdraw this season" }).tap();
  await phone
    .getByRole("dialog", { name: "Leave this season?" })
    .getByRole("button", { name: "Confirm withdrawal", exact: true })
    .tap();
  await expect(phone.getByRole("button", { name: "Return with Foxes" })).toBeVisible();
  await phone.context().close();

  // A returning franchise on a device with no local preferences bypasses the
  // opener and re-enrolls the existing team, even after withdrawing its seat.
  const returning = await device(users[1], true);
  await returning.goto(lobby);
  await expect(returning.getByRole("heading", { name: "Bring your franchise back" })).toBeVisible();
  await noIntro(returning);
  await returning.getByRole("button", { name: "Return with Foxes" }).tap();
  await returning.getByRole("button", { name: "Enter this season" }).tap();
  await expect(returning.getByRole("heading", { name: "Your franchise is in" })).toBeVisible();
  await expect(returning.getByRole("button", { name: "Review kickoff", exact: true })).toHaveCount(0);

  await office.reload();
  await office.getByRole("button", { name: "Review kickoff" }).click();
  const check = office.getByRole("region", { name: "Franchise readiness" });
  const publish = action(office, "Publish and open week one");
  await expect(check).toContainText("0/2 ready");
  await expect(check.getByText("Roster and playbook incomplete", { exact: true })).toHaveCount(2);
  await expect(publish).toBeDisabled();
  await office.keyboard.press("Escape");

  for (const [i, page] of [office, returning].entries()) {
    await buildFranchise(
      page,
      () => readFranchise(users[i]),
      holdRosterWrite,
      ["Eli Moss", "June Park"][i],
      ["Harbor sweep", "Grove cutback"][i],
    );
  }
  await office.goto(lobby);
  await action(office, "Review kickoff").click();
  await expect(check).toContainText("2/2 ready");
  await expect(check.getByText("Ready for kickoff", { exact: true })).toHaveCount(2);
  await publish.click();
  await expect.poll(async () => (await readFranchise(users[0])).season?.week).toBe(1);

  for (const [i, page] of [office, returning].entries()) {
    await page.goto(lobby);
    await action(page, "Scouting").click();
    const depth = page.getByRole("region", { name: "Published depth chart" });
    await expect(depth).toBeVisible();
    await expect(depth).toContainText(i === 0 ? "June Park" : "Eli Moss");
    await coachDesk(page).click();
    const lock = action(page, "Lock sheet");
    await expect(lock).toBeEnabled();
    await lock.click();
    await expect(action(page, "Keep editing")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(lock).toBeFocused();
    await lock.press("Enter");
    await expect(action(page, "Keep editing")).toBeFocused();
    await page.getByRole("button", { name: "Confirm lock", exact: true }).click();
    await expect(page.getByRole("button", { name: "Confirm lock", exact: true })).toHaveCount(0);
    if (i === 0) await expect(action(page, "Reopen")).toBeFocused();
  }

  await office.bringToFront();
  await office.getByRole("button", { name: "Game menu", exact: true }).click();
  await office.getByRole("dialog").getByRole("button", { name: "Replay opening" }).click();
  await expect(skip).toBeVisible();
  await office.keyboard.press("Escape");
  await office.getByRole("button", { name: "Game menu", exact: true }).click();
  await office.getByRole("dialog").getByRole("button", { name: "First-season guide" }).click();
  const guide = office.getByRole("dialog", { name: "First-season guide" });
  await expect(guide.getByRole("list", { name: "How a season works" })).toBeVisible();
  // WebKit can paint the list before the dialog has taken keyboard focus.
  const firstStop = guide.getByRole("button", { name: "Open roster", exact: true });
  await expect(firstStop).toBeFocused();
  await firstStop.press("Escape");
  await expect(guide).toHaveCount(0);
  await expect(office.getByRole("button", { name: "Game menu", exact: true })).toBeFocused();
  await office.getByRole("button", { name: "Game menu", exact: true }).click();
  await office.getByRole("link", { name: "Return to DH Games" }).click();
  await expect(office.getByRole("heading", { name: "DH Games" })).toBeVisible();
  await office.context().close();
  await returning.context().close();
}
