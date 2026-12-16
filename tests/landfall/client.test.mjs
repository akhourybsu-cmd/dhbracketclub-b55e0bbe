import { buildLandfall } from '../../scripts/sync-landfall.mjs';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';

const file = path => new URL('../../' + path, import.meta.url);
const text = path => readFileSync(file(path), 'utf8');

test('client projections and server settlements share the original economic engine', () => {
  const html = text('src/games/landfall/index.html');
  assert.ok(html === buildLandfall(html), 'Run node scripts/sync-landfall.mjs to embed the current engine and market');
  assert.doesNotMatch(html, /practice|resetGame|swapCity|function rival|landfall-v1|\+ Day|\+ Week|location.search/i);
  assert.match(html, /if\(parent!==window\)/);
  assert.doesNotMatch(text('src/pages/LandfallPage.tsx'), /practice|data-slot|data-mode/i);
});

test('the standalone game cannot be opened directly from public assets', () => {
  assert.equal(existsSync(file('public/landfall/index.html')), false);
  assert.match(text('src/App.tsx'), /path="\/landfall"[^\n]*<ProtectedPage assetSlug="landfall">/);
  assert.doesNotMatch(text('src/games/landfall/index.html'), /SUPABASE_SERVICE_ROLE_KEY|supabase\.co\/|access_token/);
});

test('the club game has a single entry and no race selector or save archive', () => {
  const frame = text('src/games/landfall/index.html');
  const host = text('src/pages/LandfallPage.tsx');
  assert.doesNotMatch(frame + host, /landfall-switch|landfall-race:|raceBar|raceSwitch|Classic|Market Season|marketRace|beforeUnification/);
  assert.match(frame, /Choose your orchard/);
  assert.match(frame, /Market Lab/);
  assert.match(frame, /Club standings/);
});
