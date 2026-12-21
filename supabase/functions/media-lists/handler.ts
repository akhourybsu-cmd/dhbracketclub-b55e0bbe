import type { Category, Item } from "./providers.ts";

const categories: Category[] = ["movies", "tv", "books", "games", "songs", "albums", "podcasts", "videos"];
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "X-Everlist-Catalog": "3",
  "Access-Control-Expose-Headers": "X-Everlist-Art-Type",
  "X-Content-Type-Options": "nosniff",
};
type Services = {
  authorize(token: string, clubId: string): Promise<401 | 403 | 200>;
  search(category: Category, query: string): Promise<Item[]>;
  resolve(query: string): Promise<Pick<Item, "category" | "external_id"> | null>;
  lookup(category: Category, id: string): Promise<Item>;
  cover(item: Item): Promise<{ data: Uint8Array; type: string }>;
  registered(category: Category, id: string): Promise<boolean>;
  verify(category: Category, id: string): Promise<Item>;
  register(item: Item): Promise<void>;
};
const validId = (id: unknown): id is string => typeof id === "string" && /^[\w:-]{1,100}$/.test(id);
const sameRelease = (item: Item, category: Category, id: string) =>
  item.category === category && item.external_id === id && !!item.title && !!item.artwork;
const respond = (status: number, body: object) => Response.json(body, { status, headers });

// One authorized request covers all shelves. Keep the number of provider
// queries and the contribution from each shelf fixed. An outage on one
// source should not hide verified suggestions from the other sources.
async function searchAll(services: Services, query: string) {
  // Public videos resolve from links. Text search only queries searchable providers.
  const results = await Promise.allSettled(categories.filter(c => c !== "videos").map(async category => {
    const rows = await services.search(category, query);
    const picks = new Map<string, Item>();
    for (const row of rows) {
      if (row.category === category && !picks.has(row.external_id)) picks.set(row.external_id, row);
      if (picks.size === 4) break;
    }
    return [...picks.values()];
  }));
  return {
    items: results.flatMap(result => result.status === "fulfilled" ? result.value : []),
    partial: results.some(result => result.status === "rejected"),
  };
}

export async function handleMedia(request: Request, services: Services) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return respond(405, { error: "Use POST" });
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return respond(401, { error: "Sign in to DH Club" });
  if (Number(request.headers.get("content-length")) > 4096) return respond(413, { error: "Request too large" });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.club_id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.club_id)
    || !(categories.includes(body.category) || (body.category === "all" && ["search","resolve"].includes(body.action)))) return respond(400, { error: "Invalid club or category" });
  try {
    const status = await services.authorize(token, body.club_id);
    if (status !== 200) return respond(status, { error: "Everlist is unavailable for this account" });
    const { category, action, external_id: id } = body;
    // Resolve by canonical provider ID only. Never forward a pasted URL to text
    // search or read an image address supplied by a browser.
    if (action === "resolve" && typeof body.query === "string" && body.query.length <= 2048) {
      const ref = await services.resolve(body.query.trim());
      if (!ref || !categories.includes(ref.category) || !validId(ref.external_id)) return respond(200, { items: [] });
      const item = await services.lookup(ref.category, ref.external_id);
      if (!sameRelease(item, ref.category, ref.external_id)) return respond(422, { error: "Release could not be verified" });
      return respond(200, { items: [item] });
    }
    if (action === "artwork" && validId(id)) {
      const item = await services.lookup(category, id);
      if (!sameRelease(item, category, id)) return respond(422, { error: "Artwork unavailable" });
      const { data, type } = await services.cover(item);
      // supabase-js decodes octet-stream as a Blob, but image/* as text.
      return new Response(new Uint8Array(data), { headers: {
        ...headers, "Content-Type": "application/octet-stream", "X-Everlist-Art-Type": type,
      } });
    }
    if (action === "search" && typeof body.query === "string" && !/https?:\/\//i.test(body.query)) {
      const query = body.query.trim();
      if (query.length >= 2 && query.length <= 100) {
        if (category === "all") return respond(200, await searchAll(services, query));
        return respond(200, { items: (await services.search(category, query)).slice(0, 20) });
      }
    }
    if (action === "verify" && validId(id)) {
      if (!await services.registered(category, id)) {
        // A search result is only a suggestion. Neither client metadata nor an arbitrary URL
        // is accepted as a catalog entry.
        const item = await services.verify(category, id);
        if (!sameRelease(item, category, id))
          return respond(422, { error: "Release could not be verified" });
        await services.register(item);
      }
      return respond(200, { ok: true });
    }
    return respond(400, { error: "Check the release or search term" });
  } catch {
    return respond(503, { error: "Couldn’t verify the catalog right now. Try again." });
  }
}
