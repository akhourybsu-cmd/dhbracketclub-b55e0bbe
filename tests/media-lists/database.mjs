// Isolated throwaway PostgreSQL. Real migration and roles. No project URL, keys or user data.
// npm install --no-save --package-lock=false @electric-sql/pglite@0.3.14
// node tests/media-lists/database.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pathToFileURL } from 'node:url';

const videoMigration = readFileSync(new URL('../../supabase/migrations/20261221210000_media_lists_videos.sql', import.meta.url), 'utf8');

export async function createFixture({installed = true, includeVideos = true} = {}) {
  const db = new PGlite();
  const migration = readFileSync(new URL('../../supabase/migrations/20261218010000_media_lists.sql', import.meta.url), 'utf8');
  const [one, two, a, b, c, outsider] = Array.from({ length: 6 }, () => crypto.randomUUID());
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows;

  async function run(role, actor, sql, args = []) {
    return db.transaction(async tx => {
      await tx.query("select set_config('test.member',$1,true)", [actor ?? '']);
      await tx.exec('set local role ' + role);
      return (await tx.query(sql, args)).rows;
    });
  }
  const member = (actor, sql, ...args) => run('authenticated', actor, sql, args);
  const server = (sql, ...args) => run('service_role', null, sql, args);
  const denied = promise => assert.rejects(promise, { code: '42501' });
  const access = async (actor, club) => (await member(actor, 'select media_lists_access($1) as ok', club))[0].ok;
  let upgraded = false;
  const upgrade = async () => {
    await db.exec(videoMigration);
    upgraded = true;
  };
  const legacyEntries = (actor, club, after = null) => member(actor, 'select * from media_lists_entries($1,$2)', club, after);
  const entries = (actor, club, after = null) => upgraded
    ? member(actor, 'select * from media_lists_entries_v2($1,$2)', club, after)
    : legacyEntries(actor, club, after);
  const rate = (actor, club, score, review, category = 'movies', id = 'tt1') =>
    member(actor, 'select media_lists_rate($1,$2,$3,$4,$5)', club, category, id, score, review);
  const remove = (actor, club, category = 'movies', id = 'tt1') =>
    member(actor, 'select media_lists_remove($1,$2,$3)', club, category, id);
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.member',true),'')::uuid
    $$;
    create table clubs(id uuid primary key,status text);
    create table profiles(id uuid primary key,display_name text,avatar_url text);
    create table platform_assets(
      id uuid primary key default gen_random_uuid(),slug text unique,name text,category text,placement_area text,
      short_description text,full_description text,icon_name text,is_active boolean default true,
      is_premium boolean,requires_configuration boolean,default_configuration_json jsonb,sort_order int
    );
    create table club_members(user_id uuid unique,club_id uuid);
    create table club_installed_assets(club_id uuid,asset_id uuid,enabled boolean,visible_to_members boolean,unique(club_id,asset_id));
    create table dh_private_accounts(user_id uuid,workspace_id uuid);
    create function current_user_club_id() returns uuid language sql stable as $$
      select club_id from public.club_members where user_id=auth.uid() limit 1
    $$;
    create function dh_visible_member(uuid) returns boolean language sql stable as $$
      select $1=auth.uid() or not exists(select 1 from public.dh_private_accounts where user_id=$1)
    $$;
    create function set_updated_at() returns trigger language plpgsql as $$
      begin new.updated_at=now(); return new; end;
    $$;
    insert into clubs values('${one}','active'),('${two}','active');
    insert into auth.users values('${a}'),('${b}'),('${c}'),('${outsider}');
    insert into profiles values('${a}','Alice','https://example.org/me'),('${b}','Bob',null),('${c}','Carol',null);
    insert into club_members values('${a}','${one}'),('${b}','${one}'),('${c}','${two}');
    insert into platform_assets(slug,name,category) values ('rankings','Rankings','social');
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
  `);
  await db.exec(migration);
  if (includeVideos) await upgrade();
  const install = () => db.exec(`insert into club_installed_assets
    select c.id, a.id, true, true from clubs c cross join platform_assets a where a.slug='media-lists'`);
  if (installed) await install();
  return {
    db, club: one, alice: a, bob: b, otherClub: two, carol: c, outsider,
    member, server, entries, legacyEntries, access, rate, remove, rows, install, migration, upgrade, run, denied,
  };
}

async function verify() {
  const {
    db, club: one, alice: a, bob: b, otherClub: two, carol: c, outsider,
    member, server, entries, legacyEntries, access, rate, remove, rows, install, migration, upgrade, run, denied,
  } = await createFixture({installed: false, includeVideos: false});
  async function blocked(actor, club) {
    assert.equal(await access(actor, club), false);
    await denied(entries(actor, club));
    await denied(legacyEntries(actor, club));
    await denied(rate(actor, club, 0, 'blocked'));
    await denied(remove(actor, club));
  }

  try {
    assert.deepEqual(await rows("select name,category from platform_assets order by name"), [
      {name:'Everlist', category:'social'}, {name:'Rankings', category:'social'},
    ]);
    assert.deepEqual(await rows('select * from club_installed_assets'), []);
    await blocked(a, one);
    await install();
    assert.equal(await access(a, one), true);
    await blocked(null, one);
    await blocked(outsider, one);
    await blocked(c, one);
    await blocked(a, two);
    await denied(run('anon', null, 'select media_lists_access($1)', [one]));
    await denied(member(a, 'select * from media_lists_ratings'));
    await denied(member(a, 'select * from media_lists_catalog'));
    await denied(member(a, 'update media_lists_ratings set score=0'));
    await denied(member(a, 'delete from media_lists_ratings'));
    await denied(member(a, 'insert into media_lists_ratings default values'));
    await denied(server('select * from media_lists_ratings'));
    const add = `insert into media_lists_catalog(category,external_id,title,subtitle,artwork,url)
      values('movies','tt1','Film','1994',$1,'https://example.org/film')
      on conflict(category,external_id) do update set title=excluded.title`;
    await denied(member(a, add, 'https://example.org/imposter'));
    await assert.rejects(server(add, 'javascript:alert(1)'), { code: '23514' });
    await assert.rejects(server(add, '/everlist/../escape.webp'), { code: '23514' });
    await server(add, '/everlist/tt1.webp');
    await server(add, '/everlist/tt1.webp');
    for (const score of [-1, 101, null]) {
      await assert.rejects(rate(a, one, score, ''), { code: '22023' });
    }
    await assert.rejects(rate(a, one, 10, 'a'.repeat(3001)), { code: '22023' });
    await assert.rejects(rate(a, one, 50, '', 'games'), { code: '22023' });
    await assert.rejects(rate(a, one, 50, '', 'movies', 'unverified'), { code: '22023' });
    await rate(a, one, 0, null);
    const [before] = await entries(b, one);
    assert.equal(before.score, 0);
    assert.equal(before.review, '');
    assert.equal(before.display_name, 'Alice');
    assert.equal(before.avatar_url, 'https://example.org/me');
    assert.equal(before.artwork, '/everlist/tt1.webp');
    assert.equal(before.title, 'Film');
    assert.equal(before.subtitle, '1994');
    assert.equal(before.url, 'https://example.org/film');
    await rate(a, one, 100, 'a'.repeat(3000));
    const changed = await entries(b, one);
    assert.equal(changed.length, 1);
    assert.equal(changed[0].score, 100);
    assert.equal(changed[0].entry_id, before.entry_id);
    assert.equal(changed[0].review.length, 3000);
    assert.ok(changed[0].updated_at >= before.updated_at);
    await rate(a, one, 100, 'a'.repeat(3000));
    assert.deepEqual(await entries(a, one), changed);
    await remove(b, one);
    assert.deepEqual(await entries(b, one), changed);
    await rate(b, one, 83, 'Bob review');
    await rate(c, two, 64, 'Other club');
    assert.equal((await entries(c, two)).length, 1);
    assert.equal((await entries(a, one)).length, 2);
    await db.exec(migration);
    const previous = await entries(a, one);
    assert.equal(previous.length, 2);
    const previousOther = await entries(c, two);

    // Upgrade the seven-category catalog with ratings and visibility settings in place.
    const youtube = 'youtube:a_B-CdE0123';
    const vimeo = 'vimeo:987654321';
    const insert = `insert into media_lists_catalog(category,external_id,title,artwork,url)
      values ($1,$2,'Video','https://example.org/cover.jpg','https://example.org/watch')`;
    await assert.rejects(server(insert, 'videos', youtube), { code: '23514' });
    await rows('update club_installed_assets set visible_to_members=false where club_id=$1', [two]);
    const installs = () => rows('select * from club_installed_assets order by club_id');
    const originalInstalls = await installs();
    const description = async () => (await rows("select full_description from platform_assets where slug='media-lists'"))[0].full_description;
    await upgrade();
    assert.match(await description(), /videos/);
    assert.deepEqual(await installs(), originalInstalls);
    assert.deepEqual(await entries(a, one), previous);
    await blocked(c, two);
    await db.exec('update club_installed_assets set visible_to_members=true');
    assert.deepEqual(await entries(c, two), previousOther);

    for (const fn of ['media_lists_entries', 'media_lists_entries_v2']) {
      await denied(run('anon', null, 'select * from ' + fn + '($1)', [one]));
      await denied(server('select * from ' + fn + '($1)', one));
    }
    await blocked(outsider, one);
    await blocked(c, one);
    await denied(member(a, insert, 'videos', youtube));
    await denied(run('anon', null, insert, ['videos', youtube]));
    await assert.rejects(server(insert, 'unknown', youtube), { code: '23514' });
    for (const id of ['youtube:short', 'youtube:a_B-CdE01234', 'vimeo:0', 'vimeo:987654321/clip', 'other:123']) {
      await assert.rejects(server(insert, 'videos', id), { code: '23514' });
    }
    await assert.rejects(rate(a, one, 90, '', 'videos', youtube), { code: '22023' });
    await server(insert, 'videos', youtube);
    await server(insert, 'videos', vimeo);
    await assert.rejects(rate(a, one, 90, '', 'unknown', youtube), { code: '22023' });
    await denied(rate(c, one, 90, '', 'videos', youtube));
    await denied(remove(c, one, 'videos', youtube));
    await rate(a, one, 82, 'First take', 'videos', youtube);
    await rate(a, one, 93, 'Revised', 'videos', youtube);
    await rate(b, one, 85, 'Second pick', 'videos', vimeo);
    await remove(b, one, 'videos', youtube);
    await db.exec("update platform_assets set full_description='Custom description' where slug='media-lists'");
    await upgrade();
    assert.equal(await description(), 'Custom description');
    assert.deepEqual(await legacyEntries(b, one), previous);
    const videoEntries = (await entries(b, one)).filter(r => r.category === 'videos');
    assert.deepEqual(videoEntries.map(r => [r.external_id,r.user_id,r.score,r.review]).sort(), [
      [vimeo,b,85,'Second pick'], [youtube,a,93,'Revised'],
    ]);
    assert.deepEqual(await entries(c, two), previousOther);
    await remove(a, one, 'videos', youtube);
    await remove(b, one, 'videos', vimeo);
    assert.deepEqual(await entries(a, one), previous);
    await remove(a, one);
    await remove(a, one);
    assert.deepEqual((await entries(a, one)).map(r => [r.user_id,r.score,r.review]), [[b,83,'Bob review']]);
    await db.exec(`update profiles set display_name='Updated' where id='${b}'`);
    assert.equal((await entries(a, one))[0].display_name, 'Updated');
    await db.exec(`insert into dh_private_accounts values ('${b}','${two}')`);
    await blocked(b, one);
    await blocked(c, two);
    assert.deepEqual(await entries(a, one), []);
    await db.exec(`delete from dh_private_accounts; update club_members set club_id='${two}' where user_id='${b}'`);
    await blocked(b, one);
    assert.deepEqual(await entries(a, one), []);
    assert.deepEqual((await entries(b, two)).map(r => r.user_id), [c]);
    await db.exec(`update club_members set club_id='${one}' where user_id='${b}'`);
    for (const [target,disable,enable] of [
      ['clubs', "status='paused'", "status='active'"],
      ['platform_assets','is_active=false','is_active=true'],
      ['club_installed_assets','enabled=false','enabled=true'],
      ['club_installed_assets','visible_to_members=false','visible_to_members=true'],
    ]) {
      await db.exec('update ' + target + ' set ' + disable);
      await blocked(b, one);
      await db.exec('update ' + target + ' set ' + enable);
      assert.equal((await entries(a, one))[0].review, 'Bob review');
    }

    // Verify the merged starter data with the existing production schema and roles.
    const catalog = readFileSync(new URL('../../supabase/functions/media-lists/starters.json', import.meta.url), 'utf8');
    const registered = await server(`insert into media_lists_catalog(category,external_id,title,subtitle,artwork,url)
      select * from jsonb_to_recordset($1::jsonb)
        as r(category text,external_id text,title text,subtitle text,artwork text,url text)
      returning category,external_id`, catalog);
    assert.equal(registered.length, 288);
    assert.equal((await entries(a, one)).length, 1);

    // Exercise the cursor against a populated club, including a deleted anchor.
    await server(`insert into media_lists_catalog(category,external_id,title,artwork,url)
      select 'books',i::text,'Book ' || i,'https://example.org/cover','https://example.org/book' from generate_series(1,255) i`);
    await member(a, "select media_lists_rate($1,'books',i::text,84) from generate_series(1,255) i", one);
    // Put a video at the very start. Filtering after LIMIT would leave the
    // old client with only 249 results, making it stop before the second page.
    await rate(a, one, 80, 'Clip', 'videos', youtube);
    await db.exec(`update media_lists_ratings set entry_id='00000000-0000-0000-0000-000000000001' where category='videos'`);
    const oldFirst = await legacyEntries(b, one);
    assert.equal(oldFirst.length, 250);
    const oldNext = await legacyEntries(b, one, oldFirst.at(-1).entry_id);
    assert.equal(oldNext.length, 6);
    assert.ok([...oldFirst, ...oldNext].every(r => r.category !== 'videos'));
    const first = await entries(b, one);
    assert.equal(first.length, 250);
    assert.equal(first[0].category, 'videos');
    const cursor = first.at(-1);
    await remove(cursor.user_id, one, cursor.category, cursor.external_id);
    const second = await entries(b, one, cursor.entry_id);
    assert.equal(second.length, 7);
    assert.equal(new Set([...first,...second].map(r => r.entry_id)).size, 257);
    console.log('Everlist SQL passed. Video upgrade, legacy compatibility, asset visibility, roles, isolation, edits, removals, profiles, exact scores and paging verified.');
  } finally {
    await db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await verify();
