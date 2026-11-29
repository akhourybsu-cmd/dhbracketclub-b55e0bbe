// The Pocket UI talks to the production arcade handler. Only identity and the
// PostgreSQL instance are isolated so browser tests cannot publish club scores.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { arcadeRpc, initializeArcadeDb, readMigration } from './arcade-db.mjs';

export const PLAYER = '11111111-1111-4111-8111-111111111111';
export const RIVAL = '22222222-2222-4222-8222-222222222222';
export const CLUB = '33333333-3333-4333-8333-333333333333';

export async function createChainBrowserBackend(vite) {
  const db = new PGlite();
  const { handleArcadeRequest } = await vite.ssrLoadModule(
    '/supabase/functions/arcade-run/handler.ts',
  );
  const physics = await vite.ssrLoadModule('/supabase/functions/_shared/arcade/chainRattle.ts');
  const scope = { clubId: CLUB, gameKey: 'chain-rattle', rulesetVersion: physics.CHAIN_RULESET };
  const traffic = [];
  try {
    await initializeArcadeDb(db);
    await db.exec(await readMigration('20261130120000_chain_rattle_asset.sql'));
    await db.exec(await readMigration('20261130121000_arcade_daily_courses.sql'));
    await db.exec(await readMigration('20261130122000_chain_rattle_collection.sql'));
    await db.query('insert into auth.users values ($1), ($2)', [PLAYER, RIVAL]);
    await db.query('insert into profiles(id,display_name) values ($1,$3), ($2,$4)', [
      PLAYER,
      RIVAL,
      'Alex',
      'Bea',
    ]);
    await db.query('insert into clubs(id) values ($1)', [CLUB]);
    await db.query('insert into club_members(user_id,club_id) values ($1,$3), ($2,$3)', [
      PLAYER,
      RIVAL,
      CLUB,
    ]);
    await db.query(
      "insert into club_installed_assets(club_id,asset_id) select $1,id from platform_assets where slug='chain-rattle'",
      [CLUB],
    );
  } catch (error) {
    await db.close();
    throw error;
  }

  async function request(member, body) {
    const req = new Request('http://fixture/arcade-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + member },
      body: JSON.stringify(body),
    });
    const res = await handleArcadeRequest(req, {
      authenticate: async (token) => {
        assert.equal(token, member);
        assert.ok(member === PLAYER || member === RIVAL);
        return {
          userId: member,
          memberRpc: (name, params) => arcadeRpc(db, 'authenticated', member, name, params),
          trustedRpc: (name, params) => arcadeRpc(db, 'service_role', null, name, params),
        };
      },
    });
    const payload = await res.json();
    traffic.push({ member, body, payload, status: res.status });
    return { status: res.status, payload };
  }
  async function rivalRound() {
    const send = async (values) => {
      const response = await request(RIVAL, { ...scope, ...values });
      assert.ok(response.status === 200, JSON.stringify(response));
      return response.payload;
    };
    const ticket = await send({
      action: 'start',
      requestId: randomUUID(),
      clientBuild: 'browser-test',
    });
    const shots = Array.from({ length: 5 }, () => [180, 1, -1]);
    const run = await send({
      action: 'shots',
      runId: ticket.runId,
      offset: 0,
      shots,
      replayEncodingVersion: 1,
    });
    assert.equal(run.result?.status, 'verified');
    assert.equal(run.result.baskets, 0);
    return { ticket, first: shots[0] };
  }
  async function collection(member, args) {
    assert.ok(member === PLAYER || member === RIVAL);
    assert.deepEqual(Object.keys(args), ['p_club_id']);
    return arcadeRpc(db, 'authenticated', member, 'arcade_chain_collection', args);
  }
  return { close: () => db.close(), traffic, request, rivalRound, collection, physics };
}
