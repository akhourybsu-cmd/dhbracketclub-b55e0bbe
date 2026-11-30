import { afterEach, expect, it, vi } from 'vitest';
import { fetchDraftReminderSnapshot } from '@/lib/draft/reminderSnapshot';
import { QUERY_TIMEOUT_MS } from '@/lib/asyncGuards';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
afterEach(() => { vi.resetAllMocks(); vi.useRealTimers(); });

const generatedAt = '2026-11-30T12:00:00Z';
const onClock = { draftId: 'd1', topic: 'Breakfast', format: 'classic', status: 'on_clock', pickerName: 'Jo', round: 2, pickNumber: 3 };
const lobby = { draftId: 'd2', topic: 'Fictional eleven', format: 'lineup', status: 'lobby', pickerName: null, round: null, pickNumber: null };

it('reads a fresh club and office scoped snapshot each time, including an empty club', async () => {
  rpc.mockResolvedValueOnce({ data: { generatedAt, rows: [onClock, lobby] }, error: null })
    .mockResolvedValueOnce({ data: { generatedAt, rows: [] }, error: null });
  expect((await fetchDraftReminderSnapshot('club', 'office')).rows).toEqual([onClock, lobby]);
  expect((await fetchDraftReminderSnapshot('club', 'office')).rows).toEqual([]);
  expect(rpc.mock.calls).toEqual(Array(2).fill(['draft_commissioner_reminder_snapshot', { p_club_id: 'club', p_season_id: 'office' }]));
});

it.each([
  { generatedAt, rows: [onClock, onClock] },
  { generatedAt, rows: [onClock, { ...lobby, format: 'other' }] },
  { generatedAt, rows: [onClock, { ...lobby, status: 'done' }] },
  { generatedAt, rows: [{ ...onClock, pickerName: null }] },
  { generatedAt, rows: [{ ...lobby, pickerName: 'Old player' }] },
  { generatedAt: '', rows: [] },
  {},
])('rejects an incomplete or inconsistent board rather than rendering part of it', async data => {
  rpc.mockResolvedValue({ data, error: null });
  await expect(fetchDraftReminderSnapshot('club', 'office')).rejects.toThrow(/could not be loaded/);
});

it('fails closed on scope changes and reports role loss without backend details', async () => {
  await expect(fetchDraftReminderSnapshot('', 'office')).rejects.toThrow(/current commissioner/);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'private details' } });
  await expect(fetchDraftReminderSnapshot('club', 'old-office')).rejects.toThrow(/current commissioner/);
});

it('times out a stalled fetch and permits a fresh generation request', async () => {
  vi.useFakeTimers();
  rpc.mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce({ data: { generatedAt, rows: [] }, error: null });
  const check = expect(fetchDraftReminderSnapshot('club', 'office')).rejects.toThrow(/Try again/);
  await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS);
  await check;
  expect((await fetchDraftReminderSnapshot('club', 'office')).rows).toEqual([]);
});
