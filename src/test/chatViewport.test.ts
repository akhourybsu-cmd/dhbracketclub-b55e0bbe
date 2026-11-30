import { act, renderHook } from "@testing-library/react";
import { measureChatViewport, useChatViewport } from "@/hooks/useChatViewport";

describe("chat mobile viewport measurements", () => {
  it("reserves the bottom navigation without changing keyboard detection", () => {
    expect(
      measureChatViewport({
        layoutHeight: 844,
        visualHeight: 844,
        bottomInset: 70,
      }),
    ).toEqual({ height: 774, keyboardOpen: false });
    expect(
      measureChatViewport({
        layoutHeight: 844,
        visualHeight: 460,
        restingHeight: 844,
        editableFocused: true,
      }),
    ).toEqual({ height: 460, keyboardOpen: true });
  });
  it("uses the full viewport when the keyboard is closed", () => {
    expect(
      measureChatViewport({
        layoutHeight: 852,
        visualHeight: 852,
        restingHeight: 852,
      }),
    ).toEqual({ height: 852, keyboardOpen: false });
  });

  it("fits above an Android keyboard that shrinks the visual viewport", () => {
    expect(
      measureChatViewport({
        layoutHeight: 915,
        visualHeight: 522,
        restingHeight: 915,
        editableFocused: true,
      }),
    ).toEqual({ height: 522, keyboardOpen: true });
  });

  it("includes iOS visual viewport panning without extending past layout bounds", () => {
    expect(
      measureChatViewport({
        layoutHeight: 852,
        visualHeight: 470,
        visualOffsetTop: 42,
        restingHeight: 852,
        editableFocused: true,
      }),
    ).toEqual({ height: 512, keyboardOpen: true });

    expect(
      measureChatViewport({
        layoutHeight: 852,
        visualHeight: 840,
        visualOffsetTop: 60,
        restingHeight: 852,
        editableFocused: false,
      }),
    ).toEqual({ height: 852, keyboardOpen: false });
  });

  it("does not impose a minimum that overlaps short landscape keyboards", () => {
    expect(
      measureChatViewport({
        layoutHeight: 390,
        visualHeight: 178,
        restingHeight: 390,
        editableFocused: true,
      }),
    ).toEqual({ height: 178, keyboardOpen: true });
  });
});

describe("chat keyboard and zoom", () => {
  it("keeps Safari pinch zoom available while a text field is focused", () => {
    expect(measureChatViewport({
      layoutHeight: 844,
      visualHeight: 422,
      visualScale: 2,
      visualOffsetTop: 86,
      restingHeight: 844,
      editableFocused: true,
    })).toEqual({ height: 844, keyboardOpen: false });
    expect(measureChatViewport({
      layoutHeight: 844,
      visualHeight: 225,
      visualScale: 2,
      visualOffsetTop: 86,
      restingHeight: 844,
      editableFocused: true,
    })).toEqual({ height: 311, keyboardOpen: true });
  });

  function mountViewport() {
    vi.useFakeTimers();
    const frames = new Map<number, FrameRequestCallback>();
    let frameId = 0;
    vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => {
      frames.set(++frameId, frame);
      return frameId;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
    const viewport = Object.assign(new EventTarget(), { height: 844, width: 390, offsetLeft: 0, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    vi.stubGlobal("innerWidth", 390);
    vi.stubGlobal("innerHeight", 844);
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) => ({ matches: query === "(pointer: coarse)" }) as MediaQueryList,
    );

    const nav = document.createElement("nav");
    nav.dataset.mobileBottomNav = "";
    vi.spyOn(nav, "getBoundingClientRect").mockReturnValue({ height: 70 } as DOMRect);
    const composer = document.createElement("textarea");
    const search = document.createElement("input");
    document.body.append(nav, composer, search);
    const hook = renderHook(() => useChatViewport());
    function flush() {
      act(() => {
        const current = [...frames.values()];
        frames.clear();
        current.forEach((frame) => frame(0));
      });
    }
    flush();
    return {
      ...hook, viewport, composer, search, flush, frames,
      resize(height: number, layout = window.innerHeight) {
        vi.stubGlobal("innerHeight", layout);
        viewport.height = height;
        viewport.dispatchEvent(new Event("resize"));
        flush();
      },
    };
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("keeps Android's navigation hidden between two fields until the keyboard retracts", () => {
    const chat = mountViewport();
    expect(chat.result.current).toEqual({ height: "774px", keyboardOpen: false });
    chat.composer.focus();
    chat.resize(440, 440);
    expect(chat.result.current).toEqual({ height: "440px", keyboardOpen: true });
    chat.composer.blur();
    chat.flush();
    expect(chat.result.current.keyboardOpen).toBe(true);
    chat.search.focus();
    chat.flush();
    expect(chat.result.current.keyboardOpen).toBe(true);
    chat.search.blur();
    chat.resize(844, 844);
    expect(chat.result.current).toEqual({ height: "774px", keyboardOpen: false });
    chat.unmount();
  });

  it("retains Android's resize-content keyboard across an orientation change", () => {
    const orientation = { type: "portrait-primary" };
    vi.stubGlobal("screen", { orientation });
    const chat = mountViewport();
    chat.composer.focus();
    chat.resize(440, 440);
    vi.stubGlobal("innerWidth", 844);
    orientation.type = "landscape-primary";
    chat.resize(175, 175);
    expect(chat.result.current).toEqual({ height: "175px", keyboardOpen: true });
    chat.resize(370, 370);
    expect(chat.result.current).toEqual({ height: "300px", keyboardOpen: false });
    chat.unmount();
  });

  it("keeps the last usable geometry through iOS rotation and pins sheets to a panned keyboard", () => {
    const chat = mountViewport();
    const root = document.documentElement;
    chat.composer.focus();
    chat.viewport.offsetTop = 32;
    chat.resize(450);
    expect(root.style.getPropertyValue("--chat-keyboard-inset")).toBe("362px");
    expect(root.style.getPropertyValue("--chat-visible-height")).toBe("450px");
    expect(root.style.getPropertyValue("--chat-visible-top")).toBe("32px");
    chat.resize(0);
    expect(chat.result.current).toEqual({ height: "482px", keyboardOpen: true });
    expect(root.style.getPropertyValue("--chat-visible-height")).toBe("450px");
    vi.stubGlobal("innerWidth", 844);
    chat.viewport.offsetTop = 0;
    chat.resize(100, 390);
    expect(chat.result.current).toEqual({ height: "100px", keyboardOpen: true });
    chat.resize(390);
    expect(chat.result.current).toEqual({ height: "320px", keyboardOpen: false });
    chat.unmount();
    expect(root.style.getPropertyValue("--chat-keyboard-inset")).toBe("");
    expect(root.classList.contains("chat-viewport-active")).toBe(false);
  });

  it("keeps a portaled sheet inside the visible area when editing at double zoom", () => {
    const chat = mountViewport();
    chat.composer.focus();
    Object.assign(chat.viewport, { width: 195, offsetLeft: 72, offsetTop: 64, scale: 2 });
    chat.resize(220);
    const style = document.documentElement.style;
    expect(chat.result.current).toEqual({ height: "284px", keyboardOpen: true });
    expect(style.getPropertyValue("--chat-visible-left")).toBe("72px");
    expect(style.getPropertyValue("--chat-hidden-right")).toBe("123px");
    expect(style.getPropertyValue("--chat-visible-height")).toBe("220px");
    chat.unmount();
  });

  it("coalesces pan and resize notifications and ignores focus on a non-typing control", () => {
    const chat = mountViewport();
    chat.search.type = "checkbox";
    chat.search.focus();
    chat.viewport.height = 452;
    chat.viewport.dispatchEvent(new Event("scroll"));
    chat.viewport.dispatchEvent(new Event("resize"));
    expect(chat.frames.size).toBe(1);
    chat.flush();
    expect(chat.result.current).toEqual({ height: "382px", keyboardOpen: false });
    chat.unmount();
  });
});
