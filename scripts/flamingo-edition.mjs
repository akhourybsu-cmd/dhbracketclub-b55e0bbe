// The book and private sides belong in the protected database, never a Vite import.
// node scripts/flamingo-edition.mjs path/to/Flamingo-Protocol-Campaign.json [private.sql]
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function validateEdition(doc) {
  const text = value => typeof value === 'string' && value.trim() !== '';
  assert.equal(doc.version, 1);
  assert.deepEqual(doc.parts.map(p => p.id), ['klassic', 'taco', 'boilon']);
  assert(doc.parts.every(p => [p.name, p.about, p.aside].every(text)));
  assert(text(doc.common));
  assert.deepEqual(doc.scene.cast, doc.parts.map(p => p.id));
  assert.equal(doc.scene.focus, 'klassic');
  assert([doc.scene.place, doc.scene.opening, doc.scene.question].every(text));
  assert.equal(doc.chapters.length, 8);
  assert(doc.chapters.every(c => text(c.title) && text(c.body) && c.through === 0));
  assert(doc.chapters.at(-1).body.endsWith(doc.scene.opening));
  assert.deepEqual(doc.cards.map(c => c.id),
    ['tony','catalina','darla','slick','donnie','napkin','ring','tank','tape','insurance','later1','later2']);
  for (const c of doc.cards) {
    assert([c.name,c.kind,c.text].every(text));
    // A future edition with directed information needs a new visibility review.
    assert.equal(c.target, '');
    assert.deepEqual(c.witnesses, []);
    assert.equal(c.stage, c.id.startsWith('later') ? 'hold' : 'seen');
    if (c.stage === 'hold') assert(text(c.when));
  }
  return doc;
}

export async function readEdition(path) {
  return validateEdition(JSON.parse(await readFile(path, 'utf8')));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const doc = await readEdition(process.argv[2]);
  if (process.argv[3]) {
    // Hex keeps all punctuation, line breaks and diacritics intact across SQL editors.
    const data = Buffer.from(JSON.stringify(doc)).toString('hex');
    await writeFile(process.argv[3], "insert into public.fp_editions(version,manuscript) values(1,convert_from(decode('"+data+"','hex'),'UTF8')::jsonb) on conflict(version) do nothing;\n", { mode:0o600, flag:'wx' });
  }
  console.log('Validated edition 1 · 8 chapters · 3 parts · 10 known cards · 2 held cues');
}
