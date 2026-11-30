import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock(
  "@/integrations/supabase/client",
  async () => await import("../../scripts/fixtures/chat-backend"),
);
import { qa } from "../../scripts/fixtures/chat-backend";
import { useChatMessages } from "@/hooks/useChatMessages";
import type { Message } from "@/components/chat/types";
const row = (id: string, channel_id = "general"): Message => ({
  id,
  channel_id,
  user_id: "sam",
  content: id,
  created_at: "2026-10-29T12:00:00.000Z",
  edited_at: null,
  is_pinned: false,
  parent_message_id: null,
});
beforeEach(() => {
  qa.failTables = [];
  qa.delayMessages = 0;
  qa.beforeQuoteRead = undefined;
  qa.beforeTimelineRead = undefined;
  qa.queries = [];
  qa.tables.messages = Array.from({ length: 60 }, (_, n) =>
    row(String(n).padStart(3, "0")),
  );
  qa.tables.message_reactions = [];
});
afterEach(cleanup);
describe("saved chat windows", () => {
  it("renders authors, grouped reactions and neighboring quotes in one timeline request", async () => {
    qa.tables.messages = [row("a"), { ...row("b"), reply_to_id: "a" }];
    qa.tables.message_reactions = [
      { message_id: "a", emoji: "👏", user_id: "sam" },
      { message_id: "a", emoji: "👏", user_id: "member" },
    ];
    const { result } = renderHook(() => useChatMessages("member", "general"));
    await act(() => result.current.fetchMessages("general"));
    expect(qa.queries.map(({ table }) => table)).toEqual(["messages"]);
    expect(result.current.messages[0].reactions).toEqual([
      { emoji: "👏", count: 2, user_reacted: true },
    ]);
    expect(result.current.messages[1].reply_to).toMatchObject({
      id: "a",
      content: "a",
    });
  });

  it("opens the room while an old quote loads and preserves subsequent edits", async () => {
    qa.tables.messages[59].reply_to_id = "000";
    let release!: () => void;
    qa.beforeQuoteRead = () =>
      new Promise<void>((resolve) => {
        release = resolve;
      });
    const { result } = renderHook(() => useChatMessages("member", "general"));
    await act(() => result.current.fetchMessages("general"));
    expect(result.current.loading).toBe(false);
    expect(result.current.messages).toHaveLength(50);
    expect(result.current.messages[49].reply_to).toBeNull();
    act(() =>
      result.current.setMessages((messages) =>
        messages.map((m) =>
          m.id === "059" ? { ...m, content: "Edited while loading" } : m,
        ),
      ),
    );
    await act(async () => {
      release();
    });
    expect(result.current.messages[49]).toMatchObject({
      content: "Edited while loading",
      reply_to: { id: "000" },
    });
  });

  it("discards delayed quotes after switching rooms and refuses cross-room references", async () => {
    qa.tables.messages[59].reply_to_id = "000";
    qa.tables.messages.push({ ...row("sports", "sports"), reply_to_id: "000" });
    let release!: () => void;
    qa.beforeQuoteRead = () =>
      new Promise<void>((resolve) => {
        release = resolve;
      });
    const { result, rerender } = renderHook(
      ({ channel }) => useChatMessages("member", channel),
      { initialProps: { channel: "general" } },
    );
    await act(() => result.current.fetchMessages("general"));
    rerender({ channel: "sports" });
    qa.beforeQuoteRead = undefined;
    await act(() => result.current.fetchMessages("sports"));
    await act(async () => {
      release();
    });
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]).toMatchObject({
      id: "sports",
      reply_to: null,
    });
  });

  it("paginates simultaneous messages without losing or duplicating IDs", async () => {
    const { result } = renderHook(() => useChatMessages("member", "general"));
    await act(() => result.current.fetchMessages("general"));
    expect(result.current.messages).toHaveLength(50);
    await act(() =>
      result.current.fetchMessages("general", result.current.messages[0]),
    );
    expect(result.current.messages).toHaveLength(60);
    expect(new Set(result.current.messages.map((m) => m.id)).size).toBe(60);
  });
  it("loads complete context around a message with identical neighboring timestamps", async () => {
    const { result } = renderHook(() => useChatMessages("member", "general"));
    await act(() => result.current.fetchMessagesAround("general", "030"));
    expect(result.current.messages).toHaveLength(50);
    expect(result.current.messages[0].id).toBe("006");
    expect(result.current.messages[49].id).toBe("055");
  });
  it("uses the caller's fallback for a missing or unavailable target in the current window", async () => {
    const { result } = renderHook(() => useChatMessages("member", "general"));
    const fallback = vi.fn(() => result.current.fetchMessages("general"));
    await act(async () => {
      expect(await result.current.fetchMessagesAround("general", "not-in-room", fallback)).toBe(true);
    });
    expect(fallback).toHaveBeenCalledOnce();
    expect(result.current.messages[0].id).toBe("010");

    qa.failTables = ["messages"];
    const offline = vi.fn().mockResolvedValue(false);
    await act(async () => { expect(await result.current.fetchMessagesAround("general", "030", offline)).toBe(false); });
    expect(offline).toHaveBeenCalledOnce();
    expect(result.current.loading).toBe(false);
  });

  it("never falls back to latest over a newer jump within the same room", async () => {
    const { result } = renderHook(() => useChatMessages("member", "general"));
    const fallback = vi.fn(() => result.current.fetchMessages("general"));
    let release!: () => void;
    qa.beforeTimelineRead = () => new Promise<void>(resolve => { release = resolve; });
    let pending: Promise<boolean>;
    act(() => { pending = result.current.fetchMessagesAround("general", "no-longer-present", fallback); });
    qa.beforeTimelineRead = undefined;
    await act(() => result.current.fetchMessagesAround("general", "005"));
    await act(async () => {
      release();
      expect(await pending).toBe(false);
    });
    expect(fallback).not.toHaveBeenCalled();
    expect(result.current.hasNewer).toBe(true);
    expect(result.current.messages[0].id).toBe("000");
  });

  it("turns API errors into a retryable error and settles its loading state", async () => {
    qa.failTables = ["messages"];
    const { result } = renderHook(() => useChatMessages("member", "general"));
    await act(() => result.current.fetchMessages("general"));
    expect(result.current.error).toBeTruthy();
    expect(result.current.loading).toBe(false);
    qa.failTables = [];
    await act(() => result.current.fetchMessages("general"));
    expect(result.current.error).toBeNull();
    expect(result.current.messages).toHaveLength(50);
  });
  it("discards a slow result after changing channels, including enrichment", async () => {
    qa.delayMessages = 30;
    const { result, rerender } = renderHook(
      ({ channel }) => useChatMessages("member", channel),
      { initialProps: { channel: "general" } },
    );
    let pending: Promise<boolean>;
    act(() => {
      pending = result.current.fetchMessages("general");
    });
    rerender({ channel: "sports" });
    qa.delayMessages = 0;
    qa.tables.messages.push(row("sports", "sports"));
    await act(() => result.current.fetchMessages("sports"));
    await act(async () => {
      await pending;
    });
    expect(result.current.messages.map((m) => m.channel_id)).toEqual([
      "sports",
    ]);
  });
  it("clears the old room and its errors on selection, before the destination request starts", async () => {
    const selected = { current: "general" };
    const { result } = renderHook(() => useChatMessages("member", undefined, selected));
    await act(() => result.current.fetchMessagesAround("general", "021"));
    expect(result.current.hasNewer).toBe(true);
    qa.failTables = ["messages"];
    await act(() => result.current.fetchMessages("general", result.current.messages[0]));
    expect(result.current.olderError).toBeTruthy();
    await act(() => result.current.fetchMessages("general"));
    expect(result.current.error).toBeTruthy();
    act(() => {
      selected.current = "sports";
      result.current.beginRoom();
    });
    expect(result.current).toMatchObject({
      messages: [], error: null, olderError: null, hasMore: false, hasNewer: false,
      loading: true, loadingMore: false,
    });
    const reads = qa.queries.length;
    await act(() => result.current.fetchMessages("general"));
    await act(() => result.current.fetchMessagesAround("general", "030"));
    expect(qa.queries).toHaveLength(reads);
    expect(result.current.loading).toBe(true);
  });

  it("a superseded older failure cannot clear the current history request or block a fresh one", async () => {
    const { result } = renderHook(() => useChatMessages("member", "general"));
    await act(() => result.current.fetchMessages("general"));
    const gates: { resolve: () => void; reject: (error: Error) => void }[] = [];
    qa.beforeTimelineRead = () => new Promise<void>((resolve, reject) => { gates.push({ resolve, reject }); });

    act(() => result.current.loadOlderMessages("general"));
    expect(result.current.loadingMore).toBe(true);
    let full: Promise<boolean>;
    act(() => { full = result.current.fetchMessages("general"); });
    expect(result.current.loading).toBe(true);
    expect(result.current.loadingMore).toBe(false);
    act(() => result.current.loadOlderMessages("general"));
    expect(gates).toHaveLength(2);
    await act(async () => { gates[1].resolve(); await full; });
    act(() => result.current.loadOlderMessages("general"));
    expect(gates).toHaveLength(3);
    await act(async () => gates[0].reject(new Error("Late history failure")));
    expect(result.current.loadingMore).toBe(true);
    expect(result.current.olderError).toBeNull();
    act(() => result.current.loadOlderMessages("general"));
    expect(gates).toHaveLength(3);
    await act(async () => gates[2].resolve());
    expect(result.current.messages).toHaveLength(60);
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.hasMore).toBe(false);
  });

  it("drops delayed pages from the previous room when reconnecting to the selected one", async () => {
    qa.tables.messages.push(row("sports-result", "sports"));
    const { result, rerender } = renderHook(
      ({ room }) => useChatMessages("member", room),
      { initialProps: { room: "general" } },
    );
    await act(() => result.current.fetchMessages("general"));
    let release!: () => void;
    qa.beforeTimelineRead = (room) => room === "general"
      ? new Promise<void>(resolve => { release = resolve; })
      : Promise.resolve();
    let old: Promise<boolean>;
    act(() => { old = result.current.fetchMessages("general", result.current.messages[0]); });
    rerender({ room: "sports" });
    await act(() => result.current.fetchMessages("sports", undefined, true));
    await act(async () => { release(); expect(await old).toBe(false); });
    expect(result.current.messages.map(message => message.id)).toEqual(["sports-result"]);
    expect(result.current).toMatchObject({ hasMore: false, loading: false, loadingMore: false, olderError: null });
  });

  it("ignores a late context lookup when the reader leaves and immediately returns to the same room", async () => {
    const selected = { current: "general" };
    const { result } = renderHook(() => useChatMessages("member", undefined, selected));
    const release: (() => void)[] = [];
    qa.beforeTimelineRead = () => new Promise<void>(resolve => { release.push(resolve); });
    let old: Promise<boolean>, fresh: Promise<boolean>;
    act(() => { old = result.current.fetchMessagesAround("general", "020"); });
    act(() => {
      selected.current = "sports";
      result.current.beginRoom();
      selected.current = "general";
      result.current.beginRoom();
      fresh = result.current.fetchMessages("general");
    });
    await act(async () => { release[0](); expect(await old).toBe(false); });
    expect(release).toHaveLength(2);
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();
    await act(async () => { release[1](); expect(await fresh).toBe(true); });
    expect(result.current.messages[0].id).toBe("010");
    expect(result.current.hasNewer).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it("keeps realtime arrivals during hydration and preserves history on reconnect", async () => {
    const { result } = renderHook(() => useChatMessages("member", "general"));
    qa.delayMessages = 10;
    let pending: Promise<boolean>;
    act(() => {
      pending = result.current.fetchMessages("general");
    });
    const arrival = {
      ...row("latest"),
      created_at: "2026-10-29T13:00:00.000Z",
    };
    act(() => result.current.setMessages([arrival]));
    await act(async () => {
      await pending;
    });
    expect(result.current.messages).toHaveLength(51);
    await act(() =>
      result.current.fetchMessages("general", result.current.messages[0]),
    );
    expect(result.current.messages).toHaveLength(61);
    await act(() => result.current.fetchMessages("general", undefined, true));
    expect(result.current.messages).toHaveLength(61);
    expect(
      result.current.messages[result.current.messages.length - 1]?.id,
    ).toBe("latest");
  });
});
