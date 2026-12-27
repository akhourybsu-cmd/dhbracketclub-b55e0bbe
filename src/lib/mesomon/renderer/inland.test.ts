import { describe, expect, it } from 'vitest';
import { MAPS } from '../data/maps';
import { paintMileOne } from './inland';

function render(open: boolean) {
  const map = MAPS.inland;
  const width = map.width * 16;
  const data = new Array<string>(width * map.height * 16).fill('');
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      for (let j = Math.max(y, 0); j < Math.min(y + h, map.height * 16); j++) {
        const start = j * width;
        data.fill(this.fillStyle, start + Math.max(x, 0), start + Math.min(x + w, width));
      }
    },
  };
  paintMileOne(ctx as unknown as CanvasRenderingContext2D, map, open);
  return (x: number, y: number, w: number, h: number) =>
    Array.from({length: h}, (_, j) => data.slice((y + j) * width + x, (y + j) * width + x + w));
}

describe('Mile One at low tide', () => {
  it('floats the bridge without redrawing new fruit, footprints or river ripples', () => {
    const low = render(false), high = render(true);
    expect(low(320, 112, 32, 16)).not.toEqual(high(320, 112, 32, 16));
    expect(low(304, 128, 16, 16)).not.toEqual(high(304, 128, 16, 16));
    expect(low(96, 239, 160, 144)).toEqual(high(96, 239, 160, 144));
    expect(low(299, 8, 160, 80)).toEqual(high(299, 8, 160, 80));
  });
});
