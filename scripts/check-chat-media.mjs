// Browser interactions against the production chat UI and the isolated transport.
import { expect } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const phone = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: "reduce",
};

async function attach(page, tool, file) {
  await page.getByRole("button", { name: "Add attachment", exact: true }).tap();
  const tray = page.getByRole("dialog", { name: "Add to message" });
  const chooser = page.waitForEvent("filechooser");
  await tray.getByRole("button", { name: tool, exact: true }).tap();
  await (await chooser).setFiles(file);
}

export async function checkMixedUpload(browser, open, switchRoom) {
  const page = await browser.newPage(phone);
  await open(page);
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  const send = page.getByRole("button", { name: "Send message", exact: true });
  await attach(page, "Photos", {
    name: "club-logo.png",
    mimeType: "image/png",
    buffer: await readFile(new URL("../public/favicon.png", import.meta.url)),
  });
  await attach(page, "File", {
    name: "match-notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Meet at the clubhouse at noon."),
  });
  const preview = page.getByRole("img", { name: "club-logo.png", exact: true });
  await expect.poll(() => preview.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await input.fill("Photo and notes for Saturday.");
  await page.evaluate(() => {
    window.chatQa.uploadFailure = file => file.name === "match-notes.txt"
      ? new Promise(resolve => { window.finishFileUpload = resolve; })
      : Promise.resolve(null);
  });
  await send.tap();
  await expect.poll(() => page.evaluate(() => typeof window.finishFileUpload)).toBe("function");
  await expect(page.getByRole("status").filter({ hasText: /Uploading attachments/ })).toBeVisible();
  await page.evaluate(() => window.finishFileUpload("Upload interrupted"));
  await expect(send).toBeEnabled();
  await expect(page.getByRole("status").filter({ hasText: /send again to retry/i })).toBeVisible();
  await expect(input).toHaveValue("Photo and notes for Saturday.");
  await expect(preview).toBeVisible();
  await expect(page.getByText("match-notes.txt", { exact: true })).toBeVisible();
  const saved = () => page.evaluate(() => window.chatQa.tables.messages.filter(
    m => m.content.includes("Photo and notes for Saturday."),
  ).map(m => ({ channel: m.channel_id, content: m.content })));
  assert.deepEqual(await saved(), [], "A partial upload never publishes a partial message");

  await page.evaluate(() => { delete window.finishFileUpload; });
  await send.tap();
  await expect.poll(() => page.evaluate(() => typeof window.finishFileUpload)).toBe("function");
  await switchRoom(page, "sports", true);
  await expect(preview).toHaveCount(0);
  await expect(page.getByText("match-notes.txt", { exact: true })).toHaveCount(0);
  await input.fill("Sports draft during upload.");
  await page.evaluate(() => window.finishFileUpload(null));
  await expect.poll(async () => (await saved()).map(m => m.channel)).toEqual(["general"]);
  const [message] = await saved();
  assert.equal(message.content.match(/lovable-private:\/\/chat-attachments-private\//g)?.length, 2);
  assert.deepEqual(await page.evaluate(() => window.chatQa.writes.filter(w => w.table === "storage")
    .map(w => [w.name, w.bucket]).sort()), [
    ["club-logo.png", "chat-attachments-private"],
    ["match-notes.txt", "chat-attachments-private"],
    ["match-notes.txt", "chat-attachments-private"],
  ], "Retry uploads only the failed document");
  await expect(input).toHaveValue("Sports draft during upload.");
  await switchRoom(page, "general", true);
  await expect(input).toHaveValue("");
  const sent = page.locator("[data-message-id]").filter({ hasText: "Photo and notes for Saturday." });
  await expect(sent).toHaveCount(1);
  const image = sent.getByRole("button", { name: /^Open image:/ });
  await expect.poll(() => image.locator("img").evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await image.tap();
  await page.getByRole("dialog", { name: "Image viewer" })
    .getByRole("button", { name: "Close image viewer" }).tap();
  const documentLink = sent.getByRole("link", { name: "Open match-notes.txt in a new tab" });
  await expect(documentLink).toHaveAttribute("href", /^blob:/);
  const openedFile = page.context().waitForEvent("page");
  await documentLink.tap();
  const filePage = await openedFile;
  await expect(filePage.locator("body")).toContainText("Meet at the clubhouse at noon.");
  await filePage.close();
  await page.close();
  console.log("PASS mixed photo/file, private storage, partial failure, selective retry, switch during send and photo viewer");
}

export async function checkRapidLikes(browser, open, switchRoom) {
  const page = await browser.newPage(phone);
  await open(page);
  const source = page.locator('[data-message-id="message-081"]');
  const chip = source.locator(".chat-reaction").filter({ hasText: "👍" });
  const like = async () => {
    await source.getByRole("button", { name: "More message actions" }).tap();
    await page.getByRole("dialog", { name: "Message actions" })
      .getByRole("button", { name: "Like message", exact: true }).tap();
  };
  const storedLikes = () => page.evaluate(() => window.chatQa.tables.message_reactions.filter(r =>
    r.message_id === "message-081" && r.user_id === "member" && r.emoji === "👍").length);
  await page.evaluate(() => {
    window.chatQa.reactionFailure = verb => verb === "delete" ? Promise.resolve(null) :
      new Promise(resolve => { window.finishLike = resolve; });
  });
  await like();
  await expect.poll(() => page.evaluate(() => typeof window.finishLike)).toBe("function");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  assert.equal(await storedLikes(), 0, "The initial like is visible before the write resolves");
  await chip.tap();
  await expect(chip).toHaveCount(0);
  await page.evaluate(() => window.finishLike(null));
  await expect.poll(() => page.evaluate(() => window.chatQa.writes.filter(
    w => w.table === "message_reactions" && w.verb === "delete").length)).toBe(1);
  await expect.poll(storedLikes).toBe(0);

  // A late failure in General cannot repaint the room the member is reading.
  await page.evaluate(() => { delete window.finishLike; });
  await like();
  await expect.poll(() => page.evaluate(() => typeof window.finishLike)).toBe("function");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await switchRoom(page, "sports", true);
  await page.evaluate(() => window.finishLike("Connection interrupted"));
  const sports = page.getByRole("log", { name: "Messages in sports" });
  await expect(sports.locator('[data-message-id="sports-message"]')).toBeVisible();
  await expect(sports.locator(".chat-reaction").filter({ hasText: "👍" })).toHaveCount(0);
  await switchRoom(page, "general", true);
  await expect(source).toBeVisible();
  await expect(chip).toHaveCount(0);
  assert.equal(await storedLikes(), 0);
  await page.evaluate(() => { window.chatQa.reactionFailure = undefined; });
  await like();
  await expect.poll(storedLikes).toBe(1);
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => {
    window.chatQa.reactionFailure = () => new Promise(resolve => { window.failUnlike = resolve; });
  });
  await chip.tap();
  await expect.poll(() => page.evaluate(() => typeof window.failUnlike)).toBe("function");
  await expect(chip).toHaveCount(0);
  await page.evaluate(() => window.failUnlike("Removal interrupted"));
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(chip).toContainText("1");
  assert.equal(await storedLikes(), 1, "Failed unlike restores the confirmed count");
  await page.close();
  console.log("PASS immediate like, rapid undo, failed like across rooms and successful retry");
}
