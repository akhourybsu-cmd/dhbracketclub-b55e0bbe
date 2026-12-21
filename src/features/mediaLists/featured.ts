import { starters, toMedia, type Rating, type Media } from "./model";

const originals = starters.map(item => toMedia(item));
export const local = new Map<string, Media>(originals.map(m => [m.id, m]));

export const features = [
  {
    id: "movie-tt15239678",
    art: "dune",
    meta: "Denis Villeneuve",
    credit: "https://www.traveler.es/articulos/dune-parte-dos-donde-se-rodo",
  },
  {
    id: "game-tt10562854",
    art: "6",
    meta: "FromSoftware",
    credit: "https://store.steampowered.com/app/1245620/",
  },
  {
    id: "tv-44933",
    art: "severance",
    meta: "Apple TV",
    credit: "https://www.tvmaze.com/shows/44933/severance/gallery",
  },
  {
    id: "game-tt6161168",
    art: "8",
    meta: "Rockstar Games",
    credit: "https://store.steampowered.com/app/1174180/",
  },
];
// Curated releases use the canonical provider of the existing club entry.
// Keep remasters and alternate album releases distinct from the original.
const order = [
  "movie-tt0816692",
  "game-tt10562854",
  "tv-44933",
  "book-OL21745884W",
  "movie-tt0245429",
  "game-tt6161168",
  "album-344137457",
  "tv-169",
  "movie-tt15239678",
  "podcast-1523",
  "song-138547415",
  "movie-tt6751668",
  "game-tt3253986",
  "book-OL82563W",
  "album-12114240",
  "tv-54198",
  "book-OL20150260W",
  "song-908604612",
  "movie-tt1856101",
  "book-OL893414W",
  "movie-tt0468569",
  "album-14880659",
  "game-tt9459718",
  "tv-23470",
  "podcast-apple:152249110",
  "book-OL27482W",
  "movie-tt3783958",
  "album-662648981",
  "game-tt3810192",
  "tv-16149",
  "podcast-15397",
  "song-138539157",
  "movie-tt6710474",
  "song-4091937401",
  "game-tt5838588",
  "book-OL4321141W",
  "podcast-2101202",
  "movie-tt2582802",
  "album-apple:268443092",
  "tv-2993",
  "game-tt10949454",
];
const byId = new Set([...order, ...local.keys()]);
export const curated = Array.from(byId, id => local.get(id)).filter((m): m is Media => !!m);

// The entries RPC is already club-scoped. Use its most recently updated ratings,
// giving different reviewers a turn before a single prolific member fills the deck.
export function spotlightPicks(rows: Rating[], viewer: string) {
  const people = new Set<string>(), seen = new Set<string>();
  const picks: Rating[] = [], more: Rating[] = [];
  for (const row of rows) {
    if (row.person === viewer || seen.has(row.pick)) continue;
    seen.add(row.pick);
    if (people.has(row.person)) {
      if (more.length < 5) more.push(row);
    } else {
      people.add(row.person);
      picks.push(row);
      if (picks.length === 6) break;
    }
  }
  return picks.concat(more.slice(0, 6 - picks.length));
}
