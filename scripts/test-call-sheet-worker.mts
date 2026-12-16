// Offline PostgreSQL + production worker/engine. Run node --import tsx scripts/test-call-sheet-worker.mts.
import assert from "node:assert/strict";
import { verifyFourTeamSeason } from "./lib/call-sheet-postseason.mts";
import { simulateGame } from "../supabase/functions/_shared/call-sheet/engine.ts";
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import {
  defaultPlan,
  setProtection,
  starterBook,
} from "../supabase/functions/_shared/call-sheet/book.ts";
import {
  drainQueue,
  rebuildReports,
  runDrive,
  type Lease,
  type ReportSnap,
  type Rpc,
} from "../supabase/functions/call-sheet-worker/worker.ts";

const env = await createLeagueTestDb();
const { db, club, users, asUser } = env;
const one = async (sql: string, args: unknown[] = []) =>
  (await db.query(sql, args)).rows[0];
const rpc: Rpc = async (name, args) => {
  const entries = Object.entries(args);
  const fnArgs = entries.map(([key], i) => key + " => $" + (i + 1)).join(",");
  const row = await one(
    "select " + name + "(" + fnArgs + ") as result",
    entries.map(([, v]) => v),
  );
  return row.result;
};
const act = async (
  user: string,
  action: string,
  body: Record<string, unknown>,
) => {
  await asUser(user);
  return await rpc<Record<string, string>>("csf_action", {
    p_club: club,
    p_action: action,
    p_data: JSON.stringify(body),
  });
};
const film = async (user: string, fixture: string, chunk = 0) => {
  await asUser(user);
  return await rpc<{
    events: Record<string, unknown>[];
    overlay: { seq: number; trace: unknown }[];
    home: { players: Record<string, string> };
    report: unknown;
    designs: Record<
      string,
      { name: string; protection: number; assignments: unknown[] }
    >;
    chunks: number;
    published: boolean;
  }>("csf_film", { p_club: club, p_fixture: fixture, p_chunk: chunk });
};

try {
  // PGlite has no external network or cron daemon. Run the production queue
  // transactions directly and verify the registered schedule independently.
  await db.exec(`create schema if not exists cron;
    create table if not exists cron.job(jobname text, schedule text, command text);
    create or replace function cron.schedule(text,text,text) returns bigint language plpgsql as $$
      begin insert into cron.job values ($1,$2,$3); return 1; end $$;
    create schema vault;
    create table vault.decrypted_secrets(name text,decrypted_secret text);
    insert into vault.decrypted_secrets values('SUPABASE_URL','https://football.local');
    create schema net;
    create table net.requests(url text,headers jsonb,body jsonb);
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language plpgsql as $$
      begin insert into net.requests values ($1,$2,$3); return 1; end $$;
    create table if not exists public.notification_preferences(user_id uuid primary key);
    create table if not exists public.notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text);
  `);
  for (const file of [
    "20261203091000_csf_personnel.sql",
    "20261203091500_csf_conditioning.sql",
  ]) {
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/" + file, import.meta.url),
        "utf8",
      ),
    );
  }
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/20261203092000_csf_worker.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/20261203094000_csf_scouting.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(await readFile(new URL("../supabase/migrations/20261203100000_csf_lock_revisions.sql",import.meta.url),"utf8"));
  await db.exec(await readFile(new URL("../supabase/migrations/20261203105700_csf_report_links.sql", import.meta.url), "utf8"));
  assert.equal(
    (
      await one(
        "select schedule from cron.job where jobname='call-sheet-worker'",
      )
    ).schedule,
    "* * * * *",
  );
  for (const sig of [
    "csf_claim_job(uuid)",
    "csf_report_source(uuid,uuid)",
    "csf_evidence(uuid)",
    "csf_redeem_wake(uuid)",
    "csf_restore_reports(uuid,int,jsonb)",
    "csf_store_chunk(uuid,uuid,integer,jsonb,jsonb,jsonb,jsonb)",
    "csf_wake_worker()",
    "csf_retry_job(uuid,uuid,text)",
  ]) {
    assert.equal(
      (
        await one(
          "select has_function_privilege('authenticated',$1,'execute') as v",
          [sig],
        )
      ).v,
      false,
    );
  }
  assert.equal(
    (
      await one(
        "select has_table_privilege('authenticated','csf_film_chunks','select') as v",
      )
    ).v,
    false,
  );
  const { seasonId } = await act(users[0], "createSeason", {
    name: "Worker Cup",
  });
  const teamIds: string[] = [];
  for (let i = 0; i < 2; i++) {
    const entry = await act(users[i], "join", {
      seasonId,
      name: ["Harbor", "Peak"][i],
      city: "Port",
      stadium: "Harbor Field",
      abbr: ["HBR", "PEK"][i],
      color: "#385647",
      awayColor: "#e5e5df",
      crest: "shield",
    });
    teamIds.push(entry.teamId);
  }
  await act(users[0], "start", { seasonId });
  const plan = defaultPlan();
  plan.rules = [
    { unit: "offense", situation: "thirdMedium", playId: "quick-outs" },
  ];
  await db.query(
    "insert into notification_preferences(user_id,call_sheet) values ($1,false) on conflict(user_id) do update set call_sheet=false",
    [users[1]],
  );

  const start = performance.now();
  let expectedFilm: unknown[] = [],
    headlessMs = 0;
  let sample: Record<string, unknown> = {};
  const editId = "harbor-scan-out";
  let count = 0,
    gameOne = "",
    plays = 0,
    bytes = 0,
    compressed = 0,
    firstTurn = "";
  for (;;) {
    const season = await one(
      "select week,status from csf_seasons where id=$1",
      [seasonId],
    );
    if (season.status === "archived") break;
    assert.ok(count < 7, "two-team season has at most seven games");
    const { id } = await one(
      "select id from csf_fixtures where season_id=$1 and week=$2",
      [seasonId, season.week],
    );
    if (!gameOne) gameOne = id;
    if (count === 1) {
      await asUser(users[0]);
      const [prior] = await rpc<
        {
          id: string;
          homeId: string;
          home: { players: Record<string, string> };
          events: ReportSnap[];
        }[]
      >("csf_scout_week", { p_club: club, p_season: seasonId, p_week: 1 });
      assert.deepEqual(
        prior.home.players,
        (await film(users[0], prior.id)).home.players,
      );
      const ourSide = prior.homeId === teamIds[0] ? "home" : "away";
      const dropbacks = prior.events.filter(
        (p) =>
          p.counted &&
          p.before.offense === ourSide &&
          [
            "complete",
            "incomplete",
            "interception",
            "scramble",
            "throwaway",
            "sack",
          ].includes(p.outcome),
      );
      const pressures = dropbacks.filter((p) => p.rushers >= 5);
      assert.ok(dropbacks.length > 0);
      const book = starterBook();
      const base = book.plays.find((p) => p.id === "quick-outs")!;
      const edit = {
        ...setProtection(base, pressures.length ? 6 : 5),
        id: editId,
        name: "Harbor scan out",
        favorite: true,
      };
      book.plays.push(edit);
      plan.rules = [
        { unit: "offense", situation: "thirdMedium", playId: editId },
      ];
      plan.openingScript = Array(8).fill(editId);
      await act(users[0], "saveDesk", {
        seasonId,
        fixtureId: id,
        bookRevision: 0,
        planRevision: 0,
        book,
        plan,
      });
      sample = {
        scoutedFixture: prior.id,
        priorWeek: 1,
        opponentFiveRushers: pressures.length,
        dropbacks: dropbacks.length,
        exampleSequence: (pressures[0] ?? dropbacks[0]).seq,
        edit: edit.name,
        protection: edit.protection,
      };
    }
    for (let i = 0; i < 2; i++) {
      const { revision, book_revision, roster_revision } = await one(
        "select p.revision, f.book_revision, f.roster_revision from csf_plans p join csf_franchises f on f.id=p.team_id where p.fixture_id=$1 and p.team_id=$2",
        [id, teamIds[i]],
      );
      await act(users[i], "lock", {
        fixtureId: id,
        data: i === 0 ? plan : defaultPlan(),
        revision,
        bookRevision: book_revision,
        rosterRevision: roster_revision,
      });
    }
    await assert.rejects(() => film(users[2], id), /settlement/);
    if (!count) {
      await asUser(users[0], "d91471e1-f997-4ba6-8f81-fcddbdc907ad");
      await assert.rejects(
        () => rpc("csf_film", { p_club: club, p_fixture: id, p_chunk: 0 }),
        /unavailable/,
      );
      await asUser(users[0]);
    }
    if (count === 0) {
      await rpc("csf_wake_worker", {});
      const wake = await one("select * from net.requests limit 1");
      assert.ok(wake.url.endsWith("/functions/v1/call-sheet-worker"));
      assert.deepEqual(wake.body, {});
      assert.deepEqual(
        Object.keys(wake.headers).sort(),
        ["Content-Type", "x-csf-wake"].sort(),
      );
      assert.equal(
        await rpc("csf_redeem_wake", { p_ticket: wake.headers["x-csf-wake"] }),
        true,
      );
      assert.equal(
        await rpc("csf_redeem_wake", { p_ticket: wake.headers["x-csf-wake"] }),
        false,
      );
      const original = await rpc<Lease>("csf_claim_job", { p_fixture_id: id });
      assert.ok(original.token);
      assert.equal(await rpc("csf_claim_job", { p_fixture_id: id }), null);
      const first = runDrive(original);
      const beforeHeadless = performance.now();
      const headless = simulateGame({
        gameId: original.fixtureId,
        seed: original.seed,
        home: first.home,
        away: first.away,
        postseason: original.input.postseason,
        wind: original.input.wind,
      });
      headlessMs = performance.now() - beforeHeadless;
      expectedFilm = JSON.parse(
        JSON.stringify(
          headless.events.map((event) => {
            const { privateTrace, ...visible } = event;
            void privateTrace;
            return visible;
          }),
        ),
      );
      await db.query(
        "update csf_jobs set leased_until=now()-interval '1 second' where fixture_id=$1",
        [id],
      );
      const retry = await rpc<Lease>("csf_claim_job", { p_fixture_id: id });
      assert.notEqual(original.token, retry.token);
      assert.deepEqual(first.events, runDrive(retry).events);
      assert.equal(
        await rpc("csf_store_chunk", {
          p_fixture_id: id,
          p_token: original.token,
          p_before: 0,
          p_state: first.state,
          p_events: first.events,
        }),
        false,
      );
      await rpc("csf_retry_job", { p_fixture_id: id, p_token: retry.token });
      assert.equal(await rpc("csf_claim_job", { p_fixture_id: id }), null);
      await asUser(users[1]);
      await assert.rejects(
        () => rpc("csf_recover", { p_club: club, p_fixture: id }),
        /commissioner/,
      );
      await asUser(users[0]);
      assert.equal(
        await rpc("csf_recover", { p_club: club, p_fixture: id }),
        true,
      );
      assert.equal(
        await rpc("csf_recover", { p_club: club, p_fixture: id }),
        false,
      );
      // Simulate a response lost AFTER the first packet commits.
      const lostAck: Rpc = async (name, args) => {
        const result = await rpc(name, args);
        if (name === "csf_store_chunk" && result)
          throw new Error("Acknowledgment lost");
        return result;
      };
      assert.equal((await drainQueue(lostAck, { chunks: 1 })).failed, 1);
      const saved = await one(
        "select next_chunk,failures from csf_jobs where fixture_id=$1",
        [id],
      );
      assert.equal(saved.next_chunk, 1);
      assert.equal(saved.failures, 0);
      const own = await film(users[0], id);
      assert.equal(Object.keys(own.home.players).length, 53);
      assert.ok(
        own.events.length > 0 &&
          own.events.every((s) => !("privateTrace" in s)),
      );
      assert.ok(own.overlay.every((o) => "seq" in o && "trace" in o));
      await db.query(
        "update club_installed_assets set enabled=false where club_id=$1",
        [club],
      );
      assert.equal(await rpc("csf_claim_job", { p_fixture_id: id }), null);
      await assert.rejects(() => film(users[0], id), /unavailable/);
      await db.query(
        "update club_installed_assets set enabled=true where club_id=$1",
        [club],
      );
    }
    for (let batch = 0; ; batch++) {
      assert.ok(batch < 20, "game must reach final");
      const result = await drainQueue(rpc);
      assert.equal(result.failed, 0, "every official packet committed");
      if (result.completed) break;
      assert.ok(result.written > 0, "unresolved game must make progress");
    }
    const publicFilm = await film(users[2], id);
    assert.ok(
      publicFilm.published &&
        publicFilm.report === null &&
        publicFilm.overlay.length === 0,
    );
    const privateFilm = await film(users[0], id);
    assert.ok(privateFilm.report);
    const evidence = await rpc<ReportSnap[]>("csf_evidence", {
      p_fixture_id: id,
    });
    assert.ok(evidence.length > 20);
    assert.deepEqual(
      evidence.map((e) => e.seq),
      Array.from({ length: evidence.length }, (_, i) => i + 1),
    );
    if (count === 0) {
      const stored = await one("select summary from csf_fixtures where id=$1", [
        id,
      ]);
      await db.query("delete from csf_reports where fixture_id=$1", [id]);
      assert.ok(await rebuildReports(rpc, id));
      assert.ok(await rebuildReports(rpc, id));
      assert.deepEqual(
        await one("select summary from csf_fixtures where id=$1", [id]),
        stored,
      );
      assert.equal(
        (
          await one(
            "select count(*)::int n from csf_reports where fixture_id=$1",
            [id],
          )
        ).n,
        2,
      );
      assert.equal((await film(users[0], id)).chunks, privateFilm.chunks);
      firstTurn = JSON.stringify({
        fixture: id,
        score: stored.summary.score,
        plays: evidence.length,
        chunks: privateFilm.chunks,
        weekOpened: season.week + 1,
      });
    }
    if (count === 1) {
      const { home_id, summary } = await one(
        "select home_id,summary from csf_fixtures where id=$1",
        [id],
      );
      const side = home_id === teamIds[0] ? "home" : "away";
      const called = evidence.filter(
        (p) =>
          p.privateTrace[side]?.callId === editId &&
          p.credits.length > 0 &&
          p.counted,
      );
      const executed =
        called.find(
          (p) => p.outcome === "complete" && p.rushers >= 5 && p.yards > 0,
        ) ??
        called.find((p) => p.outcome === "complete") ??
        called[0];
      assert.ok(executed, "the head coach's new call reaches an official snap");
      assert.equal(executed.protectors, sample.protection);
      const privateHome = await film(users[0], id);
      const privateAway = await film(users[1], id);
      assert.equal(privateHome.designs[editId].name, "Harbor scan out");
      assert.equal(privateHome.designs[editId].assignments.length, 11);
      assert.equal(privateHome.designs[editId].protection, sample.protection);
      assert.ok(!(editId in privateAway.designs));
      assert.deepEqual(publicFilm.designs, {});
      const calls = (
        privateHome.report as { calls: { callId: string; count: number }[] }
      ).calls;
      assert.ok(calls.find((c) => c.callId === editId)?.count);
      assert.ok(
        !(privateAway.report as { calls: { callId: string }[] }).calls.some(
          (c) => c.callId === editId,
        ),
      );
      assert.deepEqual(publicFilm.overlay, []);
      sample = {
        ...sample,
        weekTwoFixture: id,
        weekTwoScore: summary.score,
        sequence: executed.seq,
        drive: executed.driveId,
        clock: executed.before.clock,
        quarter: executed.before.period,
        observed: executed.commentary,
        actors: executed.participants,
        rushers: executed.rushers,
        protectors: executed.protectors,
        callSource: executed.privateTrace[side]?.reason,
        recordedActors: (
          await db.query(
            "select jsonb_array_length(p->'actors') n from csf_film_chunks c cross join lateral jsonb_array_elements(c.events) p where c.fixture_id=$1 and (p->>'seq')::int=$2",
            [id, executed.seq],
          )
        ).rows[0].n,
        officialCredits: executed.credits.filter((c) =>
          [
            "passAttempts",
            "sacksTaken",
            "passYards",
            "receivingYards",
            "rushYards",
            "rushingYards",
          ].includes(c.stat),
        ),
        timesCalled: calls.find((c) => c.callId === editId)?.count,
        homePacket: !!privateHome.report,
        awayPacket: !!privateAway.report,
        nextWeek: (
          await one("select week from csf_seasons where id=$1", [seasonId])
        ).week,
      };
    }
    const encoded = JSON.stringify(
      (
        await db.query(
          "select events from csf_film_chunks where fixture_id=$1 order by chunk",
          [id],
        )
      ).rows,
    );
    if (count === 0) {
      const actual = JSON.parse(encoded).flatMap(
        (part: { events: unknown[] }) => part.events,
      );
      assert.equal(actual.length, expectedFilm.length);
      for (let i = 0; i < actual.length; i++) {
        assert.deepEqual(
          actual[i],
          expectedFilm[i],
          "public replay differed at sequence " + (i + 1),
        );
      }
      expectedFilm = [];
    }
    bytes += Buffer.byteLength(encoded);
    compressed += gzipSync(encoded).byteLength;
    plays += evidence.length;
    count++;
    await rpc("csf_deliver_notices", {});
    assert.equal(await rpc("csf_deliver_notices", {}), 0);
  }
  assert.ok(count === 6 || count === 7);
  assert.equal(
    (
      await one("select count(*)::int n from csf_weeks where season_id=$1", [
        seasonId,
      ])
    ).n,
    count,
  );
  assert.equal(
    (
      await one("select count(*)::int n from notifications where user_id=$1", [
        users[1],
      ])
    ).n,
    0,
  );
  const reportLinks = await db.query<{ url: string; week: number; fixture_id: string | null; team_id: string }>(
    `select n.url, o.week, o.fixture_id, o.team_id from csf_notice_outbox o
       join notifications n on n.user_id=o.recipient and n.club_id=$2 and n.type='call_sheet'
         and n.title='Week '||o.week||' report'
      where o.season_id=$1 and o.kind='report' and o.recipient=$3`,
    [seasonId, club, users[0]],
  );
  assert.equal(reportLinks.rows.length, count);
  for (const row of reportLinks.rows) {
    const url = new URL(row.url, "https://football.local");
    assert.equal(url.pathname, "/call-sheet");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      club, season: seasonId, week: String(row.week),
      ...(row.fixture_id ? { fixture: row.fixture_id } : {}),
      team: row.team_id, view: "report",
    });
  }
  console.log(
    "PASS offline football worker: service-only leases, interrupted drives, lost acknowledgment, private/public film, paused asset, source-backed report repair, preference-aware dedupe, archived championship.",
  );
  const receipt = {
    environment: "Local PGlite + production worker + synthetic club members",
    rulesVersion: 1,
    games: count,
    headlessFirstGameMs: Math.round(headlessMs),
    plays,
    filmBytes: bytes,
    gzippedFilmBytes: compressed,
    elapsedSeconds: Math.round((performance.now() - start) / 1000),
    firstGame: JSON.parse(firstTurn),
    coachingReceipt: sample,
    championship: await one(
      "select s.status, s.week, e.identity->>'name' as champion from csf_seasons s join csf_entries e on e.season_id=s.id and e.team_id=s.champion_id where s.id=$1",
      [seasonId],
    ),
    schedule: (
      await db.query(
        "select f.week,f.stage,h.identity->>'name' as home,a.identity->>'name' as away,f.home_score,f.away_score from csf_fixtures f join csf_entries h on h.season_id=f.season_id and h.team_id=f.home_id join csf_entries a on a.season_id=f.season_id and a.team_id=f.away_id where f.season_id=$1 order by f.week",
        [seasonId],
      )
    ).rows,
  };
  console.log(JSON.stringify(receipt));
  if (process.argv.includes("--write-receipt")) {
    await writeFile(
      new URL("../docs/CALL_SHEET_SEASON_RECEIPT.json", import.meta.url),
      JSON.stringify(receipt, null, 2) + "\n",
    );
  }
  if (process.argv.includes("--postseason")) await verifyFourTeamSeason(env, rpc);
} catch (error) {
  // PGlite attaches SQL and parameters to errors, including complete snapshots.
  console.error(error instanceof Error ? error.message : "Worker check failed");
  process.exitCode = 1;
} finally {
  await db.close();
}

// The legacy run above exercises snapshots created before versioned fixtures.
// Close that database before loading the current schema and roster workshop.
if (!process.exitCode && process.argv.includes("--postseason")) {
  await import("./test-call-sheet-v5.mts");
}
