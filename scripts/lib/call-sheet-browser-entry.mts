// Exercise the first season through the same member controls used in production.
// The caller supplies a fresh database and binds each page to its own member.
import { expect, type Browser, type Page } from "@playwright/test";
import { join } from "node:path";

type Setup = {
  fixtureUrl: string;
  prepare: (page: Page, member: string) => Promise<void>;
  users: string[];
  directory: string;
};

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
  await studio.getByRole("button", { name: "Enter franchise", exact: true }).click();
  await expect(studio).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your franchise is in" })).toBeVisible();
}

export async function coachFirstSeason(browser: Browser, { fixtureUrl, prepare, users, directory }: Setup) {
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
        if (document.querySelector('[aria-label="Call Sheet Football opening"]')) {
          document.documentElement.dataset.openingObserved = "yes";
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
  const firstWeek = (page: Page) =>
    page.getByRole("button", { name: "Open coaching desk", exact: true }).first();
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
  await expect(phone.getByRole("button", { name: "Open a season", exact: true })).toHaveCount(0);
  await phone.reload();
  await expect(phone.getByRole("heading", { name: "The season hasn’t opened yet" })).toBeVisible();
  await noIntro(phone);

  await office.goto(fixtureUrl);
  const skip = office.getByRole("button", { name: "Skip intro", exact: true });
  await expect(skip).toBeVisible();
  await office.screenshot({ path: join(directory, "kickoff-opening.png") });
  await skip.focus();
  await office.keyboard.press("Enter");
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
  await office.getByRole("button", { name: "Publish and open week one" }).click();
  await returning.reload();
  for (const page of [office, returning]) {
    await expect(page.getByRole("heading", { name: /Prepare for (Pilots|Foxes)/ })).toBeVisible();
    await firstWeek(page).click();
    await page.getByRole("button", { name: "Lock sheet", exact: true }).click();
    await page.getByRole("button", { name: "Confirm lock", exact: true }).click();
    await expect(page.getByRole("button", { name: "Confirm lock", exact: true })).toHaveCount(0);
  }

  await office.getByRole("button", { name: "Game menu", exact: true }).click();
  await office.getByRole("dialog").getByRole("button", { name: "Replay opening" }).click();
  await expect(skip).toBeVisible();
  await office.keyboard.press("Escape");
  await office.getByRole("button", { name: "Game menu", exact: true }).click();
  await office.getByRole("dialog").getByRole("button", { name: "First-season guide" }).click();
  const guide = office.getByRole("dialog", { name: "First-season guide" });
  await expect(guide.getByRole("list", { name: "How a season works" })).toBeVisible();
  await office.keyboard.press("Escape");
  await expect(office.getByRole("button", { name: "Game menu", exact: true })).toBeFocused();
  await office.getByRole("link", { name: "Return to DH Games" }).click();
  await expect(office.getByRole("heading", { name: "DH Games" })).toBeVisible();
  await office.context().close();
  await returning.context().close();
}
