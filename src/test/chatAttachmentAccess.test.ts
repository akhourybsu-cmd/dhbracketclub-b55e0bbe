import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  buildPrivateAttachmentUrl, createChatAttachmentAccess, PRIVATE_BUCKET, publicAttachmentAccess,
} from "@/lib/chatAttachments";
import { QUERY_TIMEOUT_MS } from "@/lib/asyncGuards";

const { sign, bucket } = vi.hoisted(() => {
  const sign = vi.fn();
  return { sign, bucket: vi.fn(() => ({ createSignedUrl: sign })) };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: bucket } } }));

const path = "member/file.pdf";
const url = buildPrivateAttachmentUrl(path, "Club plans (final).pdf");
const response = (signedUrl: string) => ({ data: { signedUrl }, error: null });

beforeEach(() => { sign.mockReset(); bucket.mockClear(); });
afterEach(() => { vi.useRealTimers(); });

it("shares pending signatures across cards and rechecks access in each new member or club scope", async () => {
  sign.mockResolvedValueOnce(response("first")).mockResolvedValueOnce(response("next"));
  const first = createChatAttachmentAccess();
  const other = createChatAttachmentAccess();
  expect(await Promise.all([first.resolve(url), first.resolve(buildPrivateAttachmentUrl(path))])).toEqual(["first", "first"]);
  expect(await first.resolve(url)).toBe("first");
  expect(await other.resolve(url)).toBe("next");
  expect(bucket).toHaveBeenCalledWith(PRIVATE_BUCKET);
  expect(sign.mock.calls).toEqual([[path, 3600], [path, 3600]]);
  expect(await publicAttachmentAccess.resolve(url)).toBeNull();
  expect(await publicAttachmentAccess.resolve("https://example.com/legacy.jpg")).toBe("https://example.com/legacy.jpg");
});

it("retries a failed or timed-out signature and renews before expiry", async () => {
  vi.useFakeTimers();
  sign.mockRejectedValueOnce(new Error("disconnected"))
    .mockImplementationOnce(() => new Promise(() => {}))
    .mockResolvedValueOnce(response("recovered"))
    .mockResolvedValueOnce(response("renewed"));
  const access = createChatAttachmentAccess();
  expect(await access.resolve(url)).toBeNull();
  const pending = access.resolve(url);
  await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS);
  expect(await pending).toBeNull();
  expect(await access.resolve(url)).toBe("recovered");
  await vi.advanceTimersByTimeAsync(56 * 60_000);
  expect(await access.resolve(url)).toBe("renewed");
});

it("discards an old signing response after retrying a broken link", async () => {
  let release!: (value: ReturnType<typeof response>) => void;
  sign.mockReturnValueOnce(new Promise(resolve => { release = resolve; }))
    .mockResolvedValueOnce(response("replacement"));
  const access = createChatAttachmentAccess();
  const first = access.resolve(url);
  await Promise.resolve();
  access.invalidate(url);
  expect(await access.resolve(url)).toBe("replacement");
  release(response("stale"));
  expect(await first).toBeNull();
  expect(await access.resolve(url)).toBe("replacement");
});
