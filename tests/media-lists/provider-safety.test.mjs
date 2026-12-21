import { test } from "node:test";
import assert from "node:assert/strict";
import { searchProvider, verifyProvider } from "../../supabase/functions/media-lists/providers.ts";

const imageUrl = "https://m.media-amazon.com/images/M/poster.jpg";
const movie = { id: "tt1234567", qid: "movie", l: "It", y: 2017, i: { imageUrl } };

test("catalog verification rejects arbitrary URLs, mismatched IDs and other media types", async t => {
  const requests = t.mock.method(globalThis, "fetch", () => Response.json({ d: [movie] }));
  await assert.rejects(verifyProvider("movies", "https://example.org/"), /Invalid catalog ID/);
  await assert.rejects(verifyProvider("tv", "1?x=2"), /Invalid catalog ID/);
  assert.equal(requests.mock.callCount(), 0);
  await assert.rejects(verifyProvider("movies", "tt7654321"), /could not be confirmed/);
  await assert.rejects(verifyProvider("games", movie.id), /could not be confirmed/);
  assert.equal(requests.mock.callCount(), 2);
});

test("suggestions preserve the selected title, deduplicate and exclude untrusted or missing art", async t => {
  t.mock.method(globalThis, "fetch", () => Response.json({ d: [
    movie, movie, { ...movie, id: "tt4567890", i: null },
    { ...movie, id: "tt9876543", i: { imageUrl: "https://m.media-amazon.com.example.org/cover.jpg" } },
  ] }));
  const items = await searchProvider("movies", "it");
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "It");
  assert.equal(items[0].external_id, movie.id);
});

test("cover verification blocks untrusted redirects, mislabeled images and tiny placeholder responses", async t => {
  const responses = [
    new Response(null, { status: 302, headers: { location: "https://example.org/image" } }),
    new Response("<html>".repeat(300), { headers: { "content-type": "image/jpeg" } }),
    new Response(new Uint8Array([255, 216, 255]), { headers: { "content-type": "image/jpeg" } }),
  ];
  const requests = t.mock.method(globalThis, "fetch", url =>
    url === imageUrl ? responses.shift() : Response.json({ d: [movie] }));
  for (let i = 0; i < 3; i++) {
    await assert.rejects(verifyProvider("movies", movie.id), /Artwork could not be verified/);
  }
  assert.equal(requests.mock.callCount(), 6);
});

test("audio fallback and lookup stay in the same namespace", async t => {
  const track = {
    id: 42, type: "track", title: "Sun", artist: { name: "Singer" },
    album: { title: "Stars", cover_medium: "https://cdn-images.dzcdn.net/images/cover/a.jpg" },
  };
  const cover = new Uint8Array(1300);
  cover.set([255, 216, 255]);
  const requests = t.mock.method(globalThis, "fetch", url => {
    if (url.startsWith("https://itunes.apple.com/")) return new Response(null, { status: 503 });
    if (url === track.album.cover_medium) return new Response(cover, { headers: { "content-type": "image/jpeg" } });
    if (url === "https://api.deezer.com/track/42") return Response.json(track);
    if (url === "https://api.deezer.com/search/track?q=sun&limit=12") return Response.json({ data: [track] });
    assert.fail("Unexpected provider");
  });
  const [item] = await searchProvider("songs", "sun");
  assert.equal(item.external_id, "42");
  assert.deepEqual(item, await verifyProvider("songs", item.external_id));
  await assert.rejects(verifyProvider("songs", "apple:42"), /unavailable/);
  assert.equal(requests.mock.callCount(), 5);
});
