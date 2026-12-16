import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const transport = readFileSync(new URL('../public/vacancy/transport.js', import.meta.url), 'utf8');

test('reconnecting and tapping retry together use the original donation receipt', async t => {
  const { window } = new JSDOM('<iframe src="/vacancy/index.html?mode=club#room=club.member"></iframe>', {
    url: 'https://club.example/vacancy-colony',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  t.after(() => window.close());
  const frame = window.frames[0];
  const ids = new Set();
  const requests = [];
  window.postMessage = message => {
    requests.push(message);
    ids.add(message.id);
    const reply = requests.length === 1
      ? { error: 'Response lost', code: 'unavailable' }
      : { playerId: 'member', revision: 2, state: { survivors: [], water: ids.size } };
    frame.dispatchEvent(new frame.MessageEvent('message', {
      source: window, origin: frame.location.origin,
      data: { ...reply, source: 'vacancy-host', id: message.id },
    }));
  };
  frame.eval(transport);
  const store = frame.ColonyStore;
  const donation = { type: 'hub', verb: 'give', target: 'water' };
  const received = [];
  store.subscribe(state => received.push(state.water));
  await assert.rejects(store.act(donation), /Response lost/);
  const key = 'vacancy:pending:club.member';
  assert.equal(JSON.parse(frame.sessionStorage.getItem(key)).id, requests[0].id);
  frame.dispatchEvent(new frame.Event('online'));
  const retry = await store.act(donation);
  assert.equal(requests.length, 3, 'initial attempt, automatic reconnect, and queued tap');
  assert.equal(retry.water, 1);
  assert.deepEqual(received, [1]);
  assert.equal(ids.size, 1);
  assert.equal(frame.sessionStorage.getItem(key), null);
  assert.equal((await store.act(donation)).water, 2);
});

test('a stale local frame cannot read from or write to a real club', async t => {
  const { window } = new JSDOM('<iframe src="/vacancy/index.html?mode=local#room=club.member"></iframe>', {
    url: 'https://club.example/vacancy-colony',
    runScripts: 'outside-only',
  });
  t.after(() => window.close());
  const frame = window.frames[0];
  const requests = [];
  window.postMessage = message => requests.push(message);
  frame.eval(transport);
  await assert.rejects(frame.ColonyStore.load(), /DH Games/);
  await assert.rejects(frame.ColonyStore.act({ type: 'join', missionId: 'cistern' }), /DH Games/);
  assert.deepEqual(requests, []);
  assert.equal(frame.localStorage.length, 0);
  assert.equal(frame.sessionStorage.length, 0);
});

function deferredClub(t) {
  const { window } = new JSDOM('<iframe src="/vacancy/index.html?mode=club#room=club.member"></iframe>', {
    url: 'https://club.example/vacancy-colony',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  t.after(() => window.close());
  const frame = window.frames[0];
  const requests = [];
  const notices = [];
  frame.addEventListener('vacancy-link', e => notices.push(e.detail));
  window.postMessage = message => requests.push(message);
  frame.eval(transport);
  const reply = packet => frame.dispatchEvent(new frame.MessageEvent('message', {
    source: window, origin: frame.location.origin,
    data: { ...packet, source: 'vacancy-host', id: requests.at(-1).id },
  }));
  return { store:frame.ColonyStore, frame, requests, notices, reply };
}

const tick = () => new Promise(resolve => setTimeout(resolve, 5));
const donation = { type:'hub', verb:'give', target:'water' };
const snapshot = revision => ({ playerId:'member', revision, state:{ survivors:[], water:revision } });

test('an unreadable save keeps the same donation receipt until the retry is confirmed', async t => {
  const { store, requests, reply, notices } = deferredClub(t);
  const attempt = store.act(donation);
  await tick();
  reply({ ...snapshot(2), state:{} });
  await assert.rejects(attempt, /unreadable save/);
  assert.match(notices.at(-1), /unconfirmed/);
  const retry = store.act(donation);
  await tick();
  reply(snapshot(2));
  assert.equal((await retry).water, 2);
  assert.equal(requests[0].id, requests[1].id);
  assert.equal(notices.at(-1), '');
});

test('if another player closes a job during a tap, show the new state even after a rejection', async t => {
  const { store, frame, requests, reply } = deferredClub(t);
  const shown = [];
  let busy = false;
  store.subscribe(state => { if (!busy) shown.push(state.water); });
  frame.dispatchEvent(new frame.Event('online'));
  await tick();
  assert.equal(requests[0].op, 'load');
  busy = true;
  const joining = store.act({ type:'join', missionId:'cistern' }).finally(() => { busy=false; });
  reply(snapshot(3));
  await tick();
  assert.equal(requests[1].op, 'act');
  reply({ code:'action_unavailable', error:'Already underway' });
  await assert.rejects(joining, /underway/);
  await tick();
  // A late poll from an older revision cannot undo that update.
  frame.dispatchEvent(new frame.Event('online'));
  await tick();
  reply(snapshot(2));
  await tick();
  assert.deepEqual(shown, [3]);
  const next = store.act(donation);
  await tick();
  reply(snapshot(4));
  await next;
  assert.deepEqual(shown, [3,4]);
});

test('a definitive refusal after a lost reply clears the unconfirmed save warning and receipt', async t => {
  const { store, frame, notices, reply } = deferredClub(t);
  const initial = store.act(donation);
  await tick();
  reply({code:'unavailable', error:'Lost reply'});
  await assert.rejects(initial, /Lost reply/);
  assert.match(notices.at(-1), /unconfirmed/);
  const retry = store.act(donation);
  await tick();
  reply({code:'action_unavailable', error:'No water'});
  await assert.rejects(retry, /No water/);
  assert.equal(frame.sessionStorage.getItem('vacancy:pending:club.member'), null);
  assert.equal(notices.at(-1), '');
});

test('a reconnect explains if the earlier request expired while the player was offline', async t => {
  const { store, frame, requests, notices, reply } = deferredClub(t);
  const initial = store.act(donation);
  await tick();
  reply({code:'unavailable', error:'Lost reply'});
  await assert.rejects(initial, /Lost reply/);
  const shown = [];
  store.subscribe(state => shown.push(state.water));
  frame.dispatchEvent(new frame.Event('online'));
  await tick();
  assert.equal(requests[0].id, requests[1].id);
  reply({code:'action_unavailable', error:'No water'});
  await tick();
  assert.equal(requests[2].op, 'load');
  reply(snapshot(8));
  await tick();
  assert.deepEqual(shown, [8]);
  assert.match(notices.at(-1), /No water/);
});

test('when the second command fails, a recovered delivery still updates motel stock', async t => {
  const { store, requests, reply, frame } = deferredClub(t);
  const shown = [];
  let busy = false;
  store.subscribe(state => { if (!busy) shown.push(state.water); });
  const lost = store.act(donation);
  await tick();
  reply({code:'unavailable', error:'Lost delivery receipt'});
  await assert.rejects(lost, /Lost delivery/);

  busy = true;
  const joining = store.act({type:'join', missionId:'cistern'}).finally(() => { busy=false; });
  await tick();
  assert.equal(requests[1].id, requests[0].id);
  reply(snapshot(4));
  await tick();
  assert.equal(requests[2].action.type, 'join');
  reply({code:'unavailable', error:'Connection lost'});
  await assert.rejects(joining, /Connection lost/);
  await tick();
  assert.deepEqual(shown, [4]);
  assert.equal(JSON.parse(frame.sessionStorage.getItem('vacancy:pending:club.member')).id, requests[2].id);
});

test('a frozen second tab cannot hold up the colony indefinitely or submit a late command', async t => {
  const { store, requests, reply, frame } = deferredClub(t);
  let expire;
  const schedule = frame.setTimeout.bind(frame);
  frame.setTimeout = (fn, delay) => {
    if (delay >= 1000) { expire = fn; return 1; }
    return schedule(fn, delay);
  };
  Object.defineProperty(frame.navigator, 'locks', {
    configurable:true, value:{ request: (_, { signal }) => new Promise((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new frame.DOMException('Lock aborted', 'AbortError')));
    }) },
  });
  const pending = store.act(donation);
  await tick();
  assert.equal(typeof expire, 'function');
  expire();
  await assert.rejects(pending, /another tab/i);
  assert.equal(requests.length, 0);
  assert.equal(frame.sessionStorage.getItem('vacancy:pending:club.member'), null);

  delete frame.navigator.locks;
  frame.setTimeout = schedule;
  const retry = store.act(donation);
  await tick();
  reply(snapshot(5));
  assert.equal((await retry).water, 5);
});
