import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatAttachmentImage } from "@/components/chat/ChatAttachmentImage";
import { ChatAttachmentFile } from "@/components/chat/ChatAttachmentFile";
import { ChatImageLightbox } from "@/components/chat/ChatImageLightbox";
import { ChatAttachmentAccessContext } from "@/hooks/useChatAttachmentAccess";
import { buildPrivateAttachmentUrl } from "@/lib/chatAttachments";

afterEach(cleanup);

describe("chat attachment views", () => {
  it("recovers a failed public image and keeps its frame through retry", async () => {
    const open = vi.fn();
    render(<ChatAttachmentImage url="https://images.example/photo.jpg" alt="Team photo" onOpen={open} />);
    const button = await screen.findByRole("button", { name: "Open image: Team photo" });
    fireEvent.error(within(button).getByRole("img"));
    const retry = screen.getByRole("button", { name: "Retry image: Team photo" });
    expect(retry.className).toBe(button.className);
    fireEvent.click(retry);
    fireEvent.click(await screen.findByRole("button", { name: "Open image: Team photo" }));
    expect(open).toHaveBeenCalledOnce();
  });

  it("turns a failed signature into a retryable document link with the original filename", async () => {
    const url = buildPrivateAttachmentUrl("member/document.pdf", "Week one.pdf");
    const resolve = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce("https://storage.example/signed.pdf");
    const invalidate = vi.fn();
    render(<ChatAttachmentAccessContext.Provider value={{ resolve, invalidate }}>
      <ChatAttachmentFile url={url} />
    </ChatAttachmentAccessContext.Provider>);
    fireEvent.click(await screen.findByRole("button", { name: "Retry opening Week one.pdf" }));
    const link = await screen.findByRole("link", { name: "Open Week one.pdf in a new tab" });
    expect(link).toHaveAttribute("href", "https://storage.example/signed.pdf");
    expect(link).toHaveAttribute("target", "_blank");
    expect(invalidate).toHaveBeenCalledWith(url);
  });

  it("keeps the original video link after a playback error, then reconnects the player on retry", async () => {
    const url = buildPrivateAttachmentUrl("member/clip.mp4", "Overtime.mp4");
    const resolve = vi.fn().mockResolvedValueOnce("https://storage.example/first").mockResolvedValueOnce("https://storage.example/second");
    render(<ChatAttachmentAccessContext.Provider value={{ resolve, invalidate: vi.fn() }}>
      <ChatAttachmentFile url={url} />
    </ChatAttachmentAccessContext.Provider>);
    const player = await screen.findByLabelText("Overtime.mp4");
    expect(player).toHaveAttribute("controls");
    fireEvent.error(player);
    expect(screen.getByRole("link")).toHaveAttribute("href", "https://storage.example/first");
    fireEvent.click(screen.getByRole("button", { name: "Retry playback" }));
    await waitFor(() => expect(screen.getByLabelText("Overtime.mp4")).toHaveAttribute("src", "https://storage.example/second"));
  });

  it("discards a late signature if the member or club access changes", async () => {
    const url = buildPrivateAttachmentUrl("member/private.jpg");
    let release!: (value: string) => void;
    const oldAccess = { resolve: () => new Promise<string>(done => { release = done; }), invalidate: vi.fn() };
    const hidden = <ChatAttachmentImage url={url} />;
    const view = render(<ChatAttachmentAccessContext.Provider value={oldAccess}>{hidden}</ChatAttachmentAccessContext.Provider>);
    view.rerender(<ChatAttachmentAccessContext.Provider value={{ resolve: async () => null, invalidate: vi.fn() }}>{hidden}</ChatAttachmentAccessContext.Provider>);
    await act(async () => release("https://storage.example/old-scope"));
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("opens a labeled dialog and steps between images with the keyboard and touch controls", async () => {
    const close = vi.fn();
    const trigger = document.createElement("button");
    render(<ChatImageLightbox urls={["https://images.example/a.jpg", "https://images.example/b.jpg"]} index={0} trigger={trigger} onClose={close} />);
    const gallery = await screen.findByRole("dialog", { name: "Image viewer" });
    await within(gallery).findByRole("img", { name: "Shared image 1 of 2" });
    fireEvent.keyDown(gallery, { key: "ArrowRight" });
    expect(await within(gallery).findByRole("img", { name: "Shared image 2 of 2" })).toHaveAttribute("src", "https://images.example/b.jpg");
    fireEvent.click(within(gallery).getByRole("button", { name: "Previous image" }));
    await within(gallery).findByRole("img", { name: "Shared image 1 of 2" });
    fireEvent.click(within(gallery).getByRole("button", { name: "Close image viewer" }));
    expect(close).toHaveBeenCalledOnce();
  });
});
