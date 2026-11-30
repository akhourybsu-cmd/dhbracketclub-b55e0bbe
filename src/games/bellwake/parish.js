import { paintParishBuildings } from './parishBuildings.js';
import { noise, parishPixels, P } from './parishPixels.js';

// High water came in from the eastern basin, crossed the ferry road and drained through the dye yard.
// Shallow water stays muted and visibly floored. Only the eight masonry foundations obstruct movement.
const inlets = [
  [
    [700, 4], [768, 4], [768, 425], [731, 424], [713, 397], [718, 373], [698, 354], [689, 325], [703, 294],
    [681, 272], [650, 266], [632, 250], [604, 256], [582, 248], [549, 255], [525, 246], [484, 260],
    [459, 254], [477, 244], [511, 234], [537, 234], [566, 223], [595, 229], [626, 216], [639, 190],
    [653, 182], [673, 187], [696, 174], [697, 150], [721, 125], [715, 103], [691, 92], [675, 73], [686, 54],
    [713, 43], [718, 26],
  ],
  [
    [8, 33], [37, 33], [56, 49], [91, 52], [104, 64], [151, 61], [185, 72], [213, 67], [239, 72], [255, 62],
    [282, 59], [308, 65], [325, 62], [315, 72], [286, 76], [265, 71], [247, 82], [214, 80], [194, 90],
    [159, 83], [141, 95], [115, 94], [95, 77], [64, 81], [47, 70], [23, 78], [8, 71],
  ],
  [
    [77, 439], [78, 409], [60, 391], [62, 365], [73, 357], [65, 338], [40, 328], [48, 311], [81, 316],
    [102, 307], [124, 315], [148, 303], [171, 309], [188, 292], [217, 283], [241, 288], [267, 274],
    [279, 278], [255, 292], [218, 296], [202, 307], [177, 315], [161, 326], [135, 323], [115, 340],
    [97, 343], [107, 361], [101, 385], [120, 401], [144, 407], [150, 439],
  ],
  [
    [414, 0], [452, 0], [463, 19], [451, 37], [463, 68], [443, 82], [454, 99], [436, 118], [432, 137],
    [411, 144], [395, 158], [372, 161], [352, 173], [320, 172], [310, 181], [280, 179], [310, 164],
    [344, 163], [359, 151], [384, 148], [401, 134], [416, 129], [419, 113], [432, 97], [417, 83], [428, 64],
    [420, 52], [428, 35], [414, 24],
  ],
  [
    [447, 113], [431, 129], [428, 137], [429, 150], [421, 159], [410, 163], [403, 171], [389, 174],
    [382, 183], [362, 187], [354, 201], [338, 207], [323, 202], [330, 194], [339, 193], [348, 181],
    [365, 176], [374, 165], [392, 160], [398, 149], [411, 141], [409, 134], [422, 123],
  ],
  [
    [381, 440], [365, 413], [372, 391], [350, 365], [357, 345], [340, 327], [343, 308], [318, 293],
    [335, 287], [354, 299], [351, 324], [368, 337], [366, 358], [385, 376], [385, 400], [402, 415],
    [415, 440],
  ],
];
const pools = [
  [
    [152, 189], [174, 178], [202, 180], [212, 189], [205, 204], [178, 211], [167, 207], [148, 210],
    [139, 202],
  ],
  [
    [494, 135], [509, 131], [522, 137], [542, 137], [549, 144], [531, 154], [511, 150], [501, 155],
    [484, 149],
  ],
  [
    [565, 293], [576, 287], [598, 288], [618, 280], [632, 285], [625, 300], [601, 302], [591, 309],
    [571, 306],
  ],
  [
    [244, 214], [262, 203], [288, 207], [294, 216], [287, 225], [261, 224], [248, 231], [235, 228],
  ],
];
const roads = [
  {
    points: [
      [16, 279], [69, 276], [150, 279], [201, 238], [246, 215], [303, 177], [352, 158], [384, 142],
      [435, 146], [496, 170], [556, 193], [622, 220], [704, 215], [752, 221],
    ],
    width: 21,
  },
  {
    points: [
      [69, 54], [92, 114], [105, 159], [111, 209], [150, 279], [168, 330], [220, 350], [296, 362],
      [372, 353], [431, 329], [496, 304], [527, 328],
    ],
    width: 12,
  },
  {
    points: [
      [230, 79], [245, 117], [271, 139], [303, 177],
    ],
    width: 13,
  },
  {
    points: [
      [622, 132], [605, 169], [622, 220], [601, 253], [568, 276], [496, 304], [431, 289], [365, 284],
      [302, 288], [242, 276], [204, 280], [150, 279],
    ],
    width: 17,
  },
  {
    points: [
      [299, 362], [298, 306], [302, 288],
    ],
    width: 10,
  },
  {
    points: [
      [551, 170], [546, 120], [535, 90],
    ],
    width: 10,
  },
  {
    points: [
      [650, 328], [636, 299], [601, 253],
    ],
    width: 11,
  },
];
const ripples = [
  [62, 66], [114, 82], [178, 79], [283, 70], [332, 167], [404, 136], [437, 91], [443, 18], [510, 143],
  [163, 200], [193, 191], [257, 215], [276, 213], [86, 327], [93, 377], [114, 419], [221, 291], [348, 315],
  [374, 380], [480, 252], [552, 244], [589, 234], [621, 243], [655, 247], [666, 191], [708, 178], [725, 144],
  [740, 114], [728, 74], [703, 64], [745, 46], [707, 271], [731, 297], [709, 326], [738, 363], [742, 413],
  [579, 296], [607, 293],
];
const mapCache = new WeakMap();

function stroke(r, points, width, color) {
  const radius = width / 2;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      [ex, ey] = points[i];
    const len = Math.hypot(ex - x, ey - y),
      dx = ((ey - y) * radius) / len,
      dy = ((x - ex) * radius) / len;
    r.poly(
      [
        [x + dx, y + dy],
        [ex + dx, ey + dy],
        [ex - dx, ey - dy],
        [x - dx, y - dy],
      ],
      color,
    );
  }
  for (const [x, y] of points) r.oval(x, y, Math.ceil(radius), Math.ceil(radius), color);
}

function marsh(r, w, h) {
  r.box(0, 0, w, h, P.turf);
  // Broad shelves of salt meadow with patches of sedges, rather than a repeated grass tile.
  for (let i = 0; i < 132; i++) {
    const x = noise(i * 11) % w,
      y = noise(i * 11 + 1) % h;
    const a = 9 + (noise(i * 11 + 2) % 35),
      b = 3 + (noise(i * 11 + 3) % 11);
    r.poly(
      [
        [x - a, y],
        [x - a + 5, y - b + 2],
        [x - 4, y - b],
        [x + 5, y - b + 2],
        [x + a - 4, y - b + 1],
        [x + a, y - 2],
        [x + a - 5, y + b - 2],
        [x + 4, y + b],
        [x - 3, y + b - 2],
        [x - a + 7, y + b],
      ],
      i % 3 === 0 ? P.silt : P.moss,
    );
  }
  for (let i = 0; i < 1850; i++) {
    const x = 14 + (noise(i * 5 + 872) % (w - 28)),
      y = 13 + (noise(i * 5 + 873) % (h - 26));
    const tint = i % 4 === 0 ? P.sedge : P.moss;
    r.box(x, y, 2 + (noise(i * 5 + 874) % 4), 1, tint);
    if (i % 6 === 0) {
      r.box(x + 3, y - 1, 2, 1, tint);
      r.dot(x - 1, y + 1, P.silt);
    }
  }
  for (const shape of [...inlets, ...pools]) {
    const loop = [...shape, shape[0]];
    stroke(r, loop, 8, P.silt);
    stroke(r, loop, 3, P.wet);
    r.poly(shape, P.shallows);
  }
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      if (r.at(x, y) !== P.shallows) continue;
      // Select the top bank only for the bank light. Ripples remain horizontal across the map.
      const near = r.at(x, y + 1);
      if (near === P.wet || near === P.silt) r.dot(x, y, P.wash);
      else if (y % 5 === 1 && noise(Math.floor(x / 13) * 153 + y) % 8 === 0) r.dot(x, y, P.wash);
      else if (y % 13 === 7 && noise(Math.floor(x / 6) * 89 + y) % 6 === 0) r.dot(x, y, P.tide);
    }
  for (let i = 0; i < 530; i++) {
    const x = 15 + (noise(i * 9 + 127) % (w - 30)),
      y = 14 + (noise(i * 9 + 128) % (h - 28));
    if (![P.silt, P.wet, P.moss].includes(r.at(x, y))) continue;
    r.box(x - 2, y, 6, 1, P.silt);
    r.line(x, y, x - 2, y - 3, P.reed);
    r.line(x + 1, y, x + 2, y - 4, P.reed);
    r.line(x + 2, y - 1, x + 4, y - 3, P.sedge);
  }
}

// Saltmarsh grasses grow in coherent tussocks. The blade clusters stay lower than a keeper's boots.
function saltMarsh(r, w, h) {
  for (let i = 0; i < 390; i++) {
    const x = 16 + (noise(i * 17 + 997) % (w - 32)),
      y = 16 + (noise(i * 17 + 998) % (h - 32));
    const cover = r.at(x, y);
    if (cover !== P.turf && cover !== P.moss && cover !== P.silt) continue;
    const spread = 4 + (noise(i + 903) % 13),
      density = 3 + (noise(i + 797) % 7);
    for (let j = 0; j < density; j++) {
      const dx = noise(i * 19 + j * 71) % spread,
        dy = noise(i * 23 + j * 41) % 7;
      const gx = x + dx,
        gy = y + dy;
      r.box(gx, gy + 1, 3, 1, P.silt);
      r.dot(gx - 1, gy - 1, P.reed);
      r.box(gx, gy, 2, 1, P.reed);
      r.line(gx + 1, gy, gx + 3, gy - 2, P.sedge);
      if (j === 1 && i % 5 === 0) r.dot(gx + 2, gy - 3, P.grain);
    }
  }
  // Low, splintered timber is partly submerged in banks, never an extra collider.
  for (const [x, y, len] of [
    [427, 121, 11], [351, 191, 8], [499, 152, 9], [81, 327, 9], [666, 272, 12], [94, 86, 6],
  ]) {
    r.line(x, y, x + len, y + 3, P.wet);
    r.line(x + 1, y - 1, x + len, y + 2, P.wood);
    r.line(x + 3, y - 1, x + len - 2, y + 1, P.plank);
    r.line(x + len - 4, y + 1, x + len - 2, y - 2, P.wood);
    r.box(x + len - 2, y + 2, 5, 1, P.wash);
  }
}

function paving(r, E) {
  const paths = [
    ...roads,
    ...E.POSTS.map((post) => ({ points: [post.lane.slice(0, 2), post.lane.slice(2)], width: 16 })),
  ];
  for (const route of paths) stroke(r, route.points, route.width + 3, P.bed);
  for (const route of paths) stroke(r, route.points, route.width, P.stone);
  // Bonded paving stones vary in size and wear. The whole route remains a quiet mid-value.
  for (let y = 0; y < E.H; y += 4) {
    for (let x = y % 8 === 0 ? -3 : 1; x < E.W; x += 8) {
      const n = noise(y * 417 + x),
        w = 5 + (n % 3);
      if (r.at(x + 1, y) !== P.stone || r.at(x + w, y + 2) !== P.stone) continue;
      r.box(x + 1, y, w, 1, n % 4 === 0 ? P.worn : P.grout);
      if (n % 5 < 2) r.dot(x + 1, y + 1, P.grout);
      if (n % 7 === 0) r.box(x + 3, y + 2, 2, 1, P.worn);
      if (n % 11 === 2) {
        r.box(x + 2, y + 1, w - 2, 1, P.worn);
        r.dot(x + w - 1, y + 2, P.grout);
      }
      if (n % 13 === 7) {
        r.dot(x + w - 2, y + 1, P.grout);
        r.dot(x + w - 3, y + 2, P.grout);
      }
    }
  }
  // Where the old courses have settled, broken curb and verge stones give way to sedge.
  // Keep the center of a street clear so the keeper and glass always read against it.
  for (const { points, width } of roads)
    for (let j = 1; j < points.length; j++) {
      const [x, y] = points[j - 1],
        [tx, ty] = points[j];
      const len = Math.hypot(tx - x, ty - y),
        dx = (tx - x) / len,
        dy = (ty - y) / len;
      for (let t = 5; t < len - 3; t += 6) {
        const n = noise(t + j * 37 + y),
          sign = (n & 1) === 0 ? 1 : -1;
        const off = (width / 2) * sign;
        const px = Math.round(x + dx * t - dy * off),
          py = Math.round(y + dy * t + dx * off);
        if (r.at(px, py) !== P.stone && r.at(px, py) !== P.bed) continue;
        r.line(px, py, px + dx * 3, py + dy * 3, n % 5 === 0 ? P.cap : P.worn);
        if (n % 5 === 2) {
          r.dot(px + dy, py - dx, P.reed);
          r.dot(px + dy - 1, py - dx - 1, P.sedge);
        }
      }
    }
  for (const post of E.POSTS) {
    const [x, y, tx, ty] = post.lane,
      length = Math.hypot(tx - x, ty - y),
      dx = (tx - x) / length,
      dy = (ty - y) / length;
    for (let k = 5; k < length; k += 15) {
      const px = x + k * dx,
        py = y + k * dy;
      for (const side of [-1, 1])
        r.line(
          px - dy * side * 6,
          py + dx * side * 6,
          px - dy * side * 6 + dx * 2,
          py + dx * side * 6 + dy * 2,
          P.grain,
        );
    }
  }
}

function roundCourt(r, x, y, rx, ry) {
  r.oval(x, y + 1, rx, ry, P.bed);
  r.oval(x, y, rx, ry, P.cap);
  r.oval(x, y, rx - 2, ry - 1, P.stone);
  for (let j = -ry + 3; j < ry - 1; j += 3) {
    const span = Math.floor(Math.sqrt(1 - (j / ry) ** 2) * (rx - 4));
    for (let i = -span + 3; i < span - 2; i += 7) r.box(x + i, y + j, 4, 1, P.grout);
  }
}
function compass(r, x, y) {
  // An inset survey rose at the crossroads; all details are flush with the flagstones.
  roundCourt(r, x, y, 21, 12);
  r.oval(x, y, 11, 6, P.grain);
  r.oval(x, y, 9, 5, P.stone);
  r.poly(
    [
      [x, y - 9],
      [x + 2, y - 1],
      [x + 14, y],
      [x + 2, y + 2],
      [x, y + 8],
      [x - 2, y + 1],
      [x - 13, y],
      [x - 2, y - 1],
    ],
    P.grain,
  );
  r.line(x, y - 7, x, y - 1, P.lip);
  r.line(x - 10, y, x - 2, y, P.cap);
  r.box(x - 1, y - 1, 3, 2, P.plank);
}

function ferrySteps(r) {
  // Boardwalk and flight of landing steps across the shallows, at the level of the keeper's feet.
  r.poly(
    [
      [616, 209], [683, 204], [700, 209], [700, 224], [621, 230],
    ],
    P.shadow,
  );
  r.poly(
    [
      [616, 208], [683, 203], [700, 207], [700, 221], [621, 227],
    ],
    P.plank,
  );
  for (let i = 0; i < 16; i++) {
    const x = 622 + i * 5,
      top = 208 - Math.min(5, Math.floor(i / 2));
    if (i > 11) continue;
    r.line(x, top, x + 2, top + 15, P.wood);
    r.line(x + 1, top + 1, x + 3, top + 13, P.grain);
    r.dot(x + 3, top + 3, P.shadow);
    r.dot(x + 4, top + 12, P.shadow);
  }
  for (let i = 0; i < 4; i++) {
    r.line(683 + i * 4, 205 + i, 684 + i * 4, 222 + i / 2, P.cap);
    r.line(684 + i * 4, 206 + i, 685 + i * 4, 222 + i / 2, P.wood);
  }
  // The ferry is a wreck beneath the tide; water crosses its exposed ribs.
  const x = 693,
    y = 252;
  r.poly(
    [
      [x - 19, y - 3],
      [x - 9, y - 7],
      [x + 13, y - 4],
      [x + 23, y + 2],
      [x + 13, y + 4],
      [x - 9, y + 3],
    ],
    P.tide,
  );
  r.line(x - 18, y - 3, x - 7, y - 6, P.wet);
  r.line(x - 7, y - 6, x + 11, y - 4, P.plank);
  r.line(x - 16, y - 2, x + 13, y + 3, P.wet);
  r.line(x + 13, y + 3, x + 21, y + 1, P.wood);
  for (let i = -10; i < 14; i += 4) r.line(x + i, y - 4, x + i - 1, y + 1, P.wet);
  r.box(x - 6, y, 10, 1, P.wash);
  r.box(x + 10, y - 2, 8, 1, P.wash);
  roundCourt(r, 622, 220, 13, 8);
}

function dyeYard(r) {
  roundCourt(r, 150, 279, 16, 9);
  // Sunken dye beds: a low tiled rim, indigo water, and two empty grates.
  const beds = [
    [112, 242], [130, 238], [123, 253],
  ];
  for (const [x, y] of beds) {
    r.poly(
      [
        [x - 7, y],
        [x - 3, y - 4],
        [x + 11, y - 3],
        [x + 6, y + 3],
      ],
      P.bed,
    );
    r.poly(
      [
        [x - 5, y],
        [x - 2, y - 3],
        [x + 9, y - 2],
        [x + 5, y + 2],
      ],
      P.liquor,
    );
    r.line(x - 4, y + 1, x + 4, y + 2, P.cap);
    r.box(x + 1, y - 1, 5, 1, P.dye);
  }
  for (const [x, y] of [
    [171, 266], [179, 264],
  ]) {
    r.box(x, y, 6, 3, P.wood);
    for (let i = 1; i < 6; i += 2) r.box(x + i, y, 1, 3, P.cap);
  }
  r.line(130, 257, 119, 261, P.wet);
  r.line(119, 261, 100, 260, P.dye);
}

function chapelCourt(r) {
  roundCourt(r, 384, 104, 18, 10);
  for (const x of [361, 400]) {
    r.box(x, 106, 5, 1, P.wet);
    r.box(x + 1, 104, 3, 2, P.cap);
    r.dot(x + 2, 103, P.lip);
  }
  // Recessed grave brasses, visibly flat memorial slabs beside the belfry.
  for (const [x, y] of [
    [308, 89], [309, 98], [355, 115], [363, 116],
  ]) {
    r.box(x, y, 5, 3, P.bed);
    r.box(x, y - 1, 5, 3, P.cap);
    r.box(x + 1, y, 2, 1, P.plank);
  }
  compass(r, 384, 142);
}

// The old ferry road crosses the runnel beside the keeper's starting mark. Three tidal
// arches give the approach a recognizable profile while the broken kerbs stay low.
function crossing(r) {
  const face = (x) => Math.round(147 + (x - 390) * 0.12);
  for (let x = 390; x < 450; x++) {
    const y = face(x);
    r.box(x, y - 6, 1, 14, P.wall);
    r.box(x, y + 7, 1, 2, P.wet);
    r.dot(x, y + 6, P.shadow);
    r.box(x, y - 11, 1, 13, P.stone);
    r.dot(x, y - 11, P.cap);
    r.dot(x, y + 1, P.grain);
    if (x % 7 === 3) r.box(x, y + 3, 1, 3, P.plank);
    if (x % 7 === 5) r.box(x, y - 9, 1, 2, P.grout);
    if (x % 8 < 5) r.dot(x, y - 7, P.worn);
    if (x % 7 < 5) r.dot(x, y - 3, P.grout);
  }
  for (const cx of [402, 420, 438]) {
    const floor = face(cx) + 7;
    for (let dx = -6; dx <= 6; dx++) {
      const span = Math.round(Math.sqrt(1 - (dx / 6) ** 2) * 6);
      r.box(cx + dx, floor - span, 1, span + 1, P.shadow);
      r.box(cx + dx, floor - span - 1, 1, 1, P.lip);
      if (span > 3) r.box(cx + dx, floor - 2, 1, 3, P.tide);
      if (span > 4 && dx < 2) r.dot(cx + dx, floor, P.wash);
    }
    r.box(cx - 1, floor - 8, 3, 2, P.grain);
    r.dot(cx - 1, floor - 8, P.lip);
    r.box(cx - 5, floor + 2, 7, 1, P.tide);
  }
  for (const x of [392, 403, 416, 434, 447]) {
    const y = face(x) - 11;
    r.box(x - 1, y - 3, 4, 4, P.plank);
    r.box(x - 1, y - 3, 3, 2, P.wall);
    r.box(x - 2, y - 4, 5, 1, P.lip);
  }
  for (const [a, b] of [
    [394, 402], [418, 425], [436, 445],
  ]) {
    r.line(a, face(a) - 13, b, face(b) - 13, P.wood);
    r.line(a, face(a) - 12, b, face(b) - 12, P.grain);
  }
  // Coping stones lead out of the span and break up into loose stones by the quay.
  for (let i = 0; i < 9; i++) {
    const x = 450 + i * 4,
      y = face(450) + 1 + i * 2;
    if (i === 3 || i === 7) continue;
    r.box(x, y, 3, 2, P.bed);
    r.box(x, y, 3, 1, P.grain);
  }
  r.box(409, 161, 8, 1, P.wash);
  r.box(416, 164, 6, 1, P.foam);
  r.box(402, 166, 6, 1, P.wash);
  r.box(402, 168, 3, 1, P.worn);
}

// West of the bridge, the chapel's roofless cloister survives as patterned tilework;
// only its bell tower and houses stand high enough to block the keeper.
function cloister(r) {
  const paving = [
    [266, 107], [277, 99], [295, 99], [302, 103], [316, 102], [324, 106], [334, 106], [334, 121], [327, 123],
    [323, 130], [311, 130], [306, 137], [292, 139], [285, 148], [276, 145], [274, 135], [266, 129],
  ];
  r.poly(paving, P.bed);
  r.poly(
    [
      [267, 107], [278, 101], [294, 101], [301, 105], [317, 105], [321, 108], [332, 109], [332, 119],
      [323, 124], [321, 128], [312, 128], [303, 135], [287, 141], [283, 145], [277, 142], [276, 132],
      [268, 128],
    ],
    P.stone,
  );
  for (let y = 103; y < 145; y += 4)
    for (let x = 267 + (y % 8 === 3 ? 0 : 3); x < 333; x += 7) {
      if (r.at(x, y) !== P.stone || r.at(x + 5, y + 2) !== P.stone) continue;
      r.box(x, y, 5, 1, P.grout);
      r.box(x + 5, y + 1, 1, 2, P.grout);
      if (noise(x * 31 + y) % 4 === 0) r.box(x + 1, y + 1, 3, 1, P.worn);
    }
  for (const [x, y] of [
    [284, 113], [301, 111], [316, 114], [294, 126], [280, 133],
  ]) {
    r.poly(
      [
        [x - 5, y],
        [x, y - 3],
        [x + 5, y],
        [x, y + 3],
      ],
      P.cap,
    );
    r.poly(
      [
        [x - 3, y],
        [x, y - 2],
        [x + 3, y],
        [x, y + 2],
      ],
      P.grain,
    );
    r.dot(x, y, P.stone);
  }
  // Recessed stone bases preserve the rhythm of the arcade.
  for (const [x, y] of [
    [273, 109], [284, 102], [306, 105], [328, 110], [277, 139],
  ]) {
    r.poly(
      [
        [x - 3, y],
        [x, y - 2],
        [x + 4, y],
        [x + 4, y + 2],
        [x, y + 4],
        [x - 3, y + 2],
      ],
      P.bed,
    );
    r.oval(x, y, 3, 1, P.lip);
    r.box(x - 1, y - 2, 3, 2, P.cap);
  }
  r.line(270, 119, 275, 121, P.bed);
  r.line(275, 121, 280, 120, P.bed);
  r.line(310, 127, 314, 123, P.bed);
  r.line(314, 123, 318, 123, P.bed);
  r.poly(
    [
      [271, 125], [282, 127], [287, 125], [293, 127], [283, 131], [275, 129],
    ],
    P.shallows,
  );
  r.box(276, 128, 6, 1, P.wash);
}

function rushes(r, x, y, h) {
  r.box(x - 4, y + 1, 10, 1, P.wet);
  r.box(x + 4, y + 2, 6, 1, P.shallows);
  r.line(x - 1, y, x - 4, y - h + 2, P.reed);
  r.line(x, y, x + 1, y - h, P.reed);
  r.line(x + 2, y, x + 4, y - h + 2, P.reed);
  r.line(x + 1, y - 2, x + 2, y - h + 1, P.sedge);
  r.box(x, y - h - 1, 2, 2, P.grain);
  r.dot(x + 4, y - h + 1, P.plank);
}

function canalDetails(r) {
  for (const [x, y, h] of [
    [433, 87, 4], [421, 111, 5], [408, 131, 4], [436, 128, 4], [400, 148, 4], [413, 163, 6], [380, 177, 5],
    [347, 188, 5], [343, 201, 3], [326, 168, 5], [304, 174, 3], [526, 151, 5], [611, 242, 5], [676, 187, 5],
    [508, 247, 4], [194, 202, 5], [97, 332, 4], [361, 348, 6], [581, 302, 4],
  ])
    rushes(r, x, y, h);
  for (const [x, y] of [
    [430, 91], [425, 116], [414, 136], [371, 177], [346, 195], [499, 145], [658, 244],
  ]) {
    r.box(x - 4, y + 1, 8, 1, P.wash);
    r.box(x - 1, y + 3, 5, 1, P.wash);
    r.box(x - 1, y - 1, 3, 1, P.wet);
    r.dot(x, y - 2, P.cap);
  }
}

function seawall(r, w, h) {
  // The hard twelve-pixel perimeter is the actual limit of the walkable parish.
  for (let i = 0; i < 12; i++) {
    const col = i < 5 ? P.deep : i < 8 ? P.current : i < 10 ? P.shadow : i === 10 ? P.stone : P.cap;
    r.box(i, i, w - 2 * i, 1, col);
    r.box(i, h - 1 - i, w - 2 * i, 1, col);
    r.box(i, i, 1, h - 2 * i, col);
    r.box(w - 1 - i, i, 1, h - 2 * i, col);
  }
  for (let i = 15; i < w - 12; i += 9) {
    r.box(i, 9, 1, 3, P.shadow);
    r.box(i + 2, h - 11, 1, 3, P.shadow);
    if (i % 3 === 0) r.box(i, 2, 4, 1, P.tide);
  }
  for (let i = 15; i < h - 12; i += 8) {
    r.box(9, i, 3, 1, P.shadow);
    r.box(w - 12, i + 2, 3, 1, P.shadow);
  }
}

export function createParishMap(E) {
  const cached = mapCache.get(E);
  if (cached) return cached;
  const r = parishPixels(E.W, E.H);
  marsh(r, E.W, E.H);
  saltMarsh(r, E.W, E.H);
  paving(r, E);
  cloister(r);
  canalDetails(r);
  crossing(r);
  ferrySteps(r);
  dyeYard(r);
  chapelCourt(r);
  paintParishBuildings(r, E.SOLIDS);
  seawall(r, E.W, E.H);
  const map = document.createElement('canvas');
  map.width = E.W;
  map.height = E.H;
  map.getContext('2d').putImageData(r.image, 0, 0);
  mapCache.set(E, map);
  return map;
}

export function drawParishMotion(ctx, s, camera, reduced) {
  if (reduced) return;
  const right = camera.x + camera.w,
    bottom = camera.y + camera.h,
    tide = Math.floor(s.tick / 12);
  ctx.fillStyle = '#638789';
  ripples.forEach(([x, y], i) => {
    if (x < camera.x - 8 || x > right + 8 || y < camera.y - 3 || y > bottom + 3) return;
    const phase = (tide + i * 11) % 18;
    if (phase > 6) return;
    const wake = phase < 4 ? phase + 1 : 7 - phase;
    ctx.fillRect(x + Math.floor(phase / 2) - wake, y, wake * 2, 1);
    if (phase >= 2 && phase <= 4) ctx.fillRect(x - 4, y + 2, 3, 1);
  });
}
