import { nextWord, seedWord } from './random.ts';

export const FIELD_WIDTH = 160;
export const FIELD_HEIGHT = 128;
export const ORCHARD_SEED = 'orchard-practice';
export type ChainFamily =
  | 'orchard'
  | 'mill-pond'
  | 'granite-bend'
  | 'lantern-pines'
  | 'water-tower'
  | 'switchback'
  | 'old-quarry'
  | 'keepers-green';
export type ChainSurface = 'grass' | 'rough' | 'hard' | 'water';
export interface ChainPoint {
  x: number;
  y: number;
}
export interface ChainObstacle extends ChainPoint {
  kind: 'apple' | 'pine' | 'tower' | 'boulder';
  radius: number;
  height: number;
}
export interface ChainPatch {
  surface: ChainSurface;
  points: ChainPoint[];
}
export interface ChainHole {
  /** Omitted by the published arcade course, which uses the original 160 × 128 field. */
  width?: number;
  height?: number;
  flightModel?: 'park-v2';
  index: number;
  family: ChainFamily;
  name: string;
  variant: 0 | 1;
  tee: ChainPoint;
  basket: ChainPoint;
  wind: ChainPoint;
  obstacles: ChainObstacle[];
  patches: ChainPatch[];
}
type Layout = Pick<ChainHole, 'tee' | 'basket' | 'obstacles' | 'patches'>;
type Pair = [number, number];
const point = (x: number, y: number): ChainPoint => ({ x, y });
function patch(surface: ChainSurface, ...vertices: Pair[]): ChainPatch {
  return { surface, points: vertices.map(([x, y]) => point(x, y)) };
}
function obstacle(
  kind: ChainObstacle['kind'],
  x: number,
  y: number,
  radius: number,
  height: number,
): ChainObstacle {
  return { kind, x, y, radius, height };
}
const apple = (x: number, y: number) => obstacle('apple', x, y, 3.4, 22);
const pine = (x: number, y: number) => obstacle('pine', x, y, 3.5, 29);
const tower = (x: number, y: number) => obstacle('tower', x, y, 7.5, 36);
const rock = (x: number, y: number) => obstacle('boulder', x, y, 4.3, 5.5);

function layout(
  tee: Pair,
  basket: Pair,
  obstacles: ChainObstacle[],
  patches: ChainPatch[],
): Layout {
  return { tee: point(...tee), basket: point(...basket), obstacles, patches };
}
interface FamilyDesign {
  name: string;
  layouts: [Layout, Layout];
  winds: Pair[];
}
const designs: Record<ChainFamily, FamilyDesign> = {
  orchard: {
    name: 'The Orchard',
    winds: [
      [0, 0],
      [0.07, 0],
      [-0.05, 0.03],
    ],
    layouts: [
      layout(
        [22, 103],
        [121, 34],
        [apple(71, 59), apple(80, 73)],
        [
          patch('rough', [3, 3], [46, 3], [39, 15], [19, 24], [3, 27]),
          patch('rough', [110, 126], [157, 79], [157, 126]),
        ],
      ),
      layout(
        [21, 93],
        [125, 49],
        [apple(55, 69), apple(60, 84)],
        [
          patch('rough', [3, 3], [114, 3], [84, 24], [38, 37], [3, 56]),
          patch('rough', [91, 126], [146, 82], [157, 85], [157, 126]),
        ],
      ),
    ],
  },
  'mill-pond': {
    name: 'Mill Pond',
    winds: [
      [0.08, -0.03],
      [-0.11, 0.05],
      [0, 0.08],
    ],
    layouts: [
      layout(
        [23, 98],
        [124, 39],
        [pine(128, 93)],
        [
          patch('water', [47, 57], [66, 37], [96, 32], [105, 48], [94, 72], [68, 84], [47, 78]),
          patch('rough', [4, 4], [56, 4], [50, 28], [11, 45]),
        ],
      ),
      layout(
        [30, 110],
        [124, 38],
        [apple(32, 48)],
        [
          patch(
            'water',
            [53, 109],
            [62, 77],
            [67, 55],
            [88, 42],
            [106, 48],
            [109, 62],
            [84, 86],
            [80, 110],
          ),
          patch('hard', [111, 74], [123, 64], [139, 67], [135, 78], [115, 86]),
        ],
      ),
    ],
  },
  'granite-bend': {
    name: 'Granite Bend',
    winds: [
      [0, 0.05],
      [0.06, 0.03],
      [-0.08, 0],
    ],
    layouts: [
      layout(
        [20, 104],
        [130, 32],
        [rock(100, 70), pine(53, 82)],
        [
          patch('hard', [52, 53], [91, 40], [114, 49], [106, 66], [73, 73], [50, 67]),
          patch('rough', [74, 109], [104, 79], [134, 75], [156, 86], [153, 115]),
        ],
      ),
      layout(
        [25, 81],
        [132, 49],
        [rock(96, 40), rock(86, 83)],
        [
          patch('hard', [48, 73], [73, 60], [93, 65], [103, 74], [82, 86], [52, 88]),
          patch('rough', [86, 13], [156, 7], [156, 29], [111, 38]),
        ],
      ),
    ],
  },
  'lantern-pines': {
    name: 'Lantern Pines',
    winds: [
      [0, 0],
      [-0.05, 0.08],
      [0.08, -0.04],
    ],
    layouts: [
      layout(
        [22, 103],
        [114, 35],
        [pine(57, 68), pine(71, 81), pine(87, 54), pine(95, 67)],
        [
          patch('rough', [49, 56], [63, 48], [73, 67], [64, 83], [48, 75]),
          patch('rough', [80, 46], [94, 42], [105, 61], [96, 75], [81, 65]),
        ],
      ),
      layout(
        [26, 105],
        [133, 49],
        [pine(61, 94), pine(64, 76), pine(92, 59), pine(104, 74)],
        [
          patch('rough', [46, 80], [61, 66], [79, 78], [76, 97], [55, 105]),
          patch('rough', [82, 54], [99, 46], [116, 68], [105, 83], [89, 75]),
        ],
      ),
    ],
  },
  'water-tower': {
    name: 'Water Tower',
    winds: [
      [0.21, 0.03],
      [-0.23, 0.06],
      [0.08, -0.24],
    ],
    layouts: [
      layout(
        [20, 106],
        [128, 37],
        [tower(77, 66), pine(121, 88)],
        [
          patch('hard', [63, 57], [84, 49], [94, 71], [71, 81]),
          patch('rough', [5, 13], [41, 7], [64, 28], [24, 47]),
        ],
      ),
      layout(
        [21, 83],
        [133, 44],
        [tower(97, 61), rock(67, 93)],
        [
          patch('hard', [81, 52], [102, 44], [112, 68], [88, 78]),
          patch('rough', [14, 112], [66, 96], [92, 103], [81, 122], [19, 125]),
        ],
      ),
    ],
  },
  switchback: {
    name: 'The Switchback',
    winds: [
      [0, -0.08],
      [-0.1, 0],
      [0.1, 0.07],
    ],
    layouts: [
      layout(
        [24, 106],
        [130, 39],
        [pine(55, 78), pine(66, 68), pine(77, 58), pine(88, 63)],
        [
          patch('rough', [42, 75], [79, 37], [95, 44], [68, 83], [51, 90]),
          patch('rough', [106, 110], [127, 85], [156, 79], [156, 118]),
        ],
      ),
      layout(
        [28, 83],
        [127, 32],
        [pine(59, 64), pine(69, 70), pine(80, 75), pine(90, 80), rock(72, 59)],
        [
          patch('rough', [47, 61], [64, 54], [103, 73], [94, 89], [64, 78]),
          patch('rough', [7, 11], [67, 9], [52, 34], [14, 46]),
        ],
      ),
    ],
  },
  'old-quarry': {
    name: 'Old Quarry',
    winds: [
      [0, 0.1],
      [-0.07, 0.06],
      [0.11, -0.03],
    ],
    layouts: [
      layout(
        [20, 91],
        [129, 39],
        [rock(86, 58), rock(95, 68)],
        [
          patch('rough', [24, 67], [67, 45], [80, 48], [64, 73], [36, 85]),
          patch('water', [68, 64], [79, 53], [98, 48], [101, 55], [82, 78], [68, 83]),
          patch('hard', [88, 32], [126, 20], [148, 33], [138, 51], [112, 63], [96, 58]),
        ],
      ),
      layout(
        [26, 103],
        [134, 48],
        [rock(83, 77), rock(94, 79)],
        [
          patch('rough', [33, 65], [62, 48], [83, 55], [67, 70], [40, 85]),
          patch('water', [65, 89], [73, 70], [97, 56], [106, 61], [99, 79], [82, 93]),
          patch('hard', [98, 33], [130, 23], [148, 36], [142, 61], [121, 70], [103, 59]),
        ],
      ),
    ],
  },
  'keepers-green': {
    name: 'Keeper’s Green',
    winds: [
      [0.08, -0.03],
      [-0.08, 0.09],
      [0.06, 0.1],
    ],
    layouts: [
      layout(
        [21, 103],
        [125, 40],
        [pine(51, 60)],
        [
          patch('water', [64, 8], [156, 8], [156, 100], [97, 90], [84, 74], [62, 70], [54, 46]),
          patch('grass', [108, 25], [134, 20], [146, 38], [137, 55], [114, 59], [103, 45]),
          patch(
            'grass',
            [61, 76],
            [74, 71],
            [88, 58],
            [111, 47],
            [115, 53],
            [90, 68],
            [80, 81],
            [65, 87],
          ),
        ],
      ),
      layout(
        [27, 90],
        [120, 47],
        [apple(58, 41)],
        [
          patch('water', [62, 9], [156, 3], [156, 112], [97, 100], [77, 78], [69, 62], [61, 45]),
          patch('grass', [104, 35], [128, 27], [144, 46], [130, 64], [108, 66], [99, 50]),
          patch('grass', [73, 88], [99, 85], [123, 61], [129, 62], [104, 94], [72, 96]),
        ],
      ),
    ],
  },
};
export const CHAIN_FAMILIES = Object.keys(designs) as ChainFamily[];

/** A validated course always starts with an ace gap, a curve, then a skip. Each half-deck
 * draws without replacement. Even across a reshuffle, a repeated family is five holes apart. */
const firstGroup: ChainFamily[] = ['orchard', 'lantern-pines', 'granite-bend', 'mill-pond'];
const secondGroup: ChainFamily[] = ['water-tower', 'switchback', 'old-quarry', 'keepers-green'];
function shuffled(families: ChainFamily[], initialWord: number) {
  const order = [...families];
  let word = initialWord;
  for (let n = order.length - 1; n > 0; n--) {
    word = nextWord(word);
    const pick = word % (n + 1);
    [order[n], order[pick]] = [order[pick], order[n]];
  }
  return order;
}

export function authoredChainHole(
  family: ChainFamily,
  variant: 0 | 1,
  windIndex: number,
  index = 0,
): ChainHole {
  const design = designs[family];
  const wind = design.winds[windIndex];
  if (!wind || !design.layouts[variant]) throw new Error('Unknown course layout');
  return {
    ...design.layouts[variant],
    index,
    family,
    name: design.name,
    variant,
    wind: point(...wind),
  };
}
// Each stamp covers both geometry and all three winds, in the published ruleset.
// The authoring test must actually clear all three before a variant is admitted.
const approvedStamps: Record<ChainFamily, [number, number]> = {
  orchard: [1349423593, 2287925476],
  'mill-pond': [2513868011, 2413256427],
  'granite-bend': [2964976645, 339622525],
  'lantern-pines': [2686613726, 4241522371],
  'water-tower': [410061137, 3563731024],
  switchback: [105226989, 424357622],
  'old-quarry': [3127318641, 653268539],
  'keepers-green': [4187116127, 3999325238],
};
const publication = new Map<string, boolean>();
export function isChainLayoutPublished(family: ChainFamily, variant: 0 | 1) {
  const key = family + variant;
  if (!publication.has(key)) {
    const variations = [0, 1, 2].map((wind) => authoredChainHole(family, variant, wind));
    publication.set(key, seedWord(JSON.stringify(variations)) === approvedStamps[family][variant]);
  }
  return publication.get(key) === true;
}
export function getChainHole(seed: string, index: number): ChainHole {
  if (!Number.isSafeInteger(index) || index < 0) throw new Error('Invalid hole index');
  if (seed === ORCHARD_SEED && index === 0) return authoredChainHole('orchard', 0, 0);
  const deck = Math.floor(index / 8);
  const slot = index % 8;
  const family =
    slot < 4
      ? (deck === 0 ? firstGroup : shuffled(firstGroup, seedWord(seed + ':front:' + deck)))[slot]
      : shuffled(secondGroup, seedWord(seed + ':back:' + deck))[slot - 4];
  const roll = seedWord(seed + ':layout:' + index);
  // Novice openings get lighter winds. Every eighth-hole group includes a gentler orchard.
  const variant = (roll % 2) as 0 | 1;
  if (!isChainLayoutPublished(family, variant)) return authoredChainHole('orchard', 0, 0, index);
  return authoredChainHole(family, variant, nextWord(roll) % (index < 3 ? 2 : 3), index);
}

export function surfaceAt(hole: ChainHole, position: ChainPoint): ChainSurface | 'bounds' {
  const { x, y } = position;
  if (x < 2 || y < 2 || x > (hole.width ?? FIELD_WIDTH) - 2 || y > (hole.height ?? FIELD_HEIGHT) - 2) return 'bounds';
  for (let k = hole.patches.length - 1; k >= 0; k--) {
    const { points, surface } = hole.patches[k];
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i],
        b = points[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x)
        inside = !inside;
    }
    if (inside) return surface;
  }
  return 'grass';
}
