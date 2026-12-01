// Enrolled coaches upload 8-bit, non-interlaced RGB/RGBA art. Decode only that
// subset and emit a fresh RGBA PNG, so embedded profiles, text and animation
// frames cannot become part of a published crest.
import { deflateSync, inflateSync } from "node:zlib";
import { checkPng } from "./normalize.ts";

const IHDR = 0x49484452,
  IDAT = 0x49444154,
  IEND = 0x49454e44;
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  return c >>> 0;
});
function checksum(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}
function concat(parts: Uint8Array[]) {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let index = 0;
  for (const part of parts) {
    output.set(part, index);
    index += part.length;
  }
  return output;
}
function paeth(a: number, b: number, c: number) {
  const p = a + b - c,
    da = Math.abs(p - a),
    db = Math.abs(p - b),
    dc = Math.abs(p - c);
  return da <= db && da <= dc ? a : db <= dc ? b : c;
}
export function decodeCrest(bytes: Uint8Array) {
  checkPng(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = view.getUint32(16),
    h = view.getUint32(20),
    channels = bytes[25] === 6 ? 4 : 3;
  const stride = w * channels,
    expected = (stride + 1) * h;
  const chunks: Uint8Array[] = [];
  let position = 8,
    ended = false;
  while (position + 12 <= bytes.length && !ended) {
    const length = view.getUint32(position),
      type = view.getUint32(position + 4),
      end = position + 8 + length;
    if (end + 4 > bytes.length || checksum(bytes.subarray(position + 4, end)) !== view.getUint32(end))
      throw new Error("Invalid PNG chunk.");
    if (type === IDAT) chunks.push(bytes.subarray(position + 8, end));
    else if (type === IEND) {
      if (length) throw new Error("Invalid end chunk.");
      ended = true;
    } else if (type === IHDR) {
      if (position !== 8) throw new Error("Repeated header.");
    } else if (type === 0x74524e53 || type === 0x6163544c) throw new Error("Export as a single RGBA image.");
    else if ((bytes[position + 4] & 32) === 0 && type !== 0x504c5445)
      throw new Error("Unknown required PNG chunk.");
    position = end + 4;
  }
  if (!ended || position !== bytes.length || !chunks.length) throw new Error("Incomplete PNG.");
  const inflated = inflateSync(concat(chunks), { maxOutputLength: expected });
  if (inflated.length !== expected) throw new Error("Scanline dimensions mismatch.");
  const data = new Uint8Array(w * h * 4),
    rows = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const src = y * (stride + 1),
      row = y * stride,
      filter = inflated[src];
    if (filter > 4) throw new Error("Invalid scanline filter.");
    for (let x = 0; x < stride; x++) {
      const i = row + x,
        a = x >= channels ? rows[i - channels] : 0,
        b = y ? rows[i - stride] : 0,
        c = y && x >= channels ? rows[i - stride - channels] : 0;
      const offset =
        filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? Math.floor((a + b) / 2)
                : paeth(a, b, c);
      rows[i] = (inflated[src + 1 + x] + offset) & 255;
    }
    for (let x = 0; x < w; x++) {
      const i = row + x * channels,
        o = (y * w + x) * 4;
      data.set(rows.subarray(i, i + 3), o);
      data[o + 3] = channels === 4 ? rows[i + 3] : 255;
    }
  }
  return { data, width: w, height: h };
}
function chunk(type: number, payload: Uint8Array) {
  const bytes = new Uint8Array(12 + payload.length),
    v = new DataView(bytes.buffer);
  v.setUint32(0, payload.length);
  v.setUint32(4, type);
  bytes.set(payload, 8);
  v.setUint32(8 + payload.length, checksum(bytes.subarray(4, 8 + payload.length)));
  return bytes;
}
export function encodeCrest(data: Uint8Array, width: number, height: number) {
  if (width < 32 || width > 512 || height < 32 || height > 512 || data.length !== 4 * width * height)
    throw new Error("Invalid crest buffer.");
  const header = new Uint8Array(13),
    v = new DataView(header.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  const stride = width * 4,
    rows = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++)
    rows.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return concat([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk(IHDR, header),
    chunk(IDAT, deflateSync(rows)),
    chunk(IEND, new Uint8Array()),
  ]);
}
