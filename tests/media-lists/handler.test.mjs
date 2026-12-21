import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { handleMedia } from '../../supabase/functions/media-lists/handler.ts';

const catalog = JSON.parse(readFileSync('supabase/functions/media-lists/starters.json', 'utf8'));
const sources = JSON.parse(readFileSync('public/everlist/sources.json', 'utf8'));
const first = catalog[0];
const request = { club_id: crypto.randomUUID(), action: 'verify', category: first.category, external_id: first.external_id };
function call(input, services, token = 'member') {
  return handleMedia(new Request('https://example.org/media-lists', {
    method: 'POST', body: JSON.stringify(input), headers: token ? { authorization: 'Bearer ' + token } : {},
  }), {
    authorize: async (jwt, club) => jwt !== 'member' ? 401 : club !== request.club_id ? 403 : 200,
    registered: async () => false,
    ...services,
  });
}

test('every starter has real local WebP artwork, source and reference', () => {
  assert.equal(catalog.length, 288);
  assert.equal(new Set(catalog.map(r => r.category + '/' + r.external_id)).size, catalog.length);
  const counts = {movies:47, tv:32, books:37, songs:47, albums:47, games:41, podcasts:37};
  for (const [category, size] of Object.entries(counts)) {
    assert.equal(catalog.filter(i => i.category === category).length, size);
  }
  // Tracks and their album can use the same sleeve. Check files by path, not pick count.
  const covers = new Set(catalog.map(i => i.artwork.slice('/everlist/'.length)));
  assert.deepEqual(covers, new Set(Object.keys(sources)));
  assert.deepEqual(covers, new Set(readdirSync('public/everlist').filter(f => f.endsWith('.webp'))));
  for (const item of catalog) {
    assert.ok(item.title && item.url.startsWith('https://'));
    assert.match(item.artwork, /^\/everlist\/[-_a-z0-9]+\.webp$/i);
    assert.ok(item.url.includes(item.external_id.replace(/^apple:/, '')), item.title);
    const bytes = readFileSync('public' + item.artwork);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(bytes.length > 1024);
    const source = sources[item.artwork.slice('/everlist/'.length)];
    assert.ok(source.original.startsWith('https://') && source.metadata.startsWith('https://'));
  }
});

test('curation keeps established identities and distinguishes other adaptations and album releases', () => {
  const releases = (category, title) => catalog.filter(i => i.category === category && i.title === title);
  assert.deepEqual(releases('movies','Dune').map(i => i.external_id).sort(), ['tt0087182','tt1160419']);
  assert.equal(releases('books','Dune')[0].external_id, 'OL893414W');
  assert.deepEqual(releases('albums','OK Computer').map(i => i.external_id), ['apple:1097861387']);
  assert.deepEqual(releases('podcasts','Radiolab').map(i => i.external_id), ['apple:152249110']);
  const tracks = releases('songs','Mr. Brightside');
  assert.equal(tracks.length, 2);
  assert.match(tracks.find(i => i.external_id === '71955234').subtitle, /Direct Hits/);
  assert.match(tracks.find(i => i.external_id === 'apple:1526194192').subtitle, /Hot Fuss/);
});

test('all four spotlights have local WebP backdrops and selectable releases', () => {
  const releases = [
    ['dune','movies','tt15239678'], ['6','games','tt10562854'],
    ['severance','tv','44933'], ['8','games','tt6161168'],
  ];
  for (const [art, category, id] of releases) {
    const bytes = readFileSync('public/everlist/feature/' + art + '.webp');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(bytes.length > 1024);
    assert.ok(catalog.some(i => i.category === category && i.external_id === id));
  }
});

test('rejects unsigned, expired and wrong-club requests before consulting a catalog', async () => {
  let lookups = 0;
  const services = { registered: async () => ++lookups, search: async () => { lookups++; return []; } };
  for (const action of ['search','verify']) {
    const body = {...request, action, query:'Dune'};
    assert.equal((await call(body, services, '')).status, 401);
    assert.equal((await call(body, services, 'expired')).status, 401);
    assert.equal((await call({...body, club_id:crypto.randomUUID()}, services)).status, 403);
  }
  assert.equal(lookups, 0);
});

test('clients can only choose the ID and category. Existing records are reused', async () => {
  let writes = 0;
  const services = {
    verify: async (category, id) => catalog.find(i => i.category === category && i.external_id === id),
    register: async item => { writes++; assert.deepEqual(item, first); },
  };
  const forged = { ...request, artwork: 'https://example.org/a', title: 'Own title', username: 'other' };
  assert.equal((await call(forged, services)).status, 200);
  assert.equal((await call(request, {...services, registered: async () => true})).status, 200);
  assert.equal((await call({...request, external_id:'https://example.org'}, services)).status, 400);
  assert.equal((await call({...request, category:'other'}, services)).status, 400);
  assert.equal((await call(request, {...services, verify:async () => catalog[1]})).status, 422);
  assert.equal(writes, 1);
});

test('query bounds, malformed response and internal errors do not leak server credentials', async () => {
  const search = async () => { throw Error('private-text'); };
  const invalid = { ...request, action:'search', query: 'x'.repeat(101) };
  assert.equal((await call(invalid, {search})).status, 400);
  const outage = await call({...invalid, query:'Dune'}, { search });
  assert.equal(outage.status, 503);
  assert.equal((await outage.text()).includes('private-text'), false);
});
