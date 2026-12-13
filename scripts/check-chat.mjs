// Real chat, composer, timeline, hooks and app shell; isolated fake transport.
import { chromium, expect, webkit } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { checkMixedUpload, checkRapidLikes } from "./check-chat-media.mjs";
import { installChatFixture } from "./chat-fixture.mjs";
const output = await mkdtemp(join(tmpdir(), "dh-chat-ui-"));
console.log("Screenshots:", output);
const engine = process.env.CHAT_QA_BROWSER || "chromium";
assert.ok(["chromium", "webkit"].includes(engine), "CHAT_QA_BROWSER must be chromium or webkit");
const browser = engine === "webkit"
  ? await webkit.launch({ headless: true })
  : await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
const errors = [];
const base = process.env.CHAT_QA_URL || "http://127.0.0.1:8080";
const switcher = (page) => page.getByRole("button", { name: /^Switch channel, current channel / });
const roomChoice = (page, name) => page.getByRole("menuitemradio", { name: new RegExp("^" + name + "(?:,|$)") });

async function openRoomMenu(page, touch = false) {
  const button = switcher(page);
  if (touch) await button.tap();
  else await button.click();
  await expect(page.getByRole("menu", { name: "Switch channel" })).toBeVisible();
}

async function switchRoom(page, name, touch = false) {
  await openRoomMenu(page, touch);
  const choice = roomChoice(page, name);
  if (touch) await choice.tap();
  else await choice.click();
  await expect(switcher(page)).toHaveAccessibleName("Switch channel, current channel " + name);
}

const markedRooms = (page) => page.evaluate(() =>
  [...new Set(window.chatQa.writes.filter(write => write.table === "channel_read_states")
    .flatMap(write => [write.body].flat().map(row => row.channel_id)))].sort(),
);

const open = async (page, theme = "dark") => {
  page.on("pageerror", (error) => errors.push(error.message));
  await installChatFixture(page);
  await page.goto(`${base}/scripts/fixtures/chat.html?theme=${theme}`);
  await expect(switcher(page)).toHaveAccessibleName("Switch channel, current channel general");
  await expect(
    page.getByRole("textbox", { name: "Message", exact: true }),
  ).toBeVisible();
  await expect(page.locator("[data-message-id]")).toHaveCount(50);
};
const fits = async (page, locator, label, min = 0) => {
  await expect
    .poll(
      async () => {
        const r = await locator.boundingBox(),
          v = page.viewportSize();
        return (
          !!r &&
          r.x >= -1 &&
          r.y >= -1 &&
          r.x + r.width <= v.width + 1 &&
          r.y + r.height <= v.height + 1
        );
      },
      { message: label + " settles inside viewport" },
    )
    .toBe(true);
  const r = await locator.boundingBox(),
    v = page.viewportSize();
  assert.ok(
    r &&
      r.x >= -1 &&
      r.y >= -1 &&
      r.x + r.width <= v.width + 1 &&
      r.y + r.height <= v.height + 1,
    `${label} fits: ${JSON.stringify(r)}`,
  );
  if (min)
    assert.ok(
      r.width >= min - 1 && r.height >= min - 1,
      `${label} touch size: ${JSON.stringify(r)}`,
    );
};
const noPageScroll = async (page) =>
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight + 1,
    ),
    "No page overflow",
  );
const latest = async (page) => {
  await page.locator(".chat-message-scroll").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect
    .poll(() =>
      page
        .locator(".chat-message-scroll")
        .evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeLessThan(3);
};

async function checkConversationControls(mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: "reduce",
  });
  await open(page, mobile ? "dark" : "light");
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  const send = page.getByRole("button", { name: "Send message", exact: true });
  const selectRoom = (name) => switchRoom(page, name, mobile);
  await expect.poll(() => markedRooms(page)).toEqual(["general"]);
  await openRoomMenu(page, mobile);
  await expect(roomChoice(page, "general")).toHaveAttribute("aria-checked", "true");
  await expect(roomChoice(page, "sports")).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu", { name: "Switch channel" })).toBeHidden();
  assert.deepEqual(await markedRooms(page), ["general"], "Browsing channels only marks the open room read");

  // Complete a superseded read after the next room has already rendered.
  // The old timeline must never overwrite that room's messages or composer.
  await page.evaluate(() => {
    window.chatQa.beforeTimelineRead = (channelId) =>
      channelId === "sports" ? new Promise((resolve) => { window.releaseSportsRead = resolve; }) : Promise.resolve();
  });
  await selectRoom("sports");
  await expect.poll(() => page.evaluate(() => typeof window.releaseSportsRead)).toBe("function");
  await selectRoom("announcements");
  const news = page.getByRole("log", { name: "Messages in announcements" });
  await expect(news.locator('[data-message-id="news-message"]')).toBeVisible();
  await page.evaluate(() => {
    window.chatQa.beforeTimelineRead = undefined;
    window.releaseSportsRead();
  });
  await expect(page.getByText("Only admins can post announcements", { exact: true })).toBeVisible();
  await expect(input).toHaveCount(0);
  await expect(news.locator("[data-message-id]")).toHaveCount(1);
  await expect(news.locator('[data-message-id="sports-message"]')).toHaveCount(0);
  await selectRoom("general");
  await expect(page.locator("[data-message-id]")).toHaveCount(50);
  await latest(page);
  await expect(send).toBeDisabled();

  const source = page.locator('[data-message-id="message-081"]');
  const article = source.getByRole("article");
  const actions = page.getByRole("dialog", { name: "Message actions", exact: true });
  const showActions = async () => {
    if (mobile) {
      await source.getByRole("button", { name: "More message actions" }).tap();
    } else {
      await article.focus();
      await page.keyboard.press("Shift+F10");
    }
    await expect(actions).toBeVisible();
  };
  if (!mobile) {
    await showActions();
    await actions.getByRole("button", { name: "Copy text" }).press("Enter");
    await expect(article).toBeFocused();
    await showActions();
    await actions.getByRole("button", { name: "Report message" }).press("Enter");
    const report = page.getByRole("alertdialog", { name: "Report this message?" });
    await report.getByRole("button", { name: "Cancel" }).press("Enter");
    await expect(article).toBeFocused();
  }
  await showActions();
  await actions.getByRole("button", { name: "React with 🔥", exact: true }).click();
  const reaction = source.locator(".chat-reaction").filter({ hasText: "🔥" });
  await expect(reaction).toContainText("1");
  await expect(reaction).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => window.chatQa.tables.message_reactions.some(
    (row) => row.message_id === "message-081" && row.user_id === "member" && row.emoji === "🔥",
  ))).toBe(true);
  await reaction.click();
  await expect(reaction).toHaveCount(0);

  await showActions();
  await actions.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cancel reply" })).toBeVisible();
  await expect(input).toBeFocused();
  await input.fill("That works for me.");
  await expect(send).toBeEnabled();
  if (mobile) await send.tap();
  else await input.press("Enter");
  await expect(input).toHaveValue("");
  const sent = page.locator("[data-message-id]").filter({ hasText: "That works for me." });
  await expect(sent).toHaveCount(1);
  await expect(sent.getByTitle("Jump to message")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.chatQa.tables.messages
    .filter((row) => row.content === "That works for me.")
    .map((row) => [row.channel_id, row.reply_to_id]),
  )).toEqual([["general", "message-081"]]);
  await noPageScroll(page);
  await page.screenshot({ path: join(output, mobile ? "phone-reply.png" : "desktop-reply.png") });
  if (mobile) {
    await openRoomMenu(page, true);
    await expect(roomChoice(page, "sports")).toBeVisible();
    await page.screenshot({ path: join(output, "phone-channels.png") });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu", { name: "Switch channel" })).toBeHidden();
  }
  // Hold the acknowledgement across a layout measurement. Neither the
  // shortcuts appearing nor the next message joining the group should reflow text.
  const longDraft = "Can you bring the folding chairs? ".repeat(5).trim();
  await page.evaluate(() => {
    window.chatQa.beforeMessageInsert = () => new Promise(resolve => {
      window.acknowledgeMessage = resolve;
    });
  });
  await input.fill(longDraft);
  await send.click();
  const outgoing = page.getByRole("article").filter({ hasText: longDraft });
  await expect(outgoing.getByLabel("Sending", { exact: true })).toBeVisible();
  const measure = () => outgoing.locator(".chat-message-copy").evaluate(el => [el.offsetWidth, el.offsetHeight]);
  const pendingSize = await measure();
  await page.evaluate(() => {
    window.chatQa.beforeMessageInsert = undefined;
    window.acknowledgeMessage();
  });
  await expect(outgoing.getByLabel("Sent", { exact: true })).toBeVisible();
  assert.deepEqual(await measure(), pendingSize, "Acknowledgement preserves line breaks");
  await input.fill("Thanks!");
  await send.click();
  await expect(outgoing).toHaveAttribute("data-end-group", "false");
  assert.deepEqual(await measure(), pendingSize, "Grouping preserves line breaks");
  await page.close();
  console.log(`PASS ${mobile ? "touch" : "keyboard"} actions, submitted quote, reaction toggle and delayed channel switch`);
}

// Use the touch protocol for an interrupted gesture. A mouse release does
// not exercise pointercancel when the browser takes over a scroll.
async function checkSwipeReply() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    reducedMotion: "no-preference",
  });
  await open(page);
  await latest(page);
  const client = await page.context().newCDPSession(page);
  const source = page.locator('[data-message-id="message-081"]');
  const row = source.getByRole("article");
  const cue = row.locator(".chat-swipe-reply");
  const cancel = page.getByRole("button", { name: "Cancel reply" });
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  for (const end of ["touchCancel", "touchEnd"]) {
    const rect = await row.locator(".chat-message-copy").boundingBox();
    const y = rect.y + rect.height / 2;
    for (const step of [0, 15, 30, 48, 70, 76]) {
      await client.send("Input.dispatchTouchEvent", {
        type: step === 0 ? "touchStart" : "touchMove",
        touchPoints: [{ x: rect.x + 20 + step, y }],
      });
    }
    await expect(cue).toHaveCSS("opacity", "1");
    const arrow = await cue.boundingBox();
    assert.ok(arrow.x + arrow.width <= (await row.boundingBox()).x, "Swipe arrow clears the avatar");
    await client.send("Input.dispatchTouchEvent", { type: end, touchPoints: [] });
    await expect(cue).toHaveCSS("opacity", "0");
    if (end === "touchCancel") await expect(cancel).toHaveCount(0);
  }
  await expect(cancel).toBeVisible();
  await expect(input).toBeFocused();
  await input.fill("Keep my draft.");
  await cancel.tap();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Keep my draft.");
  await expect(cancel).toHaveCount(0);
  await noPageScroll(page);
  await page.close();
  console.log("PASS animated touch reply, swipe cancellation and composer focus");
}

// Two independently held reads let a superseded response finish while another
// room owns the focused composer. Observe painted frames as well as final DOM.
async function checkTypingAcrossRoomChanges() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await open(page);
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  const holdRooms = ["sports", "empty"];
  await page.evaluate((roomIds) => {
    const held = new Set(roomIds);
    window.releaseRoomRead = {};
    window.roomPaintFailures = [];
    window.chatQa.beforeTimelineRead = (id) => !held.has(id) ? Promise.resolve() :
      new Promise((resolve) => {
        window.releaseRoomRead[id] = () => { held.delete(id); resolve(); };
      });

    const probe = () => {
      const log = document.querySelector('[role="log"]');
      const name = log?.getAttribute("aria-label");
      const id = name === "Messages in sports" ? "sports" :
        name === "Messages in recommendations" ? "empty" : undefined;
      if (id && held.has(id)) {
        if (log.querySelector(".chat-conversation-empty")) {
          window.roomPaintFailures.push("Premature empty state in " + name);
        }
        if (log.querySelector("[data-message-id]")) {
          window.roomPaintFailures.push("Previous room’s history in " + name);
        }
      }
      window.roomPaintFrame = requestAnimationFrame(probe);
    };
    probe();
  }, holdRooms);

  await input.tap();
  await input.pressSequentially("General draft");
  await switchRoom(page, "sports", true);
  const sports = page.getByRole("log", { name: "Messages in sports" });
  await expect(sports.getByRole("status", { name: "Loading messages" })).toBeVisible();
  await expect(sports.locator("[data-message-id], .chat-conversation-empty")).toHaveCount(0);
  await expect(input).toHaveValue("");
  await input.tap();
  await input.pressSequentially("Sports draft");

  const header = page.locator(".chat-conversation-header");
  const composerTop = (await input.boundingBox()).y;
  const timelineHeight = (await sports.boundingBox()).height;
  await page.evaluate(() => window.chatQa.presence("typing-sports", { jordan: [{ typing: true }] }));
  await expect(header).toContainText(/Jordan is typing/);
  assert.ok(Math.abs((await input.boundingBox()).y - composerTop) <= 1, "Typing leaves the composer in place");
  assert.ok(Math.abs((await sports.boundingBox()).height - timelineHeight) <= 1, "Typing preserves the reading lane");
  await page.evaluate(() => window.chatQa.presence("typing-sports", {}));
  await expect(header).not.toContainText(/Jordan is typing/);
  assert.ok(Math.abs((await input.boundingBox()).y - composerTop) <= 1, "Ending typing leaves the composer in place");
  await switchRoom(page, "recommendations", true);
  const empty = page.getByRole("log", { name: "Messages in recommendations" });
  await expect(empty.getByRole("status", { name: "Loading messages" })).toBeVisible();
  await expect(input).toHaveValue("");
  await input.tap();
  await input.pressSequentially("My list");
  await expect(input).toBeFocused();
  await page.evaluate(() => {
    window.releaseRoomRead.sports();
    window.chatQa.presence("typing-sports", { morgan: [{ typing: true }] });
    window.chatQa.presence("typing-empty", { sammy: [{ typing: true }] });
  });
  await expect(header).toContainText(/Sam is typing/);
  await expect(header).not.toContainText(/(?:Jordan|Morgan) is typing/);
  await expect(empty.locator("[data-message-id], .chat-conversation-empty")).toHaveCount(0);
  await expect(input).toBeFocused();
  await input.pressSequentially(" for Friday");
  await page.evaluate(() => window.releaseRoomRead.empty());
  await expect(empty.locator(".chat-conversation-empty")).toBeVisible();
  await expect(empty.getByRole("status", { name: "Loading messages" })).toHaveCount(0);
  await expect(input).toHaveValue("My list for Friday");
  await expect(input).toBeFocused();

  // Drive the real browser viewport while the input owns focus. The separate
  // simulated-keyboard test covers platforms that resize only visualViewport.
  await page.setViewportSize({ width: 390, height: 530 });
  await expect.poll(() => page.evaluate(() => {
    const field = document.activeElement;
    const viewport = window.visualViewport;
    return field instanceof HTMLTextAreaElement && !!viewport &&
      viewport.height <= 532 &&
      field.getBoundingClientRect().bottom <= viewport.offsetTop + viewport.height + 1;
  })).toBe(true);
  await input.pressSequentially(".");
  await expect(input).toHaveValue("My list for Friday.");
  await page.setViewportSize({ width: 390, height: 844 });

  // Keep an actual submitted write outstanding while typing in the next room.
  // If that write fails late, its text is restored only to its original room.
  await page.evaluate(() => {
    window.chatQa.beforeMessageInsert = () => new Promise((resolve) => {
      window.failPendingSend = () => { window.chatQa.failSend = true; resolve(); };
    });
  });
  await page.getByRole("button", { name: "Send message", exact: true }).tap();
  await expect.poll(() => page.evaluate(() => typeof window.failPendingSend)).toBe("function");
  await switchRoom(page, "general", true);
  await expect(input).toHaveValue("General draft");
  await input.tap();
  await input.pressSequentially(" continues");
  await page.evaluate(() => window.failPendingSend());
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dh_chat_draft_v1:member:empty")))
    .toBe("My list for Friday.");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("General draft continues");
  await switchRoom(page, "sports", true);
  await expect(input).toHaveValue("Sports draft");
  await expect(sports.locator('[data-message-id="sports-message"]')).toBeVisible();
  await switchRoom(page, "recommendations", true);
  await expect(input).toHaveValue("My list for Friday.");
  assert.deepEqual(await page.evaluate(() => {
    cancelAnimationFrame(window.roomPaintFrame);
    return window.roomPaintFailures;
  }), [], "No old history or false empty state was painted during a held read");
  await page.close();
  console.log("PASS active typing across held, superseded and empty rooms, native viewport resize and late failed send");
}

async function checkOlderRoomReadingPosition() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await open(page);
  const room = page.getByRole("log", { name: "Messages in general" });
  const composer = page.getByRole("textbox", { name: "Message", exact: true });
  const anchorId = "message-018"; // The first page contains messages 032–081.
  const anchor = room.locator('[data-message-id="' + anchorId + '"]');
  await expect(anchor).toHaveCount(0);
  await composer.fill("General history notes");
  await latest(page);
  await room.evaluate((el) => { el.scrollTop = 0; });
  await expect(anchor).toBeAttached();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await room.evaluate(async (el) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const row = el.querySelector('[data-message-id="message-018"]');
    el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top + 11;
  });
  const readAnchor = () => room.evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    const row = Array.from(el.querySelectorAll("[data-message-id]"))
      .find((item) => item.getBoundingClientRect().bottom > top);
    return row ? { id: row.dataset.messageId, offset: row.getBoundingClientRect().top - top } : null;
  });
  await expect.poll(async () => (await readAnchor())?.id).toBe(anchorId);
  const before = await readAnchor();
  assert.ok(Math.abs(before.offset + 11) <= 2, "The partially visible row gives the restore a nonzero offset");
  await switchRoom(page, "sports", true);
  await expect(page.locator('[data-message-id="sports-message"]')).toBeVisible();
  await composer.fill("A separate sports draft");
  await page.evaluate(() => {
    window.chatQa.beforeTimelineRead = (id) => {
      if (id !== "general") return Promise.resolve();
      window.chatQa.beforeTimelineRead = undefined;
      return new Promise((resolve) => { window.finishAnchorRead = resolve; });
    };
  });
  await switchRoom(page, "general", true);
  await expect.poll(() => page.evaluate(() => typeof window.finishAnchorRead)).toBe("function");
  await expect(composer).toHaveValue("General history notes");
  await page.evaluate(() => window.finishAnchorRead());
  await expect(anchor).toBeAttached();
  await expect(room.locator('[data-message-id="message-081"]')).toHaveCount(0);
  await expect.poll(async () => {
    const current = await readAnchor();
    return current?.id === anchorId ? Math.abs(current.offset - before.offset) : Infinity;
  }, { message: "Focused history restores the same first visible message and Y offset" }).toBeLessThanOrEqual(2);
  await expect(composer).toHaveValue("General history notes");
  await switchRoom(page, "sports", true);
  await expect(composer).toHaveValue("A separate sports draft");
  await page.close();
  console.log("PASS older room history restores the same message within two pixels while retaining both drafts");
}

async function checkPhoneChatLinks() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await installChatFixture(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded-drafts")) return;
    localStorage.setItem("dh_chat_draft_v1:member:sports", "Still deciding on tonight’s pick.");
    localStorage.setItem("dh_chat_draft_v1:member:general", "See everyone at noon.");
    sessionStorage.setItem("seeded-drafts", "true");
  });
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await page.goto(base + "/scripts/fixtures/chat.html?channel=sports");
  await expect(page.getByRole("log", { name: "Messages in sports" })).toBeVisible();
  await expect(input).toHaveValue("Still deciding on tonight’s pick.");
  await expect.poll(() => markedRooms(page)).toEqual(["sports"]);
  await input.fill("Updated before switching away.");
  await page.reload();
  await expect(input).toHaveValue("Updated before switching away.");
  await expect.poll(() => markedRooms(page)).toEqual(["sports"]);

  // Accepting a suggestion in the middle of a token replaces that token
  // and retains its punctuation. Losing focus closes the suggestion list.
  const mentions = page.getByRole("listbox", { name: "Mention a member" });
  await input.fill("Ask @Jodan, please");
  await input.evaluate((field) => field.setSelectionRange(7, 7));
  await input.press("r");
  await expect(mentions).toBeVisible();
  await input.press("Enter");
  await expect(input).toHaveValue("Ask @Jordan, please");
  await input.fill("@Jo");
  await expect(mentions).toBeVisible();
  await input.press("Escape");
  await expect(mentions).toBeHidden();
  await input.press("r");
  await expect(mentions).toBeVisible();
  await switcher(page).focus();
  await expect(mentions).toBeHidden();

  const commands = page.getByRole("listbox", { name: "Message commands" });
  await input.fill("/shr");
  await expect(commands).toBeVisible();
  await page.reload();
  await expect(input).toHaveValue("/shr");
  await expect(commands).toBeHidden();
  await input.tap();
  await expect(commands).toBeVisible();
  await input.fill("Updated before switching away.");
  await page.goto(base + "/scripts/fixtures/chat.html?search=all");
  const search = page.getByRole("region", { name: "Search chat messages" });
  await expect(search.getByRole("button", { name: "All channels" })).toHaveAttribute("aria-pressed", "true");
  await search.getByRole("searchbox", { name: "Search messages" }).fill("tonight");
  await search.getByRole("button", { name: /who are you taking tonight/i }).tap();
  const room = page.getByRole("log", { name: "Messages in sports" });
  await expect(room.locator('[data-message-id="sports-message"]')).toBeVisible();
  await expect(input).toHaveValue("Updated before switching away.");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dh_chat_draft_v1:member:general")))
    .toBe("See everyone at noon.");
  await page.close();
  console.log("PASS mobile direct channel link, persisted draft on reload and all-channel search deep link");
}
try {
  for (const [width, height] of process.env.CHAT_QA_INTERACTIONS_ONLY
    ? []
    : [
        [320, 568],
        [360, 740],
        [390, 844],
        [430, 932],
        [700, 900],
        [768, 1024],
        [844, 390],
        [1280, 900],
        [1920, 1080],
      ])
    for (const theme of ["light", "dark"]) {
      console.log(`Checking ${width}×${height} ${theme}`);
      const page = await browser.newPage({
        viewport: { width, height },
        isMobile: width < 1000,
        hasTouch: width < 1000,
        reducedMotion: "reduce",
      });
      await open(page, theme);
      await latest(page);
      await noPageScroll(page);
      const nav = page.locator("[data-mobile-bottom-nav]");
      if (width < 1024) {
        await expect(nav).toBeVisible();
        await expect(
          nav.getByRole("button", { name: "Chat", exact: true }),
        ).toHaveAttribute("aria-current", "page");
        await expect
          .poll(async () => {
            const input = await page
              .getByRole("textbox", { name: "Message", exact: true })
              .boundingBox();
            const bar = await nav.boundingBox();
            return input.y + input.height <= bar.y + 1;
          })
          .toBe(true);
      } else await expect(nav).toBeHidden();
      if (width === 844) {
        const last = page.locator("[data-message-id]").last();
        await expect(last.getByRole("button", { name: "Quick reply" })).toHaveCount(0);
        await last.getByRole("button", { name: "More message actions" }).tap();
        const actions = page.getByRole("dialog", { name: "Message actions", exact: true });
        await expect(actions).toBeVisible();
        await actions.getByRole("button", { name: "Reply", exact: true }).tap();
        await page.getByRole("button", { name: "Cancel reply" }).tap();
      }
      await fits(
        page,
        page.getByRole("textbox", { name: "Message", exact: true }),
        "Composer",
      );
      await fits(
        page,
        page.getByRole("button", { name: "Send message", exact: true }),
        "Send",
        44,
      );
      await fits(
        page,
        page.getByRole("button", { name: "Search messages", exact: true }),
        "Search",
        44,
      );
      assert.equal(
        await page
          .locator(".chat-message-copy")
          .last()
          .evaluate((el) => getComputedStyle(el).fontSize),
        "15px",
      );
      await page
        .getByRole("button", { name: "Search messages", exact: true })
        .click();
      await expect(page.getByRole("searchbox", { name: "Search messages" })).toBeVisible();
      await page.getByRole("searchbox", { name: "Search messages" }).fill("grill");
      await expect
        .poll(() =>
          page
            .getByRole("button", { name: /I’ll bring something for the grill/ })
            .count(),
        )
        .toBeGreaterThan(0);
      await fits(
        page,
        page.getByRole("button", { name: "Close search" }),
        "Close search",
        44,
      );
      await page.getByRole("button", { name: "Close search" }).click();
      const input = page.getByRole("textbox", { name: "Message", exact: true });
      await input.fill("@Jo");
      await expect(
        page.getByRole("listbox", { name: "Mention a member" }),
      ).toBeVisible();
      await fits(
        page,
        page.getByRole("listbox", { name: "Mention a member" }),
        "Mention popup",
      );
      await input.press("Enter");
      await expect(input).toHaveValue("@Jordan ");
      await input.fill("/shr");
      await expect(
        page.getByRole("listbox", { name: "Message commands" }),
      ).toBeVisible();
      await fits(
        page,
        page.getByRole("listbox", { name: "Message commands" }),
        "Command popup",
      );
      await input.press("Escape");
      await expect(page.getByRole("listbox")).toHaveCount(0);
      await input.fill("");
      await page
        .getByRole("button", { name: "Add attachment", exact: true })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Add to message" }),
      ).toBeVisible();
      await fits(
        page,
        page.getByRole("dialog", { name: "Add to message" }),
        "Attachment menu",
      );
      if (width < 768) {
        await page.getByRole("button", { name: "Emoji", exact: true }).click();
        await expect(
          page.getByRole("dialog", { name: "Emoji", exact: true }),
        ).toBeVisible();
        await fits(
          page,
          page.getByRole("dialog", { name: "Emoji", exact: true }),
          "Emoji sheet",
        );
        await page.keyboard.press("Escape");
      } else await page.keyboard.press("Escape");
      await input.fill("A clean conversation.");
      await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
      await expect(input).toHaveValue("A clean conversation.");
      if (width < 768) {
        await input.press("Enter");
        await expect(input).toHaveValue("A clean conversation.\n");
      }
      await page
        .getByRole("button", { name: "Send message", exact: true })
        .click();
      await expect(input).toHaveValue("");
      await expect(
        page
          .locator("[data-message-id] .chat-message-copy")
          .filter({ hasText: "A clean conversation." }),
      ).toHaveCount(1);
      await latest(page);
      await noPageScroll(page);
      await page.screenshot({
        path: join(output, `${width}-${height}-${theme}.png`),
      });
      await page.close();
    }
  if (engine === "chromium") await checkSwipeReply();
  await checkConversationControls(true);
  await checkConversationControls(false);
  await checkPhoneChatLinks();
  await checkTypingAcrossRoomChanges();
  await checkOlderRoomReadingPosition();
  await checkMixedUpload(browser, open, switchRoom);
  await checkRapidLikes(browser, open, switchRoom);
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await open(page);
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await input.fill("Saved on this phone.");
  await switchRoom(page, "sports", true);
  await expect(input).toHaveValue("");
  await input.fill("A different room.");
  await switchRoom(page, "general", true);
  await expect(input).toHaveValue("Saved on this phone.");
  await page
    .locator("input[type=file]")
    .nth(2)
    .setInputFiles({
      name: "game-plan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\nfixture"),
    });
  await expect(page.getByText("game-plan.pdf", { exact: true })).toBeVisible();
  await switchRoom(page, "sports", true);
  await expect(page.getByRole("button", { name: "Remove file" })).toHaveCount(
    0,
  );
  await switchRoom(page, "general", true);
  await expect(page.getByText("game-plan.pdf", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.chatQa.failSend = true;
  });
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(input).toHaveValue("Saved on this phone.");
  await expect(page.getByText("game-plan.pdf", { exact: true })).toBeVisible();
  const uploaded = await page.evaluate(
    () => window.chatQa.writes.filter((w) => w.table === "storage").length,
  );
  await page.evaluate(() => {
    window.chatQa.failSend = false;
  });
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(input).toHaveValue("");
  await expect(page.getByRole("button", { name: "Remove file" })).toHaveCount(
    0,
  );
  assert.equal(
    await page.evaluate(
      () => window.chatQa.writes.filter((w) => w.table === "storage").length,
    ),
    uploaded,
    "Retry reuses successful uploads",
  );
  await input.fill("");
  await latest(page);
  await page.locator(".chat-message-scroll").evaluate((el) => {
    el.scrollTop = 120;
  });
  await expect(
    page.getByRole("button", { name: "Jump to latest message" }),
  ).toBeVisible();
  const anchor = await page
    .locator(".chat-message-scroll")
    .evaluate((el) => ({ height: el.scrollHeight, top: el.scrollTop }));
  await page.locator(".chat-message-scroll").evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect
    .poll(() => page.locator("[data-message-id]").count())
    .toBeGreaterThan(51);
  await expect(
    page.getByRole("button", { name: "Jump to latest message" }),
  ).toBeVisible();
  assert.ok(
    await page
      .locator(".chat-message-scroll")
      .evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight > 150),
    "History load does not jump to bottom",
  );
  await page.evaluate(() =>
    window.chatQa.emit("messages", "INSERT", {
      id: "new-arrival",
      channel_id: "general",
      user_id: "jordan",
      content: "New while you read.",
      created_at: new Date().toISOString(),
      parent_message_id: null,
      is_pinned: false,
      edited_at: null,
    }),
  );
  await expect(
    page.getByRole("button", { name: "Jump to 1 new message" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Jump to 1 new message" }).click();
  await latest(page);
  await page.locator(".chat-message-scroll").evaluate((el) => {
    el.scrollTop = 220;
  });
  await expect(
    page.getByRole("button", { name: "Jump to latest message" }),
  ).toBeVisible();
  const reading = await page
    .locator(".chat-message-scroll")
    .evaluate((el) => el.scrollTop);
  await page
    .getByRole("button", { name: "Search messages", exact: true })
    .click();
  await page.getByRole("button", { name: "Close search" }).click();
  await expect
    .poll(() =>
      page.locator(".chat-message-scroll").evaluate((el) => el.scrollTop),
    )
    .toBeCloseTo(reading, 0);
  await page
    .getByRole("button", { name: "Search messages", exact: true })
    .click();
  await page.getByRole("searchbox", { name: "Search messages" }).fill("grill");
  const oldResult = page
    .getByRole("button", { name: /I’ll bring something for the grill/ })
    .last();
  await expect(oldResult).toBeVisible();
  await oldResult.click();
  await expect(page.locator('[data-message-id="message-001"]')).toBeAttached();
  await page.getByRole("button", { name: "Jump to latest message" }).click();
  await expect(page.locator('[data-message-id="message-001"]')).toHaveCount(0);
  await expect(page.locator('[data-message-id="new-arrival"]')).toBeAttached();
  await page.evaluate(() =>
    window.chatQa.status("chat-general", "CHANNEL_ERROR"),
  );
  await expect(page.getByText("Reconnecting…", { exact: false })).toBeVisible();
  await page.evaluate(() => window.chatQa.status("chat-general", "SUBSCRIBED"));
  await expect(page.getByText("Reconnecting…", { exact: false })).toHaveCount(
    0,
  );
  await page.addInitScript(() => {
    let inset = 0;
    const viewport = new EventTarget();
    Object.defineProperties(viewport, {
      height: { get: () => innerHeight - inset },
      width: { get: () => innerWidth },
      offsetTop: { get: () => 0 },
      offsetLeft: { get: () => 0 },
      scale: { get: () => 1 },
    });
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: viewport,
    });
    window.chatKeyboard = (value) => {
      inset = value;
      viewport.dispatchEvent(new Event("resize"));
    };
  });
  await page.reload();
  await expect(switcher(page)).toHaveAccessibleName("Switch channel, current channel general");
  await expect(input).toBeVisible();
  await noPageScroll(page);
  await input.focus();
  await page.evaluate(() => window.chatKeyboard(320));
  await expect(page.locator(".dh-chat")).toHaveAttribute(
    "data-keyboard-open",
    "true",
  );
  await expect(page.locator("[data-mobile-bottom-nav]")).toBeHidden();
  assert.ok(
    (await input.boundingBox()).y + (await input.boundingBox()).height <= 524,
    "Composer stays above keyboard",
  );
  await input.fill("@Jo");
  await expect(
    page.getByRole("listbox", { name: "Mention a member" }),
  ).toBeVisible();
  const popup = await page
    .getByRole("listbox", { name: "Mention a member" })
    .boundingBox();
  assert.ok(
    popup.y >= 0 && popup.y + popup.height <= 524,
    "Suggestions stay above keyboard",
  );
  await page.evaluate(() => window.chatKeyboard(0));
  await expect(page.locator(".dh-chat")).toHaveAttribute(
    "data-keyboard-open",
    "false",
  );
  await expect(page.locator("[data-mobile-bottom-nav]")).toBeVisible();
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    "PASS nine sizes and both themes; full-screen layout, touch controls, real message hooks, mobile/IME input, portaled suggestions and menus, room drafts, failed attachments/retry, stable history and genuine-arrival counts",
  );
} finally {
  await browser.close();
}
