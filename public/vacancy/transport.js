/* One store contract for the solo-device rehearsal and the authenticated DH club game. */
(function () {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const club = params.get("mode") === "club";
  // A fragment scopes on-device saves without sending member IDs to the static host.
  const room = new URLSearchParams(window.location.hash.slice(1)).get('room') || params.get('room') || 'local';
  const saveKey = 'dh.vacancy.playtest.v1'+(room==='local'?'':':'+room);
  const receiptKey = 'vacancy:pending:'+room;
  let uncertain = null;
  try { uncertain=JSON.parse(sessionStorage.getItem(receiptKey)||'null'); } catch { /* Storage may be disabled. */ }
  const remember = entry => {
    uncertain=entry;
    try { if (entry) sessionStorage.setItem(receiptKey,JSON.stringify(entry)); else sessionStorage.removeItem(receiptKey); }
    catch { /* Keep the pending receipt in memory. */ }
  };
  function requestId(){
    if(crypto.randomUUID)return crypto.randomUUID();
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
    return Array.from(bytes,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('');
  }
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
    if (storageUnavailable && memoryState) return memoryState;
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

  let accessLost=false;
  const link=detail=>window.dispatchEvent(new CustomEvent('vacancy-link',{detail}));
  function askHost(op, action, id = requestId()) {
    if(accessLost)return Promise.reject(new Error('Reopen Vacancy to use the active account.'));
    if (window.parent === window) {
      return Promise.reject(new Error("Open this colony from the DH Games launcher to use your club account."));
    }
    return new Promise((resolve, reject) => {
      if(action)remember({id,action});
      const message = {source: "vacancy-client", id, op};
      if (action) message.action = action;
      const timer = window.setTimeout(() => {
        pending.delete(id);
        reject(new Error("The club hasn’t responded yet. Reopen the report or refresh to check your saved state."));
      }, 18000);
      pending.set(id, {resolve, reject, timer, op});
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
    if (packet.code === 'sign_in' || packet.code === 'club_unavailable' || packet.code==='wrong_survivor') {
      latestClubState=null;accessLost=true;remember(null);
      window.dispatchEvent(new CustomEvent('vacancy-access-lost',{detail:packet.error}));
    }
    if(request.op==='act'&&(!packet.error||['action_unavailable','invalid_request','request_reused'].includes(packet.code)))remember(null);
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
    link('');
    request.resolve(packet.state);
  });

  async function reconcile(){
    if (!uncertain) return;
    const saved=uncertain;
    try { return await askHost('act',saved.action,saved.id); }
    catch (error) { if(uncertain)throw error; }
  }
  function load() {
    if(!club)return table(null);
    return inTurn(async () => (await reconcile()) ?? askHost('load'));
  }
  function act(action) {
    // A reconnect may settle the same action while this tap waits for the lock.
    // Keep its original receipt so a manual retry can never charge twice.
    const retryId = uncertain && JSON.stringify(uncertain.action) === JSON.stringify(action)
      ? uncertain.id : undefined;
    return (club ? inTurn(async()=>{
      if (uncertain && uncertain.id !== retryId) await reconcile();
      return askHost('act', action, retryId);
    }) : table(action)).catch(error=>{
      if(club&&uncertain)link('Save unconfirmed. Retry the same action or reopen Vacancy to check it.');
      throw error;
    }).then(state => {
      publish(state);
      return state;
    });
  }
  let checking = false;
  async function refresh() {
    if (accessLost || checking || document.hidden || !listeners.size || (club && pending.size)) return;
    checking = true;
    try {
      publish(await load());
    } catch {
      if (club && !accessLost) link(uncertain
        ? 'Save unconfirmed. Retrying when connected…'
        : 'Connection interrupted. Showing the last saved colony. Retrying…');
    }
    finally { checking = false; }
  }

  window.addEventListener("storage", event => { if (!club && event.key === saveKey) refresh(); });
  window.addEventListener("focus", refresh);
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.ColonyStore = {
    mode: club ? "club" : "table",
    roomId: room,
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
