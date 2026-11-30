// Compatibility for existing clients. The database owns the whole bracket transaction.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST" }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({ error: "Sign in to access playoffs" }, 401);

  const payload = await req.json().catch(() => null);
  if (typeof payload?.seasonId !== "string" || !payload.seasonId) return reply({ error: "A season ID is required" }, 400);

  try {
    const client = createClient(Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,
      { global: { headers: { Authorization: authorization } } });
    const { data, error } = await client.rpc("draft_advance_playoffs", { p_season_id: payload.seasonId });
    if (error) {
      const status = error.code === "42501" ? 403 : error.code === "PGRST301" ? 401 :
        error.code === "22P02" || error.code === "P0001" ? 400 : 500;
      return reply({ error: status === 500 ? "Could not update the playoff bracket" : error.message }, status);
    }
    return reply(data);
  } catch {
    return reply({ error: "Could not reach the playoff service" }, 503);
  }
});
