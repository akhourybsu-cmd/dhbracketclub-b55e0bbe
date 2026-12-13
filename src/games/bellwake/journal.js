import { BELL_BATCH_TICKS } from '../../../supabase/functions/_shared/arcade/bellwake/replay.js';
import { bankSparks, earnedSparks, lights } from './keeper.js';

export function readSlot(key) {
  try {
    const x = JSON.parse(localStorage.getItem(key));
    return x?.v === 1 ? x : null;
  } catch {
    return null;
  }
}
function write(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
function remove(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
const watchId = run => run.ticket?.runId || run.watchId || 'legacy-' + run.seed;
const unfinished = run => ['play', 'choice'].includes(run?.state?.mode);

export function createJournal(prefix, api, update) {
  const slot = prefix + ':slot',
    out = prefix + ':pending:',
    inflight = new Map();
  const read = () => readSlot(slot);
  const lampKey = prefix + ':lights';
  function keeper() {
    const log = readSlot(lampKey);
    return Number.isSafeInteger(log?.sparks) && log.sparks >= 0 && Array.isArray(log.receipts)
      ? log : { v: 1, sparks: 0, equipped: 'plain', receipts: [] };
  }
  function equip(id) {
    const log = keeper();
    if (!lights.some(light => light.id === id && light.at <= log.sparks)) return false;
    return write(lampKey, { ...log, equipped: id });
  }
  function bank(run) {
    const log = keeper();
    const next = bankSparks(log, watchId(run), earnedSparks(run.state));
    return next === log || write(lampKey, next);
  }
  function persist(run) {
    return write(slot, { ...run, v: 1 }) && bank(run);
  }
  function current(run) {
    const saved = read();
    return !!saved && watchId(saved) === watchId(run);
  }
  // Only replace the exact unfinished watch the keeper saw in the prompt.
  // A Daily ticket expires normally on the server. It never gets a fabricated final frame.
  function reset(previous, replacement = null) {
    const saved = read();
    if (!unfinished(saved) || watchId(previous) !== watchId(saved) ||
        saved.state.tick !== previous.state.tick || saved.state.mode !== previous.state.mode) return false;
    if (!bank(saved)) return false;
    if (saved.ticket && !remove(out + saved.ticket.runId)) return false;
    return replacement ? write(slot, { ...replacement, v: 1 }) : remove(slot);
  }
  // Preserve records earned under each earlier Practice curve.
  function bestKey(run) {
    if (run.ticket) return prefix + ':best:daily';
    if (!run.practice) return prefix + ':best';
    return prefix + ':best:practice' + (run.practice.version >= 2 ? ':v' + run.practice.version : '');
  }
  function storeQueue(run) {
    if (run.ticket && run.queue.length) write(out + run.ticket.runId, { v: 1, queue: run.queue });
  }
  function seal(run) {
    if (!run.ticket || run.rankClosed || !run.open.length) return;
    run.queue.push({ sequence: run.sequence++, commands: run.open });
    run.open = [];
    run.openTicks = 0;
    storeQueue(run);
    if (current(run)) persist(run);
  }
  function move(run, x, y) {
    if (!run.ticket || run.rankClosed) return;
    const tail = run.open[run.open.length - 1];
    if (tail && tail[0] === 'm' && tail[1] === x && tail[2] === y) tail[3]++;
    else run.open.push(['m', x, y, 1]);
    run.openTicks++;
  }
  function pick(run, id) {
    if (run.ticket && !run.rankClosed) run.open.push(['c', id]);
  }
  async function flush(run, force = false) {
    if (!run?.ticket || !api) return;
    // A reset may arrive while a checkpoint is in flight. Finished watches
    // still sync from the outbox even after a new game has started.
    const dropped = () => run.state ? unfinished(run) && !current(run) : !readSlot(out + run.ticket.runId);
    if (dropped()) return;
    if (force || run.openTicks >= BELL_BATCH_TICKS) seal(run);
    const id = run.ticket.runId;
    if (inflight.has(id)) return inflight.get(id);
    const task = (async () => {
      while (run.queue.length) {
        const next = run.queue[0];
        try {
          const r = await api.step(id, next.sequence, next.commands);
          if (dropped()) return;
          if (!Number.isInteger(r.next) || r.next <= next.sequence)
            throw Error('The club has not confirmed this checkpoint.');
          // A response to an old retry acknowledges only the entry whose digest the server compared.
          run.queue.shift();
          run.rankStatus = r.status === 'verified' ? 'Verified by club' : 'Syncing';
          if (run.queue.length) storeQueue(run);
          else remove(out + id);
          const active = read();
          if (active?.ticket?.runId === id) {
            if (run.state) persist(run);
            else {
              active.queue = (active.queue || []).filter((q) => q.sequence > next.sequence);
              active.rankStatus = run.rankStatus;
              persist(active);
            }
          }
        } catch (error) {
          const dead =
            error?.code === 'expired' ||
            error?.code === 'invalid_replay' ||
            error?.code === 'different_submission' ||
            error?.code === 'not_eligible';
          run.rankStatus = dead ? 'Local result only' : 'Saved · retry sync';
          if (dead) {
            run.rankClosed = true;
            run.queue = [];
            run.open = [];
            run.openTicks = 0;
            remove(out + id);
          }
          if (run.state && read()?.ticket?.runId === id) persist(run);
          break;
        }
      }
      update();
    })();
    inflight.set(id, task);
    try {
      await task;
    } finally {
      inflight.delete(id);
    }
  }
  async function retryOthers(except) {
    let keys = [];
    try {
      keys = Object.keys(localStorage).filter((k) => k.startsWith(out));
    } catch {
      return;
    }
    for (const key of keys) {
      const id = key.slice(out.length),
        data = readSlot(key);
      if (id !== except && data?.queue?.length)
        await flush({ ticket: { runId: id }, queue: data.queue, open: [], openTicks: 0 });
    }
  }
  return {
    read,
    persist,
    checkpoint: run => current(run) && persist(run),
    reset,
    move,
    pick,
    flush,
    retryOthers,
    clear: () => remove(slot),
    keeper,
    equip,
    best: run => readSlot(bestKey(run))?.value,
    bestSave: (run, value) => write(bestKey(run), { v: 1, value }),
    pendingStart: () => readSlot(prefix + ':start')?.id,
    saveStart: (id) => write(prefix + ':start', { v: 1, id }),
    clearStart: () => remove(prefix + ':start'),
  };
}
