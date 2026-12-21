import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Cover, Tile } from "@/features/mediaLists/ui";
import { toMedia, type Media } from "@/features/mediaLists/model";

const { invoke, club } = vi.hoisted(() => ({ invoke: vi.fn(), club: { id: "home" } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
vi.mock("@/contexts/ClubContext", () => ({ useClub: () => ({ club }) }));

const film = toMedia({
  category: "movies", external_id: "tt1160419", title: "Dune", subtitle: "2021",
  artwork: "https://m.media-amazon.com/images/M/test._V1_UX400_.jpg",
  url: "https://www.imdb.com/title/tt1160419/",
});
const local = { ...film, image: "/everlist/movies-tt1160419.webp" };
const binary = (type = "image/jpeg") => ({
  data: new Blob([new Uint8Array(2048)], { type: "application/octet-stream" }),
  response: { headers: new Headers({ "X-Everlist-Art-Type": type }) },
  error: null,
});
const create = vi.fn(() => "blob:everlist-test");
const revoke = vi.fn();

beforeEach(() => {
  club.id = "home";
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = create;
    static revokeObjectURL = revoke;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("Everlist cover delivery", () => {
  it("tries the same release at its alternate size before contacting the server", () => {
    const status = vi.fn();
    const { container } = render(<Cover m={film} onStatus={status} />);
    const img = () => container.querySelector("img")!;
    expect(img()).toHaveClass("cover-loading");
    expect(img()).toHaveAttribute("referrerpolicy", "no-referrer");
    fireEvent.error(img());
    expect(status).not.toHaveBeenCalled();
    expect(img()).toHaveAttribute("src", film.image.replace("_UX400_", "_"));
    fireEvent.load(img());
    expect(img()).toHaveClass("cover-ready");
    expect(status).toHaveBeenCalledWith(true);
    expect(invoke).not.toHaveBeenCalled();
  });

  it("limits slow editor previews without starting downloads for offscreen thumbnails", async () => {
    vi.useFakeTimers();
    invoke.mockResolvedValue(binary());
    const eager = render(<Cover m={local} styleName="portrait" />);
    const lazy = render(<Cover m={film} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(6100); });
    expect(eager.container.querySelector("img")).toHaveAttribute("src", "blob:everlist-test");
    expect(lazy.container.querySelector("img")).toHaveAttribute("src", film.image);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("shares one authenticated download across views and frees it after the last view closes", async () => {
    invoke.mockResolvedValue(binary());
    const status = vi.fn();
    const a = render(<Cover m={local} onStatus={status} />);
    const b = render(<Cover m={local} styleName="portrait" />);
    fireEvent.error(a.container.querySelector("img")!);
    fireEvent.error(b.container.querySelector("img")!);
    await waitFor(() => expect(b.container.querySelector("img")).toHaveAttribute("src", "blob:everlist-test"));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][1].body).toEqual({
      action: "artwork", category: "movies", external_id: "tt1160419", club_id: "home",
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ type: "image/jpeg" }));
    expect(status).not.toHaveBeenCalled();
    fireEvent.load(a.container.querySelector("img")!);
    expect(status).toHaveBeenCalledWith(true);
    a.unmount();
    expect(revoke).not.toHaveBeenCalled();
    b.unmount();
    expect(revoke).toHaveBeenCalledExactlyOnceWith("blob:everlist-test");
  });

  it("never fetches an untrusted URL and closes on invalid relay content", async () => {
    invoke.mockResolvedValue(binary("image/svg+xml"));
    const status = vi.fn();
    const { container } = render(<Cover m={{ ...film, image: "https://images.invalid/fake.jpg" }} onStatus={status} />);
    expect(container.querySelector("img")).toBeNull();
    expect(await screen.findByTitle("Cover unavailable")).toHaveClass("cover-error");
    expect(create).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledExactlyOnceWith(false);
    expect(invoke.mock.calls[0][1].body).not.toHaveProperty("artwork");
  });

  it("drops stale club requests even when the transport ignores cancellation", async () => {
    let release: (result: ReturnType<typeof binary>) => void;
    invoke.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
      .mockResolvedValueOnce({ data: null, error: { message: "disabled" } });
    const { container, rerender } = render(<Cover m={local} />);
    fireEvent.error(container.querySelector("img")!);
    const signal = invoke.mock.calls[0][1].signal;
    club.id = "other";
    rerender(<Cover m={local} />);
    expect(signal.aborted).toBe(true);
    fireEvent.error(container.querySelector("img")!);
    expect(invoke.mock.calls[1][1].body.club_id).toBe("other");
    await act(async () => release(binary()));
    expect(await screen.findByTitle("Cover unavailable")).toBeVisible();
    expect(create).not.toHaveBeenCalled();
  });

  it("bounds concurrency and never dispatches an unmounted queued thumbnail", async () => {
    let finish: (result: { error: Error }) => void;
    const pending = new Promise(resolve => { finish = resolve; });
    invoke.mockReturnValue(pending);
    const views = Array.from({ length: 5 }, (_, i) => render(
      <Cover m={{ ...local, id: "movie-tt116041" + i }} />
    ));
    views.forEach(({ container }) => fireEvent.error(container.querySelector("img")!));
    expect(invoke).toHaveBeenCalledTimes(3);
    views[3].unmount();
    await act(async () => finish({ error: Error("offline") }));
    expect(invoke).toHaveBeenCalledTimes(4);
    expect(invoke.mock.calls[3][1].body.external_id).toBe("tt1160414");
  });

  it("frames videos, Steam artwork and albums without a second background request", () => {
    const props = { onOpen: vi.fn(), onRate: vi.fn() };
    const video: Media = {
      ...film, kind: "video", id: "video-youtube:aqz-KE-bpKQ",
      image: "https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg",
    };
    const { container, rerender } = render(<Tile m={video} {...props} />);
    expect(container.querySelector(".poster.landscape .video-cover")).toHaveAttribute("src", video.image);
    const banner = "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/620/header.jpg";
    rerender(<Tile m={{ ...film, kind: "game", id: "game-steam:620", image: banner }} {...props} />);
    expect(container.querySelector(".poster.banner .steam-cover")).toHaveAttribute("src", banner);
    rerender(<Tile m={{ ...local, kind: "album", id: "album-123" }} {...props} />);
    expect(container.querySelector(".poster.square")).not.toHaveAttribute("style");
    expect(container.querySelectorAll(".poster img")).toHaveLength(1);
  });
});
