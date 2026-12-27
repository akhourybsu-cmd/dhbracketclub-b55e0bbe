import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // ── Cron secret gate (invoked by pg_cron only) ──
  const expected = Deno.env.get("CRON_SHARED_SECRET");
  const provided = req.headers.get("x-cron-secret") || "";
  if (!expected || provided !== expected) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);


    const { data, error } = await supabase.rpc("lockbox_reminders_v1");
    if (error) throw error;
    let targets = 0;
    for (const group of data ?? []) {
      if (!group.members?.length) continue;
      const result = await fetch(`${supabaseUrl}/functions/v1/send-push-notification`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-cron-secret": expected },
        body: JSON.stringify({
          type: "lockbox",
          title: "Vaultbound · Your club round is open",
          message: "Set a lock for friends to crack before midnight Eastern.",
          url: "/vaultbound?mode=club&tab=mylock",
          tag: "dh-lockbox-reminder",
          target_user_ids: group.members,
          club_id: group.club_id,
        }),
      });
      if (!result.ok) throw new Error("Club reminder could not be delivered");
      targets += group.members.length;
    }
    return new Response(JSON.stringify({ ok: true, targets }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Lockbox reminder error", error);
    return new Response(JSON.stringify({ error: "Could not send reminders" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
