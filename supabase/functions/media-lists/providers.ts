// Only provider metadata crosses into the shared catalog. A pick contains a
// category and stable ID, never a client-supplied title or URL to fetch.
export type Category = "movies" | "tv" | "games" | "books" | "songs" | "albums" | "podcasts";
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

const idPatterns: Record<Category, RegExp> = {
  movies: /^tt\d{6,12}$/,
  games: /^tt\d{6,12}$/,
  tv: /^\d{1,14}$/,
  books: /^OL\d{1,14}W$/,
  songs: /^(?:apple:)?\d{1,15}$/,
  albums: /^(?:apple:)?\d{1,15}$/,
  podcasts: /^(?:apple:)?\d{1,15}$/,
};

function trusted(raw: string, host: RegExp) {
  if (typeof raw !== "string" || raw.length > 4096) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && host.test(url.hostname);
  } catch {
    return false;
  }
}

function artworkHost(item: Item) {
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

const headers = { "User-Agent": "Everlist/1.0 (https://dryhorse.app)" };

async function bytes(response: Response, limit: number): Promise<Uint8Array> {
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    throw Error("Catalog response unavailable");
  }
  const reader = response.body.getReader();
  const parts = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      throw Error("Catalog response too large");
    }
    parts.push(value);
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

async function json<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(5000) });
  return JSON.parse(new TextDecoder().decode(await bytes(response, 1_000_000)));
}

// Open Library serves some covers through Internet Archive. Revalidate each
// redirect instead of following an arbitrary Location from the public internet.
async function checkCover(item: Item) {
  let url = item.artwork;
  const signal = AbortSignal.timeout(7000);
  for (let i = 0; i < 5; i++) {
    if (!trusted(url, artworkHost(item)) &&
        !(item.category === "books" && trusted(url, /^(?:ia\d+(?:\.[a-z]+)?\.)?archive\.org$/))) break;
    const res = await fetch(url, { headers, signal, redirect: "manual" });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = new URL(location, url).href;
      continue;
    }
    const type = res.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const data = await bytes(res, 3_000_000);
    if (data.length < 1024) break;
    const tag = (offset: number, text: string) => [...text].every((c, n) => data[offset + n] === c.charCodeAt(0));
    if ((type === "image/jpeg" && tag(0, "\xff\xd8\xff")) ||
        (type === "image/png" && tag(0, "\x89PNG\r\n\x1a\n")) ||
        (type === "image/webp" && tag(0, "RIFF") && tag(8, "WEBP"))) return;
    break;
  }
  throw Error("Artwork could not be verified");
}

function subtitle(...parts: (string | number | undefined)[]) {
  return parts.filter(Boolean).join(" · ").slice(0, 1000);
}

type Film = { id: string; qid: string; y?: number; l: string; s?: string; i?: { imageUrl: string } };
async function imdb(category: "movies" | "games", term: string): Promise<Item[]> {
  const q = term.toLowerCase();
  const prefix = q.match(/^[a-z0-9]/)?.[0] || "x";
  const { d } = await json<{ d: Film[] }>(
    `https://v3.sg.media-imdb.com/suggestion/${prefix}/${encodeURIComponent(q)}.json`,
  );
  return d.filter(film => category === "games" ? film.qid === "videoGame" :
    ["movie", "short", "tvMovie", "video"].includes(film.qid)).map(film => ({
      category, external_id: film.id, title: film.l, subtitle: subtitle(film.y, film.s),
      artwork: film.i?.imageUrl?.replace("._V1_.jpg", "._V1_UX400_.jpg") || "",
      url: `https://www.imdb.com/title/${film.id}/`,
    }));
}

type Show = { id: number; name: string; premiered?: string; image?: { medium: string }; genres: string[] };
async function tvmaze(term: string, lookup: boolean): Promise<Item[]> {
  const host = "https://api.tvmaze.com";
  const shows = lookup ? [await json<Show>(`${host}/shows/${term}`)] :
    (await json<{ show: Show }[]>(`${host}/search/shows?q=${encodeURIComponent(term)}`)).map(x => x.show);
  return shows.map(show => ({
    category: "tv", external_id: String(show.id), title: show.name,
    subtitle: subtitle(show.premiered?.slice(0, 4), show.genres?.slice(0, 2).join(", ")),
    artwork: show.image?.medium || "", url: `https://www.tvmaze.com/shows/${show.id}`,
  }));
}

type Book = { key: string; title: string; author_name?: string[]; first_publish_year?: number; cover_i?: number };
async function library(term: string, lookup: boolean): Promise<Item[]> {
  const q = lookup ? "key:/works/" + term : encodeURIComponent(term);
  const { docs } = await json<{ docs: Book[] }>(
    `https://openlibrary.org/search.json?q=${q}&fields=key,title,author_name,first_publish_year,cover_i&limit=${lookup ? 1 : 12}`,
  );
  return docs.filter(b => Number(b.cover_i) > 0 && b.key.startsWith("/works/")).map(b => ({
    category: "books", external_id: b.key.slice(7), title: b.title,
    subtitle: subtitle(b.author_name?.slice(0, 2).join(", "), b.first_publish_year),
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
  return results.filter(r => album ? r.collectionType === "Album" && !r.kind : r.kind === kind).map(r => ({
    category, external_id: "apple:" + (album ? r.collectionId : r.trackId),
    title: album ? r.collectionName : r.trackName,
    subtitle: subtitle(r.artistName, category === "songs" ? r.collectionName : undefined,
      category !== "podcasts" ? r.releaseDate?.slice(0, 4) : undefined),
    artwork: r.artworkUrl100?.replace("100x100bb.", "400x400bb.") || "",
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
  return rows.filter(r => r.type === kind).map(r => ({
    category, external_id: String(r.id), title: r.title, subtitle: subtitle(r.artist?.name, r.album?.title),
    artwork: r.album?.cover_medium || r.cover_medium || r.picture_medium || "",
    url: `https://www.deezer.com/${kind === "podcast" ? "show" : kind}/${r.id}`,
  }));
}

function records(category: Category, term: string, lookup: boolean): Promise<Item[]> {
  switch (category) {
    case "movies":
    case "games": return imdb(category, term);
    case "tv": return tvmaze(term, lookup);
    case "books": return library(term, lookup);
    case "albums":
    case "songs":
    case "podcasts":
      // Keep search and starter records in one namespace. Deezer remains
      // available on Apple outages. Never change source on a direct lookup.
      if (lookup) return term.startsWith("apple:") ? apple(category, term, true) : deezer(category, term, true);
      return apple(category, term, false).catch(() => deezer(category, term, false));
    default: throw Error("Unknown catalog");
  }
}

function valid(item: Item) {
  return idPatterns[item.category].test(item.external_id) &&
    typeof item.title === "string" && item.title.trim().length > 0 && item.title.length <= 1000 &&
    trusted(item.artwork, artworkHost(item));
}

export async function searchProvider(category: Category, query: string): Promise<Item[]> {
  const term = query.trim();
  if (!term || term.length > 160) throw Error("Invalid search");
  const rows = await records(category, term, false);
  return [...new Map(rows.filter(valid).map(r => [r.external_id, r])).values()].slice(0, 12);
}

export async function verifyProvider(category: Category, externalId: string): Promise<Item> {
  if (!idPatterns[category]?.test(externalId)) throw Error("Invalid catalog ID");
  const rows = await records(category, externalId, true);
  const item = rows.find(r => r.external_id === externalId && valid(r));
  if (!item) throw Error("Title could not be confirmed");
  await checkCover(item);
  return item;
}
