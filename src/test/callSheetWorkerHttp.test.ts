import { describe, expect, it, vi } from "vitest";
import { serveWorker } from "../../supabase/functions/call-sheet-worker/handler";

const ticket = "b6af493a-c013-407e-9659-52b5b1c69e23";
const makeOps = () => ({
  redeem: vi.fn().mockResolvedValue(true),
  drain: vi.fn().mockResolvedValue({ written: 2, completed: 1, failed: 0 }),
  rebuild: vi.fn().mockResolvedValue(true),
});
const post = (headers: Record<string, string>, body = "{}") =>
  new Request("http://worker.local", { method: "POST", headers, body });
describe("official football worker entry point", () => {
  it("identifies the deployed engine without claiming or waking a fixture", async () => {
    const ops = makeOps();
    const probe = await serveWorker(new Request("http://worker.local"), "service-test", ops);
    expect(probe.status).toBe(405);
    expect(probe.headers.get("X-Call-Sheet-Engine")).toBe("4");
    expect(probe.headers.get("X-Call-Sheet-Credits")).toBe("roster-validated");
    expect(ops.redeem).not.toHaveBeenCalled();
    expect(ops.drain).not.toHaveBeenCalled();
  });
  it("restricts a privileged run to the service role or a redeemed ticket", async () => {
    const ops = makeOps();
    expect(
      (
        await serveWorker(
          post({ Authorization: "Bearer member-token" }),
          "service-test",
          ops,
        )
      ).status,
    ).toBe(401);
    expect((await serveWorker(post({}), undefined, ops)).status).toBe(503);
    expect(ops.redeem).not.toHaveBeenCalled();
    expect(ops.drain).not.toHaveBeenCalled();
    ops.redeem.mockResolvedValueOnce(false);
    expect(
      (await serveWorker(post({ "x-csf-wake": ticket }), "service-test", ops))
        .status,
    ).toBe(401);
    expect(
      (await serveWorker(post({ "x-csf-wake": ticket }), "service-test", ops))
        .status,
    ).toBe(200);
    expect(ops.drain).toHaveBeenCalledTimes(1);
  });
  it("admits only the explicit operator repair command and never accepts official results", async () => {
    const ops = makeOps(),
      action = JSON.stringify({ action: "rebuild-report", fixture: ticket });
    expect(
      (
        await serveWorker(
          post({ "x-csf-wake": ticket }, action),
          "service-test",
          ops,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await serveWorker(
          post({ Authorization: "Bearer service-test" }, action),
          "service-test",
          ops,
        )
      ).status,
    ).toBe(200);
    for (const body of [
      '{"score":1}',
      "not-json",
      "null",
      '{"action":"rebuild-report","fixture":"bad"}',
    ]) {
      expect(
        (
          await serveWorker(
            post({ Authorization: "Bearer service-test" }, body),
            "service-test",
            ops,
          )
        ).status,
      ).toBe(400);
    }
    expect(ops.rebuild).toHaveBeenCalledTimes(1);
    expect(ops.drain).not.toHaveBeenCalled();
  });
  it("keeps storage failures and frozen inputs out of HTTP responses", async () => {
    const ops = makeOps();
    ops.drain.mockRejectedValueOnce(new Error("private play name"));
    const response = await serveWorker(
      post({ Authorization: "Bearer service-test" }),
      "service-test",
      ops,
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "The queue will retry" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
