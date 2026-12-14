import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { QUERY_TIMEOUT_MS, withTimeout } from "@/lib/asyncGuards";

const category = z.enum(["feature", "improvement", "bug"]);
const status = z.enum(["new", "reviewing", "planned", "done", "closed"]);
const page = z.object({
  items: z.array(z.object({
    id: z.string(), app_slug: z.string(), app_name: z.string(), category,
    details: z.string(), status, created_at: z.string(),
    author_name: z.string(), club_name: z.string(),
  })),
  apps: z.array(z.object({ slug: z.string(), name: z.string() })),
  has_more: z.boolean(),
});

export type RequestCategory = z.infer<typeof category>;
export type RequestStatus = z.infer<typeof status>;
export type AppRequest = z.infer<typeof page>["items"][number];
export type RequestScope = "mine" | "club" | "platform";
export type Filters = { app: string; category: string; status: string };
export type RequestDraft = { app: string; category: RequestCategory; details: string };
export const categories = { feature: "New feature", improvement: "Improve", bug: "Bug" } satisfies Record<RequestCategory, string>;
export const statuses = { new: "New", reviewing: "In review", planned: "Planned", done: "Done", closed: "Closed" } satisfies Record<RequestStatus, string>;
export const detailsLimit = 3000;

// Narrow extension until these functions are in the generated Supabase schema.
interface Calls {
  submit_app_request_v1: { p_club_id: string; p_request_id: string; p_app_slug: string; p_category: RequestCategory; p_details: string };
  list_app_requests_v1: { p_club_id: string | null; p_scope: RequestScope; p_app_slug: string | null; p_category: string | null; p_status: string | null; p_before: string | null };
  review_app_request_v1: { p_request_id: string; p_expected: RequestStatus; p_status: RequestStatus };
}
type RequestClient = {
  rpc<K extends keyof Calls>(name: K, args: Calls[K]): PromiseLike<{ data: unknown; error: {code?: string} | null }>;
};

async function call<K extends keyof Calls>(name: K, args: Calls[K]) {
  const client = supabase as unknown as RequestClient;
  const { data, error } = await withTimeout(client.rpc(name, args), QUERY_TIMEOUT_MS, "App requests");
  if (error) throw error;
  return data;
}

export async function submitRequest(clubId: string, id: string, draft: RequestDraft) {
  const result = await call("submit_app_request_v1", {
    p_club_id: clubId, p_request_id: id, p_app_slug: draft.app,
    p_category: draft.category, p_details: draft.details.trim(),
  });
  if (result !== id) throw new Error("Unconfirmed submission");
}

export async function listRequests(clubId: string | null, scope: RequestScope, filters: Filters, before: string | null) {
  return page.parse(await call("list_app_requests_v1", {
    p_club_id: clubId, p_scope: scope, p_app_slug: filters.app || null,
    p_category: filters.category || null, p_status: filters.status || null, p_before: before,
  }));
}

export async function reviewRequest(item: AppRequest, next: RequestStatus) {
  await call("review_app_request_v1", { p_request_id: item.id, p_expected: item.status, p_status: next });
}

export function errorCode(error: unknown) {
  return error && typeof error === "object" && "code" in error ? error.code : null;
}
