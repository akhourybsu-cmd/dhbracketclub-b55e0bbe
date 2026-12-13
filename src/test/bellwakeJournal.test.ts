import { afterEach, describe, expect, it, vi } from 'vitest';
import { createJournal } from '@/games/bellwake/journal.js';
import { BellwakeEngine as E } from '../../supabase/functions/_shared/arcade/bellwake/engine.js';

function watch(id: string) {
  return {
    watchId: id, ticket: { runId: id, revision: 2 }, state: E.newRun(123, 2),
    queue: [], sequence: 0, open: [], openTicks: 0,
  };
}

describe('Bellwake reset safeguards', () => {
  const prefix = 'dh:bellwake:v1:club:member';
  afterEach(() => localStorage.clear());

  it('keeps rewards and other completed recordings when discarding an unfinished Daily', async () => {
    let confirm: () => void;
    const step = vi.fn(() => new Promise(resolve => { confirm = () => resolve({ next: 1, status: 'started' }); }));
    const book = createJournal(prefix, { step }, () => {});
    const run = watch('inflight');
    run.state.level = 6;
    book.persist(run);
    book.equip('harbor');
    book.bestSave(run, { ticks: 154 });
    book.move(run, 0, 0);
    const pending = book.flush(run, true);
    const other = prefix + ':pending:finished';
    localStorage.setItem(other, 'previous result');
    expect(book.reset(book.read())).toBe(true);
    expect(localStorage.getItem(prefix + ':pending:inflight')).toBeNull();
    confirm();
    await pending;
    expect(book.checkpoint(run)).toBe(false);
    await book.flush(run, true);
    expect(step).toHaveBeenCalledTimes(1);
    expect(book.read()).toBeNull();
    expect(localStorage.getItem(other)).toBe('previous result');
    expect(book.keeper()).toMatchObject({ sparks: 5, equipped: 'harbor' });
    expect(book.best(run)).toEqual({ ticks: 154 });
  });

  it('rejects stale and completed resets, and a late save cannot overwrite a restart', () => {
    const book = createJournal(prefix, null, () => {});
    const run = watch('old');
    book.persist(run);
    const displayed = book.read();
    run.state.tick++;
    book.checkpoint(run);
    expect(book.reset(displayed)).toBe(false);
    const fresh = { ...watch('fresh'), ticket: null, practice: { version: 2, light: 'plain' } };
    expect(book.reset(book.read(), fresh)).toBe(true);
    expect(book.checkpoint(run)).toBe(false);
    expect(book.read().watchId).toBe('fresh');
    fresh.state.mode = 'won';
    book.checkpoint(fresh);
    expect(book.reset(book.read())).toBe(false);
    expect(book.read().state.mode).toBe('won');
  });
});
