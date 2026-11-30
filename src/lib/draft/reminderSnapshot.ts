import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import type { ArenaFormat } from './arenaFormat';

export type ReminderTurnStatus = 'on_clock' | 'paused' | 'lobby' | 'finishing' | 'unassigned';

export interface DraftReminderRow {
  draftId: string;
  topic: string;
  format: ArenaFormat;
  status: ReminderTurnStatus;
  pickerName: string | null;
  round: number | null;
  pickNumber: number | null;
}

export interface DraftReminderSnapshot {
  generatedAt: string;
  rows: DraftReminderRow[];
}

const LOAD_ERROR = 'The open drafts could not be loaded. Try again.';
const ACCESS_ERROR = 'Only the current commissioner or an eligible app administrator can generate this reminder.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isPositiveInteger(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function validReminderRow(row: unknown): row is DraftReminderRow {
  if (!isRecord(row) || typeof row.draftId !== 'string' || !row.draftId.trim() ||
      typeof row.topic !== 'string' || !row.topic.trim() ||
      !['classic', 'live', 'lineup'].includes(String(row.format))) return false;
  if (row.status === 'on_clock' || row.status === 'paused') {
    return typeof row.pickerName === 'string' && !!row.pickerName.trim() &&
      isPositiveInteger(row.round) && isPositiveInteger(row.pickNumber);
  }
  return ['lobby', 'finishing', 'unassigned'].includes(String(row.status)) &&
    row.pickerName === null && row.round === null && row.pickNumber === null;
}

export async function fetchDraftReminderSnapshot(clubId: string, seasonId: string): Promise<DraftReminderSnapshot> {
  if (!clubId.trim() || !seasonId.trim()) throw new Error(ACCESS_ERROR);
  const request = supabase.rpc('draft_commissioner_reminder_snapshot', { p_club_id: clubId, p_season_id: seasonId });
  const { data, error } = await withTimeout(request, QUERY_TIMEOUT_MS, 'draft reminder snapshot')
    .catch(() => { throw new Error(LOAD_ERROR); });
  if (error?.code === '42501') throw new Error(ACCESS_ERROR);
  const snapshot: unknown = data;
  if (error || !isRecord(snapshot) || typeof snapshot.generatedAt !== 'string' ||
      !Number.isFinite(Date.parse(snapshot.generatedAt)) || !Array.isArray(snapshot.rows) ||
      !snapshot.rows.every(validReminderRow) || new Set(snapshot.rows.map(row => row.draftId)).size !== snapshot.rows.length) {
    throw new Error(LOAD_ERROR);
  }
  return { generatedAt: snapshot.generatedAt, rows: snapshot.rows };
}
