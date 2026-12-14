import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppRequestsPage from "@/pages/AppRequestsPage";
import { QUERY_TIMEOUT_MS } from "@/lib/asyncGuards";

const clubId = "11111111-1111-4111-8111-111111111111";
const memberId = "22222222-2222-4222-8222-222222222222";
const session = vi.hoisted(() => ({ admin: false, platform: false, rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: session.rpc } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: memberId }, loading: false }) }));
vi.mock("@/contexts/ClubContext", () => ({
  useClub: () => ({
    club: { id: clubId, name: "Home" }, loading: false,
    isClubAdmin: session.admin || session.platform, isAppAdmin: session.platform, isPlatformOwner: false,
  }),
}));

function install(name: string, slug: string, enabled = true, visible = true) {
  return {
    club_id: clubId, enabled, visible_to_members: visible,
    asset: { id: slug, name, slug, category: "social", icon_name: "MessageSquareText", is_active: true },
  };
}
vi.mock("@/hooks/useClubAssets", () => ({
  useClubAssets: () => {
    const installedAssets = [
      install("Chat", "chat"), install("Polls", "polls"), install("Feed", "feed", false),
      install("Lore", "lore", true, false), install("Vacancy", "vacancy", true, false),
    ];
    return {
      installedAssets, loading: false, installedAssetsFailed: false, refresh: vi.fn(),
      isInstalled: (slug: string) => installedAssets.some(a => a.asset.slug === slug && a.enabled),
      isVisible: (slug: string) => installedAssets.some(a => a.asset.slug === slug && a.enabled && a.visible_to_members),
    };
  },
}));

const row = {
  id: "33333333-3333-4333-8333-333333333333", app_slug: "chat", app_name: "Chat", author_name: "River",
  club_name: "Home", status: "new", category: "bug", details: "Reactions disappear after refresh.",
  created_at: "2026-12-14T02:30:00Z", reviewed_at: null,
};
const inbox = (status = "new") => ({
  data: { items: [{ ...row, status }], apps: [{ slug: "chat", name: "Chat" }], has_more: false },
  error: null,
});
const send = () => screen.getByRole("button", { name: "Send request" });
const draft = () => screen.getByRole("textbox", { name: /Your request/i });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

function mount(platform = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}>
    <MemoryRouter><AppRequestsPage platform={platform} /></MemoryRouter>
  </QueryClientProvider>);
}

async function pickChat() {
  click("Choose an app");
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.queryByText("Feed")).toBeNull();
  expect(dialog.queryByText("Vacancy")).toBeNull();
  expect(dialog.getByText("Polls")).toBeVisible();
  if (!session.admin) expect(dialog.queryByText("Lore")).toBeNull();
  fireEvent.change(dialog.getByPlaceholderText("Search apps"), { target: { value: "chat" } });
  await waitFor(() => expect(dialog.queryByText("Polls")).toBeNull());
  fireEvent.click(dialog.getByText("Chat"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

const scroll = HTMLElement.prototype.scrollIntoView;
beforeEach(() => {
  session.admin = session.platform = false;
  session.rpc.mockReset();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  HTMLElement.prototype.scrollIntoView = scroll;
});

describe("app change requests", () => {
  it("searches the enabled member apps, submits a categorized request, and opens personal history", async () => {
    session.rpc.mockImplementation(async (op, args) => op === "submit_app_request_v1"
      ? { data: args.p_request_id, error: null } : inbox());
    mount();
    expect(screen.queryByRole("button", { name: "Inbox" })).toBeNull();
    expect(send()).toBeDisabled();
    await pickChat();
    fireEvent.change(draft(), { target: { value: "   " } });
    expect(send()).toBeDisabled();
    click("Bug");
    fireEvent.change(draft(), { target: { value: row.details } });
    fireEvent.click(send());
    expect(await screen.findByRole("article")).toHaveTextContent(row.details);
    expect(session.rpc).toHaveBeenCalledWith("submit_app_request_v1", {
      p_club_id: clubId, p_request_id: expect.any(String), p_app_slug: "chat", p_category: "bug", p_details: row.details,
    });
    expect(session.rpc).toHaveBeenCalledWith("list_app_requests_v1", expect.objectContaining({ p_club_id: clubId, p_scope: "mine" }));
    expect(screen.queryByLabelText("Status for Chat")).toBeNull();
  });

  it("appends speech to typed text and waits for review before sending", async () => {
    vi.stubGlobal("SpeechRecognition", class {
      onresult: (event: object) => void;
      onend: () => void;
      start() {
        this.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "a bookmark button" } }] });
      }
      stop() { this.onend(); }
    });
    mount();
    await pickChat();
    fireEvent.change(draft(), { target: { value: "Add" } });
    click("Dictate");
    expect(screen.getByRole("button", { name: "Stop dictation to send" })).toBeDisabled();
    click("Stop dictation");
    expect(draft()).toHaveValue("Add a bookmark button");
    expect(send()).toBeEnabled();
    expect(session.rpc).not.toHaveBeenCalled();
  });

  it("keeps the text and reuses the same request ID if the first response never arrives", async () => {
    session.rpc.mockImplementationOnce(() => new Promise(() => {}))
      .mockImplementation(async (op, args) => op === "submit_app_request_v1"
        ? { data: args.p_request_id, error: null } : inbox());
    mount();
    await pickChat();
    fireEvent.change(draft(), { target: { value: row.details } });
    vi.useFakeTimers();
    fireEvent.click(send());
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
    await act(async () => { await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS + 1); });
    vi.useRealTimers();
    expect(draft()).toHaveValue(row.details);
    expect(send()).toBeEnabled();
    fireEvent.click(send());
    await screen.findByRole("article");
    const writes = session.rpc.mock.calls.filter(([op]) => op === "submit_app_request_v1");
    expect(writes).toHaveLength(2);
    expect(writes[1][1].p_request_id).toBe(writes[0][1].p_request_id);
  });

  it("lets club admins filter their own inbox and review with the previous status", async () => {
    session.admin = true;
    let status = "new";
    session.rpc.mockImplementation(async (op, args) => {
      if (op === "review_app_request_v1") {
        status = args.p_status;
        return { data: null, error: null };
      }
      return inbox(status);
    });
    mount();
    click("Inbox");
    expect(await screen.findByRole("article")).toHaveTextContent(row.details);
    fireEvent.change(screen.getByLabelText("Filter by app"), { target: { value: "chat" } });
    await waitFor(() => expect(session.rpc).toHaveBeenCalledWith("list_app_requests_v1",
      expect.objectContaining({ p_club_id: clubId, p_scope: "club", p_app_slug: "chat" })));
    fireEvent.change(await screen.findByLabelText("Status for Chat"), { target: { value: "planned" } });
    await waitFor(() => expect(session.rpc).toHaveBeenCalledWith("review_app_request_v1", {
      p_request_id: row.id, p_expected: "new", p_status: "planned",
    }));
    await waitFor(() => expect(screen.getByLabelText("Status for Chat")).toHaveValue("planned"));
  });

  it("hides the club inbox after a refresh reports revoked permissions", async () => {
    session.admin = true;
    session.rpc.mockResolvedValueOnce(inbox()).mockResolvedValue({ data: null, error: { code: "42501" } });
    mount();
    click("Inbox");
    await screen.findByRole("article");
    click("Refresh");
    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer have access/i);
    expect(screen.queryByText(row.details)).toBeNull();
    expect(screen.queryByLabelText("Filter by app")).toBeNull();
  });

  it("uses the platform inbox scope from the Admin Portal", async () => {
    session.platform = true;
    session.rpc.mockResolvedValue(inbox());
    mount(true);
    expect(await screen.findByRole("article")).toHaveTextContent(row.details);
    expect(session.rpc).toHaveBeenCalledWith("list_app_requests_v1",
      expect.objectContaining({ p_club_id: null, p_scope: "platform" }));
  });
});
