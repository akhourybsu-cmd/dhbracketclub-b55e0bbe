// Opt-in smoke test. Sends only the following public title queries to providers.
import assert from "node:assert/strict";
import { setGlobalProxyFromEnv } from "node:http";
import { searchProvider, verifyProvider } from "../../supabase/functions/media-lists/providers.ts";

if (process.env.HTTPS_PROXY) setGlobalProxyFromEnv();

const examples = {
  movies: "koyaanisqatsi",
  tv: "pushing daisies",
  games: "return of the obra dinn",
  books: "the long way to a small angry planet",
  albums: "in rainbows",
  songs: "blackbird",
  podcasts: "the allusionist",
};
for (const [category, query] of Object.entries(examples)) {
  try {
    const rows = await searchProvider(category, query);
    assert.ok(rows.length, "No titles with covers");
    const pick = rows[0];
    const result = await verifyProvider(category, pick.external_id);
    assert.equal(result.category, category);
    assert.equal(result.title, pick.title);
    assert.equal(result.external_id, pick.external_id);
    assert.ok(result.artwork && result.url.startsWith("https://"));
    console.log(category, result.external_id, result.title, result.subtitle, "OK");
  } catch (e) {
    console.error(category, e);
    process.exitCode = 1;
  }
}
