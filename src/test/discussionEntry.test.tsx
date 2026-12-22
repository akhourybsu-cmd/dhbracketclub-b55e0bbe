import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("framer-motion", () => ({
  useReducedMotion: () => false,
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  motion: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement> & Record<string, unknown>) => {
      const dom = { ...props };
      for (const key of ["initial", "animate", "exit", "transition", "variants"]) delete dom[key];
      return <div {...dom}>{children}</div>;
    },
  },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "fixture-member" } }),
}));
const feed = vi.hoisted(() => ({
  club: "club-a",
  apps: ["feed", "posts"],
  requests: [] as string[],
  filters: [] as [string, string, unknown][],
  responses: {} as Record<string, unknown[]>,
}));
vi.mock("@/contexts/ClubContext", () => ({
  useClub: () => ({ club: { id: feed.club }, isClubAdmin: false }),
}));
vi.mock("@/hooks/useClubAssets", () => ({
  useClubAssets: () => ({
    installedAssets: ["feed", "posts", "draft-arena", "polls", "events"].map(slug => ({
      asset: { slug }, enabled: feed.apps.includes(slug), visible_to_members: slug !== "events",
    })),
  }),
}));
vi.mock("@/hooks/useSoundEffect", () => ({
  useSoundEffect: () => ({ play: vi.fn() }),
}));
vi.mock("@/hooks/useRealtimeSubscription", () => ({
  useActivityFeedUpdates: () => {},
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      feed.requests.push(table);
      const filter = (key: string, value: unknown) => {
        feed.filters.push([table, key, value]);
        return query;
      };
      const query = {
        select: () => query,
        order: () => query,
        limit: () => query,
        in: filter,
        eq: filter,
        then: (resolve: (value: { data: unknown[]; error: null }) => unknown) =>
          Promise.resolve({ data: feed.responses[table] ?? [], error: null }).then(resolve),
      };
      return query;
    },
  },
}));
import FeedPage from "@/pages/FeedPage";
import PostsPage from "@/pages/PostsPage";

function Location() {
  return <output data-testid="route">{useLocation().pathname}</output>;
}
function setup(route: string) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Location />
      <Routes>
        <Route path="/feed" element={<FeedPage />} />
        <Route path="/posts" element={<PostsPage />} />
        <Route path="/posts/create" element={<PostsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  feed.club = "club-a";
  feed.apps = ["feed", "posts"];
  feed.requests = [];
  feed.filters = [];
  feed.responses = {};
});
afterEach(cleanup);
describe("connected discussion entry", () => {
  it("keeps only the current club's visible activity and never fetches hidden discussions", async () => {
    feed.apps = ["feed", "events", "polls"];
    const item = { created_at: new Date().toISOString(), club_id: "club-a", target_type: "poll", target_id: "one" };
    feed.responses.activity_feed = [
      { ...item, id: "a", event_type: "poll_created", metadata: { question: "Dinner?" } },
      { ...item, id: "b", event_type: "draft_created", metadata: { topic: "Draft room" } },
      { ...item, id: "c", event_type: "event_created", metadata: { title: "Hidden dinner" } },
      { ...item, id: "d", event_type: "post_created", metadata: { title: "Hidden post" } },
      { ...item, id: "e", event_type: "poll_created", club_id: "club-b", metadata: { question: "Elsewhere?" } },
    ];
    const renderFeed = () => <MemoryRouter initialEntries={["/feed"]}><FeedPage /></MemoryRouter>;
    const view = render(renderFeed());
    expect(await screen.findByRole("link", { name: /Dinner\?/ })).toHaveAttribute("href", "/polls/one");
    expect(screen.queryByText(/discussion|post|draft|hidden|elsewhere/i)).toBeNull();
    expect(feed.requests).toEqual(["activity_feed"]);
    expect(feed.filters).toContainEqual(["activity_feed", "club_id", "club-a"]);
    expect(feed.filters).toContainEqual(["activity_feed", "event_type", ["poll_created", "poll_voted", "member_joined"]]);
    feed.club = "club-b";
    view.rerender(renderFeed());
    expect(screen.queryByText(/Dinner\?/)).toBeNull();
    expect(await screen.findByRole("link", { name: /Elsewhere\?/ })).toBeVisible();
    feed.apps = ["feed"];
    view.rerender(renderFeed());
    expect(screen.queryByText(/Elsewhere\?/)).toBeNull();
    expect(await screen.findByText("No activity yet")).toBeVisible();
    expect(screen.queryByText(/discussion|post/i)).toBeNull();
  });

  it("keeps discussions and their reply counts scoped to the selected club", async () => {
    feed.responses.posts = [
      { id: "test", title: "Club A post", club_id: "club-a", created_at: new Date().toISOString() },
      { id: "other", title: "Club B post", club_id: "club-b", created_at: new Date().toISOString() },
    ];
    setup("/feed");
    expect(await screen.findByText("Club A post")).toBeVisible();
    expect(screen.queryByText("Club B post")).toBeNull();
    expect(feed.filters).toContainEqual(["posts", "club_id", "club-a"]);
    expect(feed.filters).toContainEqual(["post_comments", "club_id", "club-a"]);
    expect(feed.filters).toContainEqual(["post_comments", "post_id", ["test"]]);
  });
  it("opens the real composer from the activity feed Post link", async () => {
    setup("/feed");
    fireEvent.click(screen.getByRole("link", { name: "Post" }));
    expect(
      await screen.findByRole("textbox", { name: "Discussion title" }),
    ).toBeVisible();
    expect(
      screen.getByRole("textbox", { name: "Discussion message" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Post Discussion" }),
    ).toBeDisabled();
    expect(screen.getByTestId("route")).toHaveTextContent("/posts/create");
  });
  it("opens a direct create URL and returns to Discussions when dismissed", async () => {
    setup("/posts/create");
    expect(
      screen.getByRole("textbox", { name: "Discussion title" }),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Close new discussion" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("textbox", { name: "Discussion title" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId("route")).toHaveTextContent("/posts");
    fireEvent.click(screen.getAllByRole("button", { name: "New Post" })[0]);
    expect(
      await screen.findByRole("textbox", { name: "Discussion title" }),
    ).toBeVisible();
  });
});
