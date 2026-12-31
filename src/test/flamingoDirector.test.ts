import { describe, it, expect, vi } from 'vitest';
import {
  change,
  finish,
  holdUntil,
  start,
  covered,
} from '../../supabase/functions/flamingo-director/engine.ts';
import type {
  Access,
  Card,
  Direction,
  Seed,
  Story,
  Command,
} from '../../supabase/functions/flamingo-director/engine.ts';
import { editorPrompt, project, turnPrompt } from '../../supabase/functions/flamingo-director/director.ts';
import { dispatch, resumeQueued } from '../../supabase/functions/flamingo-director/service.ts';
import type { Port } from '../../supabase/functions/flamingo-director/service.ts';

const gm: Access = { user: 'host', role: 'gm', club: 'club', active: true, players: ['a', 'b', 'c'] };
const player = (user: string): Access => ({ ...gm, role: 'player', user });
const reader: Access = { ...gm, user: 'spectator', role: 'reader' };
const a = player('a'),
  b = player('b');
const card: Card = {
  id: 'prop',
  name: 'Vault key',
  kind: 'Item',
  text: 'Small brass key.',
  note: 'hidden identity',
  when: 'door opens',
  stage: 'hold',
  target: '',
  witnesses: [],
};
const seed: Seed = {
  version: 1,
  common: 'Old friends.',
  scene: {
    place: 'Cafe',
    cast: ['a', 'b', 'c'],
    opening: 'A glass fell.',
    focus: 'a',
    question: 'What do you do?',
  },
  chapters: [{ title: 'Beginning', body: 'Book only.', through: 0 }],
  cards: [card],
  parts: ['Ari', 'Bea', 'Cy'].map((name, i) => ({
    id: gm.players[i],
    name,
    about: 'Local',
    aside: 'Private ' + name,
  })),
};
const sample: Direction = {
  prose: 'The door opened.',
  focus: 'b',
  question: 'What do you tell the clerk?',
  memory: 'Door open.',
  pivot: '',
  suggest: '',
  introduce: [],
};
const at = 1000;
function room() {
  const s = start(seed, at);
  gm.players.forEach((id) => change(s, player(id), { type: 'claim', part: id }, at));
  return s;
}
function reply(s: Story, user = a, extra: Partial<Extract<Command, { type: 'reply' }>> = {}) {
  const t = s.threads.find((t) => t.cast.includes(user.user))!;
  change(s, user, { type: 'reply', ticket: t.ticket, words: 'I knock.', ...extra }, at);
  return t.pending!.id;
}
function split(s: Story) {
  change(
    s,
    gm,
    {
      type: 'stage',
      replace: [s.threads[0].id],
      scenes: [
        { ...seed.scene, cast: ['a'], place: 'West', opening: 'West only.' },
        { ...seed.scene, cast: ['b', 'c'], focus: 'b', place: 'East', opening: 'East only.' },
      ],
    },
    at,
  );
}
function fake(actor: Access) {
  let story = room(),
    rev = 10,
    now = at;
  const generate = vi.fn<Port['generate']>(async () => sample);
  const alert = vi.fn<Port['alert']>(async () => {});
  const port: Port = {
    now: () => now,
    read: async () => ({ actor, story: structuredClone(story), rev }),
    save: async (x) => {
      if (x.rev !== rev) return null;
      story = structuredClone(x.story!);
      return ++rev;
    },
    alert,
    generate,
  };
  const call = (action: Command, version = rev) => dispatch(port, { action, rev: version });
  return {
    call,
    port,
    generate,
    alert,
    story: () => story,
    advance: () => {
      now += 61000;
    },
    switch: (user: Access) => {
      actor = user;
    },
  };
}
describe('Flamingo campaign', () => {
  it('imports prose only once and strips forged owner, witness, and book cursors', () => {
    const s = start(
      {
        ...seed,
        parts: seed.parts.map((p) => ({ ...p, owner: 'x' })),
        chapters: [{ title: 'Old', body: 'Old', through: 9 }],
      },
      at,
    );
    expect(s.parts[0].owner).toBeUndefined();
    expect(covered(s)).toBe(0);
    expect(() => change(s, gm, { type: 'setup', seed }, at)).toThrow();
    expect(() => change(null, a, { type: 'setup', seed }, at)).toThrow();
    expect(() => start({ ...seed, parts: [seed.parts[0], seed.parts[0]] }, at)).toThrow();
  });
  it('reserves one seat per volunteer and blocks the director, readers and stale tabs', () => {
    const s = start(seed, at);
    const claim: Command = { type: 'claim', part: 'a' };
    for (const who of [reader, gm, { ...a, active: false }])
      expect(() => change(s, who, claim, at)).toThrow();
    change(s, a, claim, at);
    expect(() => change(s, b, claim, at)).toThrow();
    expect(() => change(s, a, { type: 'claim', part: 'b' }, at)).toThrow();
    expect(() => reply(s, b)).toThrow();
    expect(() => change(s, a, { type: 'pace', hours: 12 }, at)).toThrow();
    expect(() => reply(s, { ...a, players: [] })).toThrow();
    const key = s.threads[0].ticket;
    reply(s);
    expect(() => reply(s)).toThrow();
    expect(() => change(s, gm, { type: 'unseat', part: 'a' }, at)).toThrow();
    change(
      s,
      gm,
      {
        type: 'guide',
        ticket: key,
        prose: 'A knock in return.',
        focus: 'a',
        question: 'What next?',
        pivot: '',
      },
      at,
    );
    expect(() => reply(s, a, { ticket: key })).toThrow();
  });
  it('keeps planning, audience and character knowledge separate even in model input', () => {
    const s = room();
    reply(s);
    for (const data of [project(s, b, 1, at), turnPrompt(s, s.threads[0], a), editorPrompt(s, 1)]) {
      const out = JSON.stringify(data);
      expect(out).not.toMatch(/hidden identity|Private Ari|Vault key/);
    }
    expect(JSON.stringify(turnPrompt(s, s.threads[0], a))).not.toContain('Book only.');
    expect(JSON.stringify(project(s, b, 1, at))).not.toContain('I knock.');
    expect(JSON.stringify(project(s, reader, 1, at))).not.toMatch(/Cafe|Ari|Vault key/);
    expect(project(s, reader, 1, at).chapters).toHaveLength(1);
    expect(project(s, a, 1, at).parts[0].aside).toBe('Private Ari');
    expect(project(s, gm, 1, at).cards[0].note).toBe('hidden identity');
  });
  it('rejects jumps, invented player speech, two questions and locked reveals', () => {
    const s = room(),
      job = reply(s);
    for (const patch of [
      { focus: 'unknown' },
      { prose: 'Bea said “Yes.”' },
      { question: 'What? Why?' },
      { introduce: ['prop'] },
    ]) {
      expect(() => finish(s, a, job, { ...sample, ...patch }, at)).toThrow();
    }
    expect(s.history).toHaveLength(1);
    change(s, gm, { type: 'card', card: { ...card, stage: 'next' } }, at);
    expect(() => finish(s, a, job, sample, at)).toThrow();
    finish(s, a, job, { ...sample, introduce: ['prop'], prose: 'The clerk held up the key.' }, at);
    expect(project(s, b, 1, at).cards[0].note).toBe('');
    expect(() => finish(s, a, job, sample, at)).toThrow();
  });
  it('never auto-answers an overdue turn, and a pass transfers the question', () => {
    const s = room();
    expect(project(s, a, 1, at + 86400000).threads[0].overdue).toBe(true);
    const job = reply(s, a, { pass: true });
    expect(() => finish(s, a, job, { ...sample, focus: 'a' }, at)).toThrow();
    finish(s, a, job, sample, at);
    expect(s.history.at(-1)?.words).toBe('');
    expect(s.threads[0].focus).toBe('b');
  });
  it('lets the actor leave without dragging others or reading the other plot', () => {
    const s = room();
    finish(
      s,
      a,
      reply(s, a, { destination: 'The pier' }),
      { ...sample, away: { prose: 'Only gulls.', question: 'Where do you look?' } },
      at,
    );
    expect(s.threads.map((t) => t.cast)).toEqual([['b', 'c'], ['a']]);
    expect(project(s, a, 1, at).threads[0].place).toBe('The pier');
    expect(JSON.stringify(project(s, b, 1, at))).not.toContain('Only gulls.');
    expect(() => finish(s, b, reply(s, b), { ...sample, focus: 'a' }, at)).toThrow();
  });
  it('intercuts after two beats and reunites without pooling witnesses', () => {
    const s = room();
    split(s);
    const [west, east] = s.threads;
    change(s, gm, { type: 'card', card: { ...card, target: west.id, stage: 'seen' } }, at);
    for (let i = 0; i < 2; i++) finish(s, a, reply(s), { ...sample, focus: 'a' }, at);
    const third = reply(s);
    expect(holdUntil(s, west)).toBe(at + 7200000);
    expect(project(s, a, 1, at).threads[0].pending?.canRetry).toBe(false);
    expect(project(s, a, 1, at + 7300000).threads[0].pending?.canRetry).toBe(true);
    expect(() =>
      change(s, gm, { type: 'stage', replace: [west.id, east.id], scenes: [seed.scene] }, at),
    ).toThrow();
    finish(s, b, reply(s, b), sample, at);
    expect(holdUntil(s, west)).toBe(0);
    finish(s, a, third, { ...sample, focus: 'a' }, at);
    change(s, gm, { type: 'stage', replace: [west.id, east.id], scenes: [seed.scene] }, at);
    expect(s.threads).toHaveLength(1);
    expect(JSON.stringify(project(s, b, 2, at))).not.toMatch(/West only|Vault key/);
    reply(s);
    const shared = JSON.stringify(turnPrompt(s, s.threads[0], a));
    expect(shared).not.toMatch(/West only|East only|Vault key/);
  });
  it('offers the GM a cross-cut that stays private until staged and expires on new action', async () => {
    const app = fake(gm);
    split(app.story());
    app.generate.mockResolvedValueOnce({
      ...seed.scene,
      opening: 'A telephone rings.',
      why: 'Wait until both are ready.',
    });
    const proposal = await app.call({ type: 'reunion' });
    expect(proposal.view.reunion?.why).toContain('both');
    expect(proposal.view.threads).toHaveLength(2);
    expect(JSON.stringify(project(app.story(), b, 3, at))).not.toContain('both are ready');
    app.switch(a);
    await expect(app.call({ type: 'reunion' })).rejects.toThrow();
    reply(app.story(), a);
    expect(project(app.story(), gm, 3, at).reunion).toBeUndefined();
  });
  it('wakes only the deferred group after another scene advances, even if the first player left', async () => {
    const app = fake(a);
    split(app.story());
    for (let i = 0; i < 2; i++) finish(app.story(), a, reply(app.story()), { ...sample, focus: 'a' }, at);
    const answer = await app.call({
      type: 'reply',
      ticket: app.story().threads[0].ticket,
      words: 'I keep watch.',
    });
    expect(answer.view.threads[0].pending?.wait).toBeGreaterThan(at);
    expect(app.generate).not.toHaveBeenCalled();
    app.switch(b);
    await app.call({ type: 'reply', ticket: app.story().threads[1].ticket, words: 'I wait.' });
    app.generate.mockResolvedValueOnce({ ...sample, focus: 'a' });
    await resumeQueued(app.port);
    await resumeQueued(app.port);
    expect(app.generate).toHaveBeenCalledTimes(2);
    expect(app.story().history.filter((e) => e.words === 'I keep watch.')).toHaveLength(1);
    expect(app.story().threads[0].pending).toBeUndefined();
    expect(JSON.stringify(project(app.story(), b, 3, at))).not.toContain('I keep watch.');
  });
  it('preserves a failed reply and retries it once with a spoiler-free notification', async () => {
    const app = fake(a),
      ticket = app.story().threads[0].ticket;
    app.generate.mockRejectedValueOnce(Error('offline'));
    const r = await app.call({ type: 'reply', ticket, words: 'My line.' });
    expect(r.view.threads[0].pending?.failed).toBe(true);
    expect(app.alert).not.toHaveBeenCalled();
    app.advance();
    await app.call({ type: 'retry', ticket });
    await expect(app.call({ type: 'retry', ticket })).rejects.toThrow();
    expect(app.story().history.filter((x) => x.words === 'My line.')).toHaveLength(1);
    expect(app.alert).toHaveBeenCalledExactlyOnceWith(['b']);
  });
  it('freezes a pivot into an editable draft and appends it once without swallowing later actions', async () => {
    const app = fake(a);
    app.generate
      .mockResolvedValueOnce({ ...sample, pivot: 'The evidence changed hands.' })
      .mockResolvedValueOnce({ title: 'New', body: 'A knock.' });
    const answer = await app.call({
      type: 'reply',
      ticket: app.story().threads[0].ticket,
      words: 'I knock.',
    });
    expect(answer.view.draft).toBeUndefined();
    expect(answer.view.chapters).toHaveLength(1);
    const draft = app.story().draft!;
    expect(draft.through).toBe(2);
    const publish: Command = { type: 'publish', chapter: { ...draft, title: 'Edited' } };
    await expect(app.call(publish)).rejects.toThrow();
    app.switch(b);
    await app.call({ type: 'reply', ticket: app.story().threads[0].ticket, words: 'I wait.' });
    app.switch(gm);
    const r = await app.call(publish);
    expect(r.view.chapters.map((x) => x.title)).toEqual(['Beginning', 'Edited']);
    expect(r.view.through).toBe(3);
    expect(r.view.covered).toBe(2);
    await expect(app.call(publish)).rejects.toThrow();
    expect(JSON.stringify(editorPrompt(app.story(), 3).data.events)).not.toContain('I knock.');
  });
  it('discards a late director result after a human resolution and blocks a racing reply', async () => {
    const app = fake(a),
      ticket = app.story().threads[0].ticket;
    app.generate.mockImplementationOnce(async () => {
      await expect(app.call({ type: 'reply', ticket, words: 'Duplicate' })).rejects.toThrow();
      app.switch(gm);
      await app.call({
        type: 'guide',
        ticket,
        focus: 'c',
        prose: 'Human outcome.',
        question: 'Which one?',
        pivot: '',
      });
      app.switch(a);
      return sample;
    });
    await app.call({ type: 'reply', ticket, words: 'First.' });
    expect(app.story().history).toHaveLength(2);
    expect(app.story().history.at(-1)?.prose).toBe('Human outcome.');
  });
});
