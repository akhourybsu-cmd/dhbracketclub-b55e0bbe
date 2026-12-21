import { alternateSize, type Category, type Item } from '../../../supabase/functions/media-lists/providers.ts';
import catalog from '../../../supabase/functions/media-lists/starters.json' with { type: 'json' };

export type { Category, Item };
export type Entry = Item & {
  entry_id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  score: number;
  review: string;
  updated_at: string;
};
export const starters = catalog as Item[];
export const keyOf = (item: Item) => item.category + '/' + item.external_id;

export const labels = {
  movie: 'Movies', tv: 'TV Shows', book: 'Books', game: 'Video Games',
  song: 'Songs', album: 'Albums', podcast: 'Podcasts', video: 'Videos',
};
export type Kind = keyof typeof labels;
export type Filter = Kind | 'all';
export const kinds = Object.keys(labels) as Kind[];
export const singular = {
  movie: 'Movie', tv: 'TV Show', book: 'Book', game: 'Video Game',
  song: 'Song', album: 'Album', podcast: 'Podcast', video: 'Video',
};
export const providers = {
  movie: 'IMDb', game: 'IMDb', tv: 'TVmaze', book: 'Open Library',
  song: 'Deezer', album: 'Deezer', podcast: 'Deezer', video: 'YouTube',
};
export const categoryOf: Record<Kind, Category> = {
  movie: 'movies', game: 'games', tv: 'tv', book: 'books',
  song: 'songs', album: 'albums', podcast: 'podcasts', video: 'videos',
};
const kindOf = new Map(kinds.map(kind => [categoryOf[kind], kind]));

export type Media = {
  id: string;
  kind: Kind;
  title: string;
  year: string;
  by: string;
  image: string;
  link: string;
  album: string;
};
export type Person = { id: string; name: string; avatar: string | null; bio: string };
export type Rating = {
  pick: string;
  person: string;
  score: number;
  review: string;
  created?: number;
  updated: number;
};
export type Library = { me: Person; people: Person[]; ratings: Rating[]; media: Media[] };

export function providerName(m: Media) {
  const id = m.id.slice(m.kind.length + 1);
  if (id.startsWith("vimeo:")) return "Vimeo";
  if (id.startsWith("steam:")) return "Steam";
  if (/^spotify(?:-episode)?:/.test(id)) return "Spotify";
  if (m.id.startsWith(m.kind + '-apple:')) {
    return m.kind === 'podcast' ? 'Apple Podcasts' : 'Apple Music';
  }
  return providers[m.kind];
}

const yearFirst = (kind: Kind) => kind === 'tv' || kind === 'movie' || kind === 'game' || kind === 'video';
const isYear = (text: string) => /^\d{4}$/.test(text);

// Keep the storage key intact, including the source prefix on Apple releases.
// Only presentation splits the existing subtitle into year, creator and album.
export function toMedia(item: Item): Media {
  const kind = kindOf.get(item.category);
  if (!kind) throw Error('Unknown media category');
  const parts = item.subtitle.split(' · ');
  let year = '';
  if (yearFirst(kind)) {
    if (isYear(parts[0])) year = parts.shift()!;
  } else if (kind !== 'podcast' && (kind !== 'song' || item.external_id.startsWith('apple:'))) {
    if (isYear(parts[parts.length - 1])) year = parts.pop()!;
  }
  const by = kind === 'song' ? parts.shift() || '' : parts.join(' · ');
  return {
    id: kind + '-' + item.external_id, kind, title: item.title, year, by,
    album: kind === 'song' ? parts.join(' · ') : '', image: item.artwork, link: item.url,
  };
}

export function fromMedia(m: Media): Item {
  const prefix = m.kind + '-';
  if (!m.id.startsWith(prefix) || m.id === prefix) throw Error('Select a verified title');
  const parts = yearFirst(m.kind) ? [m.year, m.by] : [m.by, m.album, m.year];
  return {
    category: categoryOf[m.kind], external_id: m.id.slice(prefix.length),
    title: m.title, subtitle: parts.filter(Boolean).join(' · '), artwork: m.image, url: m.link,
  };
}

// Shared URLs sometimes come with a caption. Resolve only the link, never the
// caption, and keep unsupported links out of third-party keyword searches.
export function mediaLink(input: string) {
  const match = input.match(/(?:https?:\/\/|\bwww\.)[^\s<>"']+/i)?.[0]
    ?? input.match(/^(?:[\w-]+\.)+[a-z]{2,}\/\S+$/i)?.[0];
  if (!match) return null;
  const url = match.replace(/[.,;)\]}]+$/, "");
  return /^https?:\/\//i.test(url) ? url : "https://" + url;
}

export function norm(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{Mark}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function matches(m: Media, search: string) {
  const text = norm([m.title, m.by, m.year, m.album].join(' '));
  return norm(search).split(' ').every(word => text.includes(word));
}

export const scoreLabel = (tenths: number) => (tenths / 10).toFixed(1);
export function parseScore(text: string) {
  const value = text.trim().replace(',', '.');
  return /^(?:[0-9](?:\.\d)?|10(?:\.0)?|\.\d)$/.test(value) ? Math.round(Number(value) * 10) : null;
}

export function ranked(rows: Rating[], catalog: Map<string, Media>) {
  return [...rows].sort((a, b) => b.score - a.score ||
    (catalog.get(a.pick)?.title ?? '').localeCompare(catalog.get(b.pick)?.title ?? '') ||
    a.pick.localeCompare(b.pick));
}

export function place(rows: Rating[], score: number) {
  return 1 + rows.filter(row => row.score > score).length;
}

export function mean(rows: Rating[]) {
  return rows.length ? scoreLabel(Math.round(rows.reduce((sum, row) => sum + row.score, 0) / rows.length)) : '—';
}

// Retry a different resolution only for the very same provider artwork.
export function alternateImage(m: Media) {
  return alternateSize(fromMedia(m));
}
