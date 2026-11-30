import { useRef, useState } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock(
  "@/integrations/supabase/client",
  async () => await import("../../scripts/fixtures/chat-backend"),
);
vi.mock("@/hooks/useSoundEffect", () => ({
  useSoundEffect: () => ({ play: () => {} }),
}));
vi.mock("@/lib/chatNotifications", () => ({ notifyReaction: vi.fn() }));
import { notifyReaction } from "@/lib/chatNotifications";
import { qa } from "../../scripts/fixtures/chat-backend";
import { useChatRealtime } from "@/hooks/useChatRealtime";
import { useChatActions } from "@/hooks/useChatActions";
import type { Message } from "@/components/chat/types";
const row: Message = {
  id: "target",
  channel_id: "general",
  user_id: "jordan",
  content: "Message",
  created_at: "2026-10-29T12:00:00Z",
  parent_message_id: null,
  is_pinned: false,
  edited_at: null,
  reactions: [],
};
const silent = () => {};
const useActions = (selection?: { current: string }, live = false) => {
  const [messages, setMessages] = useState([row]);
  const echo = useRef(new Set<string>());
  useChatRealtime({ channelId: live ? "general" : undefined, userId: "member", members: [],
    play: silent, setMessages, reactionEchoRef: echo });
  return {
    messages,
    setMessages,
    echo,
    ...useChatActions("member", {
      messages,
      setMessages,
      reactionEchoRef: echo,
      activeChannelRef: selection,
      clubId: "club-two",
    }),
  };
};
beforeEach(() => {
  vi.clearAllMocks();
  qa.failTables = [];
  qa.delayReactions = 0;
  qa.tables.message_reactions = [];
  qa.writes = [];
  qa.queries = [];
});
afterEach(cleanup);
describe("chat reactions", () => {
  it("keeps reaction chips in place and hides private attachment references while editing", async () => {
    const { result } = renderHook(useActions);
    const attachment =
      "lovable-private://chat-attachments-private/member/document.pdf#name=plan.pdf";
    act(() =>
      result.current.setMessages([
        {
          ...row,
          content: `Caption\n${attachment}`,
          reactions: [
            { emoji: "👍", count: 2, user_reacted: false },
            { emoji: "🔥", count: 1, user_reacted: false },
            { emoji: "😂", count: 3, user_reacted: false },
          ],
        },
      ]),
    );
    await act(() => result.current.toggleReaction("target", "🔥"));
    expect(
      result.current.messages[0].reactions.map((reaction) => reaction.emoji),
    ).toEqual(["👍", "🔥", "😂"]);
    act(() => result.current.startEditing(result.current.messages[0]));
    expect(result.current.editContent).toBe("Caption");
    await act(() => result.current.handleSaveEdit("target", "New caption"));
    expect(result.current.messages[0].content).toBe(
      `New caption\n${attachment}`,
    );
  });
  it("adds then removes the caller’s reaction without relying on synchronous React updaters", async () => {
    const { result } = renderHook(useActions);
    await act(() => result.current.toggleReaction("target", "🔥"));
    expect(result.current.messages[0].reactions).toEqual([
      { emoji: "🔥", count: 1, user_reacted: true },
    ]);
    await act(() => result.current.toggleReaction("target", "🔥"));
    expect(result.current.messages[0].reactions).toEqual([]);
    expect(qa.tables.message_reactions).toHaveLength(0);
  });
  it("honors a rapid undo immediately, serializes writes and does not notify an undone like", async () => {
    qa.delayReactions = 15;
    const { result } = renderHook(() => useActions());
    let first: Promise<void>;
    act(() => { first = result.current.toggleReaction("target", "❤️"); });
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "❤️", count: 1, user_reacted: true }]);
    act(() => { void result.current.toggleReaction("target", "❤️"); });
    expect(result.current.messages[0].reactions).toEqual([]);
    await act(async () => first);
    expect(qa.writes.filter(w => w.table === "message_reactions").map(w => w.verb)).toEqual(["upsert", "delete"]);
    expect(result.current.messages[0].reactions).toEqual([]);
    expect(qa.tables.message_reactions).toEqual([]);
    expect(notifyReaction).not.toHaveBeenCalled();
  });

  it("coalesces three taps into one like and preserves the returned row for primary-key-only removal", async () => {
    qa.delayReactions = 10;
    const { result } = renderHook(() => useActions());
    await act(async () => {
      const pending = result.current.toggleReaction("target", "❤️");
      void result.current.toggleReaction("target", "❤️");
      void result.current.toggleReaction("target", "❤️");
      await pending;
    });
    const saved = qa.tables.message_reactions[0];
    expect(saved.id).toBeTruthy();
    expect(saved.club_id).toBe("club-two");
    expect(qa.writes.filter(w => w.table === "message_reactions")).toHaveLength(1);
    expect(result.current.messages[0].reactionRows).toEqual([{ id: saved.id, emoji: "❤️", user_id: "member" }]);
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "❤️", count: 1, user_reacted: true }]);
  });

  it("preserves local intent over a mid-save reconnect while showing the other member’s like", async () => {
    qa.delayReactions = 25;
    const { result } = renderHook(() => useActions());
    let pending: Promise<void>;
    act(() => { pending = result.current.toggleReaction("target", "❤️"); });
    const server = { ...row, reactionRows: [{ id: "peers-like", user_id: "jordan", emoji: "❤️" }],
      reactions: [{ emoji: "❤️", count: 1, user_reacted: false }] };
    act(() => result.current.setMessages([server]));
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "❤️", count: 2, user_reacted: true }]);
    await act(async () => pending);
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "❤️", count: 2, user_reacted: true }]);
  });

  it("ignores a late local add after an undo yet accepts a different device’s fresh row", async () => {
    const { result } = renderHook(() => useActions(undefined, true));
    await act(() => result.current.toggleReaction("target", "❤️"));
    const local = { ...qa.tables.message_reactions[0] };
    await act(() => result.current.toggleReaction("target", "❤️"));
    act(() => qa.emit("message_reactions", "INSERT", local));
    expect(result.current.messages[0].reactions).toEqual([]);
    act(() => {
      qa.emit("message_reactions", "INSERT", { ...local, id: "other-phone" });
      qa.emit("message_reactions", "DELETE", { id: local.id });
    });
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "❤️", count: 1, user_reacted: true }]);
  });

  it("ignores stale commands from another room and unsent messages", async () => {
    const room = { current: "sports" };
    const { result } = renderHook(() => useActions(room));
    await act(() => result.current.toggleReaction("target", "❤️"));
    room.current = "general";
    act(() => result.current.setMessages([{ ...row, _optimistic: true }]));
    await act(() => result.current.toggleReaction("target", "❤️"));
    act(() => result.current.setMessages([{ ...row, club_id: "wrong-club" }]));
    await act(() => result.current.toggleReaction("target", "❤️"));
    expect(qa.writes).toEqual([]);
  });

  it("rolls back a returned API error and clears its optimistic echo", async () => {
    qa.failTables = ["message_reactions"];
    const { result } = renderHook(useActions);
    await act(() => result.current.toggleReaction("target", "🔥"));
    expect(result.current.messages[0].reactions).toEqual([]);
    expect(result.current.echo.current.size).toBe(0);
  });
  it("accepts a retry after a failed save without counting the caller twice", async () => {
    qa.failTables = ["message_reactions"];
    const { result } = renderHook(() => useActions());
    await act(() => result.current.toggleReaction("target", "👍"));
    qa.failTables = [];
    await act(() => result.current.toggleReaction("target", "👍"));
    expect(qa.tables.message_reactions).toHaveLength(1);
    expect(result.current.messages[0].reactions).toEqual([{ emoji: "👍", count: 1, user_reacted: true }]);
  });

  it("prevents duplicate in-flight writes and preserves another member’s reaction on rollback", async () => {
    qa.delayReactions = 30;
    qa.failTables = ["message_reactions"];
    const { result } = renderHook(useActions);
    let pending: Promise<void>;
    act(() => {
      pending = result.current.toggleReaction("target", "🔥");
      void result.current.toggleReaction("target", "🔥");
    });
    act(() =>
      result.current.setMessages((previous) =>
        previous.map((message) => ({
          ...message,
          reactions: [{ emoji: "🔥", count: 2, user_reacted: true }],
        })),
      ),
    );
    await act(async () => {
      await pending;
    });
    expect(result.current.messages[0].reactions).toEqual([
      { emoji: "🔥", count: 1, user_reacted: false },
    ]);
    expect(
      qa.queries.filter(query => query.table === "message_reactions" && query.verb !== "select"),
    ).toHaveLength(1);
  });
});
