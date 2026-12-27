import type { MapDefinition } from '../types';

/** The creek and mill race share the collision grid with the pocket chart.
 * Ink the full field once on entry, then again when the bridge floats up. */
export function paintMileOne(c: CanvasRenderingContext2D, map: MapDefinition, open: boolean) {
  const ink = '#243637', lee = '#42403a', beam = '#78503c', oak = '#bd8150', edge = '#f0bc74';
  const moss = '#547351', sun = '#cdd279', gold = '#fab456', foam = '#b5dcc6';
  const r = (color: string, x: number, y: number, w = 1, h = 1) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const oval = (color: string, x: number, y: number, rx: number, ry: number) => {
    for (let step = -ry; step <= ry; step++) {
      const offset = Math.round(rx * Math.sqrt(1 - step * step / (ry * ry)));
      r(color, x - offset, y + step, offset * 2 + 1);
    }
  };
  let seed = 731;
  const roll = (n: number) => {
    seed = (seed * 16807) % 2147483647;
    return Math.floor(seed * n / 2147483647);
  };
  function fruit(x: number, y: number) {
    r('#643b30', x, y, 3, 3); r('#dd613b', x, y, 3, 2); r('#ffbb62', x, y); r(ink, x + 1, y - 1);
  }
  function ground(x: number, y: number, dirt: boolean) {
    r(dirt ? '#d8b77e' : '#91a85d', x, y, 16, 16);
    for (let n = 0; n < 8; n++) {
      const a = x + roll(14), b = y + roll(15);
      if (dirt) {
        r(n % 3 ? '#c8a26e' : '#e5c892', a, b, 1 + roll(3));
      } else {
        r('#829b58', a, b + 1, 3);
        r(n % 2 ? '#aac068' : '#739454', a + 1, b);
        if (n === 0 && roll(3) === 1) r(roll(2) ? '#ffe0a4' : '#e9966d', a, b, 2);
      }
    }
  }
  function creek(x: number, y: number) {
    r('#407b79', x, y, 16, 16);
    for (let i = 0; i < 4; i++) {
      const dx = roll(9), dy = roll(14);
      r(i % 2 ? '#488b85' : '#386e6b', x + dx, y + dy, 3 + roll(6), 2);
      if (!i) r('#6fafa0', x + dx, y + dy, 3);
    }
  }
  function boards(x: number, y: number, across: boolean) {
    r(lee, x, y, 16, 16);
    for (let i = 0; i < 4; i++) {
      const a = x + (across ? i * 4 : 0), b = y + (across ? 0 : i * 4);
      r(roll(2) ? '#b27a50' : '#c48d58', a, b, across ? 3 : 16, across ? 16 : 3);
      r(edge, a, b, across ? 1 : 12, across ? 13 : 1);
      r(beam, a + 2, b + 2);
    }
  }
  for (let j = 0; j < map.height; j++) for (let i = 0; i < map.width; i++) {
    // A raised bridge must not reshuffle the orchard, grass or water.
    seed = 731 + (j * map.width + i) * 353;
    const tile = map.tiles[j][i], x = i * 16, y = j * 16;
    if (tile === 'wall') r('#345445', x, y, 16, 16);
    else if (tile === 'water' || (tile === 'wood' && !open && j === 7)) creek(x, y);
    else if (tile === 'wood') boards(x, y, j >= 15);
    else ground(x, y, tile === 'sand');
  }
  // Bevel wet banks, break up the cut of the road, and cast shade to the southeast.
  for (let j = 0; j < map.height; j++) for (let i = 0; i < map.width; i++) {
    const tile = map.tiles[j][i], x = i * 16, y = j * 16;
    if (tile === 'wall') {
      r('#172e324d', x + 4, y + 6, 16, 13);
    } else if (tile === 'grass' || tile === 'sand') {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = map.tiles[j + dy]?.[i + dx];
        if (next !== 'water' && !(tile === 'sand' && next === 'grass')) continue;
        for (let p = 0; p < 16; p++) {
          const a = x + (dx ? dx > 0 ? 15 : 0 : p), b = y + (dy ? dy > 0 ? 15 : 0 : p);
          if (next === 'water') {
            r(ink, a, b); r(lee, a - dx, b - dy);
            r(p % 6 ? '#ac996c' : moss, a - 2 * dx, b - 2 * dy);
            if (roll(3)) r('#77aaa0', a + dx, b + dy);
          } else {
            const cut = roll(3) + Math.round(2 * Math.sin((a + b) / 7));
            for (let step = -3; step <= cut; step++) {
              const shade = step === cut ? '#c4b570' : roll(3) ? '#91a85d' : '#799959';
              r(shade, a - dx * step, b - dy * step);
            }
            if (!roll(5)) r(sun, a - dx * cut, b - dy * cut);
          }
        }
      }
    }
  }

  // Each canopy is built from lobes with one-sided lighting. Gaps along
  // the path expose the trunks. Ripe apples remain bright in the shade.
  for (let j = 0; j < map.height; j++) for (let i = 0; i < map.width; i++) {
    if (map.tiles[j][i] !== 'wall') continue;
    const x = i * 16 + 7 + roll(3), y = j * 16 + 6 + roll(3);
    const copper = roll(8) === 0, light = copper ? '#efa34d' : roll(2) ? '#96b54e' : '#aec164';
    const leaf = copper ? '#b86b36' : roll(2) ? '#619353' : '#709c53';
    if (map.tiles[j + 1]?.[i] !== 'wall') {
      r(ink, x - 3, y + 2, 7, 7); r(beam, x - 2, y + 4, 4, 4); r(oak, x - 2, y + 5, 1, 3);
    }
    oval('#274738', x, y - 1, 9, 7);
    for (const [dx, dy] of [[-4, 1], [4, 1], [0, -3], [0, 3]]) {
      const a = x + dx + roll(5) - 2, b = y + dy - 2 + roll(5) - 2;
      oval('#395f44', a, b, 5, 4); oval(leaf, a - 1, b - 1, 4, 3);
      r(light, a - 4, b - 2, 3); r(light, a - 3, b - 3, 4);
      if (!roll(4)) r(sun, a - 2, b - 3, 2);
      if (j > 8 && !roll(6)) fruit(a, b);
    }
  }

  // Old cart tracks join at the fork. Break the ruts around the roots.
  for (const [x, y, distance, vertical] of [
    [259, 369, 48, 1], [171, 359, 79, 0], [161, 273, 68, 1],
    [106, 247, 98, 0], [292, 243, 51, 0], [342, 170, 66, 1],
  ]) {
    for (let i = 0; i < distance; i++) {
      if (roll(6) < 2) continue;
      for (const rut of [0, 10]) {
        const drift = rut + Math.round(Math.sin(i / 11));
        const a = x + (vertical ? drift : i), b = y + (vertical ? i : drift);
        r('#ba905f', a, b);
        r('#e9c58a', a + vertical, b + (1 - vertical));
      }
    }
  }
  for (const [x, y] of [[99, 204], [161, 184], [190, 320], [223, 387], [90, 315],
    [285, 227], [309, 214], [390, 188], [419, 148], [377, 237], [305, 369], [294, 409]]) {
    for (let i = 0; i < 12; i++) {
      const a = x + roll(11), b = y + roll(7);
      r(moss, a - 1, b, 3); r('#658756', a, b - 3, 1, 3);
      r(i % 2 ? '#ffda82' : '#fff2cc', a, b - 3, 2);
    }
  }
  // Gravel shelves and small fans of rushes at low water.
  for (const [x, y] of [[222, 218], [261, 185], [226, 287], [266, 322], [333, 373], [334, 403],
    [433, 121], [229, 132], [261, 57], [383, 96]]) {
    oval('#245e5e', x, y + 2, 8, 3); r('#8ac1b0', x - 3, y + 5, 6);
    for (let i = 0; i < 5; i++) {
      const a = x - 5 + roll(11), b = y - 2 + roll(5);
      oval('#475e56', a, b, 3, 2); r('#8e9773', a - 2, b - 1, 4);
      r('#aeb18f', a - 1, b - 2, 2);
    }
    for (let i = 0; i < 4; i++) {
      const a = x - 4 + i * 2, b = 5 + roll(8);
      r(ink, a, y - b, 1, b); r('#92aa5d', a - 1, y - b, 1, b - 2);
      if (i % 2) r(gold, a - 1, y - b, 2, 3);
    }
  }
  function post(x: number, y: number) {
    r(ink, x, y, 5, 10); r(beam, x + 1, y + 2, 3, 7); r(oak, x + 1, y + 1, 1, 7);
    r(edge, x + 1, y, 3, 2); r(lee, x + 3, y + 1);
  }
  function fence(x: number, y: number, length: number) {
    r(ink, x, y + 3, length, 5); r(edge, x, y + 3, length);
    r(oak, x, y + 4, length, 2);
    for (let a = x; a < x + length; a += 16) post(a, y);
    post(x + length - 5, y);
  }
  fence(208, 235, 80); fence(208, 265, 80);
  fence(352, 42, 80);
  // Survey camp. The pennant is cut to two points like the survey marks.
  for (const x of [353, 427]) {
    r(ink, x, 17, 4, 31); r(oak, x + 1, 18, 2, 29); r(edge, x + 1, 18, 1, 25);
    r(gold, x + 1, 15, 2, 3);
  }
  r(ink, 355, 19, 74, 2);
  for (let x = 357; x < 425; x += 13) {
    r(ink, x, 21, 10, 6);
    r('#c25442', x + 1, 20, 8, 6); r('#f28f53', x + 1, 20, 8);
    r('#fff3c2', x + 3, 22, 4); r('#fff3c2', x + 4, 24, 2);
    for (const dx of [1, 7]) r('#c25442', x + dx, 26, 2, 3);
  }
  // Fruit cart across the two impassable tiles by the carter.
  r('#263a3659', 131, 313, 32, 8);
  r(ink, 128, 304, 32, 13); r(beam, 129, 305, 30, 10);
  for (let i = 0; i < 14; i++) fruit(130 + i % 7 * 4, 304 + Math.floor(i / 7) * 3);
  r(oak, 129, 311, 30, 4); r(edge, 129, 311, 30);
  for (const x of [134, 154]) {
    oval(ink, x, 316, 4, 4); oval(beam, x, 316, 3, 3); r(gold, x - 1, 315, 2, 2);
  }
  // Picnic basket.
  oval(ink, 120, 345, 6, 6); oval('#9aa858', 120, 345, 4, 4);
  r(lee, 113, 344, 14, 7); r(oak, 114, 345, 12, 4);
  for (let x = 115; x <= 123; x += 4) { fruit(x, 342); r(edge, x, 346, 2, 2); }
  // Survey fixtures. White tide lines repeat on opposing banks.
  oval(ink, 120, 249, 6, 6); r('#85978c', 115, 242, 10, 11);
  r('#bdc6aa', 115, 241, 9, 2); r('#596d64', 122, 243, 3, 10);
  fence(352, 214, 16);
  r(ink, 358, 206, 5, 17); r(beam, 359, 207, 3, 15); r(edge, 359, 207, 3);
  for (const [x, y] of [[117, 245], [358, 210]]) {
    r(ink, x, y, 5, 5); r(foam, x, y + 1, 5); r(foam, x + 1, y + 3, 3);
  }
  // Brass orchard bell.
  for (const x of [416, 428]) { r(ink, x, 172, 4, 19); r(oak, x + 1, 174, 2, 16); }
  r(ink, 416, 171, 16, 5); r(edge, 417, 172, 14, 2);
  oval(ink, 424, 181, 4, 5); oval(oak, 424, 181, 3, 4);
  r(gold, 422, 178, 2, 5); r(ink, 419, 184, 10, 3); r(edge, 420, 184, 8); r(beam, 423, 187, 2, 2);

  // Whitewashed mill with rust-red fish-scale shingles, herringbone
  // struts, two sunlit panes, a spill channel and riveted waterwheel.
  r(ink, 272, 36, 48, 60); r('#e1c391', 274, 42, 44, 52);
  for (const x of [274, 293, 314]) {
    r(lee, x, 44, 4, 50); r(beam, x, 45, 3, 46);
  }
  for (const y of [49, 72, 88]) {
    r(lee, 273, y, 45, 5); r(oak, 274, y, 44);
    r(beam, 273, y + 1, 44, 2);
  }
  for (const x of [280, 300]) {
    r(ink, x, 56, 11, 14);
    for (const dx of [1, 6]) {
      r('#659d99', x + dx, 57, 4, 11); r(foam, x + dx, 57, 4, 3);
      r('#36545a', x + dx, 62, 4);
    }
    r(oak, x - 1, 69, 13, 2); r(edge, x - 1, 69, 13);
    for (let a = 0; a < 10; a++) r(beam, x + a, 77 + a, 3, 2);
  }
  r(ink, 305, 10, 8, 21); r('#99765a', 306, 11, 6, 18); r(edge, 306, 11, 2, 15);
  r(ink, 303, 8, 12, 5); r('#bc7751', 304, 9, 10, 2);
  for (let j = 0; j < 8; j++) {
    const left = 278 - j, top = 18 + j * 4, w = 36 + 2 * j;
    r(ink, left - 2, top, w + 4, 6); r('#883f3a', left, top, w, 4);
    for (let i = 0; i < w - 2; i += 5) {
      r(roll(3) ? '#bf5941' : '#d17747', left + i, top, 4, 3);
      r('#e19154', left + i, top, 3);
    }
  }
  r(ink, 268, 50, 56, 5); r(oak, 269, 50, 54); r(beam, 269, 51, 54, 2);
  r(edge, 276, 17, 40, 2);
  r('#153938', 273, 95, 43, 32);
  r('#316569', 275, 95, 39, 29);
  for (const x of [278, 286, 293, 301, 311]) {
    r('#4d938e', x, 95, 3, open ? 31 : 14);
    r(foam, x, 95, 1, open ? 23 : 6);
  }
  oval(ink, 290, 107, 19, 19); oval(beam, 290, 107, 18, 18);
  oval(oak, 290, 107, 17, 17); oval(ink, 290, 107, 15, 15);
  oval('#254446', 290, 107, 13, 13);
  for (let spoke = 0; spoke < 8; spoke++) {
    const angle = Math.PI * spoke / 4;
    for (let distance = 5; distance <= 15; distance++) {
      const x = 290 + Math.round(distance * Math.cos(angle)), y = 107 + Math.round(distance * Math.sin(angle));
      r(beam, x - 1, y - 1, 3, 3); r(oak, x - 1, y - 1, 2, 2);
    }
    const a = 290 + Math.round(16 * Math.cos(angle)), b = 107 + Math.round(16 * Math.sin(angle));
    r(lee, a - 1, b - 1, 3, 3); r(edge, a, b);
  }
  oval(ink, 290, 107, 6, 6); oval(oak, 290, 107, 5, 5);
  oval(lee, 290, 107, 3, 3); r(edge, 288, 105, 3, 3);
  // The crank sits one tile left of the crossing, exactly on road-wheel.
  r(lee, 310, 121, 5, 22); r(oak, 311, 122, 2, 20);
  oval(ink, 312, 133, 7, 7); oval(open ? foam : gold, 312, 133, 6, 6);
  oval(beam, 312, 133, 4, 4); r(edge, 311, 128, 2, 11); r(edge, 307, 132, 11, 2);
  r(lee, 311, 132, 3, 3);

  // Low tide leaves the south half of the footbridge under water.
  // A rising float physically closes the gap when the wheel is opened.
  for (const x of [320, 347]) {
    post(x, 93); post(x, 119);
    if (open) { r(ink, x + 1, 99, 3, 24); r(edge, x + 1, 99, 1, 24); }
  }
  if (!open) {
    r(ink, 320, 110, 32, 4); r('#265557', 320, 114, 32, 2);
    r(ink, 323, 122, 26, 4); r(oak, 323, 122, 26, 2);
    for (let x = 325; x < 349; x += 6) r(edge, x, 122, 3, 2);
  }
}
