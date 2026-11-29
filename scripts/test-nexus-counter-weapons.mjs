// Run with node scripts/test-nexus-counter-weapons.mjs. All state lives in memory.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { tsImport } from "tsx/esm/api";

const { ENDLESS } = await tsImport("../src/lib/nexus/core/catalog.ts", import.meta.url);
const { ARMORY } = await tsImport("../src/lib/nexus/core/progression.ts", import.meta.url);
const { simulateCore } = await tsImport("../src/lib/nexus/core/simulator.ts", import.meta.url);
const { upgradeCap, upgradeCost } = await tsImport("../src/lib/nexus/core/systems.ts", import.meta.url);
const { DIFFICULTIES } = await tsImport("../src/lib/nexus/core/difficulty.ts", import.meta.url);
const db = new PGlite();
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const alice = id(1), bob = id(2), visitor = id(3), club = id(10), otherClub = id(11);
const loadout = (...weapons) => ({ weapons, module: null });
let nextId = 100;
let passed = 0;

async function check(name, fn) {
  await fn();
  console.log("PASS", name);
  passed++;
}

async function migration(filename) {
  return readFile(new URL("../supabase/migrations/" + filename, import.meta.url), "utf8");
}

async function owner(fn) {
  await db.exec("reset role");
  try { return await fn(); } finally { await db.exec("set role authenticated"); }
}

async function act(user) {
  await db.exec("set role authenticated");
  await db.query("select set_config('test.user',$1,false)", [user]);
}

async function rpc(name, args = []) {
  const params = args.map((_, i) => "$" + (i + 1)).join(",");
  return (await db.query(`select public.${name}(${params}) as result`, args)).rows[0].result;
}

function begin(build = loadout(), version = 7, tier = 1, scope = club, runId = id(nextId++)) {
  return rpc("nexus_core_begin_endless", [runId, scope, JSON.stringify(build), version, tier]);
}

function finish(payload, scope = club) {
  return rpc("nexus_core_finish_endless", [JSON.stringify(payload), scope]);
}

function elapsed(ticket) {
  return owner(() => db.query("update nexus_core_sessions set created_at=now()-interval '1 day' where id=$1", [ticket.id]));
}

function balanceFixture(credits, waves) {
  return owner(() => db.query("update nexus_core_profiles set credits=$1,total_waves=$2 where user_id=$3", [credits, waves, alice]));
}

function engineResult(ticket, strategy = "idle") {
  const run = simulateCore(ENDLESS, strategy, Number(ticket.seed), ticket.research, 2400, ticket.loadout, ticket.balance_version, ticket.difficulty);
  assert.equal(run.finished, true);
  return { id: ticket.id, balanceVersion: run.balanceVersion, difficulty: run.difficulty,
    scenarioId: "endless", phase: "defeat", cleared: run.waves, time: run.seconds, kills: run.kills,
    score: run.score, upgrades: run.upgrades, earned: run.energyEarned, spent: run.energySpent, energy: run.energy };
}

const records = async (scope = club, tier = 1) =>
  (await db.query("select * from nexus_core_records($1,'endless',$2)", [scope, tier])).rows;
const unlock = weapon => rpc("nexus_core_unlock", [weapon]);

try {
  await db.exec(`create role authenticated; create role anon; create schema auth;
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.user',true),'')::uuid$$;
    create table profiles(id uuid primary key, display_name text); create table clubs(id uuid primary key);
    create table club_members(user_id uuid, club_id uuid); create table platform_assets(slug text,short_description text,full_description text);
    grant usage on schema public,auth to authenticated,anon; grant select on profiles,club_members,clubs to authenticated;
    insert into profiles values('${alice}','Alice'),('${bob}','Bob'),('${visitor}','Visitor');
    insert into clubs values('${club}'),('${otherClub}');
    insert into club_members values('${alice}','${club}'),('${bob}','${club}'),('${visitor}','${otherClub}');`);
  for (const name of ["20261029000000_nexus_core_overhaul.sql","20261029010000_nexus_core_economy.sql",
    "20261029020000_nexus_endless_loadouts.sql","20261029030000_nexus_combat_pacing.sql","20261030000000_nexus_long_game.sql"])
    await db.exec(await migration(name));

  await act(bob);
  const inProgress = await begin(loadout(), 6);
  const expansion = await migration("20261129154000_nexus_counter_weapons.sql");
  await owner(async () => { await db.exec(expansion); await db.exec(expansion); });

  await check("reapplying v7 preserves an existing v6 ticket, its receipt and its leaderboard entry", async () => {
    assert.equal(await rpc("nexus_core_ruleset"), 7);
    const restored = await begin(loadout(), 7, 1, club, inProgress.id);
    assert.equal(restored.seed, inProgress.seed);
    assert.equal(restored.balance_version, 6);
    await elapsed(restored);
    const payload = engineResult(restored, "balanced");
    await assert.rejects(finish({ ...payload, balanceVersion: 7 }), /rules.*deploy/i);
    const receipt = await finish(payload);
    assert.ok(receipt.reward > 0);
    assert.equal((await finish(payload)).profile.total_runs, 1);
    const next = await begin();
    const shorter = engineResult(next);
    assert.ok(shorter.cleared < payload.cleared);
    await elapsed(next);
    await finish(shorter);
    assert.deepEqual((await records()).map(r => [r.user_id, r.waves]), [[bob, payload.cleared]]);
  });

  await act(alice);
  let ringTicket;
  await check("an untouched starter run funds the first permanent weapon", async () => {
    const ticket = await begin();
    assert.equal(ticket.balance_version, 7);
    const ring = ARMORY.find(item => item.id === "repulsor");
    assert.equal(ring.cost, 6);
    assert.equal(ring.waves, 2);
    await assert.rejects(begin(loadout("repulsor")), /loadout/i);
    await assert.rejects(unlock("repulsor"), /lifetime waves/i);
    const payload = engineResult(ticket);
    await elapsed(ticket);
    const receipt = await finish(payload);
    assert.ok(payload.cleared >= ring.waves);
    assert.ok(receipt.reward >= ring.cost);
    assert.deepEqual(await finish(payload), receipt);
    const equipped = await unlock("repulsor");
    assert.equal(equipped.credits, receipt.profile.credits - ring.cost);
    assert.deepEqual((await unlock("repulsor")).unlocks, ["repulsor"]);
    assert.equal((await rpc("nexus_core_profile")).credits, equipped.credits);
    const transactions = await owner(() => db.query(
      "select kind,delta from nexus_core_ledger where user_id=$1 order by kind", [alice]));
    assert.deepEqual(transactions.rows, [{ kind: "run", delta: receipt.reward }, { kind: "unlock", delta: -6 }]);
    ringTicket = await begin(loadout("repulsor"));
  });

  await check("mounted weapon level one is free and a v7 card cannot report another tier or equipment", async () => {
    const payload = engineResult(ringTicket);
    assert.deepEqual(payload.upgrades, { repulsor: 1 });
    assert.equal(payload.spent, 0);
    await elapsed(ringTicket);
    await assert.rejects(finish({ ...payload, upgrades: {} }), /missing|upgrade ledger/i);
    await assert.rejects(finish({ ...payload, upgrades: { repulsor: 1, finisher: 1 } }), /loadout/i);
    await assert.rejects(finish({ ...payload, difficulty: 3 }), /difficulty/i);
    const receipt = await finish(payload);
    assert.equal(receipt.profile.total_runs, 2);
    assert.equal((await finish(payload)).profile.credits, receipt.profile.credits);
  });

  await check("Finisher requires both its credit price and career gate; archived clients reject new equipment", async () => {
    const item = ARMORY.find(item => item.id === "finisher");
    assert.deepEqual([item.cost, item.waves, item.power], [220, 22, 2]);
    await balanceFixture(item.cost, item.waves - 1);
    await assert.rejects(unlock("finisher"), /lifetime waves/i);
    await balanceFixture(item.cost - 1, item.waves);
    await assert.rejects(unlock("finisher"), /credits/i);
    await balanceFixture(item.cost, item.waves);
    assert.equal((await unlock("finisher")).credits, 0);
    assert.equal((await unlock("finisher")).credits, 0);
    for (const weapon of ["repulsor", "finisher"]) {
      for (const version of [4, 5, 6])
        await assert.rejects(begin(loadout(weapon), version), /rules|loadout|equipment/i);
    }
    await assert.rejects(begin(loadout("finisher", "finisher")), /loadout/i);
    await balanceFixture(300, 35);
    await unlock("rail");
    await begin(loadout("rail", "repulsor"));
    await assert.rejects(begin(loadout("rail", "finisher")), /loadout/i);
    const ticket = await begin(loadout("repulsor", "finisher"));
    const payload = engineResult(ticket, "balanced");
    await elapsed(ticket);
    const settled = await finish(payload);
    assert.ok(settled.reward > 0);
    const table = await records();
    assert.equal(table.filter(r => r.user_id === alice).length, 1);
    assert.equal(table.find(r => r.user_id === alice).waves, payload.cleared);
    assert.ok(table.some(r => r.user_id === bob));
  });

  await check("each level costs the exact battle price and caps at the installed weapon limit", async () => {
    for (const weapon of ["repulsor", "finisher"]) {
      let spent = 0;
      const cap = upgradeCap(weapon, 7);
      assert.equal(cap, weapon === "repulsor" ? 8 : 10);
      for (let level = 1; level <= cap + 1; level++) {
        if (level > 1) spent += upgradeCost(weapon, level - 1);
        const ticket = await begin(loadout(weapon));
        await elapsed(ticket);
        // Probe each price and the cap with a bounded ledger, including levels
        // the short, real engine runs above never purchase.
        const cleared = 20, kills = 5000, earned = 80 + kills * 4 + 25 * cleared + 2.5 * cleared * (cleared + 1);
        const ledger = { id: ticket.id, scenarioId: "endless", phase: "defeat", balanceVersion: 7, difficulty: 1,
          time: 500, cleared, kills, score: 0, upgrades: { [weapon]: level }, spent, earned, energy: earned - spent };
        if (level > cap) await assert.rejects(finish(ledger), /upgrade ledger/i);
        else {
          await assert.rejects(finish({ ...ledger, spent: spent + 1, energy: earned - spent - 1 }), /energy ledger/i);
          await finish(ledger);
        }
      }
    }
  });

  await check("v7 inherits each threat gate and payout; ranks and membership stay scoped", async () => {
    for (const tier of DIFFICULTIES) {
      if (tier.waves > 0) {
        await balanceFixture(0, tier.waves - 1);
        await assert.rejects(begin(loadout(), 7, tier.id), /lifetime waves/i);
      }
      await balanceFixture(0, tier.waves);
      const ticket = await begin(loadout("repulsor", "finisher"), 7, tier.id);
      const payload = engineResult(ticket);
      await elapsed(ticket);
      const settled = await finish(payload);
      const base = Math.min(1800, 3 * payload.cleared + Math.floor(payload.cleared ** 2 / 8));
      assert.equal(settled.waves, Math.floor(base * tier.reward));
      const table = await records(club, tier.id);
      assert.ok(table.some(row => row.user_id === alice));
      if (tier.id > 1) assert.equal(table.find(row => row.user_id === alice).waves, payload.cleared);
    }
    await assert.rejects(begin(loadout(), 7, 7), /difficulty/i);
    await assert.rejects(begin(loadout(), 8), /rules/i);
    await assert.rejects(begin(loadout(), 7, 1, otherClub), /membership/i);
    const ticket = await begin();
    const payload = engineResult(ticket);
    await elapsed(ticket);
    await act(visitor);
    assert.deepEqual(await records(club), []);
    await assert.rejects(finish(payload, club), /membership/i);
    await assert.rejects(begin(loadout(), 7, 1, otherClub, ticket.id), /deployment/i);
    await act(bob);
    await assert.rejects(finish(payload, club), /deploy/i);
    await assert.rejects(db.exec("update nexus_core_profiles set credits=100000"), /permission denied/i);
    await act(alice);
    await owner(() => db.query("delete from club_members where user_id=$1 and club_id=$2", [alice, club]));
    await assert.rejects(finish(payload), /membership/i);
    assert.deepEqual(await records(), []);
    await db.exec("set role anon");
    await assert.rejects(rpc("nexus_core_ruleset"), /permission denied/i);
  });
  console.log(`PASS ${passed} ruleset-7 PostgreSQL contract groups`);
} finally {
  await db.close();
}
