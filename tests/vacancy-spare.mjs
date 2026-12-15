// Load the actual browser rules in their production order, without the DOM.
import { readFileSync } from 'node:fs';
const html=readFileSync(new URL('../public/vacancy/index.html',import.meta.url),'utf8');
for (const [,file] of html.matchAll(/<script defer src="([a-z-]+\.js)"><\/script>/g)) {
  await import('../public/vacancy/'+file);
  if (file==='engine.js') break;
}
export const E=globalThis.ColonyEngine;
