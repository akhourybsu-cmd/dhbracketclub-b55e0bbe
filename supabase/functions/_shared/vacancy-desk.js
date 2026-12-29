// Front desk, edition 1. A member staffs the motel on the radio while their
// survivor is away. The host replays the tape, then updates the shared run.
(() => {
  'use strict';
  const P = globalThis.VacancyDeskPuzzles;
  const W = globalThis.VacancyWorld;
  const kinds = ['route', 'water', 'keys'];
  const serial = (p, kind) => p.desk?.counts[kind] ?? 0;
  const open = (s, p) => !!s.colony.frontDesk && p?.condition === 'Ready' && !s.colony.displaced;

  function board(s, p, kind) {
    if (!kinds.includes(kind)) throw Error('Choose a front desk job.');
    // Only use public, stable inputs. The order of jobs, loot and die rolls
    // must have no effect on another board that's already in progress.
    let seed = 2166136261;
    for (const c of [s.colony.established, p.id, kind, serial(p, kind)].join('/')) {
      seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
    }
    return P.board(kind, seed >>> 0);
  }

  function quote(s, p) {
    const run = Object.values(s.runs).find(r =>
      r.crew.some(row => row.playerId === p.id) || r.assistants.includes(p.id));
    if (!run) return { run: null, shift: '-', saved: 0, limit: 0, minutes: 0 };
    // The original work span is frozen even for saves predating pace quotes.
    const saved = run.deskMinutes || 0;
    const span = run.endsAt + saved - run.departsAt;
    const limit = Math.floor(span / 4);
    const minutes = Math.max(0, Math.min(5, Math.ceil(span / 30), limit - saved, run.endsAt - s.minute));
    return { run, shift: run.missionId + '@' + run.departsAt + '@' + (run.dispatchId || 0), saved, limit, minutes };
  }

  function rewards(s, p) {
    const period = W.period(s), day = Math.floor(period / 2);
    return { period, day, scrap: p.desk?.paid !== period && p.salvage < 99,
      supply: s.colony.frontDesk.supplied !== day };
  }

  function submit(s, p, action) {
    if (!open(s, p)) throw Error('The front desk needs a survivor and a working motel.');
    const { kind, ticket, moves, shift } = action;
    if (!kinds.includes(kind) || ticket !== String(serial(p, kind))) {
      throw Error('This job was already filed. Open the next one at the front desk.');
    }
    if (!P.verify(board(s, p, kind), moves)) throw Error('Check the job before filing it.');
    const q = quote(s, p);
    // A return during play still earns the stamp. It cannot shorten a new trip.
    const minutes = q.shift === shift ? q.minutes : 0;
    if (minutes) {
      q.run.deskMinutes = q.saved + minutes;
      q.run.endsAt -= minutes;
    }

    const desk = p.desk ??= { counts: {route: 0, water: 0, keys: 0}, stamps: [], cards: 0 };
    const fresh = !desk.stamps.includes(kind);
    if (fresh) desk.stamps.push(kind);
    desk.counts[kind]++;
    const full = desk.stamps.length === kinds.length;
    const earned = rewards(s, p);
    const scrap = full && earned.scrap, supply = full && earned.supply;
    if (full) {
      desk.cards++;
      if (desk.cards <= 12) (desk.pageTimes ??= {})[desk.cards] = s.minute;
      desk.stamps = [];
      if (scrap) { p.salvage++; desk.paid = earned.period; }
      if (supply) {
        s.colony.supplies++;
        s.colony.frontDesk.supplied = earned.day;
        W.log(s, p.name, 'Front desk · +1 shared supply');
      }
    }
    desk.last = { kind, ticket, fresh, full, minutes, scrap, supply,
      shift: minutes ? q.shift : null, mission: minutes ? q.run.missionId : null, endsAt: minutes ? q.run.endsAt : null };
    // The engine settles an immediate return at the current colony minute.
    // Never advance the whole colony to make one assignment finish early.
    return minutes && q.run.endsAt === s.minute ? q.run : null;
  }

  globalThis.VacancyDesk = { kinds, open, board, quote, serial, rewards, submit };
})();
