import { useEffect, useState } from "react";
import { Loader2, RotateCw, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ChatBottomSheet } from "./ChatBottomSheet";
import {
  fetchTrendingGifs,
  searchGifs,
  type GifResult,
} from "@/lib/gifProvider";

interface Props {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => Promise<boolean>;
}

export function GifPicker({ open, onClose, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const [results, setResults] = useState<GifResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [failedSend, setFailedSend] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadFailed(false);
    const request = debouncedQuery
      ? searchGifs(debouncedQuery, controller.signal)
      : fetchTrendingGifs(controller.signal);
    request.then((gifs) => {
      if (!controller.signal.aborted) setResults(gifs);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [open, debouncedQuery, retry]);

  async function pick(gif: GifResult) {
    if (sending) return;
    setSending(gif.id);
    setFailedSend(false);
    try {
      if (await onSelect(gif.fullUrl)) onClose();
      else setFailedSend(true);
    } catch {
      setFailedSend(true);
    } finally {
      setSending(null);
    }
  }

  return (
    <ChatBottomSheet
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      mobileOnly={false}
      title="GIFs"
      className="mx-auto flex w-full max-w-md flex-col gap-2 overflow-hidden"
    >
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search GIFs"
          aria-label="Search GIFs"
          className="chat-mobile-input h-11 rounded-xl bg-muted/35 pl-9"
        />
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain" aria-busy={loading}>
        {loadFailed ? (
          <div className="grid justify-items-center gap-2 py-6 text-sm">
            <p role="status">Couldn’t load GIFs.</p>
            <button type="button" onClick={() => setRetry((count) => count + 1)} className="flex h-11 items-center gap-2 rounded-lg bg-muted px-4 font-semibold">
              <RotateCw size={15} /> Try again
            </button>
          </div>
        ) : loading ? (
          <div role="status" className="grid min-h-28 place-items-center text-muted-foreground">
            <Loader2 size={19} className="animate-spin" aria-hidden="true" />
            <span className="sr-only">Loading GIFs</span>
          </div>
        ) : !results.length ? (
          <p role="status" className="py-6 text-center text-sm text-muted-foreground">
            {debouncedQuery ? "No GIFs match this search." : "No trending GIFs right now."}
          </p>
        ) : (
          <div className="columns-2 gap-2 pb-1">
            {results.map((gif) => (
              <button
                key={gif.id}
                type="button"
                disabled={sending !== null}
                onClick={() => void pick(gif)}
                aria-label={`Send ${gif.title}`}
                className="relative mb-2 block w-full break-inside-avoid overflow-hidden rounded-xl bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-safe:active:scale-[.98]"
              >
                <img src={gif.previewUrl} alt="" width={gif.width} height={gif.height} loading="lazy" decoding="async" className="block h-auto w-full"/>
                {sending === gif.id && (
                  <span role="status" className="absolute inset-0 grid place-items-center bg-black/40 text-white">
                    <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                    <span className="sr-only">Sending GIF</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      {failedSend && <p role="alert" className="text-sm text-destructive">Couldn’t send. Select the GIF to try again.</p>}
      <p className="text-center text-xs text-muted-foreground">Powered by Tenor</p>
    </ChatBottomSheet>
  );
}
