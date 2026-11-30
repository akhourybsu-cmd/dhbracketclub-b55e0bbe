import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ChatDraft } from "@/lib/chatDraft";

const key = "dh_chat_draft_v1:member:general";
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

it("updates immediately, batches disk writes, and flushes when leaving an editor", () => {
  localStorage.setItem(key, "draft");
  const draft = new ChatDraft("member", "general");
  const notify = vi.fn();
  const leave = draft.subscribe(notify);
  draft.set("draft o");
  draft.set("draft one");
  expect(draft.getSnapshot()).toBe("draft one");
  expect(notify).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem(key)).toBe("draft");
  vi.advanceTimersByTime(250);
  expect(localStorage.getItem(key)).toBe("draft one");
  draft.set("before switching");
  leave();
  expect(localStorage.getItem(key)).toBe("before switching");
  localStorage.setItem(key, "from another tab");
  draft.subscribe(notify)();
  expect(draft.getSnapshot()).toBe("from another tab");
});

it("keeps the next draft when an older send settles and isolates rooms and members", () => {
  const draft = new ChatDraft("member", "general");
  draft.set("first");
  expect(draft.replace("first", "")).toBe(true);
  draft.set("next");
  expect(draft.replace("", "first")).toBe(false);
  draft.flush();
  expect(localStorage.getItem(key)).toBe("next");
  expect(new ChatDraft("member", "sports").getSnapshot()).toBe("");
  expect(new ChatDraft("other", "general").getSnapshot()).toBe("");
});

it("preserves another tab’s newer draft when an inactive send finishes", () => {
  const draft = new ChatDraft("member", "general");
  const leave = draft.subscribe(() => {});
  draft.set("first draft");
  leave();
  localStorage.setItem(key, "newer text from another tab");
  expect(draft.replace("first draft", "")).toBe(false);
  expect(localStorage.getItem(key)).toBe("newer text from another tab");
});

it("keeps editing and restoring text within the session when storage is unavailable", () => {
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Storage unavailable");
  });
  try {
    const draft = new ChatDraft("member", "general");
    const leave = draft.subscribe(() => {});
    draft.set("text before switching");
    leave();
    const returnToRoom = draft.subscribe(() => {});
    expect(draft.getSnapshot()).toBe("text before switching");
    returnToRoom();
  } finally {
    write.mockRestore();
  }
});
