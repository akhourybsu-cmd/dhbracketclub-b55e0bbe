import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function runDraftPlayoffAdvanceChecks({ db, check, actor, id, rows, insert, rpc, asOwner, denied }) {
  const migration = new URL('../../supabase/migrations/20261202104000_draft_playoff_advance.sql', import.meta.url);
  await asOwner(async () => db.exec(await readFile(migration, 'utf8')));

  const club = id(10);
  const memberNumbers = [1, 2, 5, 9, 20];
  const players = memberNumbers.map(id);
  let fixtureId = 13000;
  const advance = season => rpc('draft_advance_playoffs', [season]);
  const matches = season => rows('select * from draft_playoff_matches where season_id=$1 order by round,match_number', [season]);
  const seasonState = async season => (await rows('select * from draft_seasons where id=$1', [season]))[0];
  const roundMatches = async (season, round) => (await matches(season)).filter(m => m.round === round);

  // The real grader totals one score per owned pick.
  async function buildReport(draft, users, rounds, winner = users[0], tie = false) {
    const ranking = [winner, ...users.filter(user => user !== winner)];
    const results = [];
    for (const [seat, user] of users.entries()) {
      const rank = ranking.indexOf(user) + 1;
      const score = tie ? 8 : 10 - rank;
      const ratings = [];
      for (let round = 1; round <= rounds; round++) {
        const pick = id(fixtureId++);
        const text = `Pick ${round} for player ${seat + 1}`;
        const position = round % 2 === 0 ? users.length - seat : seat + 1;
        await insert('draft_picks', {
          id: pick, club_id: club, draft_id: draft, user_id: user, round,
          pick_number: (round - 1) * users.length + position, pick_text: text,
        });
        ratings.push({ pick_id: pick, pick_text: text, score, explanation: 'Category fit' });
      }
      results.push({
        club_id: club, draft_id: draft, user_id: user, rank, total_score: score * rounds,
        pick_ratings: ratings, summary: 'Final grade',
      });
    }
    return results;
  }

  async function regularSeason(count) {
    const season = id(12000 + count);
    const draft = id(fixtureId++);
    const users = players.slice(0, count);
    const results = await asOwner(async () => {
      await insert('draft_seasons', {
        id: season, club_id: club, commissioner_user_id: id(1), name: `${count}-player bracket`,
        regular_season_drafts: 1, regular_season_weeks: 1, best_of: 1,
      });
      await insert('drafts', {
        id: draft, club_id: club, created_by: id(1), topic: 'Qualification', num_rounds: 1, status: 'complete',
      });
      await insert('draft_season_entries', { club_id: club, season_id: season, draft_id: draft, week_number: 1 });
      for (const [i, user] of users.entries()) {
        await insert('draft_participants', { club_id: club, draft_id: draft, user_id: user, pick_order: i + 1 });
      }
      return buildReport(draft, users, 1);
    });
    return { season, draft, results };
  }

  const record = results => asOwner(async () => {
    for (const result of results) await insert('draft_results', result);
  });

  async function openMatch(match, winner, tie = false) {
    const picker = players.indexOf(match.topic_picker_user_id);
    assert.ok(picker >= 0, 'Expected a seeded player to choose the topic');
    await actor(memberNumbers[picker]);
    const { draft_id: draft } = await rpc('draft_open_playoff_match', [match.id, 'Playoff topic']);
    const seats = await rows('select user_id from draft_participants where draft_id=$1 order by pick_order', [draft]);
    assert.deepEqual(seats.map(seat => seat.user_id).sort(), [match.user_a, match.user_b].sort());
    // Insert in bracket order so rank one can be the last grade written, regardless of randomized pick order.
    const results = await asOwner(async () => {
      const grades = await buildReport(draft, seats.map(seat => seat.user_id), 3, winner, tie);
      await db.query("update drafts set status='complete' where id=$1", [draft]);
      return [match.user_a, match.user_b].map(user => grades.find(grade => grade.user_id === user));
    });
    await actor(1);
    return { draft, results };
  }

  const scoreMatch = async (match, winner) => record((await openMatch(match, winner)).results);

  function pairing(match, a, b, picker = Math.min(a, b)) {
    assert.ok(match, `Expected a match between seeds ${a} and ${b}`);
    assert.deepEqual([match.seed_a, match.seed_b].sort((x, y) => x - y), [a, b].sort((x, y) => x - y));
    assert.equal(match.user_a, players[match.seed_a - 1]);
    assert.equal(match.user_b, players[match.seed_b - 1]);
    assert.equal(match.topic_picker_user_id, players[picker - 1]);
  }

  async function assertArchived(season, champion, runnerUp, third, gameCount) {
    const archived = await seasonState(season);
    assert.equal(archived.status, 'complete');
    assert.equal(archived.champion_user_id, players[champion - 1]);
    assert.equal(archived.runner_up_user_id, players[runnerUp - 1]);
    assert.equal(archived.third_place_user_id, third ? players[third - 1] : null);
    assert.equal(archived.regular_season_champion_user_id, players[0]);
    assert.ok(archived.archived_at);
    const completed = await matches(season);
    const finals = completed.filter(m => m.round === 'final');
    assert.equal(finals.length, gameCount);
    assert.deepEqual(archived.summary.finals, finals.map(m => ({ game: m.match_number, winner: m.winner_user_id, draft_id: m.draft_id })));
    assert.deepEqual(archived.summary.series_score, { [players[champion - 1]]: 2, [players[runnerUp - 1]]: gameCount - 2 });
    assert.equal(archived.summary.third_place_match_id, completed.find(m => m.round === 'third_place')?.id ?? null);
    await advance(season);
    assert.deepEqual(await seasonState(season), archived);
    assert.deepEqual(await matches(season), completed);
  }

  await actor(1);
  await check('two qualifiers require complete rated reports, honor the persisted tie-break, and archive a sweep', async () => {
    const { season, draft: regularDraft, results } = await regularSeason(2);
    await asOwner(() => db.query("update drafts set status='in_progress' where id=$1", [regularDraft]));
    assert.deepEqual(await advance(season), { status: 'waiting', completed: 0, target: 1 });
    await asOwner(() => db.query("update drafts set status='complete' where id=$1", [regularDraft]));
    await record(results.slice(0, 1));
    for (const user of [0, 4, 6]) {
      await actor(user);
      await denied(() => advance(season));
    }
    await actor(1);
    assert.equal((await advance(season)).status, 'waiting');
    assert.equal((await seasonState(season)).status, 'regular_season');
    assert.deepEqual(await matches(season), []);

    await record(results.slice(1));
    assert.equal((await advance(season)).status, 'ok');
    const first = await matches(season);
    assert.deepEqual(first.map(m => [m.round, m.match_number]), [['final', 1]]);
    pairing(first[0], 1, 2);
    await advance(season);
    assert.deepEqual(await matches(season), first);

    const { draft, results: finalResults } = await openMatch(first[0], first[0].user_b, true);
    const [loser, winner] = finalResults;
    await record([loser]);
    const unscored = async () => {
      await advance(season);
      const current = await matches(season);
      assert.equal(current.length, 1);
      assert.equal(current[0].winner_user_id, null);
      assert.notEqual(current[0].status, 'complete');
    };
    await unscored();
    await record([winner]);

    // Try corruption that still leaves exactly two ranked rows. Each alteration is
    // independently repaired before the next call, ensuring each case blocks scoring.
    const writeGrade = (data, total, rank) => asOwner(() => db.query(
      'update draft_results set pick_ratings=$1::jsonb,total_score=$2,rank=$3 where draft_id=$4 and user_id=$5',
      [JSON.stringify(data), total, rank, draft, winner.user_id],
    ));
    for (const [ratings, total, rank] of [
      [{}, winner.total_score, 1],
      [winner.pick_ratings.slice(1), winner.total_score - 8, 1],
      [[loser.pick_ratings[0], ...winner.pick_ratings.slice(1)], winner.total_score, 1],
      [[winner.pick_ratings[1], ...winner.pick_ratings.slice(1)], winner.total_score, 1],
      [[{ ...winner.pick_ratings[0], score: 12 }, ...winner.pick_ratings.slice(1)], winner.total_score + 4, 1],
      [[{ ...winner.pick_ratings[0], score: '8' }, ...winner.pick_ratings.slice(1)], winner.total_score, 1],
      [winner.pick_ratings, winner.total_score + 1, 1],
      [winner.pick_ratings, winner.total_score, 2],
    ]) {
      await writeGrade(ratings, total, rank);
      await unscored();
    }
    await writeGrade(winner.pick_ratings, winner.total_score, 1);

    // The replacement player has a complete, internally valid grade and seat, but
    // belongs to neither side of this match.
    const replacePlayer = (from, to) => asOwner(async () => {
      for (const table of ['draft_participants', 'draft_picks', 'draft_results']) {
        await db.query(`update ${table} set user_id=$1 where draft_id=$2 and user_id=$3`, [to, draft, from]);
      }
    });
    await replacePlayer(winner.user_id, players[2]);
    await unscored();
    await replacePlayer(players[2], winner.user_id);

    await advance(season);
    const finals = await roundMatches(season, 'final');
    assert.equal(finals[0].winner_user_id, winner.user_id);
    assert.deepEqual(finals.map(m => m.match_number), [1, 2]);
    pairing(finals[1], 1, 2, 2);
    assert.equal((await seasonState(season)).archived_at, null);
    await scoreMatch(finals[1], winner.user_id);
    await advance(season);
    await assertArchived(season, players.indexOf(winner.user_id) + 1, players.indexOf(loser.user_id) + 1, null, 2);
  });

  await check('three qualifiers give seed one a bye and the semifinal loser takes bronze', async () => {
    const { season, results } = await regularSeason(3);
    await record(results);
    await advance(season);
    const bracket = await matches(season);
    assert.deepEqual(bracket.map(m => m.round), ['sf']);
    pairing(bracket[0], 2, 3);
    await scoreMatch(bracket[0], players[2]);
    await advance(season);
    const [g1] = await roundMatches(season, 'final');
    pairing(g1, 1, 3);
    await scoreMatch(g1, players[0]);
    await advance(season);
    const [, g2] = await roundMatches(season, 'final');
    pairing(g2, 1, 3, 3);
    await scoreMatch(g2, players[0]);
    await advance(season);
    assert.deepEqual(await roundMatches(season, 'third_place'), []);
    await assertArchived(season, 1, 3, 2, 2);
  });

  await check('four qualifiers play crossed semifinals, alternate final topics and wait for bronze before archiving', async () => {
    const { season, results } = await regularSeason(4);
    await record(results);
    await advance(season);
    const semis = await matches(season);
    assert.deepEqual(semis.map(m => [m.round, m.match_number]), [['sf', 1], ['sf', 2]]);
    pairing(semis[0], 1, 4);
    pairing(semis[1], 2, 3);

    await scoreMatch(semis[0], players[3]);
    await advance(season);
    assert.deepEqual(await roundMatches(season, 'final'), []);
    await scoreMatch(semis[1], players[1]);
    await advance(season);
    const [g1] = await roundMatches(season, 'final');
    const [bronze] = await roundMatches(season, 'third_place');
    pairing(g1, 4, 2);
    pairing(bronze, 1, 3);
    await scoreMatch(g1, players[3]);
    await advance(season);
    const [, g2] = await roundMatches(season, 'final');
    pairing(g2, 4, 2, 4);
    await scoreMatch(g2, players[1]);
    await advance(season);
    const [, , g3] = await roundMatches(season, 'final');
    pairing(g3, 4, 2, 2);
    assert.equal((await seasonState(season)).archived_at, null);
    await scoreMatch(g3, players[3]);
    await advance(season);
    await advance(season);
    assert.equal((await seasonState(season)).status, 'playoffs');
    assert.equal((await seasonState(season)).archived_at, null);
    assert.equal((await roundMatches(season, 'final')).length, 3);
    await scoreMatch(bronze, players[2]);
    await advance(season);
    await assertArchived(season, 4, 2, 3, 3);
  });

  await check('five qualifiers play one quarterfinal and recover both semifinals after a rolled-back advance', async () => {
    const { season, results } = await regularSeason(5);
    await record(results);
    await advance(season);
    const bracket = await matches(season);
    assert.deepEqual(bracket.map(m => [m.round, m.match_number]), [['qf', 1]]);
    pairing(bracket[0], 4, 5);
    await advance(season);
    assert.deepEqual(await matches(season), bracket);
    await scoreMatch(bracket[0], players[4]);
    const before = await matches(season);
    await asOwner(() => db.exec(`
      create function public.test_abort_second_semi() returns trigger language plpgsql as $$
        begin raise exception 'Injected semifinal write failure'; end $$;
      create trigger test_abort_second_semi before insert on public.draft_playoff_matches
        for each row when (new.round='sf' and new.match_number=2) execute function public.test_abort_second_semi()
    `));
    try {
      await assert.rejects(() => advance(season), /Injected semifinal write failure/);
      assert.deepEqual(await matches(season), before);
    } finally {
      await asOwner(() => db.exec('drop trigger test_abort_second_semi on public.draft_playoff_matches; drop function public.test_abort_second_semi()'));
    }
    await advance(season);
    const complete = await matches(season);
    const semis = complete.filter(m => m.round === 'sf');
    assert.equal(complete.length, 3);
    assert.equal(complete[0].winner_user_id, players[4]);
    assert.deepEqual(semis.map(m => m.match_number), [1, 2]);
    pairing(semis[0], 1, 5);
    pairing(semis[1], 2, 3);
    await advance(season);
    assert.deepEqual(await matches(season), complete);
  });
}
