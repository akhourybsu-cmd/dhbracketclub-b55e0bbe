// Executed by both test:unit and check:score. The source registries drive
// discovery so a new cartridge, game or plugin cannot be missed silently.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { NAV_ASSET_SLUGS } from "@/types/assets";
import { ALL_NAV_ITEMS } from "@/lib/appNavigation";
import { MODERN_GAMES } from "@/lib/gameLibraries";
import { POCKET_CARTRIDGES } from "@/components/pocket/cartridges";
import { showdownGames } from "@/lib/showdown/registry";
import { AUXILIARIES } from "@/lib/nexus/core/progression";
import { onboardingAssetKeys } from "@/lib/onboarding/registry";
import { areaProgress, featActionPath, FEAT_CATEGORIES, featTierRange } from "@/lib/feats/progression";
import type { FeatDefinition } from "@/lib/feats/types";
import competition from "@/lib/feats/competitionCatalog.json";
import world from "@/lib/feats/worldCatalog.json";
import arcade from "@/lib/feats/arcadeCatalog.json";
import social from "@/lib/feats/socialCatalog.json";

const files = import.meta.glob<FeatDefinition[]>("../lib/feats/*.json", { eager: true, import: "default" });
const catalog = Object.values(files).flat();
const file = (name: string) => readFileSync(resolve(__dirname, "../..", name), "utf8");
const release = file("supabase/migrations/20261228094000_dh_score_coverage.sql");
const routes = file("src/App.tsx");

// Exceptions are deliberately narrow. State the missing evidence or why a
// second award would be wrong. Remove an exception when its first feat ships.
const exceptions = {
  "dead-air": "On-device checkpoints only. Requires a verified chapter completion.",
  mesomon: "The member supplies the save contents. Needs a server-verified milestone.",
  feed: "Reading other members’ activity is passive. The source actions earn credit.",
  "shared-media": "Collects existing posts and attachments. Viewing them earns no second award.",
  "birthdays-milestones": "Personal dates and admin-maintained records are private.",
};
const core = ["/dashboard", "/compete", "/club", "/dh-pocket", "/dh-games", "/profile", "/feats"];

describe("DH Score release contract", () => {
  it("requires a scored category or a documented reason for every feature", () => {
    const registered = new Set([
      ...Object.values(NAV_ASSET_SLUGS),
      ...MODERN_GAMES.map((g) => g.slug),
      ...POCKET_CARTRIDGES.map((g) => g.assetSlug),
      ...onboardingAssetKeys,
      ...Array.from(routes.matchAll(/assetSlug=['"]([^'"]+)['"]/g), m => m[1]),
    ]);
    const categories = new Set(catalog.map(f => f.category));
    const covered = new Set<string>();
    for (const [category, meta] of Object.entries(FEAT_CATEGORIES)) {
      expect(categories.has(category), category + " has no achievement").toBe(true);
      if (meta.asset) {
        expect(registered.has(meta.asset), meta.asset + " has no feature").toBe(true);
        covered.add(meta.asset);
      }
    }
    for (const slug of registered) {
      const decision = Object.prototype.hasOwnProperty.call(exceptions, slug);
      expect(covered.has(slug) || decision, "DH Score review required for " + slug + ". See docs/DH_FEATS.md").toBe(true);
    }
    for (const slug of Object.keys(exceptions)) {
      expect(registered.has(slug) && !covered.has(slug), "Remove stale exception " + slug).toBe(true);
    }
    for (const { path } of ALL_NAV_ITEMS)
      expect(core.includes(path) || registered.has(NAV_ASSET_SLUGS[path]), "Review navigation " + path).toBe(true);
  });

  it("checks each game's own goals, action route and thresholds", () => {
    const seen = new Set<string>();
    const orders = new Set<number>();
    for (const feat of catalog) {
      expect(seen.has(feat.key), feat.key).toBe(false);
      expect(orders.has(feat.sort_order), feat.key).toBe(false);
      seen.add(feat.key);
      orders.add(feat.sort_order);
      expect(feat.thresholds.length).toBeGreaterThan(0);
      expect(feat.thresholds.length).toBeLessThanOrEqual(5);
      expect(feat.points.length).toBe(feat.thresholds.length);
      feat.thresholds.forEach((n, i) => {
        expect(n, feat.key).toBeGreaterThan(feat.thresholds[i-1] ?? 0);
        expect(Number.isSafeInteger(feat.points[i]) && feat.points[i] > 0, feat.key).toBe(true);
      });
      expect(FEAT_CATEGORIES[feat.category], feat.key).toBeDefined();
      expect(routes, feat.key).toContain('path="' + featActionPath(feat).split("?")[0] + '"');
    }
    for (const game of showdownGames) {
      const goals = catalog.filter(f => featActionPath(f) === "/showdown?game=" + game.key);
      expect(goals.length, "Add game-specific feats for " + game.name).toBeGreaterThan(0);
    }
    for (const cart of POCKET_CARTRIDGES) {
      if (Object.prototype.hasOwnProperty.call(exceptions, cart.assetSlug)) continue;
      expect(catalog.some(f => featActionPath(f) === "/dh-pocket?game=" + cart.id),cart.title).toBe(true);
    }
    const weapons = release.match(/\$arms\$x in \(([^)]+)\)\$arms\$\);/)?.[1].replace(/'/g, "").split(",");
    expect(weapons?.sort()).toEqual(AUXILIARIES.map(w => w.id).sort());
  });

  it("keeps the new source-backed awards in sync with the SQL seed", () => {
    const additions = [...competition,...world,...arcade,...social];
    const deployed = JSON.parse(release.split("$coverage$")[1]);
    const crates = file("supabase/migrations/20261230090000_vacancy_fronts_dh_score.sql").split("$crates$")[1];
    const original = deployed.find((feat: {key: string}) => feat.key === "vacancy_crates");
    expect(original.thresholds).toEqual([1,5,20,50,120]);
    original.description = crates;
    expect(deployed).toEqual(additions);
    const sources = ["090000_dh_feat_world_sources","091000_dh_feat_arcade_sources","092000_dh_feat_social_sources","093000_dh_feat_competition_sources"]
      .map(name => file("supabase/migrations/20261228"+name+".sql")).join("\n");
    for (const { key } of additions) expect(sources).toContain("'"+key+"'");
  });

  it("keeps private Flamingo turns, imports and chapter retries outside public posting goals", () => {
    const room = file("supabase/migrations/20261231110000_flamingo_director.sql");
    const handler = file("supabase/functions/flamingo-director/index.ts");
    const original = file("supabase/migrations/20261029040000_dh_feats.sql");
    expect(catalog.filter(f => f.category === "narrative").map(f => f.thresholds)).toEqual([
      [1, 7, 30, 100, 250], [1, 10, 50, 200, 1000],
    ]);
    expect(original).toContain("message_type in ('player','character_action') and visibility='public'");
    expect(room).toContain("revoke all on public.flamingo_rooms from public, anon, authenticated");
    expect(room + handler).not.toMatch(/narrative_messages|dh_feat_unlocks|dh_feat_progress/i);
  });

  it("links Tiltworks to the verified three-ball receipts only", () => {
    const migration = file("supabase/migrations/20261229090000_tiltworks_club_scores.sql");
    const feats = catalog.filter(feat => feat.category === "tiltworks");
    expect(JSON.parse(migration.split("$tiltworks$")[1])).toEqual(feats);
    expect(feats.every(feat => featActionPath(feat) === "/pinball")).toBe(true);
    expect(feats.map(feat => feat.thresholds)).toEqual([[25000,75000,150000,300000,600000],[1]]);
  });

  it("displays real point ranges and values existing awards at their original price", () => {
    const visible = catalog.filter(f => ["vacancy","club"].includes(f.category));
    expect(featTierRange(visible,0)).toBe("+5–10 DH");
    expect(featTierRange([],4)).toBeNull();
    const historical = { feat_key:"active_days",tier:1,points:7,target:1,historical:true,earned_at:"2026-12-01" };
    expect(areaProgress({catalog:visible,unlocks:[historical]}, "club")).toEqual({earned:1,total:10,points:7});
  });
});
