import { act, cleanup, render, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePickReveals, type RevealablePick } from '@/components/draft/live/usePickReveals';
import { PickRevealOverlay } from '@/components/draft/live/PickRevealOverlay';
import { kioskSound } from '@/lib/draft/kioskSound';

vi.mock('@/lib/draft/kioskSound', () => ({ kioskSound: { pick: vi.fn() } }));
const pick = (number: number): RevealablePick => ({
  id: 'pick-' + number, pick_text: 'Choice ' + number, user_id: 'river',
  pick_number: number, round: 1,
});
const base = { picks: [] as RevealablePick[], loading: true, muted: false, announce: true, sound: true, nameFor: () => 'River' };
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Live pick announcements', () => {
  it('seeds the persisted board, reveals the newest number from a burst and immediately replaces it on the next pick', () => {
    const hook = renderHook((options: typeof base) => usePickReveals(options), { wrapper: StrictMode, initialProps: base });
    const loaded = { ...base, loading: false, picks: [pick(1), pick(2)] };
    hook.rerender(loaded);
    expect(hook.result.current.reveal).toBeNull();
    hook.rerender({ ...loaded, picks: [pick(1), pick(4), pick(3), pick(2)] });
    expect(hook.result.current.reveal?.pick.id).toBe('pick-4');
    expect(hook.result.current.concealedPickId).toBeNull();
    expect(kioskSound.pick).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(1300));
    const updated = { ...loaded, picks: [1, 2, 3, 4, 5].map(pick) };
    hook.rerender(updated);
    act(() => vi.advanceTimersByTime(1300));
    expect(hook.result.current.reveal?.pick.id).toBe('pick-5');
    hook.rerender({ ...updated, picks: [...updated.picks] });
    expect(kioskSound.pick).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(1000));
    expect(hook.result.current.reveal).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears when hidden and respects both commissioner switches without replaying old picks', () => {
    const visibility = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const loaded = { ...base, loading: false };
    const hook = renderHook((options: typeof base) => usePickReveals(options), { initialProps: loaded });
    hook.rerender({ ...loaded, picks: [pick(1)], sound: false });
    expect(hook.result.current.reveal?.pick.id).toBe('pick-1');
    visibility.mockReturnValue(true);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    hook.rerender({ ...loaded, picks: [pick(1), pick(2)] });
    expect(hook.result.current.reveal).toBeNull();
    visibility.mockReturnValue(false);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(kioskSound.pick).not.toHaveBeenCalled();
    hook.rerender({ ...loaded, picks: [pick(1), pick(2), pick(3)], announce: false });
    expect(hook.result.current.reveal).toBeNull();
    expect(kioskSound.pick).toHaveBeenCalledOnce();
    hook.rerender({ ...loaded, picks: [pick(1), pick(2), pick(3)] });
    expect(hook.result.current.reveal).toBeNull();
  });

  it('puts the confirmed text in the projector rail immediately in reduced motion', () => {
    const view = render(<PickRevealOverlay reveal={{ pick: pick(7), name: 'River', phase: 'landing' }} reduceMotion />);
    const line = view.container.querySelector('.da-projector-pick-signal [data-live-pick-id="pick-7"]');
    expect(line).toHaveAttribute('data-motion', 'reduced');
    expect(line).toHaveTextContent('Choice 7');
    expect(view.getByRole('status')).toHaveTextContent('Pick 7. River selected Choice 7.');
    expect(view.container.querySelector('[role=dialog],button')).toBeNull();
  });
});
