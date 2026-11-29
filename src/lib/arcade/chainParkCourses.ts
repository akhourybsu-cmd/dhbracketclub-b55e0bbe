// Park rounds have their own versioned authoring space. All coordinates are
// world units shared by the renderer, lie placement and park flight simulation.
import type {
  ChainFamily, ChainHole, ChainObstacle, ChainPatch, ChainPoint, ChainSurface,
} from '../../../supabase/functions/_shared/arcade/chainCourse';

export const PARK_METERS_PER_UNIT = 0.6;
export type ChainCourseId = 'park-nine' | 'ridge-eighteen';
export type ChainParkHole = ChainHole & {
  width: number;
  height: number;
  par: number;
  flightModel: 'park-v2';
  fieldNote: string;
};
export interface ChainParkCourse {
  id: ChainCourseId;
  version: number;
  name: string;
  holes: readonly ChainParkHole[];
}

type XY = readonly [number, number];
type FairwayStation = readonly [x: number, y: number, halfWidth: number];
type Trace = readonly [FairwayStation, FairwayStation, ...FairwayStation[]];
type HoleCard = Omit<ChainParkHole, 'index'>;

const point = ([x, y]: XY): ChainPoint => ({ x, y });
function ground(surface: ChainSurface, ...vertices: XY[]): ChainPatch {
  return { surface, points: vertices.map(point) };
}

/** Connect the two edges of a hand-cut lane. Width is authored separately at
 * each landing zone, so elbows open up while crossings can narrow to a bridge. */
function lane(surface: ChainSurface, ...stations: Trace): ChainPatch {
  const left: XY[] = [];
  const right: XY[] = [];
  stations.forEach(([x, y, radius], index) => {
    const before = stations[Math.max(0, index - 1)];
    const after = stations[Math.min(stations.length - 1, index + 1)];
    const dx = after[0] - before[0], dy = after[1] - before[1];
    const distance = Math.hypot(dx, dy);
    const nx = Math.round((-dy / distance) * radius), ny = Math.round((dx / distance) * radius);
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
  });
  return ground(surface, ...left, ...right.reverse());
}

// Hand-seeded outlines keep individual coves, shelves and greens legible at phone scale.
function oval(surface: ChainSurface, x: number, y: number, rx: number, ry: number): ChainPatch {
  const rim = [[-1, 0], [-.78, -.68], [-.24, -.96], [.39, -1], [.88, -.56],
    [1, .12], [.68, .79], [.12, 1], [-.61, .83], [-.95, .4]];
  return ground(surface, ...rim.map(([dx, dy]): XY => [x + Math.round(dx * rx), y + Math.round(dy * ry)]));
}
function stand(kind: ChainObstacle['kind'], coordinates: XY[]): ChainObstacle[] {
  const size = { apple: [4, 23], pine: [4.5, 31], boulder: [5.5, 6], tower: [9, 39] }[kind];
  return coordinates.map((xy) => ({ ...point(xy), kind, radius: size[0], height: size[1] }));
}
function hole(
  name: string, family: ChainFamily, size: XY, par: 3 | 4 | 5, wind: XY,
  fairway: Trace, patches: ChainPatch[], obstacles: ChainObstacle[], fieldNote: string,
): HoleCard {
  const [width, height] = size;
  const [tx, ty] = fairway[0];
  const [bx, by] = fairway[fairway.length - 1];
  return {
    name, family, variant: 0, flightModel: 'park-v2', width, height, par, fieldNote,
    tee: { x: tx, y: ty }, basket: { x: bx, y: by }, wind: point(wind), obstacles,
    patches: [
      ground('rough', [0, 0], [width, 0], [width, height], [0, height]),
      lane('grass', ...fairway), ...patches,
      oval('grass', tx, ty, 11, 10), oval('grass', bx, by, 12, 11),
    ],
  };
}

const parkNine: readonly HoleCard[] = [
  hole('Mailbox Meadow', 'orchard', [260, 176], 3, [0, 0],
    [[24, 131, 19], [83, 117, 31], [141, 85, 34], [185, 65, 28], [230, 58, 21]],
    [oval('rough', 113, 65, 27, 14)],
    stand('apple', [[80, 69], [103, 72], [163, 119], [198, 117]]),
    'Aim for the wide strip of cut grass. The last apple tree stands well short of the basket.'),
  hole('Millrace Footbridge', 'mill-pond', [312, 195], 3, [.04, -.04],
    [[25, 147, 17], [89, 125, 25], [141, 84, 20], [198, 61, 20], [274, 52, 23]],
    [ground('water', [103, 1], [126, 1], [154, 59], [170, 79], [181, 123], [213, 194], [183, 194], [153, 132], [141, 91], [121, 65]),
      lane('hard', [119, 74, 7], [172, 57, 7])],
    [...stand('apple', [[116, 114], [195, 118]]), ...stand('boulder', [[170, 138], [174, 153]])],
    'Cross at the stone footbridge for solid footing. Carry the wider bend to shorten the approach.'),
  hole('Dry Stone Wall', 'granite-bend', [210, 355], 4, [-.06, .04],
    [[44, 323, 19], [66, 249, 24], [131, 193, 27], [155, 112, 22], [120, 34, 19]],
    [lane('hard', [46, 206, 8], [91, 198, 7], [117, 189, 8]),
      oval('rough', 94, 152, 21, 39)],
    [...stand('boulder', [[45, 207], [60, 204], [77, 201], [95, 198], [164, 174], [174, 164]]),
      ...stand('pine', [[106, 118], [130, 93], [173, 122]])],
    'The break in the wall is to the right. The bare stone before it can send a low drive skipping.'),
  hole('Picnic Loop', 'switchback', [350, 219], 4, [.04, .06],
    [[319, 167, 21], [247, 162, 28], [174, 104, 24], [104, 63, 27], [37, 49, 17]],
    [oval('water', 179, 167, 42, 23), lane('grass', [235, 126, 15], [169, 63, 16], [99, 65, 18])],
    [...stand('apple', [[206, 115], [189, 103], [166, 91], [160, 61], [107, 97]]),
      ...stand('boulder', [[122, 165], [151, 172]])],
    'The picnic grove splits the fairway. The upper lane sets up a straight look at the basket.'),
  hole('Spillway Steps', 'mill-pond', [208, 297], 3, [.03, .02],
    [[45, 29, 18], [69, 83, 23], [108, 146, 20], [143, 198, 24], [162, 255, 16]],
    [ground('water', [2, 100], [52, 129], [88, 189], [95, 253], [2, 281]),
      lane('hard', [111, 157, 9], [141, 181, 12], [165, 210, 9])],
    [...stand('boulder', [[76, 136], [87, 158], [102, 181], [154, 219]]), ...stand('pine', [[141, 124], [160, 139]])],
    'A low approach skips off the spillway. The grass above the steps holds a gentler second shot.'),
  hole('Cider Row', 'orchard', [399, 186], 4, [-.1, -.03],
    [[29, 110, 19], [115, 107, 26], [202, 77, 22], [284, 74, 24], [365, 99, 19]],
    [lane('grass', [88, 127, 15], [169, 150, 18], [261, 133, 20], [333, 109, 13]),
      oval('hard', 294, 64, 27, 13)],
    stand('apple', [[131, 74], [149, 96], [167, 119], [195, 61], [209, 86], [224, 108], [261, 90], [276, 111]]),
    'Two rows of old apple trees angle across the fairway. The long way around runs below both rows.'),
  hole('Goose Landing', 'keepers-green', [289, 241], 3, [-.04, .08],
    [[45, 48, 17], [100, 87, 22], [84, 150, 25], [158, 178, 24], [249, 197, 16]],
    [ground('water', [126, 15], [204, 34], [267, 77], [286, 125], [285, 194], [240, 181], [200, 156], [157, 159], [109, 121], [113, 72]),
      lane('grass', [155, 161, 13], [209, 165, 12], [247, 193, 14])],
    [...stand('pine', [[109, 152], [124, 160], [163, 187]]), ...stand('boulder', [[193, 130], [204, 132]])],
    'The green sits on a spit of land. The inlet is widest on the direct line from the tee.'),
  hole('Old Pump House', 'water-tower', [261, 400], 4, [.14, -.04],
    [[205, 35, 19], [169, 103, 24], [178, 191, 27], [107, 258, 23], [73, 302, 22], [42, 358, 17]],
    [lane('hard', [101, 159, 15], [142, 169, 17], [156, 194, 10]),
      oval('water', 70, 235, 34, 25)],
    [...stand('tower', [[143, 174]]), ...stand('boulder', [[112, 191], [121, 205]]),
      ...stand('pine', [[179, 133], [156, 248], [113, 278], [46, 316]])],
    'Clear the pump house on the open side. A throw that fades toward the pond leaves a harder next lie.'),
  hole('Festival Field', 'switchback', [478, 253], 5, [.07, -.05],
    [[29, 203, 19], [112, 164, 27], [186, 105, 23], [251, 77, 29], [326, 111, 26], [396, 106, 23], [441, 59, 18]],
    [oval('water', 213, 161, 46, 31), lane('hard', [271, 72, 8], [310, 82, 12], [369, 100, 10]),
      lane('grass', [316, 101, 13], [360, 57, 16], [426, 57, 17])],
    [...stand('apple', [[114, 126], [154, 141], [273, 117], [301, 130], [394, 89]]),
      ...stand('pine', [[234, 110], [245, 124], [342, 81]]), ...stand('boulder', [[331, 123], [346, 130]])],
    'Get past the pond first. The gravel path feeds the final approach, but the grass to its left gives a softer landing.'),
];

const ridgeEighteen: readonly HoleCard[] = [
  hole('Lookout Gate', 'lantern-pines', [285, 185], 3, [-.03, 0],
    [[246, 134, 19], [190, 115, 28], [131, 104, 31], [82, 73, 26], [37, 43, 20]],
    [oval('hard', 146, 148, 30, 11)],
    [...stand('pine', [[188, 82], [168, 70], [161, 137], [59, 94]]), ...stand('boulder', [[86, 46]])],
    'The gate opens into a wide meadow. Land in the middle and the lone boulder stays out of your approach.'),
  hole('Fern Gully', 'mill-pond', [245, 358], 4, [.03, .07],
    [[57, 323, 19], [53, 259, 23], [106, 224, 27], [153, 167, 22], [157, 88, 24], [199, 38, 16]],
    [lane('water', [6, 142, 7], [67, 168, 12], [123, 169, 13], [184, 206, 11], [235, 194, 9]),
      oval('rough', 168, 113, 16, 20)],
    [...stand('pine', [[72, 196], [87, 184], [103, 178], [173, 92], [197, 87]]),
      ...stand('boulder', [[149, 187], [176, 201]])],
    'Set up below the gully for a square crossing. The stream swings across the shortcut.'),
  hole('Bell Rock', 'granite-bend', [337, 217], 3, [-.08, .05],
    [[33, 66, 16], [112, 87, 26], [184, 100, 29], [235, 147, 28], [296, 171, 16]],
    [oval('hard', 200, 137, 50, 25),
      lane('grass', [159, 82, 13], [207, 69, 18], [258, 116, 16], [284, 158, 13])],
    [...stand('boulder', [[169, 112], [182, 123], [201, 119], [209, 137], [236, 114]]),
      ...stand('pine', [[145, 74], [244, 176]])],
    'The rock shelf can add distance. The grass lane above Bell Rock stays clear of the boulders.'),
  hole('Telegraph Cut', 'water-tower', [216, 409], 4, [.13, -.08],
    [[158, 372, 19], [145, 289, 22], [93, 245, 23], [73, 159, 21], [102, 99, 22], [102, 36, 18]],
    [lane('hard', [146, 312, 9], [108, 218, 10], [94, 131, 8], [128, 60, 8])],
    [...stand('tower', [[115, 232], [99, 143]]), ...stand('pine', [[68, 231], [62, 198], [116, 104], [129, 88]])],
    'Two tower footings guard the service road. Cross from its right side to the open left shoulder.'),
  hole('Crow’s Nest', 'switchback', [401, 245], 4, [.1, .05],
    [[34, 187, 18], [124, 198, 23], [183, 149, 28], [227, 82, 24], [306, 68, 24], [364, 43, 16]],
    [ground('rough', [104, 54], [193, 38], [228, 63], [211, 125], [169, 139], [129, 118]),
      oval('hard', 275, 89, 29, 11)],
    [...stand('pine', [[157, 120], [171, 111], [186, 102], [195, 86], [209, 77], [278, 47], [287, 55]]),
      ...stand('boulder', [[219, 125], [232, 114]])],
    'The nest sits behind a wooded shoulder. Drive to the broad elbow before turning up the ridge.'),
  hole('Sawtooth', 'old-quarry', [501, 207], 5, [-.09, -.06],
    [[36, 159, 17], [99, 128, 28], [154, 83, 24], [237, 82, 28], [305, 123, 25], [377, 121, 25], [459, 51, 18]],
    [lane('hard', [105, 146, 13], [171, 123, 15], [219, 124, 9]),
      lane('hard', [284, 86, 8], [332, 97, 14], [369, 84, 12]), oval('rough', 245, 139, 32, 20)],
    [...stand('boulder', [[127, 134], [146, 127], [165, 120], [184, 113], [289, 80], [306, 85], [324, 92], [342, 96]]),
      ...stand('pine', [[236, 57], [377, 100], [400, 83]])],
    'Go high around the first rock rib, then low around the second. The ground between them makes a good staging area.'),
  hole('Blackwater Cut', 'mill-pond', [323, 252], 3, [-.06, .11],
    [[287, 51, 17], [238, 81, 22], [223, 147, 23], [154, 181, 22], [71, 192, 17]],
    [ground('water', [1, 60], [88, 67], [148, 84], [205, 80], [221, 107], [194, 144], [180, 175], [112, 156], [62, 116], [1, 119]),
      oval('hard', 224, 172, 20, 9)],
    [...stand('boulder', [[181, 163], [196, 142]]), ...stand('pine', [[101, 212], [119, 208], [211, 91]])],
    'The dark-water corner cuts off the direct route. Work down the east bank for an open approach.'),
  hole('Firebreak', 'lantern-pines', [395, 253], 4, [.08, -.09],
    [[32, 49, 17], [104, 68, 24], [171, 127, 24], [250, 157, 28], [299, 185, 24], [352, 214, 18]],
    [lane('hard', [96, 185, 8], [157, 144, 9], [206, 108, 9], [267, 63, 7]),
      oval('rough', 252, 177, 27, 13)],
    stand('pine', [[136, 121], [154, 106], [171, 94], [190, 80], [207, 65], [139, 167],
      [157, 154], [208, 124], [228, 109], [246, 97], [264, 84], [324, 177]]),
    'A gravel firebreak splits the pines. Use the opening between the rows before shaping a throw toward the far corner.'),
  hole('Reservoir Run', 'keepers-green', [484, 319], 5, [-.14, .03],
    [[438, 48, 19], [367, 75, 24], [306, 122, 22], [269, 195, 27], [192, 225, 26], [113, 229, 24], [46, 269, 18]],
    [ground('water', [187, 2], [351, 1], [368, 45], [315, 69], [298, 107], [268, 131], [246, 186], [210, 211], [169, 196], [181, 163], [218, 109]),
      ground('water', [39, 195], [87, 169], [139, 171], [162, 203], [143, 217], [94, 218], [57, 238])],
    [...stand('pine', [[333, 127], [319, 149], [204, 251], [183, 258], [136, 236]]),
      ...stand('boulder', [[278, 164], [264, 178], [75, 225]])],
    'Two coves point into the fairway. Clearing the first gives you room to choose which side of the second to attack.'),
  hole('Headworks', 'water-tower', [270, 345], 4, [.12, .06],
    [[39, 39, 18], [99, 100, 25], [114, 166, 23], [161, 212, 25], [198, 254, 23], [226, 308, 17]],
    [oval('water', 164, 155, 38, 40), oval('hard', 104, 146, 28, 20),
      lane('grass', [165, 203, 14], [201, 183, 17], [233, 219, 15], [219, 279, 13])],
    [...stand('tower', [[103, 147]]), ...stand('boulder', [[141, 189], [160, 198]]),
      ...stand('apple', [[76, 153], [83, 169], [204, 229]])],
    'Leave the pump tower on your right or take the short carry over its intake pool.'),
  hole('Old Haul Road', 'granite-bend', [507, 222], 5, [.13, -.03],
    [[35, 68, 17], [103, 84, 23], [180, 125, 25], [261, 156, 25], [349, 130, 27], [416, 132, 24], [473, 171, 17]],
    [lane('hard', [75, 106, 11], [158, 120, 13], [238, 134, 13], [324, 117, 13], [415, 93, 9]),
      oval('water', 252, 83, 36, 26), oval('rough', 384, 155, 38, 15)],
    [...stand('boulder', [[168, 111], [184, 114], [321, 102], [342, 102], [434, 140]]),
      ...stand('pine', [[147, 153], [241, 164], [394, 113], [411, 109]])],
    'The old haul road skips fast toward the reservoir. Use its lower shoulder if you want the disc to stop.'),
  hole('Split Alder', 'orchard', [288, 235], 3, [.02, -.05],
    [[45, 192, 18], [83, 137, 24], [123, 86, 22], [177, 62, 24], [247, 54, 17]],
    [lane('grass', [86, 147, 14], [147, 133, 16], [204, 99, 19], [238, 61, 12]),
      oval('rough', 152, 102, 28, 16)],
    stand('apple', [[124, 105], [139, 92], [149, 98], [168, 97], [184, 82], [204, 133]]),
    'The split tree divides two mown lanes. Go above the grove for a level landing or below for a shorter second shot.'),
  hole('North Fan', 'water-tower', [221, 403], 4, [-.16, .02],
    [[168, 365, 17], [131, 290, 26], [128, 215, 36], [114, 144, 32], [89, 82, 20], [54, 34, 16]],
    [oval('hard', 142, 207, 38, 19), oval('rough', 73, 177, 31, 25)],
    [...stand('tower', [[173, 188]]), ...stand('pine', [[56, 104], [68, 87], [106, 67], [111, 54]])],
    'The fairway fans out under the tower. Use the extra room to line up between the pines at the green.'),
  hole('Scree Chute', 'old-quarry', [328, 245], 3, [.06, .09],
    [[281, 201, 16], [224, 155, 22], [168, 136, 20], [129, 88, 23], [63, 45, 16]],
    [lane('hard', [235, 178, 9], [200, 138, 13], [158, 113, 17], [123, 91, 11]),
      oval('rough', 124, 119, 18, 14)],
    [...stand('boulder', [[209, 164], [190, 152], [174, 143], [168, 92], [152, 82], [138, 72]]),
      ...stand('pine', [[82, 97], [97, 107]])],
    'The two lips of rock funnel a drive down the chute. Catch the rough on the left if you need a softer finish.'),
  hole('Smuggler’s Notch', 'switchback', [344, 491], 5, [-.09, -.1],
    [[45, 454, 17], [85, 388, 22], [144, 332, 27], [225, 313, 24], [261, 248, 23], [240, 177, 24], [236, 99, 28], [290, 39, 17]],
    [ground('water', [61, 252], [115, 197], [180, 196], [214, 219], [215, 277], [190, 300], [128, 283]),
      lane('hard', [222, 297, 8], [244, 244, 11], [226, 179, 8])],
    [...stand('pine', [[161, 315], [182, 307], [205, 298], [270, 216], [286, 203], [234, 128], [218, 112]]),
      ...stand('boulder', [[228, 266], [233, 248], [226, 221], [249, 163]])],
    'The notch is right of the mountain pool. Place the first drive near the corner to open the narrow second leg.'),
  hole('Boulder Ferry', 'keepers-green', [322, 247], 3, [-.06, -.07],
    [[37, 63, 17], [94, 78, 26], [151, 112, 23], [213, 155, 21], [279, 183, 16]],
    [ground('water', [133, 82], [213, 63], [296, 90], [318, 140], [317, 233], [241, 239], [190, 189], [128, 156]),
      oval('grass', 275, 181, 32, 26), oval('hard', 205, 147, 19, 14),
      lane('grass', [143, 161, 10], [184, 191, 12], [228, 207, 12], [258, 196, 11])],
    [...stand('boulder', [[200, 151], [214, 143], [240, 181]]), ...stand('pine', [[113, 117], [132, 129]])],
    'The stone ferry sits between shore and green. The grassy causeway curves below it and leaves a short pitch.'),
  hole('Needle Eye', 'lantern-pines', [410, 251], 4, [.07, .09],
    [[366, 196, 18], [294, 164, 28], [227, 125, 22], [163, 129, 23], [105, 86, 22], [44, 48, 17]],
    [lane('grass', [258, 153, 14], [216, 170, 18], [156, 160, 15], [112, 109, 13]),
      oval('rough', 192, 112, 28, 22)],
    stand('pine', [[253, 96], [232, 101], [205, 105], [186, 110], [173, 112], [237, 141],
      [211, 143], [190, 142], [152, 135], [146, 119], [112, 74], [84, 67]]),
    'Two rows of pines narrow to a single gap. The outer cut keeps the first drive safe but asks for a longer return.'),
  hole('Last Light', 'keepers-green', [532, 296], 5, [-.12, .07],
    [[31, 246, 18], [115, 214, 26], [181, 162, 24], [257, 112, 27], [342, 102, 26], [409, 128, 23], [478, 90, 18]],
    [ground('water', [151, 55], [196, 47], [238, 63], [255, 94], [207, 120], [174, 151], [141, 133]),
      ground('water', [366, 34], [459, 36], [529, 46], [530, 139], [454, 163], [409, 131], [375, 106]),
      lane('hard', [273, 115, 9], [321, 108, 13], [361, 120, 9]),
      lane('grass', [402, 141, 12], [441, 131, 13], [459, 110, 13], [476, 93, 14]),
      oval('grass', 476, 90, 26, 22)],
    [...stand('pine', [[129, 169], [150, 163], [253, 126], [276, 148], [351, 89], [367, 91]]),
      ...stand('boulder', [[306, 117], [325, 121], [428, 139]])],
    'Keep the first lake to your left. From the granite ridge you can carry to the island green or follow its narrow spit.'),
];

function course(id: ChainCourseId, name: string, cards: readonly HoleCard[]): ChainParkCourse {
  return { id, version: 1, name, holes: cards.map((card, index) => ({ ...card, index })) };
}

const alderbrook = course('park-nine', 'Alderbrook Park', parkNine);
const kestrel = course('ridge-eighteen', 'Kestrel Ridge', ridgeEighteen);
export const CHAIN_PARK_COURSES: readonly ChainParkCourse[] = [alderbrook, kestrel];

export function getChainParkCourse(id: ChainCourseId): ChainParkCourse {
  if (id === 'park-nine') return alderbrook;
  if (id === 'ridge-eighteen') return kestrel;
  throw new Error('Unknown Chain Rattle course.');
}
