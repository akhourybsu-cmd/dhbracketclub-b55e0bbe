import { json, headers, bytes } from "./providerJson.ts";
import { extraArtHost, isExtraId, lookupExtra, parseExtraLink } from "./linkedProviders.ts";

// Only provider metadata crosses into the shared catalog. A pick contains a
// category and stable ID, never a client-supplied title or URL to fetch.
export type Category = "movies" | "tv" | "games" | "books" | "songs" | "albums" | "podcasts" | "videos";
export type Item = {
  category: Category;
  external_id: string;
  title: string;
  subtitle: string;
  artwork: string;
  url: string;
};

const audio = {
  songs: { apple: "song", deezer: "track" },
  albums: { apple: "album", deezer: "album" },
  podcasts: { apple: "podcast", deezer: "podcast" },
};
type Audio = keyof typeof audio;

const idPatterns: Partial<Record<Category, RegExp>> = {
  movies: /^tt\d{6,12}$/,
  games: /^tt\d{6,12}$/,
  tv: /^\d{1,14}$/,
  books: /^OL\d{1,14}W$/,
  songs: /^(?:apple:)?\d{1,15}$/,
  albums: /^(?:apple:)?\d{1,15}$/,
  podcasts: /^(?:apple:)?\d{1,15}$/,
};

function trusted(raw: string, host: RegExp) {
  if (typeof raw !== "string" || raw.length > 4096 || /[\s\\]/.test(raw)) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && host.test(url.hostname);
  } catch {
    return false;
  }
}

function artworkHost(item: Item) {
  if (isExtraId(item.category, item.external_id)) return extraArtHost(item);
  switch (item.category) {
    case "movies":
    case "games": return /^m\.media-amazon\.com$/;
    case "books": return /^covers\.openlibrary\.org$/;
    case "tv": return /^static\.tvmaze\.com$/;
    default: return item.external_id.startsWith("apple:")
      ? /^is\d+(?:-ssl)?\.mzstatic\.com$/
      : /^cdn-images(?:-\d+)?\.dzcdn\.net$/;
  }
}

// The browser and the Edge Function share the exact remote cover allowlist.
export function allowedArtwork(item: Item): boolean {
  if (!supported(item.category, item.external_id)) return false;
  const host = artworkHost(item);
  return !!host && trusted(item.artwork, host);
}

// Retry only another size of the same provider image. Keep the first successful
// provider URL for saved releases, not a signed or short-lived redirect target.
export function alternateSize(item: Item): string {
  const url = item.artwork;
  if (!url.startsWith("https://")) return url;
  const id = item.external_id;
  if (id.startsWith("youtube:")) return url.replace("/hqdefault.", "/mqdefault.");
  if (isExtraId(item.category, id)) return url;
  switch (item.category) {
    case "movies":
    case "games": return url.replace(/\._V1_(?:UX400|SX500)_?\./, "._V1_.");
    case "books": return url.replace("-M.jpg", "-L.jpg");
    case "tv": return url.replace("/medium_portrait/", "/original_untouched/");
    default:
      if (id.startsWith("apple:")) return url.replace("/400x400bb.", "/100x100bb.");
      return url.includes("/500x500-")
        ? url.replace("/500x500-", "/250x250-")
        : url.replace("/250x250-", "/500x500-");
  }
}

type Artwork = { data: Uint8Array; type: string };

// Open Library serves some covers through Internet Archive. Allow those hosts
// only after Open Library redirects. Never follow an unchecked Location.
async function readCover(item: Item, url: string, host: RegExp, signal: AbortSignal): Promise<Artwork> {
  for (let i = 0; i < 5; i++) {
    if (!trusted(url, host) &&
        !(i > 0 && item.category === "books" && trusted(url, /^(?:ia\d+(?:\.[a-z]+)?\.)?archive\.org$/))) break;
    const res = await fetch(url, { headers, signal, redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      const location = res.headers.get("location");
      if (!location) break;
      url = new URL(location, url).href;
      continue;
    }
    const type = res.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (!["image/jpeg", "image/png", "image/webp"].includes(type ?? "")) {
      await res.body?.cancel();
      break;
    }
    const data = await bytes(res, 3_000_000);
    if (data.length < 1024) break;
    const tag = (offset: number, text: string) => [...text].every((c, n) => data[offset + n] === c.charCodeAt(0));
    if ((type === "image/jpeg" && tag(0, "\xff\xd8\xff")) ||
        (type === "image/png" && tag(0, "\x89PNG\r\n\x1a\n")) ||
        (type === "image/webp" && tag(0, "RIFF") && tag(8, "WEBP"))) return { data, type };
    break;
  }
  throw Error("Artwork could not be verified");
}

async function verifiedCover(item: Item) {
  const host = artworkHost(item);
  if (!host || !valid(item)) throw Error("Artwork could not be verified");
  const signal = AbortSignal.timeout(7000);
  const candidates = new Set([item.artwork, alternateSize(item)]);
  if (item.external_id.startsWith("youtube:")) {
    const id = item.external_id.slice("youtube:".length);
    const source = new URL(item.artwork);
    // The provider hosts JPEG and WebP variants under separate paths.
    // Derive the alternate from the verified video ID, never the paste.
    if (source.pathname.startsWith("/vi/" + id + "/"))
      candidates.add(source.origin + "/vi_webp/" + id + "/hqdefault.webp");
    else if (source.pathname.startsWith("/vi_webp/" + id + "/"))
      candidates.add(source.origin + "/vi/" + id + "/hqdefault.jpg");
    else throw Error("Artwork could not be verified");
  }
  for (const artwork of candidates) {
    try {
      const image = await readCover(item, artwork, host, signal);
      return { artwork, image };
    } catch {
      if (signal.aborted) break;
    }
  }
  throw Error("Artwork could not be verified");
}

// Called only with server metadata, never a request URL or client Item.
export async function coverBytes(item: Item): Promise<Artwork> {
  return (await verifiedCover(item)).image;
}

function subtitle(...parts: (string | number | undefined)[]) {
  return parts.filter(x => typeof x === "string" || typeof x === "number").join(" · ").slice(0, 1000);
}

// Provider endpoints can return null entries, an error envelope or incomplete
// rows. Don't discard every usable title because one suggestion is malformed.
function rowsOf<T>(value: T[]): T[] {
  if (!Array.isArray(value)) throw Error("Catalog response unavailable");
  return value.filter(row => row && typeof row === "object");
}

function credits(values: string[] | undefined): string {
  return Array.isArray(values) ? values.filter(x => typeof x === "string").slice(0, 2).join(", ") : "";
}

type Film = { id: string; qid: string; y?: number; l: string; s?: string; i?: { imageUrl: string } };
async function imdb(category: "movies" | "games", term: string): Promise<Item[]> {
  const q = term.toLowerCase();
  const prefix = q.match(/^[a-z0-9]/)?.[0] || "x";
  const { d } = await json<{ d: Film[] }>(
    `https://v3.sg.media-imdb.com/suggestion/${prefix}/${encodeURIComponent(q)}.json`,
  );
  return rowsOf(d).filter(film => category === "games" ? film.qid === "videoGame" :
    ["movie", "short", "tvMovie", "video"].includes(film.qid)).map(film => ({
      category, external_id: film.id, title: film.l, subtitle: subtitle(film.y, film.s),
      artwork: typeof film.i?.imageUrl === "string" ? film.i.imageUrl.replace("._V1_.jpg", "._V1_UX400_.jpg") : "",
      url: `https://www.imdb.com/title/${film.id}/`,
    }));
}

type Show = { id: number; name: string; premiered?: string; image?: { medium: string; original?: string }; genres: string[] };
async function tvmaze(term: string, lookup: boolean): Promise<Item[]> {
  const host = "https://api.tvmaze.com";
  const shows = lookup ? [await json<Show>(`${host}/shows/${term}`)] :
    rowsOf(await json<{ show: Show }[]>(`${host}/search/shows?q=${encodeURIComponent(term)}`)).map(x => x.show);
  return rowsOf(shows).map(show => ({
    category: "tv", external_id: String(show.id), title: show.name,
    subtitle: subtitle(typeof show.premiered === "string" ? show.premiered.slice(0, 4) : undefined, credits(show.genres)),
    artwork: show.image?.medium || show.image?.original || "", url: `https://www.tvmaze.com/shows/${show.id}`,
  }));
}

type Book = { key: string; title: string; author_name?: string[]; first_publish_year?: number; cover_i?: number };
async function library(term: string, lookup: boolean): Promise<Item[]> {
  const q = lookup ? "key:/works/" + term : encodeURIComponent(term);
  const { docs } = await json<{ docs: Book[] }>(
    `https://openlibrary.org/search.json?q=${q}&fields=key,title,author_name,first_publish_year,cover_i&limit=${lookup ? 1 : 12}`,
  );
  return rowsOf(docs).filter(b => typeof b.cover_i === "number" && Number.isSafeInteger(b.cover_i) &&
    b.cover_i > 0 && typeof b.key === "string" && b.key.startsWith("/works/")).map(b => ({
    category: "books", external_id: b.key.slice(7), title: b.title,
    subtitle: subtitle(credits(b.author_name), b.first_publish_year),
    artwork: `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg?default=false`,
    url: `https://openlibrary.org${b.key}`,
  }));
}

type Apple = {
  kind?: string; trackId: number; trackName: string; artistName: string; trackViewUrl: string;
  collectionType?: string; collectionId: number; collectionName: string; collectionViewUrl: string;
  artworkUrl100?: string; releaseDate?: string;
};
async function apple(category: Audio, term: string, lookup: boolean): Promise<Item[]> {
  const kind = audio[category].apple;
  const path = lookup ? `lookup?id=${term.slice(6)}` :
    `search?term=${encodeURIComponent(term)}&entity=${kind}&limit=12`;
  const { results } = await json<{ results: Apple[] }>(`https://itunes.apple.com/${path}`);
  const album = category === "albums";
  return rowsOf(results).filter(r => album ? r.collectionType === "Album" && !r.kind : r.kind === kind).map(r => ({
    category, external_id: "apple:" + (album ? r.collectionId : r.trackId),
    title: album ? r.collectionName : r.trackName,
    subtitle: subtitle(r.artistName, category === "songs" ? r.collectionName : undefined,
      category !== "podcasts" && typeof r.releaseDate === "string" ? r.releaseDate.slice(0, 4) : undefined),
    artwork: typeof r.artworkUrl100 === "string" ? r.artworkUrl100.replace("100x100bb.", "400x400bb.") : "",
    url: album ? r.collectionViewUrl : r.trackViewUrl,
  })).filter(r => trusted(r.url, /^(?:music|podcasts|itunes)\.apple\.com$/));
}

type Deezer = {
  id: number; type: string; title: string; artist?: { name: string }; album?: { cover_medium: string; title: string };
  cover_medium?: string; picture_medium?: string;
};
async function deezer(category: Audio, term: string, lookup: boolean): Promise<Item[]> {
  const kind = audio[category].deezer;
  const host = "https://api.deezer.com";
  const rows = lookup ? [await json<Deezer>(`${host}/${kind}/${term}`)] :
    (await json<{ data: Deezer[] }>(`${host}/search/${kind}?q=${encodeURIComponent(term)}&limit=12`)).data;
  return rowsOf(rows).filter(r => r.type === kind).map(r => ({
    category, external_id: String(r.id), title: r.title, subtitle: subtitle(r.artist?.name, r.album?.title),
    artwork: r.album?.cover_medium || r.cover_medium || r.picture_medium || "",
    url: `https://www.deezer.com/${kind === "podcast" ? "show" : kind}/${r.id}`,
  }));
}

async function records(category: Category, term: string, lookup: boolean): Promise<Item[]> {
  switch (category) {
    case "movies":
    case "games": return imdb(category, term);
    case "tv": return tvmaze(term, lookup);
    case "books": return library(term, lookup);
    case "videos": return []; // Pasted links only. No public keyword endpoint.
    case "albums":
    case "songs":
    case "podcasts":
      // A direct lookup must never change provider. A keyword search can
      // still return Deezer matches if Apple returns no usable covers.
      if (lookup) return term.startsWith("apple:") ? apple(category, term, true) : deezer(category, term, true);
      try {
        const results = (await apple(category, term, false)).filter(valid);
        if (results.length) return results;
      } catch { /* try the other public catalog */ }
      return deezer(category, term, false);
    default: throw Error("Unknown catalog");
  }
}

function supported(category: Category, id: string) {
  return typeof id === "string" &&
    ((Object.prototype.hasOwnProperty.call(idPatterns, category) && idPatterns[category]!.test(id)) || isExtraId(category, id));
}

function valid(item: Item) {
  if (!allowedArtwork(item) ||
      typeof item.title !== "string" || !item.title.trim() || item.title.length > 1000 ||
      typeof item.subtitle !== "string" || item.subtitle.length > 1000 ||
      typeof item.url !== "string" || item.url.length > 4096) return false;
  if (isExtraId(item.category, item.external_id)) {
    try {
      const parsed = parseExtraLink(new URL(item.url));
      return parsed?.category === item.category && parsed.external_id === item.external_id;
    } catch { return false; }
  }
  // Non-Apple catalog references are generated above from typed IDs.
  return item.url.startsWith("https://");
}

export async function searchProvider(category: Category, query: string): Promise<Item[]> {
  const term = query.trim();
  if (!term || term.length > 160) throw Error("Invalid search");
  const rows = await records(category, term, false);
  return [...new Map(rows.filter(valid).map(r => [r.external_id, r])).values()].slice(0, 12);
}

export async function lookupProvider(category: Category, externalId: string): Promise<Item> {
  if (!supported(category, externalId)) throw Error("Invalid catalog ID");
  const item = isExtraId(category, externalId)
    ? await lookupExtra(category, externalId)
    : (await records(category, externalId, true)).find(r => r.external_id === externalId && valid(r));
  if (!item || item.category !== category || item.external_id !== externalId || !valid(item))
    throw Error("Title could not be confirmed");
  return item;
}

export async function verifyProvider(category: Category, externalId: string): Promise<Item> {
  const item = await lookupProvider(category, externalId);
  const { artwork } = await verifiedCover(item);
  return { ...item, artwork };
}
