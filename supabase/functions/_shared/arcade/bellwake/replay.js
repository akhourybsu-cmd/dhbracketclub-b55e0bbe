import { BellwakeEngine as E } from './engine.js';
export const BELL_RULES = 'bellwake-1.0.0';
export const BELL_BATCH_TICKS = 360;
const ids = new Set([
  ...Object.keys(E.BOOK),
  ...Object.keys(E.BOOK)
    .filter((k) => E.BOOK[k].kind === 'weapon')
    .map((k) => 'evolve-' + k),
  'mend',
  'halo',
  'burst',
  'hush',
  'sweep',
]);
export function validCommands(commands) {
  if (!Array.isArray(commands) || !commands.length || commands.length > BELL_BATCH_TICKS + 16) return false;
  let ticks = 0,
    choices = 0;
  for (const c of commands) {
    if (!Array.isArray(c)) return false;
    if (c[0] === 'c' && c.length === 2 && ids.has(c[1])) {
      if (++choices > 16) return false;
      continue;
    }
    if (
      c.length !== 4 ||
      c[0] !== 'm' ||
      !c.slice(1).every(Number.isSafeInteger) ||
      Math.abs(c[1]) > 127 ||
      Math.abs(c[2]) > 127 ||
      c[3] < 1
    )
      return false;
    if ((ticks += c[3]) > BELL_BATCH_TICKS) return false;
  }
  return true;
}
export function simulateBatch(seed, state, commands) {
  if (!validCommands(commands)) throw Error('Invalid inputs');
  const s = state ?? E.newRun(Number(seed) >>> 0);
  for (const c of commands) {
    if (c[0] === 'c') {
      if (!E.select(s, c[1])) throw Error('Invalid choice');
    } else
      for (let i = 0; i < c[3]; i++) {
        if (s.mode !== 'play') throw Error('Input outside active play');
        E.step(s, [c[1], c[2]]);
        s.sound.length = 0;
      }
  }
  s.fx = [];
  s.sound = [];
  return s;
}
