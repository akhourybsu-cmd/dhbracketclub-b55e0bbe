import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { handleMedia } from "./handler.ts";
import { resolveLink } from "./links.ts";
import { searchProvider, verifyProvider, lookupProvider, coverBytes, type Item } from "./providers.ts";
import starters from "./starters.json" with { type: "json" };

const url = Deno.env.get("SUPABASE_URL")!;
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const catalog = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);
const starterItems = starters as Item[];

Deno.serve(request => handleMedia(request, {
  async authorize(token, clubId) {
    const member = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      ...options, global: { headers: { Authorization: "Bearer " + token } },
    });
    const auth = await member.auth.getUser(token);
    if (auth.error && (!auth.error.status || auth.error.status >= 500)) throw auth.error;
    if (!auth.data.user || auth.error) return 401;
    const gate = await member.rpc("media_lists_access", { p_club_id: clubId }).abortSignal(AbortSignal.timeout(8000));
    if (gate.error) throw gate.error;
    return gate.data === true ? 200 : 403;
  },
  search: searchProvider,
  resolve: resolveLink,
  async cover(item) {
    // If a bundled thumbnail failed, rehydrate the same ID from its source.
    return coverBytes(item.artwork.startsWith("/everlist/")
      ? await lookupProvider(item.category, item.external_id) : item);
  },
  async lookup(category, id) {
    return starterItems.find(item => item.category === category && item.external_id === id)
      ?? await lookupProvider(category, id);
  },
  async registered(category, id) {
    const { data, error } = await catalog.from("media_lists_catalog").select("external_id")
      .eq("category", category).eq("external_id", id).abortSignal(AbortSignal.timeout(8000)).maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },
  async verify(category, id) {
    return starterItems.find(item => item.category === category && item.external_id === id)
      ?? await verifyProvider(category, id);
  },
  async register(item) {
    const { error } = await catalog.from("media_lists_catalog")
      .upsert(item, { onConflict: "category,external_id", ignoreDuplicates: true }).abortSignal(AbortSignal.timeout(8000));
    if (error) throw error;
  },
}));
