// No database or model dependency. All IDs and clocks used for transitions are server-generated.
export type Access = {
  user: string;
  club: string;
  active: boolean;
  role: 'gm' | 'player' | 'reader';
  players: string[];
  names?: Record<string, string | null>;
};
export type Part = { id: string; name: string; about: string; aside: string; owner?: string };
export type Card = {
  id: string;
  kind: 'Person' | 'Item' | 'Event' | 'Scene';
  name: string;
  text: string;
  note: string;
  when: string;
  stage: 'hold' | 'ready' | 'next' | 'seen';
  target: string;
  witnesses: string[];
};
export type Chapter = { title: string; body: string; through: number };
export type Scene = { place: string; opening: string; cast: string[]; focus: string; question: string };
export type Pending = {
  id: string;
  actor: string;
  words: string;
  pass: boolean;
  at: number;
  destination: string;
  lease?: number;
  failure?: boolean;
};
export type Thread = Scene & {
  id: string;
  ticket: string;
  since: number;
  memory: string;
  suggest: string;
  pending?: Pending;
};
export type Moment = {
  seq: number;
  thread: string;
  place: string;
  cast: string[];
  actor: string;
  words: string;
  prose: string;
  pivot: string;
  start?: boolean;
};
export type Story = {
  parts: Part[];
  cards: Card[];
  threads: Thread[];
  history: Moment[];
  chapters: Chapter[];
  reunion?: { scene: Scene; why: string; tickets: string[] };
  pace: number;
  common: string;
  draft?: Chapter;
  writing?: { through: number; until: number };
};
export type Command =
  | { type: 'setup'; seed: unknown }
  | { type: 'claim' | 'unseat'; part: string }
  | { type: 'reply'; ticket: string; words: string; pass?: boolean; destination?: string }
  | { type: 'retry'; ticket: string }
  | { type: 'pace'; hours: number }
  | { type: 'reunion' }
  | { type: 'part'; part: Omit<Part, 'owner'> }
  | { type: 'card'; card: Omit<Card, 'witnesses'> }
  | { type: 'stage'; replace: string[]; scenes: Scene[] }
  | { type: 'guide'; ticket: string; prose: string; focus: string; question: string; pivot: string }
  | { type: 'write'; through: number }
  | { type: 'publish' | 'draft'; chapter: Chapter }
  | { type: 'discard' };
export type Input = Command | { type: 'view' };
export type Direction = {
  prose: string;
  focus: string;
  question: string;
  memory: string;
  pivot: string;
  introduce: string[];
  suggest: string;
  away?: { prose: string; question: string };
};
export class RuleError extends Error {}
export function check(test: unknown, msg = 'Check the fields and try again.'): asserts test {
  if (!test) throw new RuleError(msg);
}
function line(s: unknown, max: number, optional = false) {
  if (optional && s == null) return '';
  check(
    typeof s === 'string' && s.length <= max && (optional || s.trim()),
    'Missing or oversized text. Check the scene, character and question.',
  );
  return s.trim();
}
function list<T>(v: T[], max: number, min = 0) {
  check(Array.isArray(v) && v.length >= min && v.length <= max, 'Check the number of entries.');
  return v;
}
function ids(v: string[], max = 12, min = 1) {
  const values = list(v, max, min).map((x) => line(x, 64));
  check(new Set(values).size === values.length, 'Each person can be in only one place.');
  return values;
}
const uid = () => crypto.randomUUID();
const cleanPart = (p: Part): Part => ({
  id: line(p.id, 64),
  name: line(p.name, 64),
  about: line(p.about, 1200, true),
  aside: line(p.aside, 2000, true),
});
function cleanCard(c: Omit<Card, 'witnesses'>, s: Story): Card {
  check(['Person', 'Item', 'Event', 'Scene'].includes(c.kind));
  check(['hold', 'ready', 'next', 'seen'].includes(c.stage));
  check(!c.target || s.threads.some((t) => t.id === c.target), 'Choose a current storyline.');
  return {
    id: line(c.id, 64),
    kind: c.kind,
    name: line(c.name, 90),
    text: line(c.text, 1600),
    note: line(c.note, 2000, true),
    when: line(c.when, 600, true),
    stage: c.stage,
    target: c.target || '',
    witnesses: [],
  };
}
function createThread(s: Story, scene: Scene, now: number): Thread {
  const cast = ids(scene.cast);
  check(
    cast.includes(scene.focus) && cast.every((id) => s.parts.some((p) => p.id === id)),
    'Give the question to someone in this scene.',
  );
  return {
    id: uid(),
    ticket: uid(),
    since: now,
    cast,
    place: line(scene.place, 90),
    opening: line(scene.opening, 3500),
    focus: scene.focus,
    question: line(scene.question, 500),
    memory: '',
    suggest: '',
  };
}
export function bridge(s: Story, proposal: Scene & { why: string }, a: Access, now: number) {
  check(a.role === 'gm' && s.threads.length > 1 && s.threads.every((t) => !t.pending));
  const cast = s.threads.flatMap((t) => t.cast);
  const { place, opening, focus, question } = createThread(s, { ...proposal, cast }, now);
  check(available(s, a, focus));
  s.reunion = {
    scene: { place, opening, focus, question, cast },
    why: line(proposal.why, 650),
    tickets: s.threads.map((t) => t.ticket),
  };
}
function enter(s: Story, t: Thread) {
  s.threads.push(t);
  s.history.push({
    seq: s.history.length + 1,
    thread: t.id,
    cast: t.cast,
    place: t.place,
    actor: '',
    words: '',
    prose: t.opening,
    pivot: '',
    start: true,
  });
}
export type Seed = {
  version: 1;
  common: string;
  parts: Part[];
  cards: Card[];
  chapters: Chapter[];
  scene: Scene;
};
export function start(input: unknown, now: number): Story {
  const x = input as Seed;
  check(x?.version === 1, 'Choose a Flamingo campaign file (version 1).');
  const parts = list(x.parts, 12, 1).map(cleanPart);
  ids(parts.map((p) => p.id));
  check(
    new Set(parts.map((p) => p.name.toLowerCase())).size === parts.length,
    'Give each part a unique name.',
  );
  const s: Story = {
    parts,
    common: line(x.common, 6000, true),
    pace: 24,
    threads: [],
    history: [],
    cards: [],
    chapters: list(x.chapters, 100).map((ch) => ({
      title: line(ch.title, 110),
      body: line(ch.body, 40000),
      through: 0,
    })),
  };
  enter(s, createThread(s, x.scene, now));
  s.cards = list(x.cards, 120).map((c) => cleanCard(c, s));
  ids(
    s.cards.map((c) => c.id),
    120,
    0,
  );
  return s;
}
export function person(s: Story, id: string) {
  const p = s.parts.find((p) => p.id === id);
  check(p, 'Unknown cast member.');
  return p;
}
export const available = (s: Story, a: Access, id: string) => a.players.includes(person(s, id).owner || '');
export const covered = (s: Story) => s.chapters.at(-1)?.through ?? 0;
export function readyThrough(s: Story) {
  // A fresh prompt or scene setting alone is never a chapter.
  return [...s.history].reverse().find((e) => !e.start && e.seq > covered(s))?.seq ?? 0;
}
export function eligible(s: Story, t: Thread, a: Access) {
  const p = t.pending;
  const all = t.cast.filter((id) => available(s, a, id) && !(p?.destination && id === p.actor));
  const others = all.filter((id) => id !== p?.actor);
  return p?.pass ? others : all;
}
export function visibleCards(s: Story, cast: string[]) {
  return s.cards.filter(
    (c) => c.stage === 'seen' && (!c.witnesses.length || cast.every((id) => c.witnesses.includes(id))),
  );
}
export function released(s: Story, t: Thread) {
  return s.cards
    .filter((c) => (c.stage === 'next' || c.stage === 'ready') && (!c.target || c.target === t.id))
    .sort((a, b) => Number(b.stage === 'next') - Number(a.stage === 'next'))
    .slice(0, 10);
}
function findThread(s: Story, ticket: string) {
  const t = s.threads.find((t) => t.ticket === ticket);
  check(t, 'This question has changed. Refresh the scene.');
  return t;
}
export function holdUntil(s: Story, t: Thread) {
  // Intercut after two consecutive beats. A quiet second group can delay a cut
  // briefly but can never block play for an entire response window.
  if (!t.pending || s.threads.length < 2) return 0;
  const prev = s.history.filter((e) => !e.start).slice(-2);
  if (prev.length < 2 || !prev.every((e) => e.thread === t.id)) return 0;
  const other = s.threads.filter((v) => v.id !== t.id).sort((x, y) => x.since - y.since)[0];
  return Math.min(other.since + s.pace * 3600000, t.pending.at + Math.min(s.pace * 900000, 2 * 3600000));
}
function resolve(s: Story, t: Thread, x: Direction, now: number, a: Access, manual = false) {
  const p = t.pending;
  check(manual || p);
  const prose = line(x.prose, 2400, !p && manual);
  const question = line(x.question, 500);
  const focus = line(x.focus, 64);
  const move = p?.destination && !manual;
  const cast = t.cast.slice();
  const previousMemory = t.memory;
  check(
    (manual ? t.cast : eligible(s, t, a)).includes(focus),
    'The director must choose an available player in this scene.',
  );
  const known = released(s, t);
  const shown = ids(x.introduce, 1, 0);
  check(shown.every((id) => known.some((c) => c.id === id)));
  if (!manual && known[0]?.stage === 'next') check(shown.includes(known[0].id), 'Missed the GM’s cue.');
  const away =
    move && p
      ? createThread(
          s,
          {
            cast: [p.actor],
            focus: p.actor,
            place: p.destination,
            opening: line(x.away?.prose, 1600),
            question: line(x.away?.question, 500),
          },
          now,
        )
      : null;
  const memory = line(x.memory, 2400, true);
  const suggestion = line(x.suggest, 500, true);
  const pivot = line(x.pivot, 400, true);
  if (!manual) {
    check(memory.length > 0, 'The director must return continuity notes.');
    if (away) check(away.question.endsWith('?') && !away.question.slice(0, -1).includes('?'));
    check(question.endsWith('?') && !question.slice(0, -1).includes('?'), 'Ask one question.');
    for (const name of s.parts.map((c) => c.name)) {
      const literal = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const inventedSpeech = new RegExp(
        '(?:^|[\\s“”.,])' +
          literal +
          '\\s+(?:says?|said|tells?|replies|replied|whispers?|decides?|agrees?|answers?)\\b',
        'iu',
      );
      check(
        !inventedSpeech.test(prose + ' ' + (away?.opening || '')),
        'A player must supply their own dialogue.',
      );
    }
  }
  for (const c of known.filter((c) => shown.includes(c.id))) {
    c.stage = 'seen';
    c.witnesses = cast;
    c.target = '';
  }
  if (prose)
    s.history.push({
      seq: s.history.length + 1,
      thread: t.id,
      place: t.place,
      cast,
      actor: p?.actor || '',
      words: p?.words || '',
      prose,
      pivot,
    });
  t.memory = memory;
  t.suggest = suggestion;
  t.focus = focus;
  t.question = question;
  t.since = now;
  t.ticket = uid();
  delete t.pending;
  if (away && p) {
    t.cast = t.cast.filter((id) => id !== p.actor);
    // The response at departure belongs to the original group, but the
    // remaining group's subsequent events and conversation do not follow.

    away.memory = previousMemory;
    enter(s, away);
  }
}
// Used only for a model result tied to the exact reply which claimed the job.
export function finish(s: Story, a: Access, job: string, x: Direction, now: number) {
  const t = s.threads.find((k) => k.pending?.id === job);
  check(t && t.pending && available(s, a, t.pending.actor), 'Reply already resolved or seat unavailable.');
  resolve(s, t, x, now, a);
}
export function chapter(s: Story, c: Chapter) {
  check(
    Number.isInteger(c.through) &&
      c.through > covered(s) &&
      c.through <= readyThrough(s) &&
      !s.history[c.through - 1]?.start,
    'No new resolved scene to include.',
  );
  return { title: line(c.title, 110), body: line(c.body, 40000), through: c.through };
}
export function change(s: Story | null, a: Access, c: Command, now: number): Story {
  check(a.active && a.role !== 'reader', 'This story is read-only.');
  const gm = a.role === 'gm';
  if (c.type === 'setup') {
    check(gm && !s, 'Only the GM can open a new room, once.');
    return start(c.seed, now);
  }
  check(s, 'The GM needs to open the story first.');
  if (['reply', 'stage', 'guide', 'part', 'claim', 'unseat'].includes(c.type)) delete s.reunion;
  if (c.type === 'claim') {
    const part = person(s, c.part);
    check(
      !gm && a.players.includes(a.user) && !s.parts.some((p) => p.owner === a.user) && !part.owner,
      'That part is already taken or unavailable.',
    );
    part.owner = a.user;
  } else if (c.type === 'reply' || c.type === 'retry') {
    const t = findThread(s, c.ticket);
    check(
      (!gm && person(s, t.focus).owner === a.user && available(s, a, t.focus)) ||
        (gm && c.type === 'retry'),
      'Wait for your question.',
    );
    if (c.type === 'reply') {
      check(!t.pending, 'Your answer is already saved.');
      const pass = c.pass === true;
      const destination = pass ? '' : line(c.destination, 90, true);
      if (destination || pass)
        check(
          t.cast.some((id) => id !== t.focus && available(s, a, id)),
          'No other seated player here. Ask the GM to cut away.',
        );
      if (destination) check(s.threads.length < 4, 'The GM can bring two groups together first.');
      t.pending = {
        id: uid(),
        actor: t.focus,
        words: pass ? '' : line(c.words, 1800),
        at: now,
        destination,
        pass,
      };
    } else {
      check(t.pending && (!t.pending.lease || t.pending.lease <= now), 'Still working on this reply.');
      check(gm || holdUntil(s, t) <= now, 'The other scene has the floor.');
      check(
        gm || !t.pending.failure || now - (t.pending.lease ?? 0) >= 15000,
        'Wait a few seconds before retrying.',
      );
      t.pending.id = uid();
      t.pending.failure = false;
    }
  } else {
    check(gm, 'Only the GM can do that.');
    switch (c.type) {
      case 'unseat': {
        const p = person(s, c.part);
        check(!s.threads.some((t) => t.pending?.actor === p.id), 'Resolve the saved answer first.');
        delete p.owner;
        break;
      }
      case 'part': {
        const p = cleanPart(c.part);
        const prev = s.parts.find((v) => v.id === p.id);
        check(
          !s.parts.some((v) => v.id !== p.id && v.name.toLowerCase() === p.name.toLowerCase()),
          'That name is already in use.',
        );
        if (prev) {
          check(prev.name === p.name, 'Keep the original cast name.');
          Object.assign(prev, p);
        } else {
          check(s.parts.length < 12);
          s.parts.push(p);
        }
        break;
      }
      case 'reunion':
        check(
          s.threads.length > 1 && s.threads.every((t) => !t.pending),
          'Resolve open replies before planning a reunion.',
        );
        delete s.reunion;
        break;
      case 'pace':
        check([6, 12, 24, 48, 72].includes(c.hours));
        s.pace = c.hours;
        break;
      case 'card': {
        const v = cleanCard(c.card, s);
        const prev = s.cards.find((y) => y.id === v.id);
        if (prev?.stage === 'seen') {
          check(v.stage === 'seen', 'A revealed fact cannot go back into the vault.');
          v.witnesses = prev.witnesses;
        }
        if (v.stage === 'seen' && v.target) {
          v.witnesses = s.threads.find((y) => y.id === v.target)!.cast.slice();
          v.target = '';
        }
        if (prev) Object.assign(prev, v);
        else {
          check(s.cards.length < 120);
          s.cards.push(v);
        }
        break;
      }
      case 'stage': {
        const replace = ids(c.replace, 4, 0);
        const leaving = s.threads.filter((t) => replace.includes(t.id));
        check(
          leaving.length === replace.length && !leaving.some((t) => t.pending),
          'Resolve saved answers before moving the cast.',
        );
        const keep = s.threads.filter((t) => !replace.includes(t.id));
        const next = list(c.scenes, 4, 1).map((x) => createThread(s, x, now));
        const members = ids([...keep, ...next].flatMap((x) => x.cast));
        check(
          leaving.flatMap((t) => t.cast).every((id) => members.includes(id)) &&
            keep.length + next.length <= 4,
          'Account for every player across at most four scenes.',
        );
        for (const plan of s.cards.filter((k) => replace.includes(k.target))) {
          plan.target = next.length === 1 ? next[0].id : '';
          if (next.length > 1 && plan.stage !== 'seen') plan.stage = 'hold';
        }
        s.threads = keep;
        for (const t of next) enter(s, t);
        break;
      }
      case 'guide': {
        const t = findThread(s, c.ticket);
        resolve(
          s,
          t,
          {
            prose: c.prose,
            question: c.question,
            focus: c.focus,
            pivot: c.pivot,
            memory: t.memory,
            suggest: '',
            introduce: [],
          },
          now,
          a,
          true,
        );
        break;
      }
      case 'write':
        check(!s.draft && (!s.writing || s.writing.until <= now), 'Review the current draft first.');
        chapter(s, { through: c.through, title: '_', body: '_' });
        s.writing = { through: c.through, until: now + 60000 };
        break;
      case 'draft':
        check(
          s.draft?.through === c.chapter.through || (!s.draft && (!s.writing || s.writing.until <= now)),
        );
        s.draft = chapter(s, c.chapter);
        delete s.writing;
        break;
      case 'publish':
        check(s.draft?.through === c.chapter.through, 'Save this chapter as a draft first.');
        s.chapters.push(chapter(s, c.chapter));
        delete s.draft;
        break;
      case 'discard':
        delete s.draft;
        break;
      default:
        throw new RuleError('Unknown action.');
    }
  }
  return s;
}
