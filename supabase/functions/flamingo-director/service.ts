import { bridge, change, chapter, check, finish, holdUntil, person, RuleError } from './engine.ts';
import type { Access, Direction, Input, Story, Scene } from './engine.ts';
import { turnPrompt, editorPrompt, reunionPrompt, project } from './director.ts';

export type Snapshot = { rev: number; story: Story | null; actor: Access };
export type Port = {
  read: () => Promise<Snapshot>;
  save: (snapshot: Snapshot) => Promise<number | null>;
  generate: (
    request: { system: string; data: unknown },
    task: 'scene' | 'chapter' | 'reunion',
  ) => Promise<unknown>;
  alert: (users: string[]) => Promise<void>;
  now: () => number;
};

function targets(before: string[], s: Story, a: Access) {
  return s.threads.flatMap((t) => {
    const owner = person(s, t.focus).owner;
    return !before.includes(t.ticket) && owner && a.players.includes(owner) ? [owner] : [];
  });
}

type RequestData = { rev?: number; action: Input };
export async function dispatch(port: Port, request: RequestData) {
  return run(port, request);
}

// Server-only continuation, after a different group has made its move.
// Never manufactures a reply or takes over an in-flight/failed job.
export async function resumeQueued(port: Port) {
  const { actor, story, rev } = await port.read();
  if (!actor.active || actor.role === 'reader' || !story) return;
  const due = story.threads.find(
    (t) => t.pending && !t.pending.lease && !t.pending.failure && holdUntil(story, t) <= port.now(),
  );
  if (due?.pending) await run(port, { rev, action: { type: 'retry', ticket: due.ticket } }, due.pending.id);
}

async function run(port: Port, request: RequestData, queuedId?: string) {
  const snap = await port.read();
  const a = snap.actor;
  const cmd = request.action;
  const now = port.now();
  const view = (record: Snapshot, notice = '') => ({
    view: project(record.story, record.actor, record.rev, port.now()),
    notice,
  });
  if (cmd?.type === 'view') return view(snap);
  if (request.rev !== snap.rev && cmd?.type !== 'reply')
    throw new RuleError('The story changed in another window. Refresh before continuing.');
  const tickets = snap.story?.threads.map((t) => t.ticket) ?? [];
  // Only resumeQueued supplies queuedId. A client retry must go through
  // change(), including the normal player ownership checks.
  if (queuedId) {
    const candidate = snap.story?.threads.find((t) => t.pending?.id === queuedId);
    check(
      a.active &&
        a.role !== 'reader' &&
        cmd.type === 'retry' &&
        candidate?.ticket === cmd.ticket &&
        !candidate.pending?.lease &&
        !candidate.pending?.failure &&
        holdUntil(snap.story!, candidate) <= now,
    );
  }
  const s = queuedId ? snap.story! : change(snap.story, a, cmd, now);
  snap.story = s;
  const t =
    cmd.type === 'reply' || cmd.type === 'retry'
      ? s.threads.find((t) => t.ticket === cmd.ticket)
      : undefined;
  const waiting = t && holdUntil(s, t) > now && cmd.type !== 'retry';
  const job = waiting ? undefined : t?.pending;
  if (job) job.lease = now + 60000;
  let rev = await port.save(snap);
  check(rev, 'Another player just acted. Refresh to see the latest scene.');
  let notice = waiting ? 'Answer saved. The other group has a short window to respond.' : '';
  const alert = async (ids: string[]) => {
    if (ids.length) await port.alert(ids).catch(() => undefined);
  };
  await alert(targets(tickets, s, a));
  let writing = cmd.type === 'write' ? s.writing : undefined;
  let current = s;
  if (cmd.type === 'reunion') {
    try {
      const plan = await port.generate(reunionPrompt(s, a), 'reunion');
      bridge(s, plan as Scene & { why: string }, a, port.now());
    } catch {
      return view(
        await port.read(),
        'No usable reunion suggestion. You can still stage the next scene yourself.',
      );
    }
    if (!(await port.save({ story: s, actor: a, rev })))
      notice = 'The group moved on. Ask for a new meeting point.';
  }

  if (t && job) {
    const prompt = turnPrompt(s, t, a);
    let response: unknown;
    try {
      response = await port.generate(prompt, 'scene');
    } catch {
      response = null;
    }
    // A different branch can advance during inference. Only apply this result if
    // the relevant story, roster, evidence, job and open question are unchanged.
    for (let n = 0; n < 3; n++) {
      const live = await port.read();
      const state = live.story;
      const active = state?.threads.find((v) => v.pending?.id === job.id);
      if (!live.actor.active || live.actor.role !== a.role || !state || !active?.pending) return view(live);
      const before = state.threads.map((t) => t.ticket);
      const next = structuredClone(state);
      let ok = false;
      try {
        check(response && JSON.stringify(turnPrompt(state, active, live.actor)) === JSON.stringify(prompt));
        finish(next, live.actor, job.id, response as Direction, port.now());
        ok = true;
      } catch {
        active.pending.failure = true;
        active.pending.lease = port.now();
        notice = 'Your reply is saved. The director paused. Retry or ask the GM to continue.';
      }
      current = ok ? next : state;
      writing = undefined;
      const lastChange = current.history.slice(state.history.length).find((e) => e.pivot);
      if (ok && lastChange && !current.draft && !current.writing) {
        writing = { through: lastChange.seq, until: port.now() + 60000 };
        current.writing = writing;
      }
      rev = await port.save({ ...live, story: current });
      if (!rev) continue;
      await alert(targets(before, current, live.actor));
      break;
    }
    if (!rev) return view(await port.read(), 'Reply saved. Check the active scene before retrying.');
  }
  if (writing) {
    // Never send the vault, private asides or open questions to the editor.
    let result: unknown;
    try {
      result = await port.generate(editorPrompt(current, writing.through), 'chapter');
    } catch {
      result = null;
    }
    for (let n = 0; n < 3; n++) {
      const live = await port.read();
      const state = live.story;
      if (
        !state?.writing ||
        !live.actor.active ||
        live.actor.role !== a.role ||
        state.writing.until !== writing.until ||
        state.writing.through !== writing.through
      )
        break;
      delete state.writing;
      try {
        const draft = result as { title: string; body: string };
        state.draft = chapter(state, { title: draft.title, body: draft.body, through: writing.through });
      } catch {
        if (a.role === 'gm')
          notice = 'No usable draft returned. The scene is intact. Write a draft or try again.';
      }
      if (await port.save(live)) break;
    }
  }
  return view(await port.read(), notice);
}
