import { fresh, settle, act } from './engine.mjs';
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const identifier = (value) => typeof value === 'string' && uuid.test(value);
const record = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const invalid = { error: 'Invalid order. Refresh and try again.' };
const denied = {
  blocked: true,
  error: 'You need an active club membership and a visible Landfall installation.',
};
const actions = new Set(
  'join buy build sell repay loan list mandate shield fund vote office closeOffice recover care repair'.split(
    ' ',
  ),
);
const marketActions = new Set([...actions, 'project', 'liquidate', 'reserve', 'queue', 'unqueue']);
marketActions.delete('mandate');

// A single locked club revision keeps old clients and new clients serializable.
// Keep the original world at the root and never send the other race to the frame.
function selectRace(root, market, now) {
  if (market) return root?.marketRace ?? fresh(now, 2);
  if (!root?.p || !Object.keys(root.p).length) return fresh(now);
  const classic = { ...root };
  delete classic.marketRace;
  return classic;
}

export async function handle(body, user, store, clock = Date.now) {
  if (!record(body)) return invalid;
  const { club, member, order, requestId, rev, economy = 1 } = body;
  if (economy !== 1 && economy !== 2) return invalid;
  const market = economy === 2;
  const fields = market && order?.k === 'queue' ? ['i','price','n','floor','fill','fallback'] : ['i','price','n'];
  if (!user || !identifier(member) || user.id !== member || !identifier(club)) return denied;
  if (Object.keys(body).some((k) => !['club', 'member', 'order', 'requestId', 'rev', 'economy'].includes(k)))
    return invalid;
  if (order == null && requestId != null) return invalid;
  if ((order != null || rev !== undefined) && (!Number.isSafeInteger(rev) || rev < 0)) return invalid;
  if (
    order != null &&
    (!record(order) ||
      !(market ? marketActions : actions).has(order.k) ||
      !identifier(requestId) ||
      ((market || order.k !== 'join') && !Number.isSafeInteger(order.i)) ||
      Object.keys(order).some((k) => k !== 'k' && !fields.includes(k)) ||
      fields.some((k) => order[k] !== undefined && !Number.isSafeInteger(order[k])))
  )
    return invalid;
  if (!(await store.allowed(club))) return denied;
  const base = {
    p_club: club,
    p_member: member,
    p_request: order ? requestId : null,
    p_order: order && market ? { ...order, economy } : order || null,
  };
  // Time is response metadata, never part of a client order or saved world.
  const result = (state, version, extra = {}) => ({
    state,
    rev: version,
    u: member,
    serverNow: clock(),
    ...extra,
  });
  const stale = (state, version) =>
    result(state, version, { error: 'The market changed. Check the updated property before trying again.' });
  // Only commit actions against the snapshot their owner was shown. An
  // overdue close invalidates the quote even if a client sent a future rev.
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await store.sync(base);
    if (row.denied) return denied;
    const now = clock(),
      state = selectRace(row.state, market, now),
      pack = () => market
        ? { ...(row.state ?? fresh(now)), marketRace: state }
        : row.state?.marketRace ? { ...state, marketRace: row.state.marketRace } : state,
      version = row.rev,
      old = state.d;
    settle(state, now);
    if (state.d !== old) {
      const saved = await store.sync({
        ...base,
        p_order: null,
        p_request: null,
        p_expected: version,
        p_next: pack(),
      });
      if (saved.denied) return denied;
      if (saved.conflict) continue;
      // A conflicting order would have advanced the revision and taken
      // the retry path above. A recorded order still has its receipt.
      if (!order || row.replay) return result(state, saved.rev, { replay: !!row.replay });
      return stale(state, saved.rev);
    }
    if (!order || row.replay) return result(state, version, { replay: !!row.replay });
    if (rev !== version) return stale(state, version);
    const name = order.k === 'join' ? await store.displayName(member) : null;
    try {
      act(state, member, order, name);
    } catch (e) {
      return { error: e.message };
    }
    const saved = await store.sync({ ...base, p_expected: version, p_next: pack() });
    if (saved.denied) return denied;
    if (saved.conflict) continue;
    return result(saved.state ? selectRace(saved.state, market, now) : state, saved.rev, { replay: !!saved.replay });
  }
  return { error: 'Market busy. Refresh to see the latest ownership.' };
}

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'X-Landfall-Version, X-Landfall-Economy',
  'X-Landfall-Economy': '2',
  'X-Landfall-Version': '8',
  'Cache-Control': 'no-store',
};
const reply = (data, status = 200) => Response.json(data, { headers, status });
async function readOrder(req) {
  const limit = 2048;
  if (!req.body || Number(req.headers.get('content-length')) > limit) return null;
  const data = new Uint8Array(limit);
  let used = 0;
  for await (const part of req.body) {
    if (used + part.length > limit) return null;
    data.set(part, used);
    used += part.length;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, used)));
  } catch {
    return null;
  }
}

export async function serveLandfall(req, authenticate) {
  if (req.method === 'OPTIONS') return new Response(null, { headers, status: 204 });
  if (req.method !== 'POST') return reply({ error: 'Expected POST' }, 405);
  try {
    // The frame clears its last world on a blocked result. Preserve this envelope
    // on denial so supabase.functions.invoke delivers it to the bridge.
    const token = req.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if (!token) return reply({ blocked: true, error: 'Sign in first' });
    const body = await readOrder(req);
    if (!record(body)) return reply(invalid);
    const store = await authenticate(token);
    if (!store?.user) return reply({ blocked: true, error: 'Sign in again' });
    return reply(await handle(body, store.user, store));
  } catch {
    return reply({ unavailable: true, error: 'World unavailable. Refresh to check your order.' });
  }
}
