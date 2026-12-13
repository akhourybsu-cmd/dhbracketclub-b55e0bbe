import type Phaser from 'phaser';
import type { BattleState } from '../types';
import { battleSceneUrl } from '../assets';

/** The geometry is immediately playable, including when the optional plate is offline. */
export function mountBattleBackdrop(scene: Phaser.Scene, stage: Phaser.GameObjects.Graphics, id: BattleState['id'], harbor: boolean) {
  paintBattleStage(stage, id === 'chamber-boss', harbor);
  const key = `ms:backdrop:${id}`;
  const canvas = scene.game.canvas;
  let plate: Phaser.GameObjects.Image | undefined;
  let loading: HTMLImageElement | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const stopLoading = () => {
    clearTimeout(timeout);
    timeout = undefined;
    if (!loading) return;
    loading.onload = loading.onerror = null;
    loading = undefined;
  };
  const cancel = () => {
    const pending = loading;
    stopLoading();
    pending?.removeAttribute('src');
  };
  const show = () => {
    plate = scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(160, 144).setDepth(stage.depth);
    stage.setVisible(false);
    canvas.dataset.battleBackdrop = id;
  };
  stage.once('destroy', () => {
    cancel();
    plate?.destroy();
    delete canvas.dataset.battleBackdrop;
  });
  if (scene.textures.exists(key)) {
    show();
    return;
  }
  loading = new Image();
  loading.onload = () => {
    if (loading?.naturalWidth === 640 && loading.naturalHeight === 576 && scene.textures.addImage(key, loading)) show();
    stopLoading();
  };
  loading.onerror = stopLoading;
  timeout = setTimeout(cancel, 12_000);
  loading.src = battleSceneUrl(id);
}

/** The rear landing, flooded channel and near landing share a receding waterline. */
export function paintBattleStage(stage: Phaser.GameObjects.Graphics, boss: boolean, harbor: boolean) {
  const rect = (color: number, x: number, y: number, w: number, h: number) => {
    stage.fillStyle(color).fillRect(x, y, w, h);
  };
  const deep = boss ? 0x242131 : harbor ? 0x33595d : 0x20363c;
  const wall = boss ? 0x484052 : harbor ? 0x718b86 : 0x435c5b;
  const edge = boss ? 0x807083 : harbor ? 0xbaab87 : 0x81918a;
  const water = boss ? 0x393447 : harbor ? 0x477a7b : 0x304f53;
  const deck = boss ? 0x625669 : harbor ? 0x94765a : 0x596f6c;
  rect(deep, 0, 0, 160, 144);
  if (harbor && !boss) {
    rect(0xa1b9aa, 0, 0, 160, 31);
    for (const [x, y, w] of [[0, 19, 26], [29, 21, 18], [52, 15, 23], [80, 23, 25], [110, 17, 40]]) rect(wall, x, y, w, 31 - y);
    rect(edge, 0, 31, 160, 2);
  } else {
    rect(wall, 0, 0, 160, 32);
    // Recessed stone arches have stepped crowns, lit voussoirs and shared piers.
    for (const x of [-13, 30, 73, 116]) {
      rect(edge, x + 8, 5, 16, 2);
      rect(deep, x + 7, 8, 18, 24);
      rect(deep, x + 3, 11, 26, 21);
      rect(deep, x, 16, 32, 16);
      rect(edge, x - 2, 16, 2, 15);
      rect(wall, x + 12, 16, 1, 16);
    }
    rect(deep, 0, 32, 160, 3);
  }
  rect(water, 0, 35, 160, 109);
  for (const [x, y, w] of [[4, 42, 16], [46, 39, 7], [63, 48, 13], [10, 61, 9], [116, 88, 18], [95, 99, 11], [145, 83, 8]]) rect(wall, x, y, w, 1);
  // Offset stone courses create a shelf edge that turns toward the viewer.
  const landing = (x: number, y: number, width: number, near: boolean) => {
    for (let course = 0; course < 4; course++) {
      rect(deep, x - course * 4 + 2, y + course * 3 + 6, width + course * 5, 6);
      rect(wall, x - course * 4, y + course * 3 + 2, width + course * 5, 6);
      rect(deck, x - course * 4, y + course * 3, width + course * 5, 3);
    }
    rect(edge, x - 12, y + 11, width + 15, 1);
    for (let joint = x + 5; joint < x + width; joint += near ? 22 : 15) rect(deep, joint, y + 13, 1, 4);
  };
  landing(89, 57, 72, false);
  landing(-2, 88, 81, true);
  rect(deep, 0, 115, 160, 29);
  rect(wall, 0, 115, 160, 2);
  for (const [x, y, w] of [[99, 64, 34], [104, 63, 24], [26, 95, 39], [30, 94, 30]]) rect(deep, x, y, w, 2);
  if (boss) {
    for (const [x, y, w, h] of [[82, 0, 2, 7], [80, 6, 2, 6], [78, 10, 2, 5], [80, 15, 2, 4], [76, 14, 2, 3]]) rect(0xaa89ac, x, y, w, h);
  }
}

// Plate coordinates, in 640 x 576 source pixels. Little paths of reflected
// light lead back to the brass lantern, open gates or split in the masonry.
const reflectedLight = {
  'gleamwing-encounter': { tint: 0xffcb70, streaks: [[120, 284], [114, 302], [131, 329], [335, 270], [360, 303], [348, 344]] },
  'passage-encounter': { tint: 0xaff4f1, streaks: [[218, 257], [213, 274], [232, 300], [203, 320], [381, 327], [398, 376]] },
  'chamber-boss': { tint: 0xedc6ff, streaks: [[350, 242], [336, 263], [356, 284], [341, 304], [364, 341], [347, 375]] },
} as const;

/** One quiet environmental layer below the techniques. Tied to the battle
 * clock so opening Start freezes the wavelets and resuming never jumps. */
export function paintBattleAmbience(
  g: Pick<Phaser.GameObjects.Graphics, 'fillStyle' | 'fillRect'>, id: BattleState['id'], elapsedMs: number, reduced: boolean,
) {
  if (reduced) return;
  const { tint, streaks } = reflectedLight[id];
  const pixel = (x: number, y: number, w: number, h: number, alpha: number) => {
    g.fillStyle(tint, alpha);
    g.fillRect(Math.round(x) / 4, Math.round(y) / 4, w / 4, h / 4);
  };
  // Deliberately animate the far field on a lower cadence than the action.
  const step = Math.floor(elapsedMs / 90);
  for (let i = 0; i < streaks.length; i++) {
    const [x, y] = streaks[i];
    const phase = ((step + 13 * i) % 36) / 36;
    const strength = Math.sin(Math.PI * phase);
    const drift = (phase - .5) * (i % 2 ? 32 : -24);
    pixel(x + drift, y + strength * 2, 4 + Math.round(strength * 18), 2, strength * .39);
    pixel(x + drift + 13, y + strength * 2 + 4, 8, 1, strength * .3);
  }
  if (id === 'passage-encounter') {
    // Droplets coming through the slotted gate under the wharf.
    for (let i = 0; i < 4; i++) {
      const fall = (i * 5 + step) % 14;
      const x = 191 + i * 16;
      if (fall < 9) pixel(x, 221 + .25 * fall * fall, 2, 4, .55);
      else pixel(x - fall + 7, 244, (fall - 7) * 2, 2, (14 - fall) / 12);
    }
  } else {
    // Drifting motes in the light of the lamp or the seam above the pool.
    const lamp = id === 'gleamwing-encounter';
    for (let i = 0; i < 5; i++) {
      const phase = ((step + i * 17) % 53) / 53;
      const x = (lamp ? 95 : 300) + i * 18 + Math.sin(phase * Math.PI * 2) * 6;
      const y = (lamp ? 177 : 218) - phase * (lamp ? 90 : 118);
      const alpha = Math.sin(phase * Math.PI) * .72;
      pixel(x, y, 3, 3, alpha);
      pixel(x + 1, y - 2, 1, 7, alpha * .6);
    }
  }
}
