import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleMedia } from '../../supabase/functions/media-lists/handler.ts';
import {
  alternateImage, categoryOf, fromMedia, keyOf, kinds, matches, mean,
  parseScore, place, providerName, ranked, starters, toMedia,
} from '../../src/features/mediaLists/model.ts';

const club = crypto.randomUUID();
function call(services, patch = {}, token = 'member') {
  return handleMedia(new Request('https://example.org/media-lists', {
    method: 'POST',
    body: JSON.stringify({ action: 'search', category: 'all', query: '  Dune  ', club_id: club, ...patch }),
    headers: token ? { authorization: 'Bearer ' + token } : {},
  }), {
    authorize: async (jwt, id) => jwt !== 'member' ? 401 : id !== club ? 403 : 200,
    ...services,
  });
}

test('preflight identifies the multi-category catalog without touching member records', async () => {
  const response = await handleMedia(new Request('https://example.org/media-lists', { method: 'OPTIONS' }), {});
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('x-everlist-catalog'), '2');
});

test('combined search checks access once, bounds each category and keeps identical IDs in different categories', async () => {
  let authorized = 0;
  const lookups = [];
  const response = await call({
    authorize: async () => { authorized++; return 200; },
    search: async (category, term) => {
      assert.equal(authorized, 1);
      assert.equal(term, 'Dune');
      lookups.push(category);
      return ['1','1','2','3','4','5'].map(external_id => ({ category, external_id }));
    },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const { items, partial } = await response.json();
  assert.equal(partial, false);
  assert.equal(authorized, 1);
  assert.deepEqual(lookups.sort(), Object.values(categoryOf).sort());
  assert.equal(items.length, 4 * kinds.length);
  assert.equal(new Set(items.map(keyOf)).size, items.length);
  assert.ok(items.every(item => item.external_id !== '5'));
});

test('denials, invalid terms, and attempts to save as all never start provider lookups', async () => {
  let attempts = 0;
  const services = {
    search: async () => { attempts++; return []; },
    registered: async () => { attempts++; return true; },
  };
  assert.equal((await call(services, {}, '')).status, 401);
  assert.equal((await call(services, {}, 'expired')).status, 401);
  assert.equal((await call(services, { club_id:crypto.randomUUID() })).status, 403);
  assert.equal((await call(services, { action:'verify', external_id:'123' })).status, 400);
  for (const query of ['x', '    ', 'a'.repeat(101), null]) {
    assert.equal((await call(services, { query })).status, 400);
  }
  assert.equal(attempts, 0);
});

test('one source can fail without spoiling other results, and a single category uses just one lookup', async () => {
  const search = async category => {
    if (category !== 'books') throw Error('upstream failure detail');
    return [{ category, external_id:'OL893414W' }];
  };
  assert.deepEqual(await (await call({ search })).json(), {items:await search('books'), partial:true});
  assert.deepEqual(await (await call({ search:async () => { throw Error('private'); } })).json(), {
    items: [], partial: true,
  });
  const calls = [];
  const response = await call({ search:category => { calls.push(category); return search(category); } }, { category:'books' });
  assert.deepEqual(await response.json(), {items:await search('books')});
  assert.deepEqual(calls, ['books']);
});

test('the display model preserves every existing catalog key, subtitle and cover', () => {
  const ids = new Set();
  for (const item of starters) {
    const media = toMedia(item);
    ids.add(media.id);
    assert.deepEqual(fromMedia(media), item);
    assert.equal(alternateImage(media), media.image);
  }
  assert.equal(ids.size, starters.length);
  const apple = toMedia({category:'songs',external_id:'apple:42',title:'Río',subtitle:'Ana · Sol · 2024',
    artwork:'https://is1.mzstatic.com/image/400x400bb.jpg',url:'https://music.apple.com/'});
  const deezer = toMedia({...fromMedia(apple),external_id:'42',subtitle:'Ana · 1989',url:'https://www.deezer.com/track/42'});
  assert.equal(apple.id, 'song-apple:42');
  assert.equal(deezer.id, 'song-42');
  assert.equal(deezer.album, '1989');
  assert.equal(providerName(apple), 'Apple Music');
  assert.equal(providerName(deezer), 'Deezer');
  assert.ok(matches(apple,'SOL rio 2024'));
  assert.equal(alternateImage(apple), 'https://is1.mzstatic.com/image/100x100bb.jpg');
  assert.throws(() => fromMedia({...apple,kind:'book'}));
});

test('ranking preserves zero scores and ties and only accepts tenths', () => {
  const rows = [{pick:'c',score:0},{pick:'b',score:99},{pick:'a',score:99}];
  assert.deepEqual(ranked(rows,new Map()).map(row=>row.pick),['a','b','c']);
  assert.equal(place(rows,0),3);
  assert.equal(place(rows,99),1);
  assert.equal(mean(rows),'6.6');
  assert.equal(mean([]),'—');
  assert.equal(parseScore('.5'),5);
  assert.equal(parseScore('10,0'),100);
  assert.equal(parseScore('0.0'),0);
  for (const invalid of ['10.1','0.51','1e1','-1','']) assert.equal(parseScore(invalid), null);
});
