import { useCallback, useEffect, useRef, useState } from "react";
import { useChatAttachmentAccess } from "@/hooks/useChatAttachmentAccess";
import { isPrivateAttachmentUrl } from "@/lib/chatAttachments";

/** Prepare links shortly before their cards enter the scrolling pane. */
export function useAttachmentVisibility() {
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === "undefined");
  const observer = useRef<IntersectionObserver | null>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!element || typeof IntersectionObserver === "undefined") return;
    observer.current = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      root: element.closest(".chat-message-scroll"), rootMargin: "240px",
    });
    observer.current.observe(element);
  }, []);
  return { visible, ref };
}

export function useAttachmentSource(url: string, visible = true) {
  const { resolve, invalidate } = useChatAttachmentAccess();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    url: string; access: typeof resolve; revision: number; src: string | null;
  } | null>(null);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    let request = 0;
    const load = async () => {
      const id = ++request;
      let src: string | null = null;
      try { src = await resolve(url); } catch { /* Show the retry control. */ }
      if (alive && id === request) setResult({ url, access: resolve, revision, src });
    };
    void load();
    // A native link must already have a usable href when a mobile browser
    // receives the tap. Renew visible private media as the tab resumes.
    if (!isPrivateAttachmentUrl(url)) return () => { alive = false; };
    const refresh = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    const timer = window.setInterval(refresh, 5 * 60_000);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
      window.clearInterval(timer);
    };
  }, [url, visible, revision, resolve]);

  const current = result?.url === url && result.access === resolve && result.revision === revision ? result : null;
  const retry = useCallback(() => {
    invalidate(url);
    setRevision(value => value + 1);
  }, [url, invalidate]);

  return { src: current?.src ?? null, failed: !!current && !current.src, revision, retry };
}
