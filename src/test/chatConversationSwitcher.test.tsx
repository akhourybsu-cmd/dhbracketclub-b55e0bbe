import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConversationHeader } from "@/components/chat/ConversationHeader";
import type { Channel, ChannelMeta } from "@/components/chat/types";

function room(
  name: string,
  position: number,
  extras: Partial<Channel> = {},
): Channel {
  return {
    id: name,
    name,
    category_id: "club",
    position,
    icon: null,
    channel_type: "general",
    description: null,
    post_permission: "all",
    is_default: false,
    ...extras,
  };
}
const general = room("general", 0);
const sports = room("sports", 1, { notificationMode: "muted" });
const old = room("archived", 2, { archived_at: "2026-01-01" });
const untitled = room("music", 1, { category_id: null });
const channels = [sports, old, untitled, general];
const props = {
  room: general,
  clubName: "The Club",
  channels,
  categories: [{ id: "club", name: "Clubhouse", position: 0 }],
  channelMeta: new Map<string, ChannelMeta>([
    ["sports", { unread: true, unreadCount: 4, mentionCount: 2 }],
  ]),
  searchOpen: false,
  pinsOpen: false,
  membersOpen: false,
  menuOpen: false,
  onSelectChannel: vi.fn(),
  onSearch: vi.fn(),
  onPins: vi.fn(),
  onMembers: vi.fn(),
  onMedia: vi.fn(),
  onSettings: vi.fn(),
  onMenu: vi.fn(),
};
const trigger = () =>
  screen.getByRole("button", {
    name: "Switch channel, current channel general",
  });
async function openMenu() {
  trigger().focus();
  fireEvent.keyDown(trigger(), { key: "ArrowDown" });
  return screen.findByRole("menu", { name: "Switch channel" });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("conversation channel switcher", () => {
  it("opens in the header with categorized accessible rooms, selected state and unread information", async () => {
    render(<ConversationHeader {...props} />);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("heading", { name: "general" })).toBeVisible();
    const menu = await openMenu();
    const category = within(menu).getByRole("group", { name: "Clubhouse" });
    expect(
      within(category)
        .getAllByRole("menuitemradio")
        .map((node) => node.getAttribute("aria-label")),
    ).toEqual(["general", "sports, muted, 4 unread, 2 mentions"]);
    expect(
      within(category).getByRole("menuitemradio", { name: "general" }),
    ).toBeChecked();
    expect(
      within(menu).queryByRole("menuitemradio", { name: "archived" }),
    ).toBeNull();
    expect(
      within(menu).getByRole("group", { name: "Channels" }),
    ).toHaveTextContent("music");
    expect(
      within(menu).queryByRole("menuitem", { name: "Manage channels" }),
    ).toBeNull();
  });

  it("switches directly by keyboard typeahead and restores focus when the list closes", async () => {
    render(<ConversationHeader {...props} />);
    const menu = await openMenu();
    const first = within(menu).getByRole("menuitemradio", { name: "general" });
    const target = within(menu).getByRole("menuitemradio", { name: /^sports/ });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "s" });
    await waitFor(() => expect(target).toHaveFocus());
    fireEvent.keyDown(target, { key: "Enter" });
    expect(props.onSelectChannel).toHaveBeenCalledExactlyOnceWith(sports);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(trigger()).toHaveFocus());
    const secondMenu = await openMenu();
    fireEvent.keyDown(secondMenu, { key: "Escape" });
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(props.onSelectChannel).toHaveBeenCalledTimes(1);
  });

  it("selects with a pointer and exposes channel management only when authorized", async () => {
    const onManageChannels = vi.fn();
    render(
      <ConversationHeader {...props} onManageChannels={onManageChannels} />,
    );
    let menu = await openMenu();
    fireEvent.click(within(menu).getByRole("menuitemradio", { name: "music" }));
    expect(props.onSelectChannel).toHaveBeenCalledExactlyOnceWith(untitled);
    menu = await openMenu();
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Manage channels" }),
    );
    expect(onManageChannels).toHaveBeenCalledTimes(1);
    expect(props.onSelectChannel).toHaveBeenCalledTimes(1);
  });
});
