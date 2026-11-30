// Round numbers match the persisted bracket. A three-player field uses semifinal 2.
export function getPlayoffField(
  standings: { playoff_seed: number | null }[],
  matches: { seed_a: number; seed_b: number }[],
) {
  const highestSeed = Math.max(0, ...standings.map(s => s.playoff_seed ?? 0), ...matches.flatMap(m => [m.seed_a, m.seed_b]));
  const size = Math.min(5, highestSeed || standings.length);
  return {
    size,
    playIn: size === 5,
    semifinals: size >= 4 ? [1, 2] : size === 3 ? [2] : [],
    bronzeMatch: size >= 4,
  };
}

export function playoffFormat(size: number) {
  switch (size) {
    case 2: return 'The two qualifiers go straight to the final.';
    case 3: return '#1 goes straight to the final. #2 plays #3 for the other spot. The semifinal loser takes bronze.';
    case 4: return 'The semifinals are #1 against #4 and #2 against #3. The losers play for bronze.';
    case 5: return '#4 plays #5 for a semifinal against #1. #2 plays #3 in the other semifinal. The semifinal losers play for bronze.';
    default: return 'Two qualifiers go straight to the final. Three or more play semifinals. A five-player field opens with a play-in.';
  }
}
