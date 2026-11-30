import { noise, P } from './parishPixels.js';

// Each building sits on the full rectangular foundation used by the movement rules.
function foundation(r, x, y, w, h) {
  r.poly(
    [
      [x + 2, y + 3],
      [x + w + 3, y + 5],
      [x + w + 5, y + h + 4],
      [x + 7, y + h + 4],
      [x, y + h - 1],
    ],
    P.wet,
  );
  r.box(x, y, w, h, P.shadow);
  r.box(x, y, w - 1, h - 2, P.stone);
  r.box(x + 2, y + 1, w - 4, h - 5, P.bed);
  for (let i = 3; i < w - 4; i += 8) r.box(x + i, y + h - 3, 5, 1, P.cap);
}

function windowLight(r, x, y, w, h, lit = true) {
  r.box(x - 1, y + 1, w + 2, h, P.grain);
  r.box(x, y, w, h, P.eave);
  r.box(x + 1, y + 1, w - 2, h - 2, lit ? P.brass : P.tile);
  r.box(x + 1, y + 1, 1, h - 3, lit ? P.candle : P.glass);
  if (w >= 6) r.box(x + Math.floor(w / 2), y, 1, h, P.wood);
  r.box(x, y + h - 1, w + 1, 1, P.shadow);
}

function hatch(r, x, y, w, h) {
  r.box(x - 1, y - 1, w + 2, h + 1, P.wood);
  r.box(x, y, w, h, P.eave);
  r.box(x + 1, y + 2, w - 3, h - 3, P.plank);
  r.line(x + 1, y + h - 3, x + w - 3, y + 2, P.wood);
  r.dot(x + w - 3, y + h - 4, P.brass);
}

function chimney(r, x, y, w) {
  r.box(x + 1, y + 1, w, 8, P.eave);
  r.box(x, y + 1, w - 1, 7, P.wood);
  r.box(x, y + 2, 1, 5, P.grain);
  r.box(x - 1, y - 1, w + 2, 2, P.cap);
  r.box(x, y - 1, w, 1, P.shadow);
}

function dormer(r, x, y) {
  r.poly(
    [
      [x - 5, y + 3],
      [x, y - 3],
      [x + 5, y + 3],
    ],
    P.ink,
  );
  r.line(x - 5, y + 2, x, y - 3, P.cap);
  r.line(x, y - 3, x + 5, y + 2, P.slate);
  r.box(x - 3, y + 3, 6, 3, P.wall);
  r.box(x - 1, y + 1, 2, 4, P.eave);
  r.dot(x - 1, y + 2, P.brass);
}

function house(r, x, y, w, h, kind) {
  const ridge = y + 4,
    eave = y + Math.floor(h * 0.55),
    sill = y + h - 4;
  r.box(x + 3, eave - 1, w - 6, sill - eave + 1, P.wall);
  r.box(x + w - 11, eave - 2, 8, sill - eave + 2, P.plank);
  r.box(x + 3, eave, w - 6, 2, P.wood);
  for (let i = x + 4; i < x + w - 10; i += 11) {
    r.box(i, eave + 2, 2, sill - eave - 2, P.wood);
    r.line(i + 2, eave + 3, i + 7, sill - 2, P.plank);
  }
  r.box(x + 2, sill, w - 4, 2, P.wood);
  const a = x + 1,
    b = x + w - 2;
  r.poly(
    [
      [a, eave],
      [a + 7, ridge],
      [b - 5, ridge - 1],
      [b, eave - 2],
      [b, eave + 2],
      [a, eave + 2],
    ],
    P.eave,
  );
  r.poly(
    [
      [a + 1, eave - 1],
      [a + 8, ridge],
      [b - 7, ridge],
      [b - 12, eave],
    ],
    P.slate,
  );
  r.poly(
    [
      [b - 12, eave],
      [b - 6, ridge],
      [b - 1, eave - 2],
      [b - 1, eave],
    ],
    P.shadow,
  );
  r.line(a + 8, ridge, b - 6, ridge - 1, P.cap);
  r.line(a, eave, a + 7, ridge, P.tile);
  for (let row = ridge + 3; row < eave; row += 3) {
    const frac = (row - ridge) / (eave - ridge);
    const left = Math.round(a + 8 - 7 * frac),
      right = Math.round(b - 7 - 5 * frac);
    r.box(left, row, right - left, 1, P.eave);
    for (let sx = left + 2 + (row % 3 == 0 ? 2 : 0); sx < right - 4; sx += 6) {
      r.box(sx, row - 1, 1, 1, P.eave);
      if (noise(sx + row) % 5 === 0) r.box(sx + 1, row - 2, 3, 1, P.tile);
    }
  }
  r.line(a + 1, eave, b - 12, eave, P.cap);
  if (kind === 'sexton') {
    dormer(r, x + 16, eave - 5);
    chimney(r, x + w - 15, y + 3, 4);
    windowLight(r, x + 7, eave + 4, 6, 6);
    hatch(r, x + w - 22, eave + 3, 7, sill - eave - 3);
  } else if (kind === 'almshouse') {
    chimney(r, x + 13, y + 2, 5);
    chimney(r, x + w - 18, y + 2, 5);
    for (const i of [19, 33, 46]) dormer(r, x + i, eave - 5);
    for (const i of [6, 18, 43]) windowLight(r, x + i, eave + 5, 6, 6, i !== 18);
    hatch(r, x + 30, eave + 4, 7, sill - eave - 4);
  } else if (kind === 'ferry') {
    dormer(r, x + 15, eave - 5);
    hatch(r, x + 5, eave + 4, 7, sill - eave - 4);
    windowLight(r, x + 19, eave + 4, 7, 6);
    r.line(x + w - 9, y + 4, x + w - 9, eave + 6, P.wood);
    r.poly(
      [
        [x + w - 8, y + 4],
        [x + w - 3, y + 5],
        [x + w - 8, y + 8],
      ],
      P.copper,
    );
    r.box(x + 15, sill - 3, 4, 2, P.glass);
  } else if (kind === 'boathouse') {
    r.box(x + 10, eave + 3, 25, sill - eave - 3, P.eave);
    r.box(x + 12, eave + 3, 20, 2, P.grain);
    r.line(x + 12, sill - 1, x + 17, sill - 6, P.grain);
    r.line(x + 31, sill - 1, x + 26, sill - 6, P.wood);
    r.box(x + 17, sill - 6, 10, 1, P.copper);
    r.box(x + 18, sill - 5, 8, 1, P.wood);
    windowLight(r, x + w - 16, eave + 4, 5, 5, false);
    r.line(x + 7, eave + 4, x + 7, sill - 1, P.grain);
  } else {
    for (const i of [13, 32, 51]) {
      r.poly(
        [
          [x + i - 6, eave - 3],
          [x + i - 5, y + 7],
          [x + i + 4, eave - 3],
        ],
        P.eave,
      );
      r.line(x + i - 5, y + 7, x + i + 4, eave - 3, P.cap);
      r.box(x + i - 4, eave - 8, 2, 4, P.tile);
    }
    hatch(r, x + 9, eave + 3, 11, sill - eave - 3);
    for (const i of [30, 46]) windowLight(r, x + i, eave + 4, 8, 5, false);
    r.box(x + 22, sill - 2, 12, 2, P.grain);
  }
}

function bellTower(r, x, y, w, h) {
  const mid = x + (w >> 1),
    base = y + h - 3;
  // Stepped buttresses flank a recessed, open bell chamber.
  r.box(x + 3, y + 13, w - 6, base - y - 13, P.wall);
  r.box(x + w - 10, y + 12, 7, base - y - 12, P.wood);
  r.box(x + 3, y + 16, 3, base - y - 16, P.lip);
  for (const butt of [x + 1, x + w - 8]) {
    r.box(butt, base - 10, 6, 10, P.wood);
    r.box(butt, base - 11, 4, 10, P.wall);
    r.box(butt - 1, base - 10, 6, 2, P.cap);
    r.dot(butt + 1, base - 11, P.lip);
  }
  r.poly(
    [
      [mid - 14, y + 14],
      [mid - 8, y + 8],
      [mid - 4, y + 6],
      [mid, y + 1],
      [mid + 4, y + 6],
      [mid + 9, y + 9],
      [mid + 15, y + 14],
    ],
    P.slate,
  );
  r.poly(
    [
      [mid, y + 1],
      [mid + 9, y + 9],
      [mid + 15, y + 14],
      [mid + 2, y + 14],
    ],
    P.eave,
  );
  r.line(mid - 13, y + 13, mid - 1, y + 3, P.tile);
  r.box(mid - 15, y + 14, 30, 2, P.ink);
  r.box(mid - 14, y + 14, 16, 1, P.cap);
  r.dot(mid, y, P.brass);
  r.box(mid - 7, y + 18, 14, 10, P.shadow);
  r.box(mid - 5, y + 17, 10, 12, P.eave);
  r.box(mid - 4, y + 17, 8, 9, P.ink);
  r.dot(mid - 1, y + 17, P.brass);
  r.box(mid - 3, y + 19, 5, 4, P.copper);
  r.box(mid - 3, y + 19, 2, 3, P.brass);
  r.box(mid - 4, y + 23, 8, 2, P.brass);
  r.box(mid - 5, y + 25, 10, 1, P.grain);
  r.dot(mid, y + 26, P.candle);
  r.box(mid - 9, y + 28, 18, 2, P.lip);
  r.box(mid - 3, base - 3, 6, 4, P.eave);
  r.line(x + 8, base - 2, x + 12, base - 2, P.cap);
}

function vat(r, x, y, liquid) {
  r.oval(x + 1, y + 2, 5, 3, P.shadow);
  r.box(x - 5, y - 3, 10, 5, P.wood);
  r.oval(x, y - 3, 5, 2, P.grain);
  r.oval(x, y - 3, 4, 1, liquid);
  r.line(x - 4, y, x + 3, y + 1, P.cap);
  r.dot(x - 3, y - 4, P.lip);
}

function dyeHouse(r, x, y, w, h) {
  // Indigo drying cloth, copper boiler and wash tuns belong on the solid work yard.
  house(r, x, y, w, h - 9, 'sexton');
  const base = y + h - 3;
  r.box(x + 2, base - 6, w - 4, 7, P.plank);
  for (let i = 4; i < w - 4; i += 6) r.box(x + i, base - 6, 1, 6, P.wood);
  for (const [dx, tint] of [
    [10, P.dye],
    [24, P.liquor],
    [37, P.shallows],
  ])
    vat(r, x + dx, base - 2, tint);
  r.line(x + 2, y + 6, x + w - 6, y + 13, P.wood);
  for (const [dx, dy] of [
    [6, 7],
    [13, 8],
    [23, 10],
  ]) {
    r.poly(
      [
        [x + dx, y + dy],
        [x + dx + 5, y + dy + 1],
        [x + dx + 4, y + dy + 6],
        [x + dx + 1, y + dy + 5],
      ],
      P.dye,
    );
    r.box(x + dx + 1, y + dy + 1, 3, 1, P.cap);
  }
}

function pump(r, x, y, w, h) {
  const cx = x + (w >> 1),
    low = y + h - 4;
  r.box(x + 3, y + 18, w - 6, low - y - 18, P.wood);
  r.box(x + 3, y + 18, w - 14, low - y - 19, P.plank);
  for (let i = 6; i < w - 4; i += 4) r.box(x + i, y + 21, 1, low - y - 22, P.wood);
  r.poly(
    [
      [x + 1, y + 18],
      [x + 7, y + 7],
      [cx + 4, y + 2],
      [x + w - 2, y + 18],
    ],
    P.slate,
  );
  r.poly(
    [
      [cx + 3, y + 3],
      [x + w - 2, y + 18],
      [cx + 4, y + 18],
    ],
    P.eave,
  );
  r.line(x + 2, y + 18, cx + 4, y + 2, P.tile);
  r.box(x + 1, y + 18, w - 3, 2, P.ink);
  r.box(cx - 5, y + 23, 10, 8, P.shadow);
  r.box(cx - 3, y + 22, 6, 9, P.cap);
  r.box(cx - 2, y + 23, 4, 5, P.glass);
  r.line(cx, y + 26, cx + 1, y + 24, P.wood);
  r.box(cx - 2, y + 29, 4, 3, P.eave);
  chimney(r, x + w - 8, y + 6, 4);
  r.line(x + 4, low - 4, x + 8, low - 4, P.copper);
  r.box(x + 7, low - 4, 2, 5, P.copper);
}
const houses = ['chapel', 'sexton', 'almshouse', 'ferry', 'dye', 'mill', 'boathouse', 'pump'];

export function paintParishBuildings(r, solids) {
  solids.forEach(([x, y, w, h], i) => {
    foundation(r, x, y, w, h);
    const kind = houses[i];
    if (kind === 'chapel') bellTower(r, x, y, w, h);
    else if (kind === 'dye') dyeHouse(r, x, y, w, h);
    else if (kind === 'pump') pump(r, x, y, w, h);
    else house(r, x, y, w, h, kind);
  });
}
