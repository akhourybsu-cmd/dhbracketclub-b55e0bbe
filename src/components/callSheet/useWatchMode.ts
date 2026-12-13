import { useLayoutEffect, useRef, useState } from "react";

/** Keep the actual player mounted. Moving to a second player would restart the
 * snap, the saved position and its audio, especially on mobile Safari. */
export function useWatchMode(available: boolean) {
  const screen = useRef<HTMLElement>(null);
  const control = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const active = available && expanded;

  useLayoutEffect(() => {
    if (!available) setExpanded(false);
    if (!active || !screen.current) return;
    const button = control.current;
    const player = screen.current;
    // The top layer escapes transformed ancestors in the practice room.
    if (typeof player.showPopover === "function") {
      player.setAttribute("popover", "manual");
      try {
        player.showPopover();
      } catch {
        player.removeAttribute("popover");
      }
    }
    const siblings: HTMLElement[] = [];
    for (let node: HTMLElement | null = player; node?.parentElement && node !== document.body; node = node.parentElement) {
      for (const el of node.parentElement.children) {
        if (el instanceof HTMLElement && el !== node && !el.hasAttribute("inert")) {
          siblings.push(el);
          el.setAttribute("inert", "");
        }
      }
    }
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setExpanded(false);
      }
    }
    document.addEventListener("keydown", onKey);
    button?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      player.removeAttribute("popover");
      document.documentElement.style.overflow = previous;
      for (const sibling of siblings) sibling.removeAttribute("inert");
      if (button?.isConnected) button.focus({ preventScroll: true });
    };
  }, [active, available]);

  return { screen, control, active, toggle: () => setExpanded((value) => !value) };
}
