// node --import tsx scripts/test-lockbox-adventure-db.mjs [--freeze]
// The published migration is an immutable snapshot, not a runtime generator.
import { readFile, writeFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { plate, edition } from '../src/lib/lockbox/edition.ts';
import { dailyIds, dayNumber, LEVELS } from '../src/lib/lockbox/adventure.ts';
const url = new URL('../supabase/migrations/20261227110000_lockbox_adventure.sql', import.meta.url);
const text = await readFile(url, 'utf8');
const marker = '-- BEGIN GENERATED EDITION 1';
const catalog = new Map();
for (let l = 1; l <= LEVELS; l++) catalog.set(l, edition(l, ''));
for (let i = 1000; i < 1144; i++) catalog.set(i, [plate(i)]);
const rows = [...catalog].map(([id, ps]) => {
  const fields = ps.map((p) => [p.kind, p.size, p.initial, p.target, p.linked, p.par]);
  return '(' + id + ",'" + JSON.stringify(fields) + "')";
});
const frozen =
  text.split(marker)[0] +
  marker +
  '\ninsert into public.lockbox_edition_one(id,plates) values\n' +
  rows.join(',\n') +
  '\non conflict(id) do nothing;\n';
if (process.argv.includes('--freeze')) await writeFile(url, frozen);
else assert.ok(frozen === text, 'Puzzle bank changed! New boards require a new edition.');
const db = new PGlite();
const member = '11111111-1111-4111-8111-111111111111',
  other = '22222222-2222-4222-8222-222222222222',
  club = '33333333-3333-4333-8333-333333333333';
const run = async (level = null, moves = null, date = null, user = member, group = club) =>
  (
    await db.query('select lockbox_adventure_v1($1,$2,$3,$4,$5) as book', [
      group,
      user,
      level,
      date,
      moves ? JSON.stringify(moves) : null,
    ])
  ).rows[0].book;
const solution = (level) => catalog.get(level).map((p) => p.guide);
try {
  await db.exec(`create role anon;create role authenticated;create schema auth;
  create table auth.users(id uuid primary key);create table clubs(id uuid primary key);
  insert into auth.users values('${member}'),('${other}');insert into clubs values('${club}');
  create function auth.uid() returns uuid language sql stable as $$select '${member}'::uuid$$;
  create function lockbox_enabled_v1(uuid) returns boolean language sql as $$select $1='${club}'::uuid$$;`);
  await db.exec(frozen);
  for (const [id, list] of catalog) {
    for (let i = 0; i < list.length; i++) {
      const result = await db.query(
        'select public.lockbox_check_plate(plates->$1::int,$2::jsonb) as par from lockbox_edition_one where id=$3',
        [i, JSON.stringify(list[i].guide), id],
      );
      assert.equal(result.rows[0].par, list[i].par);
    }
  }
  await db.exec('set role authenticated');
  const start = await run();
  assert.deepEqual(start.best, []);
  assert.equal(start.relics.length, 12);
  await assert.rejects(run(null, null, null, other), /membership/);
  await assert.rejects(run(null, null, null, member, other), /membership/);
  await assert.rejects(db.query('update lockbox_adventure_books set daily_count=100'), /permission denied/);
  await assert.rejects(db.query('select * from lockbox_edition_one'), /permission denied/);
  await assert.rejects(run(2, solution(2)), /locked/);
  await assert.rejects(run(1, [[20]]), /outside/);
  await assert.rejects(run(1, [[0]]), /Unfinished/);
  await assert.rejects(run(1, [Array(161).fill(0)]), /move list/);
  await assert.rejects(run(1, []), /layer count/);
  await assert.rejects(run(0, [[]], '2020-01-01'), /new daily/);
  const costly = [...Array(6).fill(0), ...solution(1)[0]];
  assert.equal((await run(1, [costly])).score, 1);
  for (let i = 1; i <= 60; i++) {
    const a = await run(i, solution(i)),
      b = await run(i, solution(i));
    assert.equal(a.score, 3);
    assert.equal(b.best.length, i);
    assert.equal(b.award, null);
    assert.equal(a.award, i % 5 === 0 ? i / 5 - 1 : null);
  }
  assert.equal((await run(1, [costly])).best[0], 3);
  assert.deepEqual((await run()).relics, Array(12).fill(1));
  const moves = dailyIds(start.day).map((id) => solution(id)[0]);
  const first = await run(0, moves, start.day),
    again = await run(0, moves, start.day);
  assert.equal(first.award, dayNumber(start.day) % 12);
  assert.equal(again.award, null);
  assert.equal(again.today, 3);
  assert.equal(again.dailyCount, 1);
  assert.deepEqual(first.relics, again.relics);
  assert.equal(again.relics[first.award], 2);
  await db.exec('reset role;set role anon');
  await assert.rejects(run(), /permission denied/);
  console.log(
    'PASS • all 246 server boards, 60 campaign levels, stars, daily, retry, access and invalid submissions',
  );
} catch (err) {
  console.error(err.message, err.position, err.where, frozen.slice(+err.position - 60, +err.position + 90));
  process.exitCode = 1;
} finally {
  await db.close();
}
