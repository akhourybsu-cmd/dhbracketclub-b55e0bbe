/* One store contract for the solo-device rehearsal and the authenticated DH club game. */
(function () {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const club = params.get("mode") === "club";
  const saveKey = "dh.vacancy.playtest.v1";
  const listeners = new Set();
  const pending = new Map();
  let playerId = null;
  let clubRevision = -1;
  let latestClubState = null;
  let queue = Promise.resolve();
  let memoryState = null;
  let lastReported = "";
  let poll = null;
  let storageUnavailable = false;

  function publish(state) {
    const stamp = JSON.stringify(state);
    if (stamp === lastReported) return;
    lastReported = stamp;
    for (const listener of listeners) {
      try { listener(state); } catch (error) { console.error("Colony display error", error); }
    }
  }

  function readTable() {
    let raw;
    try { raw = localStorage.getItem(saveKey); }
    catch { storageUnavailable = true; }
    if (raw) {
      try { return JSON.parse(raw); } catch { throw new Error("The saved playtest could not be read. Start a new local table to continue."); }
    }
    return memoryState;
  }

  function writeTable(state) {
    memoryState = state;
    try { localStorage.setItem(saveKey, JSON.stringify(state)); }
    catch { storageUnavailable = true; }
    return state;
  }

  function inTurn(fn) {
    const run = () => (navigator.locks && navigator.locks.request)
      ? navigator.locks.request(saveKey, fn)
      : fn();
    const task = queue.then(run, run);
    queue = task.catch(() => {});
    return task;
  }

  function table(action) {
    return inTurn(() => {
      const rules = window.ColonyEngine;
      const now = Date.now();
      if (action && action.type === "reset") return writeTable(rules.create({ now }));
      const previous = readTable();
      const state = previous || rules.create({ now });
      const next = action ? rules.apply(state, action, now) : rules.sync(state, now);
      return (!previous || action || JSON.stringify(next) !== JSON.stringify(previous))
        ? writeTable(next) : previous;
    });
  }

  function askHost(op, action) {
    if (window.parent === window) {
      return Promise.reject(new Error("Open this colony from the DH Games launcher to use your club account."));
    }
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const message = {source: "vacancy-client", id, op};
      if (action) message.action = action;
      const timer = window.setTimeout(() => {
        pending.delete(id);
        reject(new Error("The club hasn’t responded yet. Reopen the report or refresh to check your saved state."));
      }, 18000);
      pending.set(id, {resolve, reject, timer});
      window.parent.postMessage(message, window.location.origin);
    });
  }

  window.addEventListener("message", event => {
    if (!club || event.origin !== window.location.origin || event.source !== window.parent) return;
    const packet = event.data;
    if (!packet || packet.source !== "vacancy-host") return;
    const request = pending.get(packet.id);
    if (!request) return;
    pending.delete(packet.id);
    window.clearTimeout(request.timer);
    if (packet.error) {
      request.reject(new Error(typeof packet.error === "string" ? packet.error : "The club could not save this action."));
      return;
    }
    if (!packet.state || !Array.isArray(packet.state.survivors)) {
      request.reject(new Error("The club returned an unreadable save."));
      return;
    }
    playerId = packet.playerId || playerId;
    if (Number.isInteger(packet.revision)) {
      if (packet.revision < clubRevision && latestClubState) {
        request.resolve(latestClubState);
        return;
      }
      clubRevision = packet.revision;
      latestClubState = packet.state;
    }
    request.resolve(packet.state);
  });

  function load() { return club ? askHost("load") : table(null); }
  function act(action) {
    return (club ? askHost("act", action) : table(action)).then(state => {
      publish(state);
      return state;
    });
  }
  let checking = false;
  async function refresh() {
    if (checking || document.hidden || !listeners.size || (club && pending.size)) return;
    checking = true;
    try { publish(await load()); } catch { /* A foreground action surfaces any connection error. */ }
    finally { checking = false; }
  }

  window.addEventListener("storage", event => { if (!club && event.key === saveKey) refresh(); });
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.ColonyStore = {
    mode: club ? "club" : "table",
    roomId: club ? "club" : "local-table",
    canAdvance: !club,
    get playerId() { return playerId; },
    get memoryOnly() { return storageUnavailable; },
    load, act,
    subscribe(listener) {
      listeners.add(listener);
      if (!poll) poll = window.setInterval(refresh, club ? 30000 : 15000);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) { window.clearInterval(poll); poll = null; }
      };
    }
  };
})();
