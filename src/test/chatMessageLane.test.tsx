import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MessageList } from "@/components/chat/MessageList";
import type { Message } from "@/components/chat/types";

vi.mock("@/integrations/supabase/client", async () => await import("../../scripts/fixtures/chat-backend"));

function message(id: string, minute: number, options: Partial<Message> = {}): Message {
  return {
    id,
    content: id,
    channel_id: "general",
    created_at: new Date(Date.UTC(2026, 9, 10, 9, minute)).toISOString(),
    edited_at: null,
    parent_message_id: null,
    is_pinned: false,
    user_id: "jo",
    profiles: { display_name: "Jordan", avatar_url: null },
    ...options,
  };
}

function lane(messages: Message[], lastReadAt: string | null = null, canReply = true) {
  const onReply = vi.fn();
  const onToggleReaction = vi.fn();
  render(
    <MessageList
      messages={messages} selectedChannel={null} userId="me" lastReadAt={lastReadAt}
      onToggleReaction={onToggleReaction} onReply={canReply ? onReply : undefined} onTogglePin={vi.fn()}
      onStartEditing={vi.fn()} onDeleteMessage={vi.fn()} onSaveEdit={vi.fn()}
      editingMessageId={null} editContent="" onEditContentChange={vi.fn()} onCancelEdit={vi.fn()}
    />,
  );
  return { onReply, onToggleReaction };
}

const originalScrollTo = HTMLElement.prototype.scrollTo;
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  HTMLElement.prototype.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  HTMLElement.prototype.scrollTo = originalScrollTo;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("chat message lane", () => {
  it("repeats the sender after the unread marker while keeping consecutive unread posts together", () => {
    const read = message("read", 0);
    lane([read, message("new", 1), message("follow-up", 2)], read.created_at);
    const posts = screen.getAllByRole("article");
    expect(screen.getByText("2 New Messages")).toBeInTheDocument();
    expect(within(posts[0]).getByText("Jordan")).toBeVisible();
    expect(within(posts[1]).getByText("Jordan")).toBeVisible();
    expect(within(posts[2]).queryByText("Jordan")).toBeNull();
    expect(posts.map(post => post.dataset.endGroup)).toEqual(["true", "false", "true"]);
  });

  it("replies directly and makes reaction membership accessible", () => {
    const post = message("First pick", 1, { reactions: [{ emoji: "🔥", count: 2, user_reacted: true }] });
    const { onReply, onToggleReaction } = lane([post]);
    fireEvent.click(screen.getByRole("button", { name: "Quick reply" }));
    expect(onReply).toHaveBeenCalledWith(post);
    const reaction = screen.getByRole("button", { name: "🔥, 2 reactions" });
    expect(reaction).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(reaction);
    expect(onToggleReaction).toHaveBeenCalledWith(post.id, "🔥");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps moderation and reactions available in a read-only channel, with no reply action", () => {
    lane([message("announcement", 1)], null, false);
    expect(screen.queryByRole("button", { name: "Quick reply" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More message actions" }));
    const actions = screen.getByRole("dialog", { name: "Message actions" });
    expect(within(actions).queryByRole("button", { name: "Reply" })).toBeNull();
    expect(within(actions).getByRole("button", { name: "Pin" })).toBeEnabled();
    expect(within(actions).getByRole("button", { name: "React with 🔥" })).toBeEnabled();
  });

  it("preserves keyboard navigation and never offers server actions for an unconfirmed send", () => {
    lane([message("arrived", 0), message("pending", 1, { _optimistic: true, user_id: "me" })]);
    const [arrived, pending] = screen.getAllByRole("article");
    expect(pending).toHaveAttribute("tabindex", "0");
    expect(within(pending).getByLabelText("Sending")).toBeInTheDocument();
    expect(within(pending).queryByRole("button", { name: "More message actions" })).toBeNull();
    pending.focus();
    fireEvent.keyDown(pending, { key: "Enter" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(pending, { key: "ArrowUp" });
    expect(arrived).toHaveFocus();
    fireEvent.keyDown(arrived, { key: "ArrowDown" });
    expect(pending).toHaveFocus();
  });
});
