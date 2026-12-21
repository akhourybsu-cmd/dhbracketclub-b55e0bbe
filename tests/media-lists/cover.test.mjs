import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allowedArtwork, coverBytes, lookupProvider, searchProvider, verifyProvider,
} from "../../supabase/functions/media-lists/providers.ts";

const base = {
  category: "movies", external_id: "tt1234567", title: "Movie", subtitle: "",
  url: "https://www.imdb.com/title/tt1234567/",
  artwork: "https://m.media-amazon.com/images/M/movie._V1_UX400_.jpg",
};
const movie = {
  qid: "movie", id: base.external_id, l: base.title,
  i: { imageUrl: base.artwork.replace("_UX400_", "_") },
};
const book = {
  category: "books", external_id: "OL123W", title: "Book", subtitle: "",
  url: "https://openlibrary.org/works/OL123W",
  artwork: "https://covers.openlibrary.org/b/id/101-M.jpg?default=false",
};
const art = (bytes, type = "image/jpeg") =>
  new Response(bytes, { headers: { "Content-Type": type } });
const jpg = new Uint8Array(1536);
jpg.set([255, 216, 255]);

test("an unavailable thumbnail falls back to the same artwork, persisting the verified size", async t => {
  const requests = t.mock.method(globalThis, "fetch", (url, opts) => {
    if (url.startsWith("https://v3.sg.media-imdb.com/")) return Response.json({d:[movie]});
    assert.equal(opts.redirect, "manual");
    assert.ok(opts.signal instanceof AbortSignal);
    if (url === base.artwork) return new Response(null, {status:404});
    assert.equal(url, movie.i.imageUrl);
    return art(jpg);
  });
  const item = await lookupProvider(base.category, base.external_id);
  assert.equal(requests.mock.callCount(), 1, "lookup should not download image bytes");
  assert.deepEqual(item, base);
  const verified = await verifyProvider(base.category, base.external_id);
  assert.deepEqual(verified, { ...base, artwork: movie.i.imageUrl });
  assert.equal(requests.mock.callCount(), 4);
  assert.deepEqual(await coverBytes(verified), {data:jpg, type:"image/jpeg"});
});

test("only the right category and ID namespace may request a provider's artwork", async t => {
  const requests = t.mock.method(globalThis, "fetch", () => assert.fail("unexpected request"));
  for (const item of [
    { ...base, category:"books" },
    { ...base, category:"videos" },
    { ...base, artwork:"/everlist/demo.webp" },
    { ...base, artwork:"http://m.media-amazon.com/s.jpg" },
    { ...base, artwork:"https://m.media-amazon.com:444/s.jpg" },
    { ...base, artwork:"https://name@m.media-amazon.com/s.jpg" },
    { ...base, artwork:"https://m.media-amazon.com.example.org/s.jpg" },
    { ...base, artwork:"https://m.media-amazon.com\\evil.example.org/s.jpg" },
    { ...book, artwork:"https://archive.org/download/cover.jpg" },
    { ...base, category:"videos", external_id:"youtube:abcdefghijk" },
  ]) {
    assert.equal(allowedArtwork(item), false);
    await assert.rejects(coverBytes(item), /Artwork/);
  }
  assert.equal(allowedArtwork(base), true);
  assert.equal(allowedArtwork(book), true);
  assert.equal(requests.mock.callCount(), 0);
});

test("each artwork redirect is revalidated, with a short cap even on trusted hosts", async t => {
  const hops = [];
  const single = {...base, artwork:movie.i.imageUrl};
  let target = "https://static.tvmaze.com/cover.jpg";
  t.mock.method(globalThis, "fetch", (url, options) => {
    hops.push(url);
    assert.equal(options.redirect, "manual");
    return new Response(null, {status:302, headers:{location:target}});
  });
  await assert.rejects(coverBytes(single));
  assert.deepEqual(hops, [single.artwork]);
  target = "/loop.jpg";
  hops.length = 0;
  await assert.rejects(coverBytes(single));
  assert.equal(hops.length, 5);
  assert.equal(hops[4], "https://m.media-amazon.com/loop.jpg");
});

test("Open Library may redirect to Internet Archive, but that grant is confined to the book request", async t => {
  const target = "https://ia801001.us.archive.org/cover.jpg";
  t.mock.method(globalThis, "fetch", url => url === target
    ? art(jpg, "image/jpeg; version=1")
    : new Response(null, {status:307, headers:{location:target}}));
  assert.deepEqual(await coverBytes(book), {data:jpg, type:"image/jpeg"});
  await assert.rejects(coverBytes(base), /Artwork/);
});

test("never relay HTML, spoofed formats or oversized artwork, even with no declared length", async t => {
  const single = {...base, artwork:movie.i.imageUrl};
  const oversized = new Uint8Array(3_000_001);
  oversized.set(jpg);
  const invalid = [
    art(jpg, "text/html"), art(jpg, "image/webp"), art(jpg, "image/svg+xml"),
    art("<html>".repeat(400)), art(jpg.slice(0, 5)),
    new Response(jpg, {headers:{"content-length":"3000001","content-type":"image/jpeg"}}),
    art(oversized),
  ];
  t.mock.method(globalThis, "fetch", () => invalid.shift());
  while (invalid.length) await assert.rejects(coverBytes(single), /Artwork/);
});

test("malformed suggestions do not suppress valid releases, and a search without any Apple art tries Deezer", async t => {
  const track = {
    id: 42, type: "track", title: "Sun", artist: { name: "Singer" },
    album: { title: "Stars", cover_medium: "https://cdn-images.dzcdn.net/images/cover/a.jpg" },
  };
  const requests = t.mock.method(globalThis, "fetch", url => {
    const host = new URL(url).hostname;
    if (host === "v3.sg.media-imdb.com") return Response.json({d:[
      null, { ...movie, i:{ imageUrl:1 } }, { ...movie, id:"tt3456789", l:null }, movie,
    ]});
    if (host === "itunes.apple.com") return Response.json({results:[
      null, { kind:"song", trackId:55, trackName:"Sun", artworkUrl100:42, releaseDate:{} },
    ]});
    if (host === "api.deezer.com") return Response.json({data:[null, track]});
    assert.fail("unexpected request");
  });
  assert.deepEqual(await searchProvider("movies", "Movie"), [base]);
  assert.equal((await searchProvider("songs", "Sun"))[0].external_id,"42");
  await assert.rejects(lookupProvider("songs","apple:55"), /Title could not be confirmed/);
  assert.deepEqual(await searchProvider("videos", "Sun"), []);
  assert.equal(requests.mock.callCount(),4);
});

test("a YouTube oEmbed can fall back only to an alternate size of the same video thumbnail", async t => {
  const id = "aBc_DEf-123";
  const image = "https://i.ytimg.com/vi/" + id + "/";
  const embed = { type:"video", provider_name:"YouTube", title:"Feature",
    author_name:"Director", thumbnail_url:image+"hqdefault.jpg" };
  const requests = t.mock.method(globalThis, "fetch", url => {
    if (url.startsWith("https://www.youtube-nocookie.com/oembed?")) return Response.json(embed);
    if (url === image+"hqdefault.jpg") return new Response(null,{status:503});
    if (url === image+"mqdefault.jpg") return art(jpg);
    throw Error("unexpected fetch");
  });
  const verified = await verifyProvider("videos","youtube:"+id);
  assert.equal(verified.external_id,"youtube:"+id);
  assert.equal(verified.artwork,image+"mqdefault.jpg");
  assert.equal(verified.url,"https://www.youtube.com/watch?v="+id);
  assert.equal(requests.mock.callCount(),3);
});

test("the video artwork relay tries the matching WebP thumbnail when both JPEG variants fail", async t => {
  const origin = "https://i.ytimg.com";
  const id = "aBc_DEf-123";
  const item = { ...base, category:"videos", external_id:"youtube:"+id,
    artwork:origin+"/vi/"+id+"/hqdefault.jpg", url:"https://www.youtube.com/watch?v="+id };
  const webp = new Uint8Array(1333);
  webp.set(new TextEncoder().encode("RIFF0000WEBP"));
  const calls = [];
  t.mock.method(globalThis, "fetch", url => {
    calls.push(url);
    if (url === origin+"/vi_webp/"+id+"/hqdefault.webp") return art(webp, "image/webp");
    return new Response(null, {status:404});
  });
  assert.deepEqual(await coverBytes(item), {type:"image/webp", data:webp});
  assert.deepEqual(calls, [item.artwork, origin+"/vi/"+id+"/mqdefault.jpg", origin+"/vi_webp/"+id+"/hqdefault.webp"]);
  await assert.rejects(coverBytes({...item, artwork:origin+"/vi/abcdefghijk/hqdefault.jpg"}));
  assert.equal(calls.length,3);
});
