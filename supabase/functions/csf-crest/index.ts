import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { decodeCrest, encodeCrest } from "./png.ts";
import { checkPng, fitCrest, MAX_CREST_BYTES } from "./normalize.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info, x-csf-season, x-csf-team",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(status: number, message: string) {
  return Response.json({ message }, { status, headers: cors });
}
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const settings = { auth: { persistSession: false, autoRefreshToken: false } };
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return reply(405, "Use POST.");
  const season = request.headers.get("x-csf-season") || "",
    team = request.headers.get("x-csf-team") || "";
  const authorization = request.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return reply(401, "Sign in to change your crest.");
  if (!uuid.test(season) || !uuid.test(team)) return reply(400, "Choose a franchise.");
  if (request.headers.get("content-type")?.split(";")[0] !== "image/png")
    return reply(415, "Choose a PNG image.");
  if (Number(request.headers.get("content-length")) > MAX_CREST_BYTES)
    return reply(413, "Choose a PNG up to 512 KB.");
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const member = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      ...settings,
      global: { headers: { Authorization: authorization } },
    });
    const { data: auth, error: authError } = await member.auth.getUser(authorization.slice(7));
    if (authError || !auth.user) return reply(401, "Sign in to change your crest.");
    const stream = request.body?.getReader();
    if (!stream) return reply(400, "Choose a PNG image.");
    const buffer = new Uint8Array(MAX_CREST_BYTES);
    let length = 0;
    for (;;) {
      const chunk = await stream.read();
      if (chunk.done) break;
      if (length + chunk.value.length > MAX_CREST_BYTES) {
        await stream.cancel();
        return reply(413, "Choose a PNG up to 512 KB.");
      }
      buffer.set(chunk.value, length);
      length += chunk.value.length;
    }
    const bytes = buffer.subarray(0, length);
    try {
      checkPng(bytes);
    } catch (e) {
      return reply(422, e instanceof Error ? e.message : "Invalid PNG.");
    }
    const ticket = await member.rpc("csf_begin_crest", { p_season: season, p_team: team });
    if (ticket.error) return reply(403, ticket.error.message);
    let source;
    try {
      source = decodeCrest(bytes);
    } catch {
      return reply(422, "This PNG could not be decoded.");
    }
    if (!source.data.some((v: number, i: number) => i % 4 === 3 && v > 20))
      return reply(422, "This image is fully transparent.");
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, settings);
    const files: string[] = [];
    const bucket = admin.storage.from("csf-crests");
    for (const [filename, side] of [
      ["thumb.png", 64],
      ["mark.png", 256],
    ] as const) {
      const path = ticket.data.prefix + "/" + filename;
      const data = fitCrest(source.data, source.width, source.height, side);
      const png = encodeCrest(data, side, side);
      const { error } = await bucket.upload(path, png, { contentType: "image/png", upsert: false });
      if (error) {
        if (files.length) await bucket.remove(files);
        return reply(503, "Could not store your crest. Try again.");
      }
      files.push(path);
    }
    const publish = await admin.rpc("csf_finish_crest", { p_asset: ticket.data.id, p_user: auth.user.id });
    if (publish.error)
      return reply(409, "Could not attach the crest. Check whether enrollment is still open.");
    return reply(200, "Crest saved.");
  } catch {
    return reply(503, "Crest service unavailable. Try again.");
  }
});
