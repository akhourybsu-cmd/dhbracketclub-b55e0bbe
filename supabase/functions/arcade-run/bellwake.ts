import { BELL_BUILD_SUFFIX, BELL_REVISION, BELL_RULES, simulateBatch, validCommands } from '../_shared/arcade/bellwake/replay.js';
import type { ArcadeActor } from './handler.ts';

// Midnight in New York when the daily seed and standings both rotate.
// The database pins startedAt, including when a start request is retried.
const revisionTwoAt = Date.parse('2026-12-14T05:00:00Z');

type Failure = (code: string, status: number, detail: string, retry?: boolean) => Error;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export async function handleBellwake(
  club: string,
  b: Record<string, unknown>,
  actor: ArcadeActor,
  fail: Failure
) {
  const invalid = () => fail('invalid_request', 400, 'Invalid Bellwake recording.');
  function revisionFor(ticket: Record<string, unknown>) {
    if (!ticket || ticket.clubId !== club || ticket.gameKey !== 'bellwake' || ticket.rulesetVersion !== BELL_RULES)
      throw invalid();
    const started = typeof ticket.startedAt === 'string' ? Date.parse(ticket.startedAt) : NaN;
    if (!Number.isFinite(started))
      throw fail('unavailable', 503, 'Could not confirm the start of this watch. Try again.', true);
    return started >= revisionTwoAt ? BELL_REVISION : 1;
  }
  const check = (...allowed: string[]) => {
    if (Object.keys(b).some((k) => !['clubId', 'gameKey', 'rulesetVersion', 'action', ...allowed].includes(k)))
      throw invalid();
  };
  if (b.action === 'start') {
    check('requestId', 'clientBuild');
    if (
      typeof b.requestId !== 'string' ||
      !uuid.test(b.requestId) ||
      typeof b.clientBuild !== 'string' ||
      !/^[a-zA-Z0-9._:-]{1,80}$/.test(b.clientBuild)
    )
      throw invalid();
    const r = (await actor.memberRpc('arcade_start_run', {
      p_club_id: club,
      p_game_key: 'bellwake',
      p_ruleset_version: BELL_RULES,
      p_request_id: b.requestId,
      p_client_build: b.clientBuild,
    })) as Record<string, unknown>;
    const revision = revisionFor(r);
    // This suffix only indicates client compatibility. It cannot select the rules.
    if (revision === BELL_REVISION && !b.clientBuild.endsWith(BELL_BUILD_SUFFIX))
      throw fail('update_required', 409, 'Refresh DH Club and reopen Bellwake to play the new Daily watch.');
    return { runId: r.runId, seed: r.seed, status: r.status, expiresAt: r.expiresAt, revision };
  }
  if (b.action === 'board') {
    check();
    return actor.memberRpc('bellwake_daily_board', { p_club_id: club });
  }
  check('runId', 'sequence', 'commands');
  if (
    b.action !== 'step' ||
    typeof b.runId !== 'string' ||
    !uuid.test(b.runId) ||
    !Number.isSafeInteger(b.sequence) ||
    Number(b.sequence) < 0 ||
    Number(b.sequence) > 8192 ||
    !validCommands(b.commands)
  )
    throw invalid();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(b.commands)));
  const hash = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
  const args = { p_user: actor.userId, p_club: club, p_run: b.runId, p_seq: b.sequence, p_digest: hash };
  type Batch = { next: number; status: string; seed?: string; checkpoint?: unknown; verify?: boolean };
  const prepare = (await actor.trustedRpc('bellwake_batch', { ...args, p_state: null })) as Batch;
  const receipt = (r: Batch) => {
    if (r.status === 'expired')
      throw fail('expired', 410, 'This ranked run expired. Your local result is saved.');
    return { next: r.next, status: r.status };
  };
  if (!prepare.verify) return receipt(prepare);
  // Only the first batch needs a ticket lookup. Later batches reuse the
  // trusted checkpoint, even for v1 watches crossing the release boundary.
  let revision = 1;
  if (prepare.checkpoint == null) {
    const ticket = await actor.memberRpc('arcade_run_status', { p_run_id: b.runId }) as Record<string, unknown>;
    revision = revisionFor(ticket);
    if (ticket.runId !== b.runId || ticket.seed !== prepare.seed) throw invalid();
  }
  let state;
  try {
    state = simulateBatch(prepare.seed, prepare.checkpoint, b.commands, revision);
  } catch {
    throw fail('invalid_replay', 422, 'This run could not be verified.');
  }
  return receipt((await actor.trustedRpc('bellwake_batch', { ...args, p_state: state })) as Batch);
}
