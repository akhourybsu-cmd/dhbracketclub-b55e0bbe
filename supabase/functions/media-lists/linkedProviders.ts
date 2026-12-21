// Exact-link providers only. Convert shares to IDs, then construct each official
// API request from scratch. Never send a member's pasted URL, token or player HTML.
import { json } from "./providerJson.ts";
import type { Category, Item } from "./providers.ts";

type Ref = Pick<Item, "category" | "external_id">;
const youtube = /^youtube:[A-Za-z0-9_-]{11}$/;
const vimeo = /^vimeo:[1-9]\d{0,13}$/;
const spotify = /^spotify:[A-Za-z0-9]{22}$/;
const episode = /^spotify-episode:[A-Za-z0-9]{22}$/;
const steam = /^steam:[1-9]\d{0,9}$/;

export function isExtraId(category: Category, id: string): boolean {
  if (typeof id !== "string") return false;
  switch (category) {
    case "videos": return youtube.test(id) || vimeo.test(id);
    case "games": return steam.test(id);
    case "songs":
    case "albums": return spotify.test(id);
    case "podcasts": return episode.test(id);
    default: return false;
  }
}

function ref(category: Category, id: string): Ref | null {
  return isExtraId(category, id) ? { category, external_id: id } : null;
}

function safeOrigin(url: URL) {
  return url.protocol === "https:" && !url.username && !url.password && !url.port;
}

export function parseExtraLink(url: URL): Ref | null {
  if (!safeOrigin(url)) return null;
  const { hostname, pathname, searchParams } = url;
  if (/^(?:www\.)?youtu\.be$/.test(hostname)) {
    return ref("videos", "youtube:" + (/^\/([\w-]+)\/?$/.exec(pathname)?.[1] ?? ""));
  }
  if (/^(?:(?:www|m|music)\.)?youtube\.com$/.test(hostname)) {
    const ids = searchParams.getAll("v");
    const id = /^\/watch\/?$/.test(pathname)
      ? (ids.length === 1 ? ids[0] : null)
      : /^\/(?:shorts|live|embed|v)\/([\w-]+)\/?$/.exec(pathname)?.[1];
    return id ? ref("videos", "youtube:" + id) : null;
  }
  if (/^(?:www\.)?youtube-nocookie\.com$/.test(hostname)) {
    const id = /^\/embed\/([\w-]+)\/?$/.exec(pathname)?.[1];
    return id ? ref("videos", "youtube:" + id) : null;
  }
  if (/^(?:www\.|player\.)?vimeo\.com$/.test(hostname)) {
    const pattern = hostname === "player.vimeo.com"
      ? /^\/video\/(\d+)\/?$/
      : /^\/(?:channels\/[\w-]+\/|groups\/[\w-]+\/videos\/|showcase\/\d+\/video\/)?(\d+)\/?$/;
    const id = pattern.exec(pathname)?.[1];
    return id ? ref("videos", "vimeo:" + id) : null;
  }
  if (hostname === "open.spotify.com") {
    // Show embeds identify the newest episode, not the show. Only accept
    // episode links so a saved pick has a stable title and cover.
    const m = /^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?(track|album|episode)\/([A-Za-z0-9]+)\/?$/.exec(pathname);
    if (!m) return null;
    if (m[1] === "episode") return ref("podcasts", "spotify-episode:" + m[2]);
    return ref(m[1] === "track" ? "songs" : "albums", "spotify:" + m[2]);
  }
  if (hostname === "store.steampowered.com") {
    const id = /^\/app\/(\d+)(?:\/[^/]+)?\/?$/.exec(pathname)?.[1];
    return id ? ref("games", "steam:" + id) : null;
  }
  return null;
}

export function extraArtHost(item: Item): RegExp | undefined {
  if (!isExtraId(item.category, item.external_id)) return;
  if (youtube.test(item.external_id)) return /^(?:i[1-4]?\.ytimg\.com|img\.youtube\.com)$/;
  if (vimeo.test(item.external_id)) return /^i\.vimeocdn\.com$/;
  if (steam.test(item.external_id)) return /^(?:shared|cdn|cdn2)(?:\.(?:akamai|cloudflare|fastly))?\.steamstatic\.com$/;
  return /^(?:i\.scdn\.co|image-cdn(?:-[a-z0-9]+)?\.spotifycdn\.com)$/;
}

type Embed = {
  provider_name: string;
  title: string;
  author_name?: string;
  thumbnail_url: string;
  video_id?: number;
  iframe_url?: string;
  type: string;
};
type AppDetails = Record<string, {
  success: boolean;
  data?: {
    steam_appid: number;
    type: string;
    name: string;
    developers?: string[];
    release_date?: { date?: string };
    header_image: string;
  };
}>;

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function verified(item: Item): Item | null {
  if (!item.title || item.title.length > 1000 || !item.artwork || item.artwork.length > 4096) return null;
  const id = item.external_id.split(":")[1];
  try {
    const url = new URL(item.artwork);
    if (!safeOrigin(url) || !extraArtHost(item)?.test(url.hostname)) return null;
    if (youtube.test(item.external_id) &&
        !["/vi/", "/vi_webp/"].some(path => url.pathname.startsWith(path + id + "/"))) return null;
    if (steam.test(item.external_id) && !url.pathname.includes("/steam/apps/" + id + "/")) return null;
    return item;
  } catch {
    return null;
  }
}

export async function lookupExtra(category: Category, external_id: string): Promise<Item | null> {
  if (!isExtraId(category, external_id)) return null;
  const id = external_id.split(":")[1];
  const key = { category, external_id };
  if (steam.test(external_id)) {
    const result = await json<AppDetails>("https://store.steampowered.com/api/appdetails?appids=" + id + "&l=english");
    const app = result?.[id]?.data;
    if (!result?.[id]?.success || app?.type !== "game" || String(app.steam_appid) !== id) return null;
    const year = clean(app.release_date?.date).match(/\b\d{4}\b/)?.[0];
    const developer = clean(app.developers?.[0]);
    return verified({ ...key, title: clean(app.name), subtitle: [year, developer].filter(Boolean).join(" · ").slice(0, 1000),
      artwork: clean(app.header_image), url: "https://store.steampowered.com/app/" + id + "/" });
  }
  if (category === "videos") {
    const yt = youtube.test(external_id);
    const url = yt ? "https://www.youtube.com/watch?v=" + id : "https://vimeo.com/" + id;
    const api = yt ? "https://www.youtube-nocookie.com/oembed" : "https://vimeo.com/api/oembed.json";
    const video = await json<Embed>(api + "?url=" + encodeURIComponent(url) + (yt ? "&format=json" : ""));
    if (video?.type !== "video" || video.provider_name !== (yt ? "YouTube" : "Vimeo")) return null;
    if (!yt && String(video.video_id) !== id) return null;
    return verified({ ...key, url, title: clean(video.title), subtitle: clean(video.author_name).slice(0, 1000),
      artwork: clean(video.thumbnail_url) });
  }

  const type = category === "songs" ? "track" : category === "albums" ? "album" : "episode";
  const path = "/" + type + "/" + id;
  const url = "https://open.spotify.com" + path;
  const audio = await json<Embed>("https://open.spotify.com/oembed?url=" + encodeURIComponent(url));
  if (audio?.provider_name !== "Spotify" || (audio.type !== "rich" && audio.type !== "video")) return null;
  // Validate the provider's exact resource ID. Never return or render embed markup.
  if (!audio.iframe_url || !URL.canParse(audio.iframe_url)) return null;
  const iframe = new URL(audio.iframe_url);
  if (!safeOrigin(iframe) || iframe.hostname !== "open.spotify.com" ||
      !["/embed" + path, "/embed" + path + "/video"].includes(iframe.pathname)) return null;
  return verified({ ...key, url, title: clean(audio.title), artwork: clean(audio.thumbnail_url),
    subtitle: clean(audio.author_name).slice(0, 1000) || (type === "episode" ? "Spotify episode" : "Spotify") });
}
