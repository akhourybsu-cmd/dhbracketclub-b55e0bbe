// Pixel coordinates throughout, including diagonals. The raster is uploaded to a canvas once per parish.
const colors = {
  ink: '172b33',
  deep: '1c3444',
  current: '244452',
  tide: '2d5666',
  shallows: '38626a',
  wash: '537d7b',
  foam: '859d8a',
  wet: '405b57',
  silt: '52695b',
  turf: '55705e',
  moss: '60765c',
  sedge: '778568',
  reed: '415c4d',
  earth: '536455',
  stone: '738073',
  worn: '879083',
  bed: '50675f',
  grout: '60746a',
  shadow: '354f50',
  eave: '334950',
  slate: '405b6b',
  tile: '62808a',
  cap: '8d9d96',
  wall: '92917c',
  lip: 'afaf91',
  wood: '6a6154',
  plank: '827760',
  grain: '9b8c6c',
  copper: 'a77f58',
  brass: 'cda873',
  candle: 'edd496',
  glass: '92b4a2',
  dye: '7a697f',
  liquor: '66596e',
};
const swatch = (hex) =>
  new Uint32Array(
    Uint8Array.from([hex.slice(0, 2), hex.slice(2, 4), hex.slice(4, 6), 'ff'], (n) => parseInt(n, 16)).buffer,
  )[0];
export const P = Object.fromEntries(Object.entries(colors).map(([key, value]) => [key, swatch(value)]));

export function noise(i) {
  let n = Math.imul(i ^ 78491, 2654435761) >>> 0;
  n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0;
  return (n ^ (n >>> 16)) >>> 0;
}

export function parishPixels(width, height) {
  const image = new ImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  function box(x, y, w, h, color) {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    const left = Math.max(0, x),
      right = Math.min(width, x + w),
      bottom = Math.min(height, y + h);
    if (left >= right) return;
    for (let row = Math.max(0, y); row < bottom; row++)
      pixels.fill(color, row * width + left, row * width + right);
  }
  function dot(x, y, color) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < width && y >= 0 && y < height) pixels[y * width + x] = color;
  }
  function line(x, y, x1, y1, color) {
    x = Math.round(x);
    y = Math.round(y);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x),
      dy = -Math.abs(y1 - y),
      sx = x < x1 ? 1 : -1,
      sy = y < y1 ? 1 : -1;
    let error = dx + dy;
    while (true) {
      dot(x, y, color);
      if (x === x1 && y === y1) break;
      const twice = 2 * error;
      if (twice >= dy) {
        error += dy;
        x += sx;
      }
      if (twice <= dx) {
        error += dx;
        y += sy;
      }
    }
  }
  function poly(points, color) {
    const ys = points.map((p) => p[1]);
    for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y < Math.min(height, Math.ceil(Math.max(...ys))); y++) {
      const hits = [],
        sample = y + 0.5;
      for (let i = 0; i < points.length; i++) {
        const a = points[i],
          b = points[(i + 1) % points.length];
        if (a[1] > sample !== b[1] > sample) hits.push(a[0] + ((b[0] - a[0]) * (sample - a[1])) / (b[1] - a[1]));
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i < hits.length - 1; i += 2) {
        const start = Math.round(hits[i]);
        box(start, y, Math.round(hits[i + 1]) - start, 1, color);
      }
    }
  }
  function oval(x, y, rx, ry, color) {
    for (let dy = -ry; dy <= ry; dy++) {
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2)));
      box(x - span, y + dy, span * 2 + 1, 1, color);
    }
  }
  return { box, dot, line, poly, oval, image, at: (x, y) => pixels[Math.floor(y) * width + Math.floor(x)] };
}
