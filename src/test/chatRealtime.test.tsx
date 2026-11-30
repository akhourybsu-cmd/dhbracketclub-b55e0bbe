import { useState } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock(
  "@/integrations/supabase/client",
  async () => await import("../../scripts/fixtures/chat-backend"),
);
import { qa, supabase as backend } from "../../scripts/fixtures/chat-backend";
import { useChatRealtime, useChatTyping } from "@/hooks/useChatRealtime";
import type { Message } from "@/components/chat/types";
const play = () => {};
const members = [{ id: "jordan", display_name: "Jordan", avatar_url: null }];
const row = (id: string, user_id = "jordan") => ({
  id,
  user_id,
  channel_id: "general",
  content: "Arrived",
  created_at: "2026-10-29T12:00:00.000Z",
  parent_message_id: null,
  is_pinned: false,
  edited_at: null,
});
const useLive = ({
  channel = "general",
  follow = true,
  reconnect = () => {},
} = {}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  return {
    messages,
    setMessages,
    ...useChatRealtime({
      channelId: channel,
      userId: "member",
      members,
      play,
      setMessages,
      followLatest: follow,
      onReconnect: reconnect,
    }),
  };
};
beforeEach(() => {
  qa.delayMessages = 0;
  qa.failTables = [];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
describe("chat realtime continuity", () => {
  it("deduplicates redelivery and includes the caller’s messages from another device", async () => {
    const { result } = renderHook(() => useLive());
    await act(async () => {
      qa.emit("messages", "INSERT", row("own", "member"));
      qa.emit("messages", "INSERT", row("own", "member"));
    });
    expect(result.current.messages.map((m) => m.id)).toEqual(["own"]);
    await act(async () => {
      qa.emit("messages", "INSERT", row("peer"));
      qa.emit("messages", "INSERT", row("peer"));
    });
    expect(result.current.messages).toHaveLength(2);
  });
  it("confirms only the matching send ID when two devices post identical text", async () => {
    const { result } = renderHook(() => useLive());
    const optimistic = { ...row("own-request", "member"), _optimistic: true };
    act(() => result.current.setMessages([optimistic]));
    await act(async () => qa.emit("messages", "INSERT", row("other-device", "member")));
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages.find(message => message.id === optimistic.id)?._optimistic).toBe(true);
    await act(async () => qa.emit("messages", "INSERT", row(optimistic.id, "member")));
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages.some(message => message._optimistic)).toBe(false);
  });
  it("keeps an older context window intact and refreshes after reconnect", async () => {
    const reconnect = vi.fn();
    const { result } = renderHook(() => useLive({ follow: false, reconnect }));
    await act(async () => {
      qa.emit("messages", "INSERT", row("newer"));
    });
    expect(result.current.messages).toEqual([]);
    act(() => qa.status("chat-general", "CHANNEL_ERROR"));
    expect(result.current.connection).toBe("reconnecting");
    act(() => qa.status("chat-general", "SUBSCRIBED"));
    expect(reconnect).toHaveBeenCalledOnce();
    expect(result.current.connection).toBe("live");
  });
  it("discards an asynchronous reply lookup when its channel closes", async () => {
    qa.delayMessages = 20;
    const { result, rerender } = renderHook(
      ({ channel }) => useLive({ channel }),
      { initialProps: { channel: "general" } },
    );
    act(() =>
      qa.emit("messages", "INSERT", { ...row("late"), reply_to_id: "missing" }),
    );
    rerender({ channel: "sports" });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 35));
    });
    expect(result.current.messages).toEqual([]);
  });
  it("deduplicates reaction replay, removes by primary key and allows a fresh like from another device", async () => {
    const { result } = renderHook(() => useLive());
    const peer = { message_id: "reaction-target", user_id: "jordan", id: "peer-1", emoji: "❤️" };
    const own = { ...peer, id: "mine-1", user_id: "member" };
    await act(async () => qa.emit("messages", "INSERT", row("reaction-target")));
    act(() => {
      qa.emit("message_reactions", "INSERT", peer);
      qa.emit("message_reactions", "INSERT", own);
      qa.emit("message_reactions", "INSERT", peer);
      qa.emit("message_reactions", "INSERT", own);
    });
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "❤️", count: 2, user_reacted: true }]);
    act(() => {
      qa.emit("message_reactions", "DELETE", { id: own.id });
      qa.emit("message_reactions", "DELETE", { id: own.id });
      qa.emit("message_reactions", "INSERT", own);
    });
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "❤️", count: 1, user_reacted: false }]);
    act(() => {
      qa.emit("message_reactions", "INSERT", { ...own, id: "mine-2" });
      qa.emit("message_reactions", "DELETE", own);
    });
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "❤️", count: 2, user_reacted: true }]);
  });

  it("applies a delete for a reaction embedded in the timeline and ignores unrelated room deletes", async () => {
    const { result } = renderHook(() => useLive());
    act(() => result.current.setMessages([{
      ...row("saved-reaction"), reactionRows: [{ id: "already-liked", emoji: "👍", user_id: "jordan" }],
      reactions: [{ emoji: "👍", count: 1, user_reacted: false }],
    }]));
    const previous = result.current.messages;
    act(() => qa.emit("message_reactions", "DELETE", { id: "another-room" }));
    expect(result.current.messages).toBe(previous);
    act(() => qa.emit("message_reactions", "DELETE", { id: "already-liked" }));
    expect(result.current.messages[0].reactions).toEqual([]);
    await act(async () => {});
  });

  it("keeps changed reactions and edits when the same incoming insert is redelivered", async () => {
    const { result } = renderHook(() => useLive());
    const received = row("delivered-once");
    await act(async () => qa.emit("messages", "INSERT", received));
    act(() => {
      qa.emit("messages", "UPDATE", { ...received, content: "Edited" });
      qa.emit("message_reactions", "INSERT", { message_id: received.id, emoji: "🔥", user_id: "sammy" });
    });
    await act(async () => qa.emit("messages", "INSERT", received));
    expect(result.current.messages).toMatchObject([
      { id: received.id, content: "Edited", reactions: [{ emoji: "🔥", count: 1 }] },
    ]);
  });

  it("discards delayed arrivals when the reader opens older history in the same room", async () => {
    let finish!: () => void;
    qa.beforeQuoteRead = () => new Promise(resolve => { finish = resolve; });
    try {
      const { result, rerender } = renderHook(({ follow }) => useLive({ follow }), { initialProps: { follow: true } });
      act(() => qa.emit("messages", "INSERT", { ...row("delayed-peer"), reply_to_id: "quoted" }));
      rerender({ follow: false });
      await act(async () => finish());
      expect(result.current.messages).toEqual([]);
    } finally {
      qa.beforeQuoteRead = undefined;
    }
  });

  it("resolves typing names against the member roster and drops unlisted sessions", async () => {
    const { result, rerender } = renderHook(
      ({ channel }) => useChatTyping(channel, "member", members),
      { initialProps: { channel: "general" } },
    );
    await act(async () => {
      qa.presence("typing-general", {
        jordan: [{ typing: true, name: "Forged label" }],
        unlisted: [{ typing: true, name: "Unlisted session" }],
      });
    });
    expect(result.current.typingUsers).toEqual(["Jordan"]);
    await act(async () => rerender({ channel: "sports" }));
    expect(result.current.typingUsers).toEqual([]);
  });
});

// Hold the join acknowledgement so inputs can occur before the first socket
// subscription or while it is reconnecting, as on a real phone.
function manualTypingRooms() {
  const openChannel = backend.channel;
  const rooms = new Map<string, {
    track: ReturnType<typeof vi.fn>;
    status: (value: string) => void;
  }>();
  vi.spyOn(backend, "channel").mockImplementation((name: string) => {
    const channel = openChannel(name);
    const session = { track: vi.fn().mockResolvedValue("ok"), status: (_value: string) => {} };
    channel.track = session.track;
    channel.subscribe = (callback: (status: string) => void) => {
      session.status = callback;
      return channel;
    };
    rooms.set(name, session);
    return channel;
  });
  return rooms;
}

describe("chat typing indicators", () => {
  it("resolves, renames and removes members as the authorized roster changes after a presence sync", async () => {
    const { result, rerender } = renderHook(({ roster }) => useChatTyping("roster-room", "member", roster),
      { initialProps: { roster: [] as typeof members } });
    await act(async () => qa.presence("typing-roster-room", {
      jordan: [{ typing: true, name: "Forged" }], unlisted: [{ typing: true, name: "Invisible" }],
      member: [{ typing: true }],
    }));
    expect(result.current.typingUsers).toEqual([]);
    rerender({ roster: members });
    expect(result.current.typingUsers).toEqual(["Jordan"]);
    rerender({ roster: [{ ...members[0], display_name: "Jay" }] });
    expect(result.current.typingUsers).toEqual(["Jay"]);
    rerender({ roster: [] });
    expect(result.current.typingUsers).toEqual([]);
  });

  it("announces pending input on join, throttles continued typing, and stops once on blur or send", () => {
    vi.useFakeTimers();
    const rooms = manualTypingRooms();
    const { result } = renderHook(() => useChatTyping("working", "member", members));
    const session = rooms.get("typing-working")!;
    act(() => result.current.broadcastTyping());
    expect(session.track).not.toHaveBeenCalled();
    act(() => session.status("SUBSCRIBED"));
    expect(session.track.mock.calls).toEqual([[{ typing: true, pulse: 1 }]]);
    act(() => { vi.advanceTimersByTime(500); result.current.broadcastTyping(); });
    expect(session.track).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(1600); result.current.broadcastTyping(); });
    expect(session.track).toHaveBeenLastCalledWith({ typing: true, pulse: 2 });
    act(() => {
      window.dispatchEvent(new Event("blur"));
      result.current.stopTyping();
      vi.advanceTimersByTime(5000);
    });
    expect(session.track.mock.calls).toEqual([[{ typing: true, pulse: 1 }], [{ typing: true, pulse: 2 }], [{ typing: false }]]);
    act(() => { result.current.broadcastTyping(); result.current.stopTyping(); });
    expect(session.track.mock.calls.slice(-2)).toEqual([[{ typing: true, pulse: 3 }], [{ typing: false }]]);
  });

  it("does not publish an old draft on a late join or act on another channel through stale callbacks", () => {
    vi.useFakeTimers();
    const rooms = manualTypingRooms();
    const { result, rerender } = renderHook(({ channel }) => useChatTyping(channel, "member", members),
      { initialProps: { channel: "old" } });
    const old = rooms.get("typing-old")!;
    act(() => { result.current.broadcastTyping(); vi.advanceTimersByTime(3200); old.status("SUBSCRIBED"); });
    expect(old.track).not.toHaveBeenCalled();
    const staleStart = result.current.broadcastTyping;
    const staleStop = result.current.stopTyping;
    act(() => staleStart());
    rerender({ channel: "new" });
    expect(old.track).toHaveBeenLastCalledWith({ typing: false });
    const fresh = rooms.get("typing-new")!;
    act(() => { fresh.status("SUBSCRIBED"); staleStart(); result.current.broadcastTyping(); staleStop(); });
    expect(fresh.track.mock.calls).toEqual([[{ typing: true, pulse: 1 }]]);
    act(() => vi.advanceTimersByTime(3200));
    expect(fresh.track.mock.calls).toEqual([[{ typing: true, pulse: 1 }], [{ typing: false }]]);
  });

  it("stops on backgrounding and ignores keystrokes from a hidden document", () => {
    const rooms = manualTypingRooms();
    const { result } = renderHook(() => useChatTyping("background", "member", members));
    const session = rooms.get("typing-background")!;
    act(() => { session.status("SUBSCRIBED"); result.current.broadcastTyping(); });
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("pagehide"));
      result.current.broadcastTyping();
    });
    expect(session.track.mock.calls).toEqual([[{ typing: true, pulse: 1 }], [{ typing: false }]]);
  });

  it("expires a stuck peer once, accepts a fresh heartbeat and clears disconnected or signed-out indicators", () => {
    vi.useFakeTimers();
    const rooms = manualTypingRooms();
    const { result, rerender } = renderHook(({ user }) => useChatTyping("quiet", user, members),
      { initialProps: { user: "member" as string | undefined } });
    const session = rooms.get("typing-quiet")!;
    const sync = (pulse: number) => qa.presence("typing-quiet", {
      jordan: [{ typing: true, presence_ref: "tab-one", pulse }, { typing: false, presence_ref: "tab-two" }],
    });
    act(() => { session.status("SUBSCRIBED"); sync(1); });
    expect(result.current.typingUsers).toEqual(["Jordan"]);
    act(() => { vi.advanceTimersByTime(4500); sync(1); vi.advanceTimersByTime(1600); });
    expect(result.current.typingUsers).toEqual([]);
    act(() => sync(1));
    expect(result.current.typingUsers).toEqual([]);
    act(() => sync(2));
    expect(result.current.typingUsers).toEqual(["Jordan"]);
    act(() => session.status("CHANNEL_ERROR"));
    expect(result.current.typingUsers).toEqual([]);
    act(() => session.status("SUBSCRIBED"));
    expect(result.current.typingUsers).toEqual([]);
    act(() => sync(3));
    expect(result.current.typingUsers).toEqual(["Jordan"]);
    rerender({ user: undefined });
    expect(result.current.typingUsers).toEqual([]);
  });
});
