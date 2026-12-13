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
