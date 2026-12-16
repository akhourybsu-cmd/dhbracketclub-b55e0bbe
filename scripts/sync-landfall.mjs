// The srcDoc frame has no module loader. Embed the same calculations the Edge
// Function imports, including the read-only planner. Run after editing sources.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const file = path => new URL('../' + path, import.meta.url);
const read = path => readFileSync(file(path), 'utf8');
const game = 'src/games/landfall/index.html';

export function buildLandfall(html = read(game)) {
  const core = ['engine', 'market', 'enterprise', 'queue'].map(id =>
    read('supabase/functions/landfall/' + id + '.mjs')
      .replace(/^(?:import|export)\s*\{[^}]*\}\s*from\s*'[^']+';\s*/gm, '')
      .replace(/^export /gm, '').trim()).join('\n\n');
  const parts = ['market-ui', 'market-lab'].map(id => {
    const source = read('src/games/landfall/' + id + '.html');
    const [, style, script] = source.match(/^\s*(<style>[^]*?<\/style>)\s*<script>([^]*?)<\/script>\s*$/);
    return { style, script };
  });
  const start = html.indexOf('<script>\nconst W=240');
  const end = html.indexOf('const $=id=>document.getElementById');
  if (start < 0 || end < start) throw Error('Missing Landfall embed boundary.');
  const head = html.slice(0, start).replace(/<!-- Market styles -->[^]*$/, '');
  const next = head + '<!-- Market styles -->\n' + parts.map(p => p.style).join('\n')
    + '\n<script>\n' + core + '\n' + parts.map(p => p.script).join('\n') + '\n' + html.slice(end);
  new Script(next.match(/<script>([^]*?)<\/script>/)[1]);
  return next;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(file(game), buildLandfall());
