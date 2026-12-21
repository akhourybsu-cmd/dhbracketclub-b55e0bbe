import { test } from "node:test";
import assert from "node:assert/strict";
import { isExtraId, lookupExtra, parseExtraLink } from "../../supabase/functions/media-lists/linkedProviders.ts";
import { verifyProvider } from "../../supabase/functions/media-lists/providers.ts";

const yt = "a_B-cD01234";
const spotify = "4cOdK2wGLETKBW3PvgPWqT";
const movie = {
  type: "video", provider_name: "YouTube", title: " Me at the zoo ", author_name: "jawed",
  thumbnail_url: "https://i.ytimg.com/vi/" + yt + "/hqdefault.jpg", html: "discarded",
};

test("video, game and audio shares map to stable keys without timestamps, tracking or fragments", () => {
  const cases = [
    ["videos", "youtube:" + yt, [
      "www.youtube.com/watch?t=46&v=" + yt + "&list=other",
      "m.youtube.com/shorts/" + yt + "?si=abc",
      "youtu.be/" + yt + "?t=300#fragment",
      "youtube.com/live/" + yt,
      "music.youtube.com/watch?v=" + yt,
      "www.youtube-nocookie.com/embed/" + yt,
    ]],
    ["videos", "vimeo:76979871", [
      "vimeo.com/76979871", "player.vimeo.com/video/76979871?autoplay=1",
      "www.vimeo.com/channels/staffpicks/76979871", "vimeo.com/groups/news/videos/76979871/",
    ]],
    ["games", "steam:620", ["store.steampowered.com/app/620/", "store.steampowered.com/app/620/Portal_2/?l=english"]],
    ["songs", "spotify:" + spotify, ["open.spotify.com/intl-fr/track/" + spotify + "?si=secret"]],
    ["albums", "spotify:" + spotify, ["open.spotify.com/album/" + spotify]],
    ["podcasts", "spotify-episode:" + spotify, ["open.spotify.com/embed/episode/" + spotify]],
  ];
  for (const [category, external_id, links] of cases) {
    assert.ok(isExtraId(category, external_id));
    for (const link of links)
      assert.deepEqual(parseExtraLink(new URL("https://" + link)), { category, external_id });
  }
});

test("rejects unsupported paths, invalid IDs and mismatched categories before any network request", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("unexpected lookup"));
  for (const link of [
    "http://youtu.be/" + yt, "https://m.youtube.com:444/shorts/" + yt,
    "https://name@www.youtube.com/watch?v=" + yt, "https://youtube.com.example.org/watch?v=" + yt,
    "https://youtube.com/watch?v=" + yt + "&v=" + yt, "https://youtube.com/playlist?list=" + yt,
    "https://youtu.be/" + yt + "%2F", "https://www.youtube-nocookie.com/watch?v=" + yt,
    "https://vimeo.com/123/private", "https://vimeo.com/004", "https://vimeo.com/channels/123",
    "https://open.spotify.com/playlist/" + spotify, "https://open.spotify.com/show/" + spotify,
    "https://open.spotify.com/album/1234", "https://store.steampowered.com/bundle/123",
    "https://store.steampowered.com/app/123/game/another",
  ]) assert.equal(parseExtraLink(new URL(link)), null, link);
  for (const [category, key] of [
    ["movies","youtube:" + yt], ["videos","youtube:short"], ["games","steam:123&test"],
    ["videos","vimeo:123456789012345"], ["podcasts","spotify:" + spotify],
    ["albums","spotify-episode:" + spotify], ["songs","spotify:" + spotify + "/"],
  ]) {
    assert.equal(isExtraId(category, key), false);
    assert.equal(await lookupExtra(category, key), null);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("YouTube canonical lookup discards HTML and verifies thumbnail bytes against the release", async t => {
  const source = "https://www.youtube.com/watch?v=" + yt;
  const bytes = new Uint8Array(1280);
  bytes.set([255,216,255]);
  const fetch = t.mock.method(globalThis, "fetch", (url, options) => {
    if (url === movie.thumbnail_url)
      return new Response(bytes, {headers: {"content-type": "image/jpeg"}});
    assert.equal(url, "https://www.youtube-nocookie.com/oembed?url=" + encodeURIComponent(source) + "&format=json");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json(movie);
  });
  assert.deepEqual(await verifyProvider("videos", "youtube:" + yt), {
    category: "videos", external_id: "youtube:" + yt, title: "Me at the zoo", subtitle: "jawed",
    artwork: movie.thumbnail_url, url: source,
  });
  assert.equal(fetch.mock.callCount(), 2);
});

test("source WebP thumbnails can only depict the same YouTube ID", async t => {
  const artwork = "https://i.ytimg.com/vi_webp/" + yt + "/hqdefault.webp";
  t.mock.method(globalThis, "fetch", () => Response.json({ ...movie, thumbnail_url: artwork }));
  assert.equal((await lookupExtra("videos", "youtube:" + yt)).artwork, artwork);
  assert.equal(await lookupExtra("videos", "youtube:jNQXAC9IVRw"), null);
});

test("video providers must identify the requested release and a trusted image", async t => {
  const vimeo = { ...movie, provider_name:"Vimeo", video_id: 92, thumbnail_url:"https://i.vimeocdn.com/video/576.jpg" };
  const results = [
    { ...movie, thumbnail_url:"https://i.ytimg.com/vi/another/hqdefault.jpg" },
    { ...movie, thumbnail_url:"https://i.ytimg.com.other/vi/" + yt + "/hqdefault.jpg" },
    { ...movie, thumbnail_url:"https://user@i.ytimg.com/vi/" + yt + "/hqdefault.jpg" },
    { ...movie, title: "  " }, { ...movie, type:"rich" }, { ...movie, provider_name:"Other" },
    { ...vimeo, video_id: 91 }, { ...vimeo, thumbnail_url:"http://i.vimeocdn.com/video/576.jpg" }, vimeo,
  ];
  t.mock.method(globalThis, "fetch", () => Response.json(results.shift()));
  for (let n=0;n<6;n++) assert.equal(await lookupExtra("videos","youtube:" + yt),null);
  for (let n=0;n<2;n++) assert.equal(await lookupExtra("videos","vimeo:92"),null);
  const result = await lookupExtra("videos","vimeo:92");
  assert.equal(result.url,"https://vimeo.com/92");
  assert.equal(result.artwork,vimeo.thumbnail_url);
});

test("Spotify confirms track, album and episode IDs and rejects metadata for a different release", async t => {
  let mismatch = false;
  t.mock.method(globalThis, "fetch", url => {
    const source = new URL(new URL(url).searchParams.get("url"));
    const video = source.pathname.startsWith("/episode/");
    return Response.json({
      provider_name: "Spotify", type: video ? "video" : "rich", title: "The episode",
      iframe_url: "https://open.spotify.com/embed" + (mismatch ? "/album/123" : source.pathname) + (video ? "/video" : ""),
      thumbnail_url: "https://image-cdn-ak.spotifycdn.com/image/art",
    });
  });
  for (const [category, type] of [["albums", "album"],["songs", "track"],["podcasts","episode"]]) {
    const key = (category === "podcasts" ? "spotify-episode:" : "spotify:") + spotify;
    const item = await lookupExtra(category, key);
    assert.equal(item.url, "https://open.spotify.com/" + type + "/" + spotify);
    assert.equal(item.external_id, key);
    assert.equal(item.title,"The episode");
  }
  mismatch=true;
  assert.equal(await lookupExtra("songs", "spotify:" + spotify),null);
});

test("Steam resolves only game applications with their own header image", async t => {
  const game = {
    type:"game", steam_appid:620, name:"Portal 2", developers:["Valve"], release_date:{date:"18 Apr, 2011"},
    header_image:"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620/hash/header.jpg?t=1",
  };
  const cases = [
    { ...game, type:"dlc" }, { ...game, steam_appid:42 },
    { ...game, header_image:game.header_image.replace("/620/","/1/") }, game,
  ];
  t.mock.method(globalThis, "fetch", url => {
    assert.equal(url, "https://store.steampowered.com/api/appdetails?appids=620&l=english");
    return Response.json({620:{success:true,data:cases.shift()}});
  });
  for (let n=0;n<3;n++) assert.equal(await lookupExtra("games","steam:620"),null);
  assert.deepEqual(await lookupExtra("games","steam:620"),{
    category:"games", external_id:"steam:620", title:"Portal 2", subtitle:"2011 · Valve",
    artwork:game.header_image, url:"https://store.steampowered.com/app/620/",
  });
});

test("explicit rejection of oversized provider data", async t => {
  t.mock.method(globalThis, "fetch", () => new Response("x", {headers: {"content-length":"1000001"}}));
  await assert.rejects(lookupExtra("videos","youtube:" + yt),/unavailable/);
});
