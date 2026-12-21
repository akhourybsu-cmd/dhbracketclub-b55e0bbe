import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveLink } from '../../supabase/functions/media-lists/links.ts';
import starters from '../../supabase/functions/media-lists/starters.json' with { type: 'json' };

const id = (category, external_id) => ({ category, external_id });
function mockFetch(t, resolve) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.ok(options.signal instanceof AbortSignal);
    assert.ok(['error', 'manual'].includes(options.redirect));
    calls.push(url);
    return resolve(url, options);
  });
  return calls;
}

test('the link of every shipped release resolves locally to its original ranking identity', async t => {
  const calls = mockFetch(t, () => assert.fail('no network needed for starters'));
  for (const item of starters) {
    assert.deepEqual(await resolveLink(item.url), id(item.category, item.external_id), item.url);
  }
  assert.deepEqual(calls, []);
});

test('recognizes common share links, distinguishing tracks from their albums and different providers', async t => {
  mockFetch(t, () => assert.fail('unexpected provider request'));
  const records = [
    ['https://music.apple.com/ca/album/hello/123?i=456&l=fr', 'songs', 'apple:456'],
    ['https://music.apple.com/ca/album/hello/123', 'albums', 'apple:123'],
    ['https://music.apple.com/us/song/hello/123', 'songs', 'apple:123'],
    ['https://itunes.apple.com/us/album/hello/id123?i=999', 'songs', 'apple:999'],
    ['https://podcasts.apple.com/us/podcast/hello/id123', 'podcasts', 'apple:123'],
    ['https://www.deezer.com/fr/track/123?utm_source=test', 'songs', '123'],
    ['https://deezer.com/album/123', 'albums', '123'],
    ['https://www.deezer.com/en/show/123', 'podcasts', '123'],
    ['https://www.deezer.com/podcast/123', 'podcasts', '123'],
    ['https://www.tvmaze.com/shows/169/breaking-bad?', 'tv', '169'],
    ['https://openlibrary.org/works/OL893414W/Dune', 'books', 'OL893414W'],
    ['https://m.imdb.com/title/tt10562854/?ref_=other', 'games', 'tt10562854'],
    ['https://www.imdb.com/fr/title/tt1160419/', 'movies', 'tt1160419'],
    ['https://youtu.be/dQw4w9WgXcQ', 'videos', 'youtube:dQw4w9WgXcQ'],
    ['https://store.steampowered.com/app/620/Portal_2/', 'games', 'steam:620'],
  ];
  for (const [link, category, key] of records) {
    assert.deepEqual(await resolveLink(' ' + link + ' '), id(category, key), link);
  }
});

test('rejects unsupported links, credentials, oversized input, malformed IDs and ambiguous Apple links locally', async t => {
  mockFetch(t, () => assert.fail('unsupported links should not make requests'));
  const invalid = [
    null, 'Dune', 'www.imdb.com/title/tt1160419/', 'javascript:alert(1)', 'http://www.imdb.com/title/tt1160419/',
    'https://www.imdb.com.fake/title/tt1160419/', 'https://example.test/?next=https://www.imdb.com/title/tt1160419/',
    'https://name@youtube.com/watch?v=dQw4w9WgXcQ', 'https://openlibrary.org:8443/works/OL893414W',
    'https://www.imdb.com/title/tt1160419/%2F', 'https://www.imdb.com/title/tt1160419x',
    'https://www.tvmaze.com/shows/16.5', 'https://openlibrary.org/works/OL893414M',
    'https://openlibrary.org/isbn/123', 'https://deezer.com/track/100/extra', 'https://www.deezer.com/track/12?x=' + 'a'.repeat(2048),
    'https://music.apple.com/album/title/123?i=456&i=888', 'https://music.apple.com/album/title/123?i=',
    'https://podcasts.apple.com/us/podcast/title/id123?i=456', 'https://music.apple.com/us/podcast/title/id123',
    'https://podcasts.apple.com/album/123', 'https://music.apple.com/album/title/123?i=456abc',
  ];
  for (const value of invalid) assert.equal(await resolveLink(value), null, String(value));
});

test('IMDb requires an exact title match, disambiguates games and rejects unknown or unsupported results', async t => {
  const results = ['videoGame', 'movie', 'tvEpisode', null];
  const calls = mockFetch(t, () => {
    const qid = results.shift();
    const d = [{ id: 'tt9999999', qid: 'movie' }];
    if (qid) d.push({ id: 'tt70000000', qid });
    return Response.json({ d });
  });
  const url = 'https://www.imdb.com/title/tt70000000/?private=do-not-send';
  assert.deepEqual(await resolveLink(url), id('games', 'tt70000000'));
  assert.deepEqual(await resolveLink(url), id('movies', 'tt70000000'));
  assert.equal(await resolveLink(url), null);
  assert.equal(await resolveLink(url), null);
  assert.deepEqual(calls, Array(4).fill('https://v3.sg.media-imdb.com/suggestion/t/tt70000000.json'));
});

test('IMDb shows use only a TVmaze redirect identifier and never follow the Location header', async t => {
  const targets = ['https://api.tvmaze.com/shows/169', '/shows/169', 'https://example.test/shows/5', '/shows/169?x=2'];
  const calls = mockFetch(t, (url, options) => {
    if (url.startsWith('https://v3.sg.media-imdb.com/')) {
      return Response.json({ d: [{ id: 'tt0903747', qid: 'tvSeries' }] });
    }
    assert.equal(url, 'https://api.tvmaze.com/lookup/shows?imdb=tt0903747');
    assert.equal(options.redirect, 'manual');
    return new Response(null, { status: 301, headers: { location: targets.shift() } });
  });
  const url = 'https://www.imdb.com/title/tt0903747/';
  assert.deepEqual(await resolveLink(url), id('tv', '169'));
  assert.deepEqual(await resolveLink(url), id('tv', '169'));
  assert.equal(await resolveLink(url), null);
  assert.equal(await resolveLink(url), null);
  assert.equal(calls.length, 8);
});

test('Open Library maps ISBNs and editions to a single work or declines the match', async t => {
  const responses = [
    { docs: [{ key: '/works/OL893414W' }] },
    { works: [{ key: '/works/OL45804W' }] },
    { works: [{ key: '/works/OL45804W' }, { key: '/works/OL893414W' }] },
    { works: [{ key: 'https://example.test/works/OL45804W' }] },
  ];
  const calls = mockFetch(t, () => Response.json(responses.shift()));
  const edition = 'https://openlibrary.org/books/OL7353617M/Fiction?private=x';
  assert.deepEqual(await resolveLink('https://openlibrary.org/isbn/978-0-441-17271-9'), id('books', 'OL893414W'));
  assert.deepEqual(await resolveLink(edition), id('books', 'OL45804W'));
  assert.equal(await resolveLink(edition), null);
  assert.equal(await resolveLink(edition), null);
  assert.equal(calls[0], 'https://openlibrary.org/search.json?q=isbn:9780441172719&fields=key&limit=2');
  assert.equal(calls[1], 'https://openlibrary.org/books/OL7353617M.json');
});
