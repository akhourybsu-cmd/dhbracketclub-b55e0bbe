import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

export const read = file => readFileSync(new URL('../public/vacancy/' + file, import.meta.url), 'utf8');
export const now = Date.UTC(2026, 11, 12, 14);

export async function launch(t, { save, mode = 'club', sounds, hosted = true, member } = {}) {
  let colony = save ? JSON.parse(save) : null;
  const playerId = member || colony?.survivors[0]?.id || 'member';
  const room = 'club.' + playerId;
  let serverTime = colony?.syncedAt ?? now;
  let revision = 0;
  const { window } = new JSDOM(read('index.html'), {
    url: 'https://club.example/vacancy/index.html?mode=' + mode + '#room=' + room,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  window.Date.now = () => now;
  window.matchMedia = () => ({ matches: true });
  window.scrollTo = () => {};
  const oldSave = 'dh.vacancy.playtest.v1:' + room;
  window.localStorage.setItem(oldSave, 'old practice data');
  t.after(() => {
    assert.equal(window.localStorage.getItem(oldSave), 'old practice data');
    window.close();
  });

  // Run the real client transport against a simulated DH host. Only the host
  // can change the colony clock or supply the current member's identity.
  if (hosted) {
    const host = {
      postMessage({ source, op, action, id }, origin) {
        assert.equal(source, 'vacancy-client');
        assert.equal(origin, window.location.origin);
        const rules = window.ColonyEngine;
        colony ??= rules.create({ now: serverTime, seed: 1 });
        if (op === 'act') {
          assert.equal(action.playerId, playerId);
          assert.ok(!['advance', 'reset'].includes(action.type));
          colony = rules.apply(colony, action, serverTime);
        } else {
          assert.equal(op, 'load');
          colony = rules.sync(colony, serverTime);
        }
        const data = { source: 'vacancy-host', id, playerId, revision: ++revision, state: structuredClone(colony) };
        window.dispatchEvent(new window.MessageEvent('message', { data, source: host, origin }));
      },
    };
    Object.defineProperty(window, 'parent', { value: host });
  }

  const { document } = window;
  for (const script of document.scripts) {
    const src = script.getAttribute('src');
    window.eval(read(src));
    if (src === 'audio.js' && sounds) {
      window.VacancyAudio = { ...window.VacancyAudio, play: cue => sounds.push(cue) };
    }
  }
  const find = selector => {
    const el = document.querySelector(selector);
    assert.ok(el, 'Expected ' + selector);
    return el;
  };
  const click = async selector => {
    const el = find(selector);
    assert.equal(el.closest('[hidden], [inert], :disabled'), null, 'Unavailable ' + selector);
    el.focus();
    el.click();
    await setImmediate();
  };
  const saved = () => colony && JSON.stringify(colony);
  const refresh = async (snapshot) => {
    if (snapshot) colony = JSON.parse(snapshot);
    window.dispatchEvent(new window.Event('online'));
    await setImmediate();
  };
  const advance = async (target = window.ColonyEngine.nextEvent(colony)) => {
    serverTime += (target - colony.minute) * 60000;
    await refresh();
  };
  const openReport = async () => {
    if (document.querySelector('.drawer')) await click('.drawer-close');
    await click('[data-action=nav][data-id=journal]');
    await click('.journal-row');
  };
  assert.ok(find('#app').hidden, 'Do not let players act while the save is loading');
  await setImmediate();
  return { find, click, saved, refresh, advance, openReport, state: () => JSON.parse(saved()), window };
}
