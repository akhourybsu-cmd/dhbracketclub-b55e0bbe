// Server-to-server only. All game inputs come from the leased database snapshot.
import { drainQueue, rebuildReports, type Rpc } from "./worker.ts";
import { serveWorker } from "./handler.ts";

Deno.serve((req: Request) => {
  const origin = Deno.env.get("SUPABASE_URL"),
    key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const rpc: Rpc = async (name, args) => {
    if (!origin || !key) throw new Error("Missing server configuration");
    const response = await fetch(`${origin}/rest/v1/rpc/${name}`, {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    if (!response.ok)
      throw new Error(`Scheduled RPC returned ${response.status}`);
    const raw = await response.text();
    return raw ? JSON.parse(raw) : null;
  };
  return serveWorker(req, origin ? key : undefined, {
    redeem: (ticket) => rpc<boolean>("csf_redeem_wake", { p_ticket: ticket }),
    drain: () => drainQueue(rpc),
    rebuild: (fixture) => rebuildReports(rpc, fixture),
  });
});
