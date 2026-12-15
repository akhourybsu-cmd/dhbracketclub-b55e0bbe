#!/usr/bin/env node
/** Compile the optional Night Shift sheet separately from released art. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import { PixelSurface, compileAtlas } from './lib/deep-claim-pixels.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = 'art/deep-claim/pack-v3.json';
const read = path => readFileSync(resolve(root, path), 'utf8');
const pack = JSON.parse(read(manifest));
const source = ts.transpileModule(read(pack.source), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } });
const { SHIFT_ART } = await import('data:text/javascript;base64,' + Buffer.from(source.outputText).toString('base64'));
const frames = new Map();
for (const [key, { width, height, blocks }] of Object.entries(SHIFT_ART)) {
  const surface = new PixelSurface(width, height);
  for (const [color, x, y, w, h] of blocks) {
    if (![x, y, w, h].every(Number.isInteger) || w <= 0 || h <= 0 || x < 0 || y < 0 || x >= width || y >= height) throw new Error('Invalid block in ' + key);
    surface.fillStyle = color;
    surface.fillRect(x, y, w, h);
  }
  frames.set(key, { key, width, height, pixels: surface.pixels });
}
const { png, width, height, uniqueSprites, frames: coordinates } = compileAtlas(frames, pack);
if (png.length > pack.specifications.maximum_png_bytes || width * height * 4 > pack.specifications.maximum_decoded_bytes) throw new Error('Night Shift exceeds asset budget.');
const sources = [manifest, pack.source, 'scripts/build-deep-claim-night.mjs', 'scripts/lib/deep-claim-pixels.mjs'];
const hash = createHash('sha256');
for (const path of sources) hash.update(path + '\0' + read(path) + '\0');
const metadata = { version: 3, width, height, uniqueSprites, pngBytes: png.length, sourceHash: hash.digest('hex'), sources, frames: coordinates };
for (const [path, bytes] of [['public/deep-claim/atlas-v3.png', png], ['src/components/deepClaim/renderer/generated/atlas-v3.json', Buffer.from(JSON.stringify(metadata, null, 2) + '\n')]]) {
  const file = resolve(root, path);
  if (!process.argv.includes('--check')) writeFileSync(file, bytes);
  else if (!readFileSync(file).equals(bytes)) throw new Error('Stale Night Shift art. Run node scripts/build-deep-claim-night.mjs');
}
console.log('Night Shift v3', frames.size, 'frames,', png.length, 'compressed bytes,', width * height * 4, 'decoded bytes');
