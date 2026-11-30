import { useEffect, useState } from "react";

const KEYBOARD_THRESHOLD_PX = 80;

export interface ChatViewportMeasurement {
  height: number;
  keyboardOpen: boolean;
}

interface ChatViewportInput {
  layoutHeight: number;
  visualHeight?: number;
  visualOffsetTop?: number;
  visualScale?: number;
  restingHeight?: number;
  editableFocused?: boolean;
  bottomInset?: number;
}

/** Convert layout/visual viewport readings into chat's safe bottom edge. */
export function measureChatViewport({
  layoutHeight,
  visualHeight,
  visualOffsetTop = 0,
  visualScale = 1,
  restingHeight = layoutHeight,
  editableFocused = false,
  bottomInset = 0,
}: ChatViewportInput): ChatViewportMeasurement {
  const safeLayoutHeight =
    Number.isFinite(layoutHeight) && layoutHeight > 0 ? layoutHeight : 0;
  const safeVisualHeight =
    Number.isFinite(visualHeight) && (visualHeight ?? 0) > 0
      ? visualHeight!
      : safeLayoutHeight;
  const safeOffsetTop = Number.isFinite(visualOffsetTop)
    ? Math.max(0, visualOffsetTop)
    : 0;
  // A pinch reduces visualViewport.height in CSS pixels even when the keyboard
  // is closed. Compare both heights at the same zoom before reserving space.
  const scale = Number.isFinite(visualScale) && visualScale > 0 ? visualScale : 1;
  const unzoomedHeight = safeVisualHeight * scale;
  const keyboardOpen = editableFocused && restingHeight - unzoomedHeight >= KEYBOARD_THRESHOLD_PX;
  const visualBottom = scale !== 1 && !keyboardOpen
    ? unzoomedHeight
    : safeVisualHeight + safeOffsetTop;
  const availableHeight = Math.round(
    safeLayoutHeight > 0
      ? Math.min(safeLayoutHeight, visualBottom)
      : visualBottom,
  );
  const height = Math.max(
    0,
    availableHeight -
      (Number.isFinite(bottomInset) ? Math.max(0, bottomInset) : 0),
  );

  return { height, keyboardOpen };
}

function editableElementFocused() {
  const active = document.activeElement as HTMLElement | null;
  if (!active || active.inputMode === "none") return false;
  if (active instanceof HTMLTextAreaElement) return !active.readOnly && !active.disabled;
  if (active instanceof HTMLInputElement) {
    return !active.readOnly && !active.disabled &&
      ["text", "search", "email", "url", "tel", "number", "password"].includes(active.type);
  }
  return active.isContentEditable;
}

/**
 * Keeps full-screen chat pinned to the actually visible viewport. CSS dvh is
 * the no-JS fallback; VisualViewport covers older WebKit plus the keyboard
 * resize modes used by current iOS and Android browsers.
 */
export function useChatViewport() {
  const [height, setHeight] = useState("100dvh");
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const visualViewport = window.visualViewport;
    const bottomNav = document.querySelector<HTMLElement>(
      "[data-mobile-bottom-nav]",
    );
    const touchKeyboard = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
    let restingHeight = 0;
    let lastWidth = window.innerWidth;
    let orientation = window.screen.orientation?.type;
    let layoutResizedForKeyboard = false;
    let keyboardWasOpen = false;
    let animationFrame = 0;
    const settleTimers = new Set<number>();

    root.classList.add("chat-viewport-active");
    body.classList.add("chat-viewport-active");

    const update = () => {
      if (animationFrame) return;
      animationFrame = requestAnimationFrame(() => {
        animationFrame = 0;
        const layoutHeight = Math.max(
          document.documentElement.clientHeight || 0,
          window.innerHeight || 0,
        );
        const visualHeight = visualViewport?.height ?? layoutHeight;
        // WebKit can report zero for one animation frame. Keep the last usable
        // geometry and keyboard state until the resize or focus sequence settles.
        if (!Number.isFinite(visualHeight) || visualHeight <= 0 || layoutHeight <= 0) return;
        const editable = editableElementFocused();
        const widthChanged = lastWidth !== window.innerWidth;
        const nextOrientation = window.screen.orientation?.type;
        if (widthChanged && nextOrientation && orientation !== nextOrientation && layoutResizedForKeyboard) {
          // Android's resize-content keyboard can rotate with both viewports
          // already shortened. Its previous width is the new full-height axis.
          restingHeight = Math.max(lastWidth, layoutHeight);
        } else if (!restingHeight || widthChanged || !touchKeyboard || (!editable && !keyboardWasOpen)) {
          restingHeight = layoutHeight;
        }
        lastWidth = window.innerWidth;
        if (widthChanged) orientation = nextOrientation;

        const viewportInput = {
          layoutHeight,
          visualHeight,
          visualScale: visualViewport?.scale,
          visualOffsetTop: visualViewport?.offsetTop,
          restingHeight,
          // The keyboard can stay visible between focusout and focusin, or
          // continue closing for several frames after the input loses focus.
          editableFocused: editable || keyboardWasOpen,
        };
        const measurement = measureChatViewport(viewportInput);
        keyboardWasOpen = measurement.keyboardOpen;
        layoutResizedForKeyboard = keyboardWasOpen && restingHeight - layoutHeight >= KEYBOARD_THRESHOLD_PX;

        root.classList.toggle("chat-keyboard-open", measurement.keyboardOpen);
        const navHeight =
          !measurement.keyboardOpen &&
          bottomNav &&
          getComputedStyle(bottomNav).display !== "none"
            ? Math.ceil(bottomNav.getBoundingClientRect().height)
            : 0;
        root.classList.toggle("chat-bottom-nav-visible", navHeight > 0);

        // Portaled sheets are fixed to the layout viewport. With the keyboard
        // up their bottom must follow the panned visual rectangle on iOS.
        const top = Math.max(0, Math.min(visualViewport?.offsetTop || 0, measurement.height));
        root.style.setProperty("--chat-keyboard-inset", `${Math.max(0, layoutHeight - measurement.height)}px`);
        root.style.setProperty("--chat-visible-height", `${measurement.height - top}px`);
        root.style.setProperty("--chat-visible-top", `${top}px`);
        const visibleLeft = Math.max(0, visualViewport?.offsetLeft || 0);
        const visibleWidth = visualViewport?.width || window.innerWidth;
        const hiddenRight = Math.max(0, window.innerWidth - visibleLeft - visibleWidth);
        root.style.setProperty("--chat-visible-left", `${visibleLeft}px`);
        root.style.setProperty("--chat-hidden-right", `${hiddenRight}px`);
        const nextHeight = `${Math.max(0, measurement.height - navHeight)}px`;
        setHeight((current) => current === nextHeight ? current : nextHeight);
        setKeyboardOpen((current) =>
          current === measurement.keyboardOpen
            ? current
            : measurement.keyboardOpen,
        );
      });
    };

    const scheduleSettledUpdates = () => {
      settleTimers.forEach((timer) => window.clearTimeout(timer));
      settleTimers.clear();
      update();
      for (const delay of [80, 240, 500]) {
        const timer = window.setTimeout(() => {
          settleTimers.delete(timer);
          update();
        }, delay);
        settleTimers.add(timer);
      }
    };

    scheduleSettledUpdates();
    const navObserver = bottomNav && typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (bottomNav) navObserver?.observe(bottomNav);
    visualViewport?.addEventListener("resize", update);
    visualViewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", scheduleSettledUpdates);
    document.addEventListener("focusin", scheduleSettledUpdates);
    document.addEventListener("focusout", scheduleSettledUpdates);

    return () => {
      root.classList.remove("chat-viewport-active");
      body.classList.remove("chat-viewport-active");
      root.classList.remove("chat-keyboard-open", "chat-bottom-nav-visible");
      root.style.removeProperty("--chat-keyboard-inset");
      root.style.removeProperty("--chat-visible-height");
      root.style.removeProperty("--chat-visible-top");
      root.style.removeProperty("--chat-visible-left");
      root.style.removeProperty("--chat-hidden-right");
      navObserver?.disconnect();
      cancelAnimationFrame(animationFrame);
      settleTimers.forEach((timer) => window.clearTimeout(timer));
      visualViewport?.removeEventListener("resize", update);
      visualViewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", scheduleSettledUpdates);
      document.removeEventListener("focusin", scheduleSettledUpdates);
      document.removeEventListener("focusout", scheduleSettledUpdates);
    };
  }, []);

  return { height, keyboardOpen };
}
