import { ENGINE_VERSION } from "../_shared/call-sheet/state.ts";

type Counters = { written: number; completed: number; failed: number };
interface Operations {
  redeem(ticket: string): Promise<boolean>;
  drain(): Promise<Counters>;
  rebuild(fixture: string): Promise<boolean>;
}
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const reply = (body: unknown, status: number) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Call-Sheet-Engine": String(ENGINE_VERSION),
      "X-Call-Sheet-Credits": "roster-validated",
    },
  });

export async function serveWorker(
  req: Request,
  key: string | undefined,
  ops: Operations,
) {
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  if (!key) return reply({ error: "Worker is unconfigured" }, 503);
  const authorization = req.headers.get("Authorization") ?? "";
  const operator =
    authorization.length === key.length + 7 &&
    authorization === `Bearer ${key}`;
  const ticket = req.headers.get("x-csf-wake") ?? "";
  if (!operator && !uuid.test(ticket))
    return reply({ error: "Worker credentials required" }, 401);
  try {
    if (!operator && !(await ops.redeem(ticket)))
      return reply({ error: "Wake ticket expired" }, 401);
    const text = await req.text();
    if (text.length > 1024)
      return reply({ error: "Invalid worker command" }, 400);
    let command: Record<string, unknown>;
    try {
      command = text ? JSON.parse(text) : {};
    } catch {
      return reply({ error: "Invalid worker command" }, 400);
    }
    if (!command || typeof command !== "object" || Array.isArray(command))
      return reply({ error: "Invalid worker command" }, 400);
    if (command.action === "rebuild-report") {
      if (!operator)
        return reply({ error: "Operator credentials required" }, 403);
      if (
        Object.keys(command).length !== 2 ||
        typeof command.fixture !== "string" ||
        !uuid.test(command.fixture)
      )
        return reply({ error: "Invalid fixture" }, 400);
      const restored = await ops.rebuild(command.fixture);
      return reply({ restored }, restored ? 200 : 404);
    }
    if (Object.keys(command).length)
      return reply({ error: "Unknown operation" }, 400);
    const counters = await ops.drain();
    if (counters.failed) console.warn("Call Sheet worker retried", counters);
    return reply(counters, counters.failed ? 503 : 200);
  } catch {
    // RPC errors can contain private inputs. Keep the HTTP response generic.
    return reply({ error: "The queue will retry" }, 503);
  }
}
