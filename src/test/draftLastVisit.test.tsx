import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDraftLastVisit } from '@/hooks/useDraftLastVisit';

const scope = 'da_last_visit_v1:m:room';
const before = { id: 'old', pick_number: 1, picked_at: '2026-11-26T09:00:00Z' };
const after = { id: 'new', pick_number: 4, picked_at: '2026-11-27T12:00:00Z' };
const local = { id: 'on-screen', pick_number: 5, picked_at: '2026-11-27T13:00:00Z' };

afterEach(() => { localStorage.removeItem(scope); vi.restoreAllMocks(); vi.useRealTimers(); });

it('compares a loaded room to the previous visit and remembers picks observed during the session', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-27T12:45:00Z'));
  localStorage.setItem(scope, JSON.stringify({ c: 1, t: '2026-11-26T10:00:00Z' }));
  const useVisit = ({ picks, ready }: { picks: typeof before[]; ready: boolean }) => useDraftLastVisit('room', 'm', picks, ready);
  const view = renderHook(useVisit, { initialProps: { picks: [], ready: false } });
  view.rerender({ picks: [before, after], ready: true });
  expect([...view.result.current]).toEqual(['new']);
  vi.setSystemTime(new Date('2026-11-27T13:00:02Z'));
  view.rerender({ picks: [before, after, local], ready: true });
  view.unmount();
  const reload = renderHook(useVisit, { initialProps: { picks: [before, after, local], ready: true } });
  expect([...reload.result.current]).toEqual([]);
});

it('keeps unseen picks available for review when a room first loads in the background', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  localStorage.setItem(scope, JSON.stringify({ c: 1, t: '2026-11-26T10:00:00Z', lastSlot: 2 }));
  const view = renderHook(() => useDraftLastVisit('room', 'm', [before, { id: 'after-pass', pick_number: 3 }], true));
  expect([...view.result.current]).toEqual([]);
  hidden.mockReturnValue(false);
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  expect([...view.result.current]).toEqual(['after-pass']);
});

it('leaves server picks newer than a stale visible snapshot unread even when the device clock is ahead', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-01T10:00:00Z'));
  const firstVisit = renderHook(() => useDraftLastVisit('room', 'm', [before], true));
  firstVisit.unmount();
  const returnVisit = renderHook(() => useDraftLastVisit('room', 'm', [before, after], true));
  expect([...returnVisit.result.current]).toEqual(['new']);
});
