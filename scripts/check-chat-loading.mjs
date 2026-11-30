// Real chat lifecycle and app navigation; isolated API failures only.
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { installChatFixture } from "./chat-fixture.mjs";
const base = process.env.CHAT_QA_URL || "http://127.0.0.1:8080";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const startup = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  await installChatFixture(startup);
  await startup.addInitScript(() => {
    const pending = new Promise((resolve) => {
      window.finishRoomMetadata = resolve;
    });
    window.__chatBeforeRead = async (table) => {
      if (table === "channel_categories" || table === "club_members")
        await pending;
    };
  });
  await startup.goto(`${base}/scripts/fixtures/chat.html`);
  await expect(startup.getByRole("button", { name: "Switch channel, current channel general" })).toBeVisible();
  await expect(startup.locator("[data-message-id]")).toHaveCount(50);
  const opened = await startup.evaluate(() => window.chatQa.queries);
  assert.equal(
    opened.filter((q) => q.table === "channels" && q.cols.includes("*,"))
      .length,
    1,
  );
  assert.equal(
    opened.filter(
      (q) => q.table === "messages" && q.cols.includes("message_reactions("),
    ).length,
    1,
  );
  assert.equal(opened.filter((q) => q.table === "message_reactions").length, 0);
  assert.equal(
    opened.filter(
      (q) => q.table === "messages" && q.cols === "parent_message_id",
    ).length,
    0,
  );
  await startup.evaluate(() => window.finishRoomMetadata());
  await expect
    .poll(() =>
      startup.evaluate(
        () =>
          window.chatQa.queries.filter(
            (q) => q.table === "profiles" && q.cols.includes("avatar_url"),
          ).length,
      ),
    )
    .toBeGreaterThan(0);
  assert.equal(
    await startup.evaluate(
      () =>
        window.chatQa.queries.filter(
          (q) => q.table === "channels" && q.cols.includes("*,"),
        ).length,
    ),
    1,
  );
  console.log(
    "PASS readable room while labels and roster are pending, one timeline read, no duplicate directory read",
  );
  await startup.close();

  for (const failure of ["categories", "previews", "channels"]) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await installChatFixture(page);
    await page.addInitScript((failure) => {
      window.__chatFailTables =
        failure === "categories"
          ? ["channel_categories"]
          : failure === "channels"
            ? ["channels"]
            : [];
      window.__chatFailPreviews = failure === "previews";
      localStorage.setItem(
        "dh_nav_usage_v1:member:club",
        JSON.stringify({
          "/finds": 10000,
          "/compete": 9000,
          "/club": 8000,
          "/chat": 0,
        }),
      );
    }, failure);
    await page.goto(`${base}/scripts/fixtures/chat.html`);
    const nav = page.locator("[data-mobile-bottom-nav]");
    await expect(
      nav.getByRole("button", { name: "Chat", exact: true }),
    ).toBeVisible();
    if (failure === "channels") {
      await expect(
        page.getByText("Connection interrupted", { exact: true }),
      ).toBeVisible();
      await page.evaluate(() => {
        window.chatQa.failTables = [];
      });
      await page
        .getByRole("button", { name: "Try again", exact: true })
        .click();
    }
    await expect(page.getByRole("button", { name: "Switch channel, current channel general" })).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Message", exact: true }),
    ).toBeVisible();
    await expect(page.locator("[data-message-id]")).toHaveCount(50);
    const input = await page
        .getByRole("textbox", { name: "Message", exact: true })
        .boundingBox(),
      bar = await nav.boundingBox();
    assert.ok(
      input.y + input.height <= bar.y,
      "Composer clears pinned navigation",
    );
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${failure} failure recovery, readable timeline and pinned Chat`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
