import { describe, expect, it } from 'vitest';
import { layoutReminder, reminderRowText, wrapReminderText } from '@/components/draft/commissioner/reminder/reminderGraphic';
import type { DraftReminderRow, DraftReminderSnapshot } from '@/lib/draft/reminderSnapshot';

const row: DraftReminderRow = { draftId: 'd', format: 'classic', topic: 'Breakfast table', status: 'on_clock', pickerName: 'Cam', round: 1, pickNumber: 3 };
const generatedAt = '2026-11-30T21:07:00Z';
const measure = (_font: string, text: string) => Array.from(text).length * 19;

describe('commissioner reminder artwork', () => {
  it('prints current pickers and distinguishes every kind of room that cannot take a pick', () => {
    expect(reminderRowText(row)).toEqual({ onClock: true, context: 'Classic  ·  Round 1  ·  Pick 3', picker: 'Cam' });
    expect(reminderRowText({ ...row, status: 'paused', format: 'live' })).toEqual({ onClock: false, context: 'Live  ·  Round 1  ·  Pick 3', picker: 'Paused · Cam next' });
    expect(reminderRowText({ ...row, status: 'paused', pickerName: null }).picker).toBe('Draft paused');
    const waiting = { ...row, format: 'lineup' as const, pickerName: null, round: null, pickNumber: null };
    expect(reminderRowText({ ...waiting, status: 'lobby' })).toEqual({ onClock: false, context: 'Lineup', picker: 'Waiting to start' });
    expect(reminderRowText({ ...waiting, status: 'finishing' }).picker).toBe('Picks complete');
    expect(reminderRowText({ ...waiting, status: 'unassigned' }).picker).toBe('Picker unassigned');
  });

  it('fits normal snapshots in one column and keeps a long club name above the first draft', () => {
    const snapshot = { generatedAt, rows: [row, { ...row, draftId: 'l', format: 'live' as const }] };
    const layout = layoutReminder('Dry My Horse', snapshot, measure);
    expect(layout.width).toBe(720);
    expect(layout.rows[0].x).toBe(layout.rows[1].x);
    expect(layout.rows[1].y).toBeGreaterThan(layout.rows[0].y + layout.rows[0].height);
    const long = layoutReminder('An exceptionally long club name '.repeat(10), snapshot, measure);
    expect(long.rows[0].y).toBeGreaterThan(layout.rows[0].y);
  });

  it('preserves the last picker, every complete title and display name on a large single poster', () => {
    const title = 'A very long topic with punctuation and a repeated word '.repeat(4).trim();
    const name = 'Éloïse' + '🪐'.repeat(100);
    const snapshot: DraftReminderSnapshot = {
      generatedAt,
      rows: Array.from({ length: 96 }, (_, i) => ({ ...row, draftId: String(i), topic: title, pickerName: name })),
    };
    const layout = layoutReminder('Club', snapshot, measure);
    expect(layout.rows.map(r => r.id)).toEqual(snapshot.rows.map(r => r.draftId));
    expect(new Set(layout.rows.map(r => r.x)).size).toBeGreaterThan(1);
    const columnBottom = new Map<number, number>();
    for (const item of layout.rows) {
      expect(item.topicLines.join(' ')).toBe(title);
      expect(item.pickerLines.join('')).toBe(name);
      expect(item.y).toBeGreaterThan(columnBottom.get(item.x) ?? 0);
      columnBottom.set(item.x, item.y + item.height);
      expect(item.y + item.height).toBeLessThan(layout.height);
      expect(item.x + 652).toBeLessThan(layout.width);
    }
  });

  it('wraps unbroken names without dropping Unicode codepoints', () => {
    expect(wrapReminderText('one  two\n🪐🪐🪐🪐🪐', 4, value => Array.from(value).length)).toEqual(['one', 'two', '🪐🪐🪐🪐', '🪐']);
  });
});
