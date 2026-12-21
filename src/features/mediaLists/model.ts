import { BookOpen, Clapperboard, Disc3, Gamepad2, Layers, Music2, Podcast, Tv } from 'lucide-react';
import type { Category, Item } from '../../../supabase/functions/media-lists/providers.ts';
import catalog from '../../../supabase/functions/media-lists/starters.json';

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
export const categories = {
  all: ['All', Layers],
  movies: ['Movies', Clapperboard],
  tv: ['TV', Tv],
  games: ['Games', Gamepad2],
  books: ['Books', BookOpen],
  songs: ['Songs', Music2],
  albums: ['Albums', Disc3],
  podcasts: ['Podcasts', Podcast],
} as const;
export type Filter = keyof typeof categories;

// One introduction to each shelf, without repeating a title across adaptations.
export const sampler = (Object.keys(categories) as Filter[]).reduce<Item[]>((items, category) => {
  const choice = starters.find(item => item.category === category && !items.some(other => other.title === item.title));
  if (choice) items.push(choice);
  return items;
}, []);
export const keyOf = (item: Item) => item.category + '/' + item.external_id;
export const formatScore = (tenths: number) => (tenths / 10).toFixed(1);
export function parseScore(text: string) {
  const value = text.trim().replace(',', '.');
  return /^(?:[0-9](?:\.\d)?|10(?:\.0)?)$/.test(value) ? Math.round(Number(value) * 10) : null;
}

export function ranked(entries: Entry[]) {
  const list = [...entries].sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)
    || keyOf(a).localeCompare(keyOf(b)));
  let rank = 0;
  return list.map((entry, index) => {
    if (!index || entry.score !== list[index - 1].score) rank = index + 1;
    return { ...entry, rank };
  });
}

const normalize = (s: string) => s.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase();

export function matches(category: Category, query: string, live: Item[], existing: Item[]) {
  const term = normalize(query.trim());
  const unique = new Map<string, Item>();
  for (const item of [...starters, ...existing]) {
    if (item.category === category && normalize(item.title + ' ' + item.subtitle).includes(term)) {
      unique.set(keyOf(item), item);
    }
  }
  for (const item of live) {
    if (item.category === category && !unique.has(keyOf(item))) unique.set(keyOf(item), item);
  }
  return [...unique.values()];
}
