import { useLayoutEffect, type ComponentProps } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MessageList, type TimelinePosition } from "@/components/chat/MessageList";
import type { Message } from "@/components/chat/types";

vi.mock("@/integrations/supabase/client", async () => await import("../../scripts/fixtures/chat-backend"));

const rows = (start: number, length: number): Message[] => Array.from({ length }, (_, i) => ({
  id: `post-${i + start}`, content: `Message ${i + start}`, user_id: "member", channel_id: "general",
  parent_message_id: null, created_at: new Date(Date.UTC(2026, 10, 1, 10, i + start)).toISOString(),
  edited_at: null, is_pinned: false,
}));
const noop = () => {};
const props: ComponentProps<typeof MessageList> = {
  messages: rows(0, 12), selectedChannel: null, userId: "me", onToggleReaction: noop, onTogglePin: noop,
  onStartEditing: noop, onDeleteMessage: noop, onSaveEdit: noop, editingMessageId: null, editContent: "",
  onEditContentChange: noop, onCancelEdit: noop,
};

// Each message occupies 64 CSS pixels. Hiding the pane models display:none
// in the responsive Members view, where browsers report a zero-sized viewport.
let height: number;
let rowTopFraction: number;
let onResize: () => void;
const lane = () => screen.getByRole("log");
const visibleRows = (el: Element) => [...el.querySelectorAll<HTMLElement>("[data-message-id]")];
beforeEach(() => {
  height = 256;
  rowTopFraction = 0;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { onResize = callback; }
    observe() {} unobserve() {} disconnect() {}
  });
  const positions = new WeakMap<Element, number>();
  vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(function (this: Element) {
    return this.classList.contains("chat-message-scroll") ? height : 0;
  });
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(function (this: Element) {
    return this.classList.contains("chat-message-scroll") ? visibleRows(this).length * 64 : 0;
  });
  vi.spyOn(Element.prototype, "scrollTop", "get").mockImplementation(function (this: Element) {
    return positions.get(this) ?? 0;
  });
  vi.spyOn(Element.prototype, "scrollTop", "set").mockImplementation(function (this: Element, top) {
    positions.set(this, Math.max(0, Math.min(Math.floor(top), this.scrollHeight - this.clientHeight)));
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const scroll = this.closest(".chat-message-scroll");
    const top = scroll && this.dataset.messageId ? visibleRows(scroll).indexOf(this) * 64 + rowTopFraction - scroll.scrollTop : 0;
    return { top, bottom: top + 64 } as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("chat scroll position", () => {
  it("keeps the timeline idle when typing indicators change and updates it on new posts", () => {
    const onlineIds = new Set(["member"]);
    const presenceCheck = vi.spyOn(onlineIds, "has");
    function Conversation({ typing, messages = props.messages }: { typing: boolean; messages?: Message[] }) {
      return <>
        <MessageList {...props} messages={messages} onlineUserIds={onlineIds} />
        {typing && <span>Jordan is typing</span>}
      </>;
    }
    const view = render(<Conversation typing={false} />);
    expect(presenceCheck).toHaveBeenCalledWith("member");
    presenceCheck.mockClear();
    view.rerender(<Conversation typing />);
    view.rerender(<Conversation typing={false} />);
    expect(presenceCheck).not.toHaveBeenCalled();
    view.rerender(<Conversation typing={false} messages={rows(0, 13)} />);
    expect(lane()).toHaveTextContent("Message 12");
    expect(lane().scrollTop).toBe(576);
  });

  it("updates the unread count as the read position moves and skips your own posts", () => {
    const messages = rows(0, 4);
    messages[2].user_id = "me";
    const openAt = (index: number) => (
      <MessageList {...props} messages={messages} lastReadAt={messages[index].created_at} />
    );
    const view = render(openAt(0));
    expect(lane()).toHaveTextContent("2 New Messages");
    view.rerender(openAt(1));
    expect(lane()).toHaveTextContent("1 New Message");
    view.rerender(openAt(3));
    expect(lane()).not.toHaveTextContent("New Message");
  });

  it("places a populated room at its newest message before paint while read metadata is pending", () => {
    const beforePaint = vi.fn();
    function Conversation() {
      useLayoutEffect(() => { beforePaint(lane().scrollTop); }, []);
      return <MessageList {...props} lastReadAt={undefined} />;
    }
    render(<Conversation />);
    expect(beforePaint).toHaveBeenCalledWith(512);
    expect(screen.queryByRole("button", { name: "Jump to latest message" })).toBeNull();
  });

  it("adds older history above the same visible text while a genuine new message arrives", () => {
    const save = vi.fn<(position: TimelinePosition) => void>();
    const view = render(<MessageList {...props} onPositionChange={save} />);
    lane().scrollTop = 144;
    fireEvent.scroll(lane());
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ anchorId: "post-2", anchorOffset: -16 }));
    view.rerender(<MessageList {...props} messages={rows(-2, 15)} onPositionChange={save} />);
    expect(lane().scrollTop).toBe(272);
    expect(screen.getByRole("button", { name: "Jump to 1 new message" })).toBeInTheDocument();
  });

  it("ignores hidden scroll and resize events, then restores the reader when the pane returns", () => {
    const save = vi.fn<(position: TimelinePosition) => void>();
    const view = render(<MessageList {...props} onPositionChange={save} />);
    lane().scrollTop = 120;
    fireEvent.scroll(lane());
    save.mockClear();
    height = 0;
    act(() => onResize());
    lane().scrollTop = 0;
    fireEvent.scroll(lane());
    view.rerender(<MessageList {...props} messages={rows(0, 13)} onPositionChange={save} />);
    expect(save).not.toHaveBeenCalled();
    height = 256;
    act(() => onResize());
    expect(lane().scrollTop).toBe(120);
    expect(screen.getByRole("button", { name: "Jump to 1 new message" })).toBeInTheDocument();
  });

  it("keeps the same reading pixel across repeated WebKit panel remounts with fractional row bounds", () => {
    let saved: TimelinePosition | undefined;
    const save = (next: TimelinePosition) => { saved = next; };
    const open = () => render(<MessageList {...props} savedPosition={saved} onPositionChange={save} />);
    rowTopFraction = 0.375;
    const initial = open();
    lane().scrollTop = 220;
    fireEvent.scroll(lane());
    expect(saved).toMatchObject({ top: 220, anchorId: "post-3", anchorOffset: -27.625 });
    initial.unmount();

    // WebKit can report slightly different fractional rectangles on each
    // panel mount while quantizing assigned scroll offsets to a whole pixel.
    for (const fraction of [-0.375, 0.375, -0.25, 0.125, -0.375]) {
      rowTopFraction = fraction;
      const conversation = open();
      act(() => onResize());
      fireEvent.scroll(lane());
      expect(lane().scrollTop).toBe(220);
      expect(saved).toMatchObject({ top: 220, anchorId: "post-3" });
      conversation.unmount();
    }
  });

  it("honors a saved anchor and ignores consumed jump/latest signals on resume", () => {
    const saved = { top: 42, atLatest: false, anchorId: "post-6", anchorOffset: -8, jump: { id: "post-1", n: 2 } };
    render(<MessageList {...props} savedPosition={saved} jumpSignal={saved.jump} scrollToBottomTrigger={3} />);
    expect(lane().scrollTop).toBe(392);
    expect(lane().querySelector("[data-chat-jump]")).toBeNull();
  });
});
