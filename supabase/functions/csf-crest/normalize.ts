// Bound decoded memory before invoking the PNG codec. No original PNG chunks are copied into returned images.
export const MAX_CREST_BYTES = 512 * 1024;

export function checkPng(bytes: Uint8Array) {
  const magic = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 33 || bytes.length > MAX_CREST_BYTES || !magic.every((v, i) => bytes[i] === v))
    throw new Error("Choose a PNG up to 512 KB.");
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = d.getUint32(16),
    h = d.getUint32(20);
  if (d.getUint32(8) !== 13 || d.getUint32(12) !== 0x49484452 || w < 32 || h < 32 || w > 512 || h > 512)
    throw new Error("Choose a PNG between 32 and 512 pixels on each side.");
  if (bytes[24] !== 8 || ![2, 6].includes(bytes[25]) || bytes[26] || bytes[27] || bytes[28])
    throw new Error("Export the crest as a standard RGB or RGBA PNG.");
}

export function fitCrest(rgba: Uint8Array, w: number, h: number, side: number) {
  const out = new Uint8Array(side * side * 4);
  const scale = Math.min(side / w, side / h);
  const width = Math.max(1, Math.round(w * scale)),
    height = Math.max(1, Math.round(h * scale));
  const dx = Math.floor((side - width) / 2),
    dy = Math.floor((side - height) / 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (Math.floor((y * h) / height) * w + Math.floor((x * w) / width)) * 4;
      out.set(rgba.subarray(i, i + 4), ((dy + y) * side + dx + x) * 4);
    }
  }
  return out;
}
