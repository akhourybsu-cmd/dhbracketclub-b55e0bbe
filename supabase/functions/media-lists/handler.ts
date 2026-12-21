import type { Category, Item } from "./providers.ts";

const categories = new Set(["movies", "tv", "books", "games", "songs", "albums", "podcasts"]);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
type Services = {
  authorize(token: string, clubId: string): Promise<401 | 403 | 200>;
  search(category: Category, query: string): Promise<Item[]>;
  registered(category: Category, id: string): Promise<boolean>;
  verify(category: Category, id: string): Promise<Item>;
  register(item: Item): Promise<void>;
};
const respond = (status: number, body: object) => Response.json(body, { status, headers });

export async function handleMedia(request: Request, services: Services) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return respond(405, { error: "Use POST" });
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return respond(401, { error: "Sign in to DH Club" });
  if (Number(request.headers.get("content-length")) > 4096) return respond(413, { error: "Request too large" });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.club_id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.club_id)
    || !categories.has(body.category)) return respond(400, { error: "Invalid club or category" });
  try {
    const status = await services.authorize(token, body.club_id);
    if (status !== 200) return respond(status, { error: "Everlist is unavailable for this account" });
    const { category, action, external_id: id } = body;
    if (action === "search" && typeof body.query === "string") {
      const query = body.query.trim();
      if (query.length >= 2 && query.length <= 100) {
        return respond(200, { items: (await services.search(category, query)).slice(0, 20) });
      }
    }
    if (action === "verify" && typeof id === "string" && /^[\w:-]{1,100}$/.test(id)) {
      if (!await services.registered(category, id)) {
        // A search result is only a suggestion. Neither client metadata nor an arbitrary URL
        // is accepted as a catalog entry.
        const item = await services.verify(category, id);
        if (item.category !== category || id !== item.external_id || !item.title || !item.artwork)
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
