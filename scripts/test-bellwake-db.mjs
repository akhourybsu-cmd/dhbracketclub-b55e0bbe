import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { arcadeRpc, initializeArcadeDb, readMigration } from './fixtures/arcade-db.mjs';
import assert from 'node:assert/strict';
import { build } from 'vite';
const bundle = await build({
  configFile: false,
  logLevel: 'silent',
  build: {
    ssr: 'supabase/functions/arcade-run/handler.ts',
    write: false,
    copyPublicDir: false,
    minify: false,
    rollupOptions: { output: { format: 'es', inlineDynamicImports: true } },
  },
});
const { handleArcadeRequest } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.output[0].code).toString('base64')
);
import { BellwakeEngine as E } from '../supabase/functions/_shared/arcade/bellwake/engine.js';
import { BELL_RULES } from '../supabase/functions/_shared/arcade/bellwake/replay.js';

const db = new PGlite(),
  user = randomUUID(),
  other = randomUUID(),
  club = randomUUID();
const scope = { clubId: club, gameKey: 'bellwake', rulesetVersion: BELL_RULES };
const post = async (member, body) => {
  const res = await handleArcadeRequest(
    new Request('https://fixture.test/arcade-run', {
      method: 'POST',
      headers: { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...scope, ...body }),
    }),
    {
      authenticate: async () => ({
        userId: member,
        memberRpc: (name, args) => arcadeRpc(db, 'authenticated', member, name, args),
        trustedRpc: (name, args) => arcadeRpc(db, 'service_role', null, name, args),
      }),
    },
  );
  return { status: res.status, data: await res.json() };
};
try {
  await initializeArcadeDb(db);
  for (const file of [
    '20261130120000_chain_rattle_asset.sql',
    '20261130121000_arcade_daily_courses.sql',
    '20261201100000_bellwake_cartridge.sql',
  ])
    await db.exec(await readMigration(file));
  await db.query('insert into auth.users values ($1),($2)', [user, other]);
  await db.query('insert into profiles(id,display_name) values($1,$2)', [user, 'The Keeper']);
  await db.query('insert into clubs(id,owner_admin_id) values($1,$2)', [club, user]);
  await db.query('insert into club_members(user_id,club_id) values($1,$3),($2,$3)', [user, other, club]);
  const start = { action: 'start', requestId: randomUUID(), clientBuild: 'test' };
  assert.equal((await post(user, start)).status, 403);
  await db.query(
    "insert into club_installed_assets(club_id,asset_id) select $1,id from platform_assets where slug='bellwake'",
    [club],
  );
  const issued = await post(user, start);
  assert.equal(issued.status, 200);
  const ticket = issued.data;
  assert.equal((await post(user, start)).data.runId, ticket.runId);
  assert.equal((await post(other, { ...start, requestId: randomUUID() })).data.seed, ticket.seed);
  const initial = { action: 'step', runId: ticket.runId, sequence: 0, commands: [['m', 0, 0, 1]] };
  assert.equal((await post(other, initial)).status, 403);
  assert.equal((await post(user, { ...initial, score: 99999 })).status, 400);
  assert.equal((await post(user, { ...initial, commands: [['c', 'evolve-wick']] })).status, 422);
  await db.query("update arcade_run_sessions set started_at=started_at-interval '11 minutes' where id=$1", [
    ticket.runId,
  ]);
  const local = E.newRun(Number(ticket.seed));
  let seq = 0,
    finalRequest = null;
  while (local.mode === 'play' || local.mode === 'choice') {
    const commands = [];
    let count = 0;
    while (count < 360 && (local.mode === 'play' || local.mode === 'choice')) {
      if (local.mode === 'choice') {
        const k = local.cards[0];
        commands.push(['c', k]);
        E.select(local, k);
        continue;
      }
      const last = commands[commands.length - 1];
      if (last?.[0] === 'm') last[3]++;
      else commands.push(['m', 0, 0, 1]);
      E.step(local, [0, 0]);
      local.sound = [];
      count++;
    }
    const batch = { action: 'step', runId: ticket.runId, sequence: seq++, commands };
    const a = await post(user, batch);
    assert.equal(a.status, 200, JSON.stringify(a.data));
    assert.equal(a.data.next, seq);
    if (seq === 1) {
      assert.deepEqual((await post(user, batch)).data, a.data);
      assert.equal((await post(user, initial)).status, 409);
    }
    finalRequest = batch;
  }
  assert.equal((await post(user, finalRequest)).data.status, 'verified');
  const board = (await post(user, { action: 'board' })).data;
  // The replay advances a fixture clock by eleven minutes and may cross the Eastern day boundary.
  await db.query('update arcade_run_sessions set started_at=now() where id=$1', [ticket.runId]);
  const ranked = (await post(user, { action: 'board' })).data;
  assert.deepEqual(ranked.entries[0], {
    boss: local.bossDead,
    level: local.level,
    rank: 1,
    isMe: true,
    ticks: local.tick,
    kills: local.kills,
    clear: local.mode === 'won',
    displayName: 'The Keeper',
  });
  assert.equal(ranked.total, 1);
  assert.ok(board.total <= 1);
  await db.query("update arcade_run_sessions set started_at=now()-interval '1 day' where id=$1", [
    ticket.runId,
  ]);
  assert.equal((await post(user, { action: 'board' })).data.total, 0);
  await assert.rejects(
    arcadeRpc(db, 'authenticated', user, 'bellwake_batch', {
      p_user: user,
      p_club: club,
      p_run: ticket.runId,
      p_seq: 0,
      p_digest: 'a'.repeat(64),
      p_state: null,
    }),
    { code: '42501' },
  );
  await db.query('update club_installed_assets set enabled=false');
  assert.equal((await post(user, { action: 'board' })).status, 403);
  console.log(
    'PASS Bellwake — opt-in installation, authenticated replay, retries, Eastern board, and one verified score',
  );
} finally {
  await db.close();
}
