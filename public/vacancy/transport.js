/* The authenticated DH host is the sole source of colony state. */
(function () {
  "use strict";

  // The host passes the room in the URL fragment to scope retry receipts.
  // Older shells may still open a local frame. Never send its commands to a real colony.
  const room = new URLSearchParams(window.location.search).get('mode') === 'club'
    ? new URLSearchParams(window.location.hash.slice(1)).get('room') : null;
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
  let lastReported = "";
  let poll = null;

  function publish(state) {
    const stamp = JSON.stringify(state);
    if (stamp === lastReported) return;
    lastReported = stamp;
    for (const listener of listeners) {
      try { listener(state); } catch (error) { console.error("Colony display error", error); }
    }
  }

  function inTurn(fn) {
    const run = () => (navigator.locks && navigator.locks.request)
      ? navigator.locks.request(receiptKey, fn)
      : fn();
    const task = queue.then(run, run);
    queue = task.catch(() => {});
    return task;
  }

  let accessLost=false;
  const link=detail=>window.dispatchEvent(new CustomEvent('vacancy-link',{detail}));
  function askHost(op, action, id = requestId()) {
    if(accessLost)return Promise.reject(new Error('Reopen Vacancy to use the active account.'));
    if (!room || window.parent === window) {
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
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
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
    return inTurn(async () => (await reconcile()) ?? askHost('load'));
  }
  function act(action) {
    // A reconnect may settle the same action while this tap waits for the lock.
    // Keep its original receipt so a manual retry can never charge twice.
    const retryId = uncertain && JSON.stringify(uncertain.action) === JSON.stringify(action)
      ? uncertain.id : undefined;
    return inTurn(async()=>{
      if (uncertain && uncertain.id !== retryId) await reconcile();
      return askHost('act', action, retryId);
    }).catch(error=>{
      if(uncertain)link('Save unconfirmed. Retry the same action or reopen Vacancy to check it.');
      throw error;
    }).then(state => {
      publish(state);
      return state;
    });
  }
  let checking = false;
  async function refresh() {
    if (accessLost || checking || document.hidden || !listeners.size || pending.size) return;
    checking = true;
    try {
      publish(await load());
    } catch {
      if (!accessLost) link(uncertain
        ? 'Save unconfirmed. Retrying when connected…'
        : 'Connection interrupted. Showing the last saved colony. Retrying…');
    }
    finally { checking = false; }
  }

  window.addEventListener("focus", refresh);
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.ColonyStore = {
    roomId: room,
    get playerId() { return playerId; },
    load, act,
    subscribe(listener) {
      listeners.add(listener);
      if (!poll) poll = window.setInterval(refresh, 30000);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) { window.clearInterval(poll); poll = null; }
      };
    }
  };
})();
