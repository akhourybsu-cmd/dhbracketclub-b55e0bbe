// Bellwake's second watch. A run keeps its starting revision across every save and replay.
// Each front arrives as staggered flights, with room to turn through the middle.
export const fronts = [
  // Second, flights, pairs per flight
  [38, 1, 2], [82, 2, 2], [125, 2, 3], [169, 2, 4],
  [210, 3, 4], [253, 3, 5], [292, 3, 5], [337, 4, 5],
  [383, 4, 6], [425, 5, 6], [471, 5, 7], [542, 5, 7], [578, 6, 8],
];

// Active spirits and ticks per arrival. Ease off briefly after the densest
// flights and as the Bell Eater arrives, then push through the last minute.
const tide = [
  // From, interval, crowd budget
  [0, 55, 17], [22, 47, 21], [50, 39, 26], [88, 36, 32],
  [120, 33, 42], [152, 30, 46], [178, 47, 36], [194, 27, 52],
  [237, 24, 58], [282, 22, 63], [324, 20, 72], [350, 36, 60],
  [366, 18, 78], [404, 16, 88], [446, 14, 94], [488, 18, 85],
  [506, 27, 72], [529, 17, 91], [560, 12, 110], [584, 10, 111],
];
export function tideAt(second) {
  for (let i = tide.length - 1; i >= 0; i--) if (second >= tide[i][0]) return tide[i];
}

export function flightAt(tick) {
  for (const [sec, flights, pairs] of fronts) {
    const elapsed = tick - sec * 60;
    if (elapsed < 0) break;
    if (elapsed < flights * 54 && elapsed % 54 === 0) return pairs;
  }
  return 0;
}

export function shardCost(level, base) {
  // More bodies drop more glass. Preserve quick early picks and space out the final ranks.
  return Math.round(base * (1 + Math.min(1.4, Math.max(0, level - 6) * .135)));
}
