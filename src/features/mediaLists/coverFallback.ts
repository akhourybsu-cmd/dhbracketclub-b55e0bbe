import { supabase } from "@/integrations/supabase/client";
import type { Category } from "./model";

type Listener = (url: string | null) => void;
type Request = {
  clubId: string;
  category: Category;
  id: string;
  controller: AbortController;
  listeners: Set<Listener>;
  result?: string | null;
};

// The same release can be mounted simultaneously in a shelf, a list and a
// dialog. Share one download and release its in-memory URL with the last view.
const requests = new Map<string, Request>();
const queue = new Set<Request>();
let active = 0;

async function download({ clubId, category, id, controller }: Request) {
  const { signal } = controller;
  const { data, error, response } = await supabase.functions.invoke<Blob>("media-lists", {
    body: { action: "artwork", club_id: clubId, category, external_id: id },
    timeout: 14000,
    signal,
  });
  if (signal.aborted || error || !(data instanceof Blob) || !data.size || data.size > 3_000_000)
    return null;

  // Supabase parses image/* responses as text. The function returns binary
  // data with its verified raster type in a separate, exposed response header.
  const type = data.type === "application/octet-stream"
    ? response?.headers.get("X-Everlist-Art-Type")
    : data.type;
  if (!type || !["image/jpeg", "image/png", "image/webp"].includes(type)) return null;
  return URL.createObjectURL(data.type === type ? data : data.slice(0, data.size, type));
}

function drain() {
  while (active < 3 && queue.size) {
    const job = queue.values().next().value!;
    queue.delete(job);
    active++;
    void download(job).catch(() => null).then((url) => {
      if (job.controller.signal.aborted) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      job.result = url;
      job.listeners.forEach(notify => notify(url));
    }).finally(() => {
      active--;
      drain();
    });
  }
}

export function requestArtwork(clubId: string, category: Category, id: string, receive: Listener) {
  const key = JSON.stringify([clubId, category, id]);
  let job = requests.get(key);
  if (!job) {
    job = { clubId, category, id, listeners: new Set(), controller: new AbortController() };
    queue.add(job);
    requests.set(key, job);
  }
  job.listeners.add(receive);
  if (job.result !== undefined) receive(job.result);
  drain();
  return () => {
    job.listeners.delete(receive);
    if (job.listeners.size) return;
    requests.delete(key);
    queue.delete(job);
    job.controller.abort();
    if (job.result) URL.revokeObjectURL(job.result);
  };
}
