import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useConfirmedPickSignal } from '@/lib/draft/useConfirmedPickSignal';

const first = { id: 'one', pick_number: 1 };
const next = { id: 'two', pick_number: 2 };
const third = { id: 'three', pick_number: 3 };
const snapshot = (picks: typeof first[] | null) => ({ picks });

afterEach(() => vi.restoreAllMocks());

describe('confirmed room pick signals', () => {
  it('waits through an unavailable first read, consumes the board and shows only the newest catch-up row', () => {
    const publish = vi.fn();
    const view = renderHook(({ picks }) => useConfirmedPickSignal(picks, publish), { initialProps: snapshot(null) });
    view.rerender(snapshot([first]));
    expect(publish).not.toHaveBeenCalled();
    view.rerender(snapshot([third, first, next]));
    expect(publish).toHaveBeenCalledExactlyOnceWith(third);
    // A stale response, row edit, or host removal followed by a refetch is not another lock.
    view.rerender(snapshot([first]));
    view.rerender(snapshot([first, next, { ...third }]));
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it.each(['insert', 'refresh'])('signals a lock exactly once when the %s response arrives first', (winner) => {
    const publish = vi.fn();
    const view = renderHook(({ picks }) => useConfirmedPickSignal(picks, publish), { initialProps: snapshot([]) });
    if (winner === 'insert') act(() => view.result.current(first));
    view.rerender(snapshot([first]));
    act(() => view.result.current(first));
    expect(publish).toHaveBeenCalledExactlyOnceWith(first);
  });

  it('consumes background arrivals and still signals the next new pick afterward', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const publish = vi.fn();
    const view = renderHook(({ picks }) => useConfirmedPickSignal(picks, publish), { initialProps: snapshot([]) });
    hidden.mockReturnValue(true);
    view.rerender(snapshot([first]));
    act(() => view.result.current(next));
    hidden.mockReturnValue(false);
    view.rerender(snapshot([first, next]));
    expect(publish).not.toHaveBeenCalled();
    view.rerender(snapshot([first, next, third]));
    expect(publish).toHaveBeenCalledExactlyOnceWith(third);
  });
});
