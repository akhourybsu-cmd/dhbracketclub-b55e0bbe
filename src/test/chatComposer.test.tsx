import React, { useState } from "react";
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ upload: vi.fn(), info: vi.fn(), mobile: false, gifs: false, trending: vi.fn(), search: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ upload: mocks.upload, info: mocks.info }) } },
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => mocks.mobile }));
vi.mock("@/lib/gifProvider", () => ({
  isGifProviderConfigured: () => mocks.gifs,
  fetchTrendingGifs: mocks.trending,
  searchGifs: mocks.search,
}));
import { MessageComposer, type AttachmentDraft } from "@/components/chat/MessageComposer";
function Composer({ send, initial = "Keep this draft", onTyping, onStopTyping }: {
  send: ReturnType<typeof vi.fn>;
  initial?: string;
  onTyping?: () => void;
  onStopTyping?: () => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <MessageComposer
      value={value}
      onChange={setValue}
      onSend={send}
      onTyping={onTyping}
      onStopTyping={onStopTyping}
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
  mocks.info.mockReset();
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
  it("keeps each parallel upload with its original room and retries only the failed file", async () => {
    function Rooms({ room, send }: { room: string; send: ReturnType<typeof vi.fn> }) {
      const [drafts, setDrafts] = useState<Record<string, AttachmentDraft>>({});
      const empty: AttachmentDraft = { images: [], files: [] };
      return <MessageComposer key={room} value="" onChange={() => {}} userId="member"
        onSend={urls => send(room, urls)} attachmentDraft={drafts[room] || empty}
        onAttachmentDraftChange={update => setDrafts(previous => ({
          ...previous, [room]: update(previous[room] || empty),
        }))} />;
    }
    const send = vi.fn().mockResolvedValue(true);
    let rejectUpload!: (reason: Error) => void;
    mocks.upload.mockResolvedValueOnce({ error: null })
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectUpload = reject; }));
    const { rerender } = render(<Rooms room="general" send={send} />);
    const photo = new File(["photo"], "scoreboard.png");
    const pdf = new File(["%PDF"], "plan.pdf", { type: "application/octet-stream" });
    fireEvent.drop(screen.getByRole("textbox"), { dataTransfer: { files: [photo, pdf], types: ["Files"] } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(screen.getByRole("status", { name: "Attachment status" })).toHaveTextContent("1/2 ready"));
    expect(mocks.upload.mock.calls.map(call => call[1].type)).toEqual(["image/png", "application/pdf"]);
    rerender(<Rooms room="sports" send={send} />);
    expect(screen.queryByText("plan.pdf")).toBeNull();
    rerender(<Rooms room="general" send={send} />);
    const busy = screen.getByRole("button", { name: "Sending message" });
    expect(busy).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    expect(mocks.upload).toHaveBeenCalledTimes(2);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    await act(async () => { rejectUpload(new Error("Interrupted")); });
    expect(screen.getByRole("status", { name: "Attachment status" })).toHaveTextContent("Send again to retry");
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(send.mock.calls[0][0]).toBe("general");
    expect(send.mock.calls[0][1]).toHaveLength(2);
    expect(mocks.upload).toHaveBeenCalledTimes(3);
    expect(mocks.upload.mock.calls[2][0]).toBe(mocks.upload.mock.calls[1][0]);
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
  });

  it("recovers an upload acknowledged only by a duplicate on retry", async () => {
    const send = vi.fn().mockResolvedValue(true);
    const file = new File(["%PDF"], "plan.pdf", { type: "application/pdf" });
    mocks.upload.mockRejectedValueOnce(new Error("No response"))
      .mockResolvedValueOnce({ error: { status: 409 } })
      .mockResolvedValueOnce({ error: { statusCode: "400", message: "Already exists" } });
    mocks.info.mockResolvedValueOnce({ data: { size: file.size + 1 } })
      .mockResolvedValueOnce({ data: { size: file.size } });
    const { container } = render(<Composer send={send} />);
    fireEvent.change(container.querySelectorAll("input[type=file]")[2], { target: { files: [file] } });
    for (let attempt = 0; attempt < 3; attempt++) {
      fireEvent.click(screen.getByRole("button", { name: "Send message" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled());
      expect(send).toHaveBeenCalledTimes(attempt === 2 ? 1 : 0);
    }
    const paths = mocks.upload.mock.calls.map(call => call[0]);
    expect(new Set(paths).size).toBe(1);
    expect(mocks.info).toHaveBeenCalledWith(paths[0]);
  });

  it("applies the four-file budget to valid items across a mixed drop and releases previews exactly once", async () => {
    const send = vi.fn();
    const { unmount } = render(<React.StrictMode><Composer send={send} /></React.StrictMode>);
    const image = new File(["picture"], "photo.heic");
    const bad = new File(["invalid type"], "fake.png", { type: "text/html" });
    const docs = ["one", "two", "three", "four"].map(n => new File(["doc"], n + ".pdf"));
    fireEvent.drop(screen.getByRole("textbox"), { dataTransfer: { files: [bad, image, ...docs], types: ["Files"] } });
    expect(screen.queryByText("four.pdf")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Remove file" })).toHaveLength(3);
    expect(screen.queryByAltText("fake.png")).toBeNull();
    expect(URL.createObjectURL).toHaveBeenCalledOnce();
    fireEvent.error(screen.getByRole("img", { name: "photo.heic" }));
    expect(screen.getByRole("img", { name: "photo.heic, preview unavailable" })).toHaveTextContent("HEIC");
    fireEvent.click(screen.getByRole("button", { name: "Remove image photo.heic" }));
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
  });
  it("returns a stalled upload to a retryable draft without sending a partial message", async () => {
    const send = vi.fn();
    mocks.upload.mockImplementationOnce(() => new Promise(() => {}));
    const { container } = render(<Composer send={send} />);
    fireEvent.change(container.querySelectorAll("input[type=file]")[2], {
      target: { files: [new File(["hey"], "notes.txt", { type: "text/plain" })] },
    });
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole("button", { name: "Send message" }));
      await act(async () => { await vi.advanceTimersByTimeAsync(120_001); });
      expect(screen.getByRole("status", { name: "Attachment status" })).toHaveTextContent("Send again to retry");
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
      expect(send).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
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

  it("returns from mobile tools to the same selected text for formatting", async () => {
    mocks.mobile = true;
    render(<Composer send={vi.fn()} />);
    const input = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    act(() => { input.focus(); input.setSelectionRange(5, 9); });
    fireEvent.click(screen.getByRole("button", { name: "Add attachment" }));
    const tray = screen.getByRole("dialog", { name: "Add to message" });
    fireEvent.click(within(tray).getByRole("button", { name: "Formatting" }));
    expect(input).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(input).toHaveValue("Keep **this** draft");
    expect(input.selectionStart).toBe(7);
    expect(input.selectionEnd).toBe(11);
    await waitFor(() => expect(input).toHaveFocus());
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
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "/" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.change(input, { target: { value: "/shr" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).toHaveValue("/shrug ");
  });

  it("keeps a typed mention ready for a late member list and immediate reuse", () => {
    const props = { value: "@Jo", onChange: vi.fn(), onSend: vi.fn(), userId: "member" };
    const view = render(<MessageComposer {...props} members={[]} />);
    const input = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    input.setSelectionRange(3, 3);
    act(() => input.focus());
    expect(screen.queryByRole("listbox", { hidden: true })).toBeNull();
    view.rerender(<MessageComposer {...props} members={[{ id: "jo", display_name: "Jordan", avatar_url: null }]} />);
    expect(input).toHaveAttribute("aria-controls", screen.getByRole("listbox", { hidden: true }).id);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).not.toHaveAttribute("aria-controls");
    act(() => input.blur());
    act(() => input.focus());
    expect(screen.getByRole("option", { hidden: true })).toHaveTextContent("Jordan");
  });

  it("accepts a mention through a normal accessible click", async () => {
    render(<Composer send={vi.fn()} />);
    const input = screen.getByRole("textbox", { name: "Message" });
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "@J" } });
    const mention = await screen.findByText("Jordan");
    fireEvent.click(mention);
    expect(input).toHaveValue("@Jordan ");
  });

  it("opens saved suggestions only while editing and stops typing on clear and blur", () => {
    const typing = vi.fn(), stop = vi.fn();
    render(<Composer initial="/shr" send={vi.fn()} onTyping={typing} onStopTyping={stop} />);
    const input = screen.getByRole("textbox", { name: "Message" });
    expect(screen.queryByRole("listbox", { hidden: true })).toBeNull();
    act(() => input.focus());
    expect(screen.getByRole("listbox", { hidden: true })).toBeInTheDocument();
    act(() => input.blur());
    expect(screen.queryByRole("listbox", { hidden: true })).toBeNull();
    expect(stop).toHaveBeenCalledOnce();
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "typing" } });
    fireEvent.change(input, { target: { value: " " } });
    expect(typing).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["Ask @Jordan, please", "Ask @Jordan, please", 11],
    ["Ask @Jordan later", "Ask @Jordan later", 12],
  ])("completes a mention in the middle of %s without duplicating its suffix", (draft, result, caret) => {
    render(<Composer send={vi.fn()} />);
    const input = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    act(() => input.focus());
    fireEvent.change(input, { target: { value: draft } });
    input.setSelectionRange(8, 8);
    fireEvent.select(input);
    fireEvent.keyDown(input, { key: "Tab" });
    expect(input).toHaveValue(result);
    expect(input.selectionStart).toBe(caret);
    expect(input).toHaveFocus();
  });

  it("lets an input method commit its candidate before accepting the next desktop Enter", async () => {
    const send = vi.fn().mockResolvedValue(true);
    render(<Composer send={send} />);
    const input = screen.getByRole("textbox", { name: "Message" });
    act(() => input.focus());
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "/shr" } });
    expect(screen.queryByRole("listbox", { hidden: true })).toBeNull();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "こんにちは" } });
    const end = createEvent.compositionEnd(input);
    Object.defineProperty(end, "timeStamp", { value: 500 });
    fireEvent(input, end);
    const confirm = createEvent.keyDown(input, { key: "Enter" });
    Object.defineProperty(confirm, "timeStamp", { value: 501 });
    fireEvent(input, confirm);
    expect(confirm.defaultPrevented).toBe(true);
    expect(send).not.toHaveBeenCalled();
    const sendKey = createEvent.keyDown(input, { key: "Enter" });
    Object.defineProperty(sendKey, "timeStamp", { value: 550 });
    await act(async () => { fireEvent(input, sendKey); });
    expect(send).toHaveBeenCalledOnce();
  });

  it("resizes multiline drafts immediately after editing and wrapping on older WebKit", () => {
    let height = 44;
    let notifyWidth: ((width: number) => void) | undefined;
    vi.stubGlobal("CSS", { supports: () => false });
    vi.stubGlobal("ResizeObserver", class {
      constructor(private callback: (entries: { contentRect: { width: number } }[]) => void) {}
      observe(el: HTMLElement) {
        if (el.querySelector("textarea")) notifyWidth = width => this.callback([{ contentRect: { width } }]);
      }
      disconnect() {}
    });
    render(<Composer send={vi.fn()} />);
    const input = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    Object.defineProperty(input, "scrollHeight", { get: () => height });
    height = 94;
    fireEvent.change(input, { target: { value: "First line\nSecond line" } });
    expect(input.style.height).toBe("94px");
    height = 116;
    act(() => notifyWidth?.(230));
    expect(input.style.height).toBe("116px");
    height = 44;
    fireEvent.change(input, { target: { value: "" } });
    expect(input.style.height).toBe("44px");
  });

  it("preserves focus and the next draft when an earlier send finishes", async () => {
    let finish: (value: boolean) => void;
    const send = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    render(<><Composer send={send} /><button>Open channels</button></>);
    const input = screen.getByRole("textbox", { name: "Message" });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    fireEvent.change(input, { target: { value: "A new draft" } });
    const next = screen.getByRole("button", { name: "Open channels" });
    act(() => next.focus());
    await act(async () => finish(true));
    expect(input).toHaveValue("A new draft");
    expect(next).toHaveFocus();
  });
});
