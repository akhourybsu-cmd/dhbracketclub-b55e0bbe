import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { serveLandfall } from '../../supabase/functions/landfall/handler.mjs';

const url = 'https://test.invalid/landfall';
const member = crypto.randomUUID();
const club = crypto.randomUUID();
const read = { club, member, rev: 0, requestId: null };
const join = { ...read, order: { k: 'join', n: 0 }, requestId: crypto.randomUUID() };
function post(body, authenticate, authorization = 'Bearer session') {
  const request = new Request(url, {
    headers: { authorization },
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return serveLandfall(request, authenticate).then((response) => response.json());
}

test('preflight permits DH client headers and unverified sessions cannot read a world', async () => {
  const preflight = await serveLandfall(new Request(url, { method: 'OPTIONS' }));
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers'), /x-supabase-client-platform/);
  assert.equal(preflight.headers.get('x-landfall-version'), '8');
  assert.equal(preflight.headers.get('x-landfall-economy'), '2');
  assert.equal(preflight.headers.get('x-landfall-world'), '1');
  assert.equal(preflight.headers.get('cache-control'), 'no-store');
  assert.equal((await serveLandfall(new Request(url))).status, 405);
  const rejected = await post(read, () => null);
  assert.equal(rejected.blocked, true);
  assert.equal(rejected.state, undefined);
  assert((await post(read, undefined, '')).blocked);
  assert((await post(read, undefined, 'Basic session')).blocked);
});

test('scope mismatches, spoofed balances, bad payloads and practice actions never reach storage', async () => {
  const writes = [];
  const auth = () => ({
    user: { id: member },
    allowed: () => true,
    sync: (args) => {
      writes.push(args);
      return { denied: true };
    },
  });
  for (const value of [
    'malformed',
    ' '.repeat(2049) + JSON.stringify(join),
    null,
    [],
    { ...read, order: false },
    { ...read, state: { d: 90 } },
    { ...read, marketRace: {} },
    { ...read, beforeUnification: {} },
    { ...read, economy: '1' },
    { ...read, economy: 3 },
    { ...read, serverNow: Date.now() },
    { ...read, rev: '0' },
    { ...join, rev: undefined },
    { ...join, rev: -1 },
    { ...join, requestId: [join.requestId] },
    { ...join, order: { k: 'join', cash: 1e6 } },
    { ...join, order: { k: 'join', economy: 1 } },
    { ...join, order: { k: 'tick', i: 0 } },
  ])
    assert.match((await post(value, auth)).error, /Invalid order/);
  assert((await post({ ...read, club: [club] }, auth)).blocked);
  assert((await post({ ...read, member: crypto.randomUUID() }, auth)).blocked);
  assert((await post(read, () => ({ ...auth(), allowed: () => false }))).blocked);
  assert.deepEqual(writes, []);
});

test('a verified join uses the profile name and caller ID, then returns the committed revision', async () => {
  let orders = 0;
  const reply = await post(join, (token) => ({
    user: { id: token === 'session' ? member : null },
    displayName: (id) => (id === member ? 'Orchid' : null),
    allowed: (id) => id === club,
    sync: (args) => {
      assert.equal(args.p_club, club);
      assert.equal(args.p_member, member);
      assert.equal(args.p_request, join.requestId);
      assert.deepEqual(args.p_order, { ...join.order, economy: 2 });
      if (!args.p_next) return { rev: 0, state: null };
      assert.equal(args.p_expected, 0);
      assert.equal(args.p_next.economy, 2);
      assert.equal(args.p_next.marketRace, undefined);
      assert.equal(args.p_next.p[member].cash, 18000);
      orders++;
      return { rev: 1 };
    },
  }));
  assert.equal(reply.u, member);
  assert.equal(reply.rev, 1);
  assert.equal(reply.state.p[member].name, 'Orchid');
  assert.equal(orders, 1);
});

test('failed transactions never expose backend details or uncommitted balances', async () => {
  const base = { user: { id: member }, allowed: () => true, displayName: () => 'Orchid' };
  for (const blocked of [true, false]) {
    const result = await post(join, () => ({
      ...base,
      sync: ({ p_next }) => {
        if (!p_next) return { rev: 0, state: null };
        if (blocked) return { denied: true };
        throw Error('Private error details');
      },
    }));
    assert.equal(result.state, undefined);
    assert.equal(!!result.unavailable, !blocked);
    assert.equal(!!result.blocked, blocked);
    assert.doesNotMatch(result.error, /Private/);
  }
});

test('the Supabase client sends compact orders and receives the server clock on every snapshot', async () => {
  const sizes = [];
  const client = createClient(url, 'local-publishable', {
    accessToken: async () => 'member-session',
    // HTTP-only. Do not require a global WebSocket in Node 20 CI.
    realtime: { transport: class UnusedSocket {} },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        sizes.push((await request.clone().arrayBuffer()).byteLength);
        return serveLandfall(request, (token) => ({
          user: { id: token === 'member-session' ? member : null },
          allowed: (id) => id === club,
          displayName: () => 'Brook',
          sync: ({ p_next }) => (p_next ? { rev: 1 } : { rev: 0, state: null }),
        }));
      },
    },
  });
  const started = Date.now();
  for (const body of [
    read,
    { ...read, economy: 1 },
    { ...read, economy: 2 },
    join,
    { ...join, rev: 11, order: { k: 'list', i: 40000, price: 12000, n: 24000 } },
  ]) {
    const { data, error, response } = await client.functions.invoke('landfall', { body, timeout: 14000 });
    assert.equal(error, null);
    assert.equal(response.headers.get('x-landfall-version'), '8');
    assert.equal(data.u, member);
    assert.ok(data.serverNow >= started && data.serverNow <= Date.now());
    assert.equal(data.state.serverNow, undefined);
    assert.equal(data.state.economy, 2);
    assert.equal(data.state.marketRace, undefined);
    assert.equal(data.state.beforeUnification, undefined);
    if (body.rev === 11) assert.match(data.error, /market changed/);
    else assert.equal(data.rev, body.order ? 1 : 0);
  }
  assert.equal(sizes.length, 5);
  assert(sizes.every((bytes) => bytes > 0 && bytes < 2048));
});

test('the order limit counts bytes across a chunked request without Content-Length', async () => {
  const encoder = new TextEncoder();
  const packet = encoder.encode(JSON.stringify(read));
  for (const bytes of [2048, 2049]) {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(bytes - packet.length).fill(32));
        controller.enqueue(packet);
        controller.close();
      },
    });
    const request = new Request(url, {
      method: 'POST',
      headers: { authorization: 'Bearer session' },
      body,
      duplex: 'half',
    });
    const response = await serveLandfall(request, () => ({
      user: { id: member },
      allowed: () => true,
      sync: () => ({ rev: 0, state: null }),
    }));
    const data = await response.json();
    if (bytes === 2048) assert.equal(data.u, member);
    else assert.match(data.error, /Invalid order/);
  }
});
