import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

/** Escapes the composer's scroll area and stays above the visible keyboard. */
export function ComposerPopover({
  anchor,
  children,
  width,
  align = "start",
  onDismiss,
  id,
  label,
  role = "dialog",
}: {
  anchor: RefObject<HTMLElement>;
  children: ReactNode;
  width?: number;
  align?: "start" | "end";
  onDismiss?: () => void;
  id?: string;
  label: string;
  role?: "dialog" | "listbox";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({
    left: 0,
    bottom: 0,
    width: 0,
    maxHeight: 0,
  });
  useLayoutEffect(() => {
    const measure = (event?: Event) => {
      if (event?.target instanceof Node && ref.current?.contains(event.target)) return;
      const bounds = anchor.current?.getBoundingClientRect();
      if (!bounds) return;
      const size = Math.min(width || bounds.width, window.innerWidth - 24);
      const left = align === "end" ? bounds.right - size : bounds.left;
      const next = {
        left: Math.max(
          12,
          Math.min(left, window.innerWidth - size - 12),
        ),
        bottom: window.innerHeight - bounds.top + 8,
        width: size,
        maxHeight: Math.max(
          80,
          bounds.top - (window.visualViewport?.offsetTop || 0) - 20,
        ),
      };
      setPosition((old) => old.left === next.left && old.bottom === next.bottom &&
        old.width === next.width && old.maxHeight === next.maxHeight ? old : next);
    };
    measure();
    const observer = new ResizeObserver(() => measure());
    if (anchor.current) observer.observe(anchor.current);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    window.visualViewport?.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.visualViewport?.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("scroll", measure);
    };
  }, [anchor, width, align]);
  const positioned = position.width > 0;
  useEffect(() => {
    if (role === "dialog" && positioned) {
      ref.current?.querySelector<HTMLElement>("input, button")?.focus({ preventScroll: true });
    }
  }, [positioned, role]);
  return createPortal(
    <div
      ref={ref}
      id={id}
      role={role}
      aria-label={label}
      data-chat-composer-layer
      onKeyDown={(event) => {
        if (event.key !== "Tab" || !onDismiss) return;
        const controls = ref.current?.querySelectorAll<HTMLElement>("input, button:not(:disabled)");
        if (!controls?.length) return;
        if (event.target === controls[event.shiftKey ? 0 : controls.length - 1]) {
          event.preventDefault();
          anchor.current?.focus({ preventScroll: true });
          onDismiss();
        }
      }}
      className="chat-composer-popover"
      style={{ ...position, visibility: position.width ? "visible" : "hidden" }}
    >
      {children}
    </div>,
    document.body,
  );
}
