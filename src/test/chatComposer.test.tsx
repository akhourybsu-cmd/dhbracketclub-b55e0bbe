import React, { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ upload: vi.fn(), mobile: false, gifs: false, trending: vi.fn(), search: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ upload: mocks.upload }) } },
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => mocks.mobile }));
vi.mock("@/lib/gifProvider", () => ({
  isGifProviderConfigured: () => mocks.gifs,
  fetchTrendingGifs: mocks.trending,
  searchGifs: mocks.search,
}));
import { MessageComposer } from "@/components/chat/MessageComposer";
function Composer({ send }: { send: ReturnType<typeof vi.fn> }) {
  const [value, setValue] = useState("Keep this draft");
  return (
    <MessageComposer
      value={value}
      onChange={setValue}
      onSend={send}
      members={[{ id: "jordan", display_name: "Jordan", avatar_url: null }]}
      userId="member"
    />
  );
}
beforeEach(() => {
  mocks.mobile = false;
  mocks.gifs = false;
  mocks.trending.mockReset();
  mocks.search.mockReset();
  mocks.upload
    .mockReset()
    .mockResolvedValue({ data: { path: "file" }, error: null });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) =>
    setTimeout(() => fn(0), 0),
  );
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }),
  });
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("chat composer safety", () => {
  it("keeps an attachment after a rejected send and reuses its upload on retry", async () => {
    const send = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const { container } = render(<Composer send={send} />);
    fireEvent.change(container.querySelectorAll("input[type=file]")[2], {
      target: {
        files: [
          new File(["%PDF-1.4"], "plan.pdf", { type: "application/pdf" }),
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Remove file" })).toBeEnabled(),
    );
    expect(screen.getByText("plan.pdf")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue(
      "Keep this draft",
    );
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Remove file" }),
      ).not.toBeInTheDocument(),
    );
    expect(mocks.upload).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledTimes(2);
  });
  it("never publishes partial attachments when an upload fails", async () => {
    mocks.upload.mockResolvedValue({
      data: null,
      error: { message: "network failure" },
    });
    const send = vi.fn(),
      { container } = render(<Composer send={send} />);
    fireEvent.change(container.querySelectorAll("input[type=file]")[2], {
      target: {
        files: [new File(["%PDF"], "plan.pdf", { type: "application/pdf" })],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Remove file" })).toBeEnabled(),
    );
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByText("plan.pdf")).toBeInTheDocument();
  });
  it("locks an in-flight send against repeated activation", async () => {
    let settle: (value: boolean) => void;
    const send = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          settle = resolve;
        }),
    );
    render(<Composer send={send} />);
    const button = screen.getByRole("button", { name: "Send message" });
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(send).toHaveBeenCalledOnce();
    await act(async () => {
      settle(true);
    });
  });
  it("leaves IME confirmation and phone Return to the input", () => {
    mocks.mobile = true;
    const send = vi.fn();
    render(<Composer send={send} />);
    const input = screen.getByRole("textbox", { name: "Message" });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("chat composer interactions", () => {
  it("opens the shared tool tray at the first action and returns keyboard focus to its trigger", async () => {
    render(<Composer send={vi.fn()} />);
    const tools = screen.getByRole("button", { name: "Add attachment" });
    fireEvent.click(tools);
    const tray = screen.getByRole("dialog", { name: "Add to message" });
    const photos = within(tray).getByRole("button", { name: "Photos" });
    await waitFor(() => expect(photos).toHaveFocus());
    expect(within(tray).getByRole("button", { name: "Formatting" })).toBeVisible();
    fireEvent.keyDown(photos, { key: "Tab", shiftKey: true });
    expect(tray).not.toBeInTheDocument();
    expect(tools).toHaveFocus();
  });

  it("inserts an emoji at the caret and keeps the remainder of the draft", async () => {
    render(<Composer send={vi.fn()} />);
    const input = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    input.setSelectionRange(4, 4);
    fireEvent.click(screen.getByRole("button", { name: "Emoji" }));
    const emoji = screen.getByRole("dialog", { name: "Emoji" });
    const search = within(emoji).getByRole("searchbox", { name: "Search emoji" });
    fireEvent.change(search, { target: { value: "rocket" } });
    fireEvent.click(within(emoji).getByRole("button", { name: "🚀" }));
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveValue("Keep🚀 this draft");
    expect(input.selectionStart).toBe(6);
    expect(emoji).not.toBeInTheDocument();
  });

  it("keeps a GIF selection available for retry after loading or sending fails", async () => {
    mocks.gifs = true;
    mocks.trending.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([{
      id: "a", title: "Dancing", previewUrl: "https://example.test/a.gif",
      fullUrl: "https://example.test/a-full.gif", width: 160, height: 120,
    }]);
    const send = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    render(<Composer send={send} />);
    fireEvent.click(screen.getByRole("button", { name: "Add attachment" }));
    fireEvent.click(screen.getByRole("button", { name: "GIF" }));
    const picker = await screen.findByRole("dialog", { name: "GIFs" });
    fireEvent.click(await within(picker).findByRole("button", { name: "Try again" }));
    const gif = await within(picker).findByRole("button", { name: "Send Dancing" });
    fireEvent.click(gif);
    expect(await within(picker).findByRole("alert")).toHaveTextContent("Couldn’t send");
    fireEvent.click(gif);
    await waitFor(() => expect(picker).not.toBeInTheDocument());
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith(["https://example.test/a-full.gif"]);
  });

  it("selects the first remaining command after narrowing a keyboard search", () => {
    render(<Composer send={vi.fn()} />);
    const input = screen.getByRole("textbox", { name: "Message" });
    fireEvent.change(input, { target: { value: "/" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.change(input, { target: { value: "/shr" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).toHaveValue("/shrug ");
  });

  it("accepts a mention through a normal accessible click", async () => {
    render(<Composer send={vi.fn()} />);
    const input = screen.getByRole("textbox", { name: "Message" });
    fireEvent.change(input, { target: { value: "@J" } });
    const mention = await screen.findByText("Jordan");
    fireEvent.click(mention);
    expect(input).toHaveValue("@Jordan ");
  });

  it("preserves focus and the next draft when an earlier send finishes", async () => {
    let finish: (value: boolean) => void;
    const send = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    render(<><Composer send={send} /><button>Open channels</button></>);
    const input = screen.getByRole("textbox", { name: "Message" });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    fireEvent.change(input, { target: { value: "A new draft" } });
    const next = screen.getByRole("button", { name: "Open channels" });
    next.focus();
    await act(async () => finish(true));
    expect(input).toHaveValue("A new draft");
    expect(next).toHaveFocus();
  });
});
