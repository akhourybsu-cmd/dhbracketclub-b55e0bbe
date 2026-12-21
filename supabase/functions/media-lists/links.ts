import { parseExtraLink } from "./linkedProviders.ts";
import { headers, json } from "./providerJson.ts";
import type { Category, Item } from "./providers.ts";
import starters from "./starters.json" with { type: "json" };

type PickId = Pick<Item, "category" | "external_id">;
const pick = (category: Category, external_id: string): PickId => ({ category, external_id });

// IMDb assigns the same ID format to games, films and TV. Match the exact
// record, never the first suggestion or a title supplied in the URL.
async function imdb(id: string): Promise<PickId | null> {
  const local = starters.find(row => row.external_id === id);
  if (local?.category === "movies" || local?.category === "games") return pick(local.category, id);
  const { d } = await json<{ d?: { id: string; qid: string }[] }>(
    `https://v3.sg.media-imdb.com/suggestion/t/${id}.json`,
  );
  const type = Array.isArray(d) ? d.find(row => row?.id === id)?.qid : undefined;
  if (!type) return null;
  if (type === "videoGame") return pick("games", id);
  if (["movie", "short", "tvMovie", "video"].includes(type)) return pick("movies", id);
  if (type !== "tvSeries" && type !== "tvMiniSeries") return null;

  // TVmaze maps IMDb IDs to its own show ID with a redirect. Read the ID
  // without following the redirect or forwarding any member query parameters.
  const response = await fetch(`https://api.tvmaze.com/lookup/shows?imdb=${id}`, {
    headers, redirect: "manual", signal: AbortSignal.timeout(4000),
  });
  await response.body?.cancel();
  if (response.status === 429 || response.status >= 500) throw Error("TV lookup unavailable");
  if (![301, 302, 307, 308].includes(response.status)) return null;
  const show = response.headers.get("location")?.match(/^(?:https:\/\/api\.tvmaze\.com)?\/shows\/([1-9]\d{0,13})\/?$/);
  return show ? pick("tv", show[1]) : null;
}

// Books are ranked by work. Resolve editions and ISBNs only when the catalog
// gives one unambiguous work, so different printings keep one rating.
async function book(path: string): Promise<PickId | null> {
  const work = path.match(/^\/works\/(OL\d{1,14}W)(?:\/[^/]+)?\/?$/i);
  if (work) return pick("books", work[1].toUpperCase());
  const edition = path.match(/^\/books\/(OL\d{1,14}M)(?:\/[^/]+)?\/?$/i);
  let results: { key: string }[] | undefined;
  if (edition) {
    const record = await json<{ works?: { key: string }[] }>(
      `https://openlibrary.org/books/${edition[1].toUpperCase()}.json`,
    );
    results = record.works;
  } else {
    const isbn = path.match(/^\/isbn\/([\dX-]{10,20})\/?$/i)?.[1].replaceAll("-", "").toUpperCase();
    if (!isbn || !/^(?:\d{9}[\dX]|\d{13})$/.test(isbn)) return null;
    const record = await json<{ docs?: { key: string }[] }>(
      `https://openlibrary.org/search.json?q=isbn:${isbn}&fields=key&limit=2`,
    );
    results = record.docs;
  }
  if (!Array.isArray(results) || results.length !== 1 || typeof results[0]?.key !== "string") return null;
  const match = results[0].key.match(/^\/works\/(OL\d{1,14}W)$/);
  return match ? pick("books", match[1]) : null;
}

function apple(url: URL): PickId | null {
  const record = url.pathname.match(/^\/(?:[a-z]{2}\/)?(album|song|podcast)\/(?:[^/]+\/)?(?:id)?([1-9]\d{0,14})\/?$/i);
  if (!record) return null;
  const kind = record[1].toLowerCase();
  const tracks = url.searchParams.getAll("i");
  if (kind === "podcast") {
    // An episode link is not a ranking of the entire show.
    return !tracks.length && url.hostname !== "music.apple.com" ? pick("podcasts", "apple:" + record[2]) : null;
  }
  if (url.hostname === "podcasts.apple.com") return null;
  if (tracks.length) {
    if (kind !== "album" || tracks.length !== 1 || !/^[1-9]\d{0,14}$/.test(tracks[0])) return null;
    return pick("songs", "apple:" + tracks[0]);
  }
  return pick(kind === "album" ? "albums" : "songs", "apple:" + record[2]);
}

// Resolve identifiers only. The caller still performs the normal catalog and
// artwork checks. Never issue HTTP requests against the pasted URL itself.
export async function resolveLink(text: string): Promise<PickId | null> {
  if (typeof text !== "string") return null;
  const value = text.trim();
  if (value.length > 2048 || !/^https:\/\/[\w.-]+(?::443)?\//i.test(value) || /[\s\\]/u.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  switch (url.hostname) {
    case "imdb.com":
    case "m.imdb.com":
    case "www.imdb.com": {
      const title = url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?title\/(tt\d{6,12})\/?$/i);
      return title ? imdb(title[1].toLowerCase()) : null;
    }
    case "www.tvmaze.com":
    case "tvmaze.com": {
      const show = url.pathname.match(/^\/shows\/([1-9]\d{0,13})(?:\/[^/]+)?\/?$/);
      return show ? pick("tv", show[1]) : null;
    }
    case "openlibrary.org":
    case "www.openlibrary.org":
      return book(url.pathname);
    case "itunes.apple.com":
    case "music.apple.com":
    case "podcasts.apple.com":
      return apple(url);
    case "www.deezer.com":
    case "deezer.com": {
      const media = url.pathname.match(/^\/(?:[a-z]{2}\/)?(track|album|podcast|show)\/([1-9]\d{0,14})\/?$/);
      if (!media) return null;
      return pick(media[1] === "track" ? "songs" : media[1] === "album" ? "albums" : "podcasts", media[2]);
    }
    default:
      return parseExtraLink(url);
  }
}
