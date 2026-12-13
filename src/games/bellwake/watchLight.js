import { P } from './parishPixels.js';

// A second set of inks for the same tilework. Moonlight picks out wet stone,
// pewter roofs and water. Brass and candlelight keep their warmth.
const midnight = {
  ink: 0x101b31, deep: 0x102039, current: 0x17354d, tide: 0x205365,
  shallows: 0x2b6271, wash: 0x538e99, foam: 0x92beb6, wet: 0x213848,
  silt: 0x2a434d, turf: 0x304e54, moss: 0x3c5756, sedge: 0x638075,
  reed: 0x1f3e43, earth: 0x39434c, stone: 0x54647a, worn: 0x728292,
  bed: 0x334658, grout: 0x425168, shadow: 0x182a40, eave: 0x1d2f46,
  slate: 0x28415d, tile: 0x537592, cap: 0x94aab2, wall: 0x7a7780,
  lip: 0xa3aca5, wood: 0x503e48, plank: 0x735954, grain: 0xa7846c,
  copper: 0xb07352, brass: 0xf4a85a, candle: 0xffe8a4, glass: 0x9abfc9,
  dye: 0x714f7a, liquor: 0x48365a,
};

// One stepped pool of light shared by the windows, lantern and bellposts.
function lampStamp() {
  const stamp = document.createElement('canvas');
  stamp.width = 65;
  stamp.height = 49;
  const g = stamp.getContext('2d');
  const ink = g.createImageData(stamp.width, stamp.height);
  for (let y = 0; y < stamp.height; y++) {
    for (let x = 0; x < stamp.width; x++) {
      const r = Math.hypot((x - 32) / 32, (y - 24) / 24);
      if (r > 1) continue;
      const light = Math.round(14 * (1 - r) ** 2);
      ink.data.set([255, 177 + 3 * light, 77 + 4 * light, 8 * light], 4 * (y * stamp.width + x));
    }
  }
  g.putImageData(ink, 0, 0);
  return stamp;
}

let cached;
export function parishLight(map, buildings) {
  if (cached?.map === map) return cached;
  const lamp = lampStamp();
  const night = document.createElement('canvas');
  const { width, height } = map;
  night.width = width;
  night.height = height;
  const g = night.getContext('2d');
  const image = map.getContext('2d').getImageData(0, 0, width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const inks = new Map();
  for (const [name, rgb] of Object.entries(midnight)) {
    // Match the source ImageData byte order, including on big-endian devices.
    const bytes = Uint8Array.of(rgb >> 16, rgb >> 8, rgb, 255);
    inks.set(P[name], new Uint32Array(bytes.buffer)[0]);
  }
  const windows = [];
  for (let i = 0; i < pixels.length; i++) {
    const color = pixels[i];
    if (color === P.candle && color !== pixels[i + width]) windows.push(i);
    pixels[i] = inks.get(color) ?? color;
  }
  g.putImageData(image, 0, 0);
  // Cast short stepped shadows beyond the south and east walls.
  g.fillStyle = '#0a122d59';
  for (const [x, y, w, h] of buildings) {
    for (let i = 0; i < 10; i++) {
      const offset = Math.floor(i * 0.8);
      g.fillRect(x + w + i, y + offset + 2, 1, h - 2);
    }
    for (let i = 0; i < 7; i++)
      g.fillRect(x + Math.ceil((i + 1) / 0.8), y + h + i, w - Math.ceil((i + 1) / 0.8), 1);
  }
  g.imageSmoothingEnabled = false;
  g.globalAlpha = .6;
  for (const i of windows) g.drawImage(lamp, i % width - 11, Math.floor(i / width) - 9, 23, 19);
  cached = { map, night, lamp };
  return cached;
}

export function drawWatchLight(g, light, state, view, rules, reduced) {
  const { map, night, lamp } = light;
  const { x, y, w, h } = view;
  const seconds = state.tick / rules.HZ;
  const dawn = Math.max(0, Math.min(1, 1 - (rules.END - state.tick) / (60 * rules.HZ)));
  const twilight = Math.max(0, 1 - seconds / 300);
  g.drawImage(night, x, y, w, h, x, y, w, h);
  if (twilight || dawn) {
    g.globalAlpha = twilight * .44 + dawn * .88;
    g.drawImage(map, x, y, w, h, x, y, w, h);
  }
  if (dawn) {
    g.fillStyle = '#ffc37d';
    g.globalAlpha = dawn * .16;
    g.fillRect(x, y, w, h);
  }
  const flicker = reduced ? 1 : .96 + .04 * Math.sin(state.tick / 13);
  g.globalAlpha = flicker * (1 - .4 * dawn);
  // The keeper's raised hand switches sides with the sprite.
  const hand = state.p.dx < -.2 ? -7 : 7;
  g.drawImage(lamp, Math.round(state.p.x) + hand - 32, Math.round(state.p.y) - 24);
  rules.POSTS.forEach((post, i) => {
    if (state.postUsed[i] || seconds < post.at || post.x < x - 32 || post.x > x + w + 32 ||
      post.y < y - 20 || post.y > y + h + 30) return;
    g.drawImage(lamp, post.x - 32, post.y - 29);
  });
  g.globalAlpha = 1;
}
