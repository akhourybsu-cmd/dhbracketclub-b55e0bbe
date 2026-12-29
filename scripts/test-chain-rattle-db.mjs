// Exercise the real Edge handler, deterministic golf verifier, role grants and SQL
// against disposable PostgreSQL. Only authentication and RPC transport are adapted.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { build } from 'vite';
import { arcadeRpc, initializeArcadeDb, readMigration } from './fixtures/arcade-db.mjs';

async function loadModule(path) {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      ssr: path,
      write: false,
      copyPublicDir: false,
      minify: false,
      rollupOptions: { output: { format: 'es', inlineDynamicImports: true } },
    },
  });
  return import(
    'data:text/javascript;base64,' + Buffer.from(result.output[0].code).toString('base64')
  );
}
const { handleArcadeRequest } = await loadModule('supabase/functions/arcade-run/handler.ts');
const { initialChainRun, playChainShot, getChainHole, aimAtBasket } = await loadModule(
  'supabase/functions/_shared/arcade/chainRattle.ts',
);
const db = new PGlite();
const club = randomUUID(),
  otherClub = randomUUID();
const ann = randomUUID(),
  ben = randomUUID(),
  outsider = randomUUID();
const scope = { clubId: club, gameKey: 'chain-rattle', rulesetVersion: 'chain-rattle-1.0.0' };
let checks = 0;
async function check(label, action) {
  await action();
  console.log('PASS', label);
  checks++;
}
async function post(user, fields) {
  const req = new Request('https://fixture.test/arcade-run', {
    method: 'POST',
    headers: { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...scope, ...fields }),
  });
  const res = await handleArcadeRequest(req, {
    authenticate: async () => ({
      userId: user,
      memberRpc: (name, args) => arcadeRpc(db, 'authenticated', user, name, args),
      trustedRpc: (name, args) => arcadeRpc(db, 'service_role', null, name, args),
    }),
  });
  return { status: res.status, body: await res.json() };
}
async function ok(user, fields) {
  const response = await post(user, fields);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body;
}
const start = (user, requestId = randomUUID(), overrides = {}) =>
  ok(user, { action: 'start', requestId, clientBuild: 'integration', ...overrides });
const shots = (ticket, offset, commands) => ({
  action: 'shots',
  runId: ticket.runId,
  offset,
  shots: commands,
  replayEncodingVersion: 1,
});
const misses = (n) => Array.from({ length: n }, () => [180, 1, -1]);
const board = (user, challengeId) => ok(user, { action: 'board', challengeId });
const leader = (user, challengeId, holeIndex = 0) =>
  ok(user, { action: 'leaderShot', challengeId, holeIndex });
const collection = (user, clubId = club) =>
  arcadeRpc(db, 'authenticated', user, 'arcade_chain_collection', { p_club_id: clubId });
const emptyBag = (userId, clubId) => ({
  userId, clubId, dailyRuns: 0, dailyBaskets: 0, dailyAces: 0, dailyDays: 0, bestBaskets: 0,
});
function findCatch(state) {
  const hole = getChainHole(state.seed, state.holeIndex);
  const bearing = aimAtBasket(state.lie, hole.basket);
  for (let offset = 0; offset <= 25; offset++) {
    for (const angle of [bearing + offset, bearing - offset]) {
      for (const bend of [-1, 1])
        for (let power = 25; power <= 100; power++) {
          const shot = [(angle + 360) % 360, power, bend];
          if (playChainShot(state, shot, false).flight.outcome === 'basket') return shot;
        }
    }
  }
  throw Error('No Orchard chain catch within the search cone');
}
try {
  await initializeArcadeDb(db);
  await db.exec(await readMigration('20261130120000_chain_rattle_asset.sql'));
  await db.exec(await readMigration('20261130121000_arcade_daily_courses.sql'));
  await check(
    'public preflight identifies the deployed verifier versions without accessing a member',
    async () => {
      const res = await handleArcadeRequest(
        new Request('https://fixture.test/arcade-run', { method: 'OPTIONS' }),
        {
          authenticate: () => {
            throw new Error('OPTIONS must not authenticate or touch a ticket');
          },
        },
      );
      assert.equal(res.status, 204);
      assert.deepEqual(res.headers.get('X-DH-Arcade-Rulesets').split(', ').sort(), [
        'bellwake-1.0.0',
        'chain-rattle-1.0.0',
        'riftwatch-1.0.0',
        'switchyard-13-v2',
      ]);
    },
  );
  for (const [id, name] of [
    [ann, 'Anne'],
    [ben, 'Ben'],
    [outsider, 'Rider'],
  ]) {
    await db.query('insert into auth.users(id) values ($1)', [id]);
    await db.query('insert into profiles(id,display_name) values ($1,$2)', [id, name]);
  }
  await db.query('insert into clubs(id) values ($1),($2)', [club, otherClub]);
  await db.query(
    'insert into club_members(user_id,club_id) values ($1,$4),($2,$4),($3,$5),($1,$5)',
    [ann, ben, outsider, club, otherClub],
  );
  await check('catalog is opt-in, private writes and read helpers are inaccessible', async () => {
    assert.equal((await post(ann, { action: 'board' })).status, 403);
    await assert.rejects(
      arcadeRpc(db, 'authenticated', ann, 'arcade_chain_batch', {
        p_user_id: ann,
        p_club_id: club,
        p_run_id: randomUUID(),
        p_ruleset_version: scope.rulesetVersion,
        p_offset: 0,
        p_shots: misses(1),
        p_state: null,
        p_tee_holes: null,
      }),
      (err) => err.code === '42501',
    );
    await assert.rejects(
      arcadeRpc(db, 'authenticated', ann, 'arcade_daily_ranks', { p_course: randomUUID() }),
      (err) => err.code === '42501',
    );
    for (const relation of ['arcade_daily_courses', 'arcade_chain_shots']) {
      const q = await db.query(
        "select has_table_privilege('authenticated',$1,'SELECT,INSERT,UPDATE,DELETE') as allowed",
        [relation],
      );
      assert.equal(q.rows[0].allowed, false);
    }
  });
  await db.query(
    "insert into club_installed_assets(club_id,asset_id) select c.id,a.id from clubs c cross join platform_assets a where a.slug='chain-rattle'",
  );
  let a, b, other;
  await check(
    'empty board creates no tickets; members and retries share the immutable Eastern course',
    async () => {
      assert.deepEqual((await board(ann)).entries, []);
      assert.equal((await board(ann)).challengeId, null);
      assert.equal((await db.query('select count(*) n from arcade_run_sessions')).rows[0].n, 0);
      const id = randomUUID();
      a = await start(ann, id);
      b = await start(ben);
      other = await start(ann, undefined, { clubId: otherClub });
      assert.deepEqual(await start(ann, id), a);
      assert.equal(a.seed, b.seed);
      assert.equal(a.challengeId, b.challengeId);
      assert.notEqual(a.runId, b.runId);
      assert.notEqual(other.challengeId, a.challengeId);
      assert.equal((await start(ann)).challengeId, a.challengeId);
      assert.deepEqual(await leader(ann, a.challengeId), null);
      assert.equal((await post(outsider, { action: 'board' })).status, 403);
      assert.equal(
        (await post(ann, { action: 'board', challengeId: other.challengeId })).status,
        403,
      );
      assert.equal((await post(ann, { action: 'status', runId: b.runId })).status, 403);
      assert.equal(
        (await post(ann, { action: 'leaderShot', challengeId: other.challengeId, holeIndex: 0 }))
          .status,
        403,
      );
    },
  );
  await check(
    'shot validation, retry with a lost reply, two devices and terminal atomicity',
    async () => {
      const one = shots(a, 0, misses(1));
      for (const invalid of [
        { ...one, shots: [[500, 1, 1]] },
        { ...one, shots: misses(33) },
        { ...one, clientSummary: { baskets: 100 } },
      ]) {
        assert.equal((await post(ann, invalid)).status, 400);
      }
      assert.equal((await post(ben, one)).status, 403);
      assert.equal((await post(ann, { ...one, offset: 1 })).status, 409);
      const [first, second] = await Promise.all([ok(ann, one), ok(ann, one)]);
      assert.deepEqual(first, second);
      assert.equal(first.acceptedShots, 1);
      assert.deepEqual(
        first.checkpoint,
        playChainShot(initialChainRun(a.seed), one.shots[0], false).state,
      );
      assert.equal((await post(ann, { ...one, shots: [[200, 1, -1]] })).status, 409);
      assert.equal((await post(ann, shots(a, 1, misses(5)))).status, 422);
      assert.deepEqual(await ok(ann, { action: 'status', runId: a.runId }), first);
      const terminal = shots(a, 1, misses(4));
      const [result, repeat] = await Promise.all([ok(ann, terminal), ok(ann, terminal)]);
      assert.deepEqual(result, repeat);
      assert.equal(
        (await db.query('select count(*) n from arcade_scores where run_id=$1', [a.runId])).rows[0]
          .n,
        1,
      );
      assert.equal(result.result.baskets, 0);
      assert.equal(result.result.rank, 1);
      assert.equal(result.result.isPersonalBest, true);
      await ok(
        ben,
        shots(
          b,
          0,
          Array.from({ length: 5 }, () => [201, 1, 1]),
        ),
      );
      assert.equal((await leader(ben, a.challengeId)).displayName, 'Anne');
      assert.deepEqual((await leader(ben, a.challengeId)).shot, one.shots[0]);
    },
  );
  await check(
    'leader replay follows the actual run; equal baskets with more aces improves PB and rank',
    async () => {
      // First clear after a deliberate safe-footed tap-in setup, then an ace on the same opening course.
      const next = await start(ben);
      const setup = [180, 1, -1],
        state = playChainShot(initialChainRun(next.seed), setup, false).state;
      const clear = findCatch(state);
      let result = await ok(ben, shots(next, 0, [setup, clear, ...misses(5)]));
      assert.equal(result.result.baskets, 1);
      assert.equal(result.result.aces, 0);
      assert.equal(result.result.rankChange, 1);
      assert.equal(result.result.rank, 1);
      assert.equal((await leader(ann, a.challengeId)).displayName, 'Ben');
      const better = await start(ben),
        ace = findCatch(initialChainRun(better.seed));
      result = await ok(ben, shots(better, 0, [ace, ...misses(6)]));
      assert.equal(result.result.isPersonalBest, true);
      assert.deepEqual(result.result.personalBest, { baskets: 1, aces: 1 });
      assert.deepEqual((await leader(ann, a.challengeId)).shot, ace);
      const fallback = await leader(ann, a.challengeId, 99);
      assert.equal(fallback.holeIndex, 1);
      assert.deepEqual(fallback.shot, misses(1)[0]);
      assert.equal((await board(ben, a.challengeId)).personalBest.rank, 1);
    },
  );
  await check(
    'pinned historical course survives midnight; DST and following-day challenges use Eastern calendar',
    async () => {
      // The trigger uses the ticket's server creation time, including both repeated fall-back hours.
      async function historical(stamp) {
        return (
          await db.query(
            "insert into arcade_run_sessions(user_id,club_id,game_key,ruleset_version,request_id,seed,started_at,expires_at) values($1,$2,'chain-rattle',$3,$4,'unused',$5::timestamptz,clock_timestamp()+interval '2 hours') returning challenge_id,id,seed",
            [ann, club, scope.rulesetVersion, randomUUID(), stamp],
          )
        ).rows[0];
      }
      const pre = await historical('2026-11-01T03:59:00Z'),
        postMid = await historical('2026-11-01T04:01:00Z');
      const early = await historical('2026-11-01T05:30:00Z'),
        late = await historical('2026-11-01T06:30:00Z');
      assert.notEqual(pre.challenge_id, postMid.challenge_id);
      assert.equal(postMid.challenge_id, early.challenge_id);
      assert.equal(early.challenge_id, late.challenge_id);
      assert.equal((await board(ann, pre.challenge_id)).courseDate, '2026-10-31');
      assert.equal((await board(ann, late.challenge_id)).courseDate, '2026-11-01');
      const springBefore = await historical('2026-03-08T06:59:00Z'),
        springAfter = await historical('2026-03-08T07:01:00Z');
      assert.equal(springBefore.challenge_id, springAfter.challenge_id);
      const done = await ok(ann, shots({ runId: pre.id }, 0, misses(5)));
      assert.equal(done.result.leaderboard.courseDate, '2026-10-31');
      assert.equal(done.result.leaderboard.totalMembers, 1);
      assert.equal((await board(ann)).challengeId, a.challengeId);
    },
  );
  // Install after the scores were earned, just as on a club with existing players.
  await db.exec(await readMigration('20261130122000_chain_rattle_collection.sql'));
  await check('collection counts every verified run, scopes totals to member and club, and uses pinned course dates', async () => {
    const daysPlayed = new Set([a.courseDate, '2026-10-31']).size;
    assert.deepEqual(await collection(ann), { ...emptyBag(ann, club), dailyRuns: 2, dailyDays: daysPlayed });
    assert.deepEqual(await collection(ben), {
      userId: ben, clubId: club, dailyRuns: 3, dailyBaskets: 2, dailyAces: 1, dailyDays: 1, bestBaskets: 1,
    });
    assert.deepEqual(await collection(ann, otherClub), emptyBag(ann, otherClub));
    await ok(ann, { ...shots(other, 0, misses(5)), clubId: otherClub });
    assert.deepEqual(await collection(ann, otherClub), { ...emptyBag(ann, otherClub), dailyRuns: 1, dailyDays: 1 });
    assert.deepEqual(await collection(ann), { ...emptyBag(ann, club), dailyRuns: 2, dailyDays: daysPlayed });
    assert.deepEqual(await collection(outsider, otherClub), emptyBag(outsider, otherClub));
    await assert.rejects(collection(outsider), (error) => error.code === '42501');
    await assert.rejects(
      arcadeRpc(db, 'anon', null, 'arcade_chain_collection', { p_club_id: club }),
      (error) => error.code === '42501',
    );
    await assert.rejects(collection(null), (error) => error.code === '42501');
  });
  await check(
    'ticket expiration and disabled/hidden/removed access apply to status, batch and pinned replay',
    async () => {
      const exp = await start(ben);
      await db.query(
        "update arcade_run_sessions set started_at=now()-interval '3 hours', expires_at=now()-interval '1 hour' where id=$1",
        [exp.runId],
      );
      assert.equal((await ok(ben, shots(exp, 0, misses(1)))).status, 'expired');
      assert.equal((await collection(ben)).dailyRuns, 3);
      assert.equal(
        (await db.query('select count(*) n from arcade_scores where run_id=$1', [exp.runId]))
          .rows[0].n,
        0,
      );
      await db.query('update club_installed_assets set visible_to_members=false where club_id=$1', [
        club,
      ]);
      await assert.rejects(collection(ann), (error) => error.code === '42501');
      assert.equal(
        (await post(ann, { action: 'leaderShot', challengeId: a.challengeId, holeIndex: 0 }))
          .status,
        403,
      );
      assert.equal((await post(ann, shots(a, 0, misses(1)))).status, 403);
      await db.query(
        'update club_installed_assets set visible_to_members=true,enabled=false where club_id=$1',
        [club],
      );
      assert.equal((await post(ann, { action: 'status', runId: a.runId })).status, 403);
      await assert.rejects(collection(ann), (error) => error.code === '42501');
      await db.query('update club_installed_assets set enabled=true where club_id=$1', [club]);
      await db.query('delete from club_members where club_id=$1 and user_id=$2', [club, ben]);
      assert.equal((await leader(ann, a.challengeId)).displayName, 'Anne');
      assert.equal((await post(ben, { action: 'board', challengeId: a.challengeId })).status, 403);
      await assert.rejects(collection(ben), (error) => error.code === '42501');
    },
  );
  await check(
    'Riftwatch starts, verifies, reloads and ranks under the new arcade schema',
    async () => {
      const rift = { gameKey: 'riftwatch', rulesetVersion: 'riftwatch-1.0.0' };
      await db.query(
        "insert into club_installed_assets(club_id,asset_id) select $1,id from platform_assets where slug='riftwatch'",
        [club],
      );
      const ticket = await start(ann, undefined, rift);
      assert.equal(ticket.challengeId, undefined);
      const { createRun, stepRun, summarize, MAX_TICKS, INPUT } = await loadModule(
        'supabase/functions/_shared/arcade/riftwatch.ts',
      );
      const state = createRun(ticket.seed);
      while (state.phase !== 'over' && state.tick < MAX_TICKS) stepRun(state, INPUT.fire);
      assert.equal(state.phase, 'over');
      await db.query(
        "update arcade_run_sessions set started_at=started_at-$2::int*interval '1 second' where id=$1",
        [ticket.runId, Math.ceil(state.tick / 60)],
      );
      const summary = summarize(state);
      const request = {
        ...rift,
        action: 'submit',
        clientBuild: 'integration',
        runId: ticket.runId,
        replayEncodingVersion: 1,
        inputEvents: [[0, INPUT.fire]],
        clientSummary: summary,
      };
      const result = await ok(ann, request);
      assert.equal(result.status, 'verified');
      assert.equal(result.score, summary.score);
      assert.equal(result.wave, summary.wave);
      assert.equal(result.leaderboard.period, 'all_time');
      assert.deepEqual(
        (await ok(ann, { ...rift, action: 'status', runId: ticket.runId })).result,
        result,
      );
      const board = await arcadeRpc(db, 'authenticated', ann, 'arcade_leaderboard', {
        p_club_id: club,
        p_game_key: rift.gameKey,
        p_ruleset_version: rift.rulesetVersion,
        p_period: 'week',
      });
      assert.equal(board.personalBest.rank, 1);
      assert.equal(board.personalBest.wave, summary.wave);
      assert.equal((await collection(ann)).dailyRuns, 2);
    },
  );
  await check('changing the current ruleset keeps past rewards and counts a shared calendar day once', async () => {
    const earned = await collection(ann);
    const rules = 'chain-rattle-fixture-update';
    await db.query("update arcade_rulesets set is_current=false where game_key='chain-rattle'");
    await db.query("insert into arcade_rulesets values('chain-rattle',$1,'chain-rattle',true,60,432000)", [rules]);
    assert.deepEqual(await collection(ann), earned);
    const ticket = await arcadeRpc(db, 'authenticated', ann, 'arcade_start_run', {
      p_club_id: club, p_game_key: 'chain-rattle', p_ruleset_version: rules,
      p_client_build: 'fixture-update', p_request_id: randomUUID(),
    });
    assert.equal(ticket.courseDate, a.courseDate);
    assert.notEqual(ticket.challengeId, a.challengeId);
    const commands = misses(5);
    const state = commands.reduce((before, shot) => playChainShot(before, shot, false).state, initialChainRun(ticket.seed));
    // This successor uses the same physics. The server's normal trusted settlement
    // path writes its score row under a distinct daily challenge.
    await arcadeRpc(db, 'service_role', null, 'arcade_chain_batch', {
      p_user_id: ann, p_club_id: club, p_run_id: ticket.runId, p_ruleset_version: rules,
      p_offset: 0, p_shots: commands, p_state: state, p_tee_holes: [0, null, null, null, null],
    });
    assert.deepEqual(await collection(ann), { ...earned, dailyRuns: earned.dailyRuns + 1 });
  });
  console.log(
    'PASS Chain Rattle:',
    checks,
    'integration groups. PGlite serializes SQL transactions.',
  );
} finally {
  await db.close();
}
