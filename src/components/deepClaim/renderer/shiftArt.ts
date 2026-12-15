/**
 * Original DH Club Night Shift art. All coordinates are integral source pixels.
 * The atlas compiler, canvas fallback and DOM portraits share these primitives.
 * Keep this file self-contained so the compiler never imports live game state.
 */
export type ShiftBlock = readonly [color: string, x: number, y: number, width: number, height: number];
export interface ShiftArt { width: number; height: number; blocks: ShiftBlock[] }
export const SHIFT_ART: Record<string, ShiftArt> = {};
export type RuthPose = 'listening' | 'writing' | 'handover';
export type ShiftProfile = 'jo' | 'wynn' | 'elin' | 'dev';
export function shiftProfile(name: string): ShiftProfile | null {
  const key = name.trim().split(/\s+/, 1)[0]?.toLowerCase();
  return key === 'jo' || key === 'wynn' || key === 'elin' || key === 'dev' ? key : null;
}
export function veteranStripes(level = 1) { return level >= 10 ? 2 : level >= 5 ? 1 : 0; }

type Brush = (color: string, x: number, y: number, width: number, height: number) => void;
function sprite(key: string, width: number, height: number, draw: (p: Brush) => void) {
  const blocks: ShiftBlock[] = [];
  draw((...block) => { blocks.push(block); });
  SHIFT_ART[key] = { width, height, blocks };
}
const ink = '#17191b', coal = '#252624', paper = '#eadcba', brass = '#c49a50', gold = '#ffdb8b', rust = '#a65e3c';
const brow = '#453023', shade = '#49372e', hot = '#ffefb4', wood = '#795539', moss = '#637957';
const looks = {
  ruth: { hair: '#44322c', coat: '#496667', skin: '#c48b66', shadow: '#945f49', light: '#efb98a', trim: '#b86240' },
  jo: { hair: '#37251f', coat: '#a66c43', skin: '#b17450', shadow: '#885039', light: '#d99b6d', trim: '#d3b362' },
  wynn: { hair: '#855637', coat: '#657a82', skin: '#deb186', shadow: '#b37e53', light: '#fad09e', trim: '#c19a58' },
  elin: { hair: '#522f29', coat: '#a6a077', skin: '#d09b75', shadow: '#9f6551', light: '#efc799', trim: '#c1bc93' },
  dev: { hair: '#302a25', coat: '#9a7d60', skin: '#946348', shadow: '#683d30', light: '#c48b5a', trim: '#d1ae62' },
};

function face(p: Brush, who: keyof typeof looks, pose: RuthPose) {
  const f = looks[who], manager = who === 'ruth', reading = pose === 'writing', nod = reading ? 2 : 0;
  p('#212d30', 0, 0, 48, 48); p('#3a4d47', 2, 2, 44, 44);
  p('#526351', 2, 2, 44, 17); p('#65705b', 2, 2, 44, 6);
  for (let i = 0; i < 4; i++) p('#455547', 3, 9 + 4 * i, 42, 1);
  if (manager) {
    p(wood, 38, 4, 7, 20); p(brass, 39, 6, 5, 12); p(hot, 40, 7, 3, 9);
    p(ink, 4, 9 + nod, 12, 13); p(f.hair, 5, 8 + nod, 10, 12); p('#845445', 7, 8 + nod, 6, 2);
    p(rust, 11, 11 + nod, 3, 9);
  }
  p(ink, 5, 39, 38, 9); p(ink, 10, 35, 28, 10); p(ink, 16, 30, 17, 9);
  p(f.coat, 7, 40, 34, 8); p(f.coat, 11, 36, 25, 12); p(f.shadow, 20, 29, 10, 10);
  p('#384135', 11, 42, 4, 6); p('#384135', 33, 42, 4, 6);
  p(paper, 16, 35, 5, 3); p(paper, 18, 38, 5, 3); p(paper, 28, 37, 4, 3);
  p(f.trim, 23, 39, 4, 9); p(gold, 24, 42, 2, 2);
  p(ink, 12, 11 + nod, 25, 15); p(ink, 14, 25 + nod, 21, 7); p(ink, 21, 30 + nod, 11, 5);
  p(f.hair, 13, 10 + nod, 22, 18); p(f.shadow, 17, 15 + nod, 18, 14);
  p(f.skin, 20, 14 + nod, 15, 15); p(f.skin, 21, 28 + nod, 12, 4);
  p(f.light, 25, 17 + nod, 9, 4); p(f.light, 28, 25 + nod, 2, 3);
  p(f.shadow, 14, 23 + nod, 4, 5); p(f.light, 14, 23 + nod, 3, 2);
  p(f.hair, 18, 17 + nod, 2, 9);
  p(f.hair, 21, 21 + nod, 5, 1); p(f.hair, 31, 21 + nod, 4, 1);
  for (const x of [23, 32]) {
    p(ink, x, reading ? 27 : 23, 2, reading ? 1 : 3);
    if (!reading) p(paper, x - 1, 23, 1, 2);
  }
  p(f.shadow, 30, 26 + nod, 2, 2); p(brow, 25, 29 + nod, 6, 1);
  if (pose === 'handover') p(brow, 31, 28, 2, 1);
  if (manager) {
    p(ink, 14, 6 + nod, 19, 7); p(ink, 18, 4 + nod, 11, 3);
    p(f.hair, 15, 7 + nod, 17, 8); p(f.hair, 19, 5 + nod, 10, 5);
    p(f.hair, 16, 13 + nod, 10, 6); p(f.hair, 14, 17 + nod, 6, 5);
    p('#926550', 16, 9 + nod, 6, 2); p('#d6b498', 17, 11 + nod, 3, 7); p('#ba8d73', 20, 11 + nod, 4, 2);
    p('#83614c', 26, 10 + nod, 6, 3); p(f.hair, 30, 11 + nod, 6, 6);
    p(gold, 16, 27 + nod, 2, 2);
    const ly = pose === 'handover' ? 31 : 38;
    p(ink, 26, ly, 18, 17); p(rust, 27, ly + 1, 16, 15);
    p(paper, 29, ly + 1, 13, 14);
    for (let i = 0; i < 4 && ly + 3 + i * 3 < 48; i++) p('#7d866f', 31, ly + 3 + i * 3, 9, 1);
    p(f.skin, 38, ly + 6, 6, 4); p('#c6bf9b', 7, 41, 9, 5);
    if (reading) {
      for (let i = 0; i < 7; i++) p(brass, 22 + i, 35 + i, 2, 2);
      p(f.skin, 19, 39, 7, 6); p(f.light, 20, 39, 6, 2);
    }
  } else {
    p(ink, 10, 12, 29, 7); p(ink, 14, 6, 22, 8); p(ink, 18, 4, 14, 4);
    p(f.trim, 11, 13, 27, 5); p(f.trim, 15, 7, 20, 7); p(f.trim, 19, 5, 12, 4);
    p('#896943', 14, 12, 21, 3); p('#816a43', 26, 6, 3, 8);
    p(hot, 18, 7, 6, 2); p(paper, 12, 15, 18, 1);
    p(ink, 31, 10, 9, 8); p('#737661', 32, 11, 7, 6); p(gold, 34, 11, 5, 5); p(hot, 35, 12, 3, 3);
    if (who === 'jo') {
      // Striped kerchief with its knot visible over the apron.
      p(ink, 8, 20, 8, 6); p(rust, 8, 21, 7, 3); p('#c67e48', 7, 23, 5, 4);
      p(rust, 17, 34, 16, 4); p('#db9259', 18, 35, 14, 1); p('#824532', 25, 38, 6, 2);
      p('#5c3929', 14, 41, 22, 7); p('#81543a', 16, 42, 19, 6);
      p('#67452e', 15, 36, 3, 7); p('#67452e', 31, 36, 3, 7);
      p(gold, 17, 43, 2, 2); p(gold, 31, 43, 2, 2);
      p(rust, 17, 17, 2, 4); p(rust, 20, 17, 2, 4);
    } else if (who === 'wynn') {
      // Steel-blue climbing cap, leather flaps and two brass buckles.
      p('#536c79', 12, 12, 16, 3); p('#839694', 15, 6, 10, 6); p('#d1d1aa', 18, 7, 6, 2);
      p(ink, 9, 18, 9, 10); p('#826144', 10, 18, 7, 9); p(brass, 12, 21, 3, 4);
      p(f.hair, 18, 28, 5, 6); p(f.hair, 21, 31, 11, 4);
      for (const x of [4, 34]) {
        p(shade, x, 33, 11, 15); p('#b38954', x + 1, 34, 9, 6);
        p('#886137', x + 1, 41, 9, 7); p(brass, x + 4, 35, 3, 9); p(gold, x + 4, 39, 3, 2);
      }
    } else if (who === 'elin') {
      // Surveyor's broad brim and two chalk pencils held in a canvas band.
      p(ink, 6, 14, 34, 6); p('#93a581', 7, 15, 24, 4); p(paper, 8, 15, 20, 1);
      p('#3e604f', 16, 10, 10, 5); p(gold, 17, 6, 2, 9); p('#dd7854', 21, 7, 2, 8);
      p('#ffda8a', 20, 26, 2, 1); p('#b2674d', 23, 27, 2, 1);
      for (let i = 0; i < 3; i++) p(f.hair, 10 + i % 2 * 2, 24 + i * 4, 5, 6);
      p(paper, 6, 34, 11, 14); p('#b9b595', 17, 36, 5, 12); p('#547766', 8, 37, 6, 2); p('#547766', 12, 39, 2, 6);
    } else {
      // Brass-rimmed safety goggles with a cool reflection.
      p(ink, 13, 10, 18, 7); p(wood, 14, 11, 16, 5);
      for (const x of [15,23]) {
        p(brass, x, 9, 7, 7); p('#26464c', x + 1, 10, 5, 5);
        p('#9ecfc0', x + 1, 10, 3, 2); p('#639893', x + 4, 12, 2, 2);
      }
      p(f.hair, 18, 27, 4, 7); p(f.hair, 21, 30, 12, 5);
      p(ink, 5, 35, 14, 13); p(brass, 6, 36, 12, 11); p(paper, 8, 38, 8, 7);
      p(rust, 12, 40, 3, 2); p(ink, 11, 42, 2, 2);
    }
  }
}
for (const pose of ['listening','writing','handover'] as const) sprite('face:ruth:' + pose, 48, 48, p => face(p, 'ruth', pose));
for (const profile of ['jo','wynn','elin','dev'] as const) sprite('face:' + profile, 48, 48, p => face(p, profile, 'listening'));

// Compact three-by-five enamel numerals for the office pegs and shaft placards.
const digits = ['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717'];
function numeral(p: Brush, digit: number, x: number, y: number, color: string) {
  for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
    if (Number(digits[digit][row]) & (4 >> col)) p(color, x + col, y + row, 1, 1);
  }
}
for (let digit = 0; digit < 10; digit++) sprite('digit:' + digit, 3, 5, p => numeral(p, digit, 0, 0, paper));

for (const pose of ['listening','writing','handover'] as const) sprite('desk:ruth:' + pose, 24, 32, p => {
  const lean = pose === 'writing' ? 2 : 0;
  p(ink, 4, 14, 11, 16); p('#41706c', 5, 15, 9, 14); p('#79a687', 6, 16, 2, 8);
  p(brow, 4 + lean, 4 + lean, 10, 11); p(brow, 1 + lean, 6 + lean, 5, 5);
  p('#d4a57a', 8 + lean, 7 + lean, 7, 7); p(ink, 12 + lean, 10 + lean, 2, 1);
  p('#ccad8b', 6 + lean, 5 + lean, 2, 6); p(gold, 7 + lean, 12 + lean, 1, 1);
  p(rust, 9, 15, 4, 4); p(paper, 8, 18, 6, 4);
  const raised = pose === 'handover';
  p('#e8b686', 11, raised ? 16 : 21, 7, 3);
  p(paper, 15, raised ? 8 : 20, 8, raised ? 11 : 4);
  p('#7c8f73', 16, raised ? 11 : 21, 5, 1);
  if (lean) p('#72442a', 17, 16, 1, 6);
  p(shade, 1, 24, 23, 8); p(brass, 0, 23, 24, 2); p(wood, 2, 26, 20, 1);
});

for (const state of ['vacant','out','held','returned']) sprite('desk:' + state, 28, 28, p => {
  p(ink, 0, 0, 28, 28); p(shade, 2, 2, 24, 22);
  const lit = state !== 'vacant';
  p(lit ? '#cd8644' : '#364b49', 3, 3, 22, 19);
  p(lit ? '#ffc66e' : '#526762', 4, 3, 18, 7);
  p(wood, 2, 24, 24, 2); p(brass, 1, 26, 26, 1);
  if (state === 'out') {
    p(paper, 2, 3, 5, 10); p(wood, 2, 2, 5, 2);
    for (let i = 6; i < 12; i += 2) p(shade, 3, i, 3, 1);
  } else if (state === 'held') {
    p(ink, 4, 1, 2, 5); p(rust, 2, 5, 6, 9); p(wood, 1, 6, 1, 7);
    p(paper, 4, 6, 2, 4); p(paper, 4, 11, 2, 2);
  } else if (state === 'returned') {
    p(wood, 1, 10, 7, 10); p(brass, 2, 11, 5, 8); p(ink, 1, 13, 7, 1);
    p(gold, 2, 11, 4, 1); p(wood, 4, 12, 1, 7);
  }
  if (!lit) { p(ink, 12, 2, 2, 22); p(ink, 2, 10, 24, 2); }
});

sprite('office:4', 112, 38, p => {
  p(ink, 0, 12, 112, 26); p('#425151', 2, 14, 108, 20);
  p('#2d3636', 6, 6, 100, 11); p('#5b7268', 8, 4, 96, 8);
  p('#bfa66e', 7, 4, 98, 2); p('#899f83', 12, 2, 88, 2);
  p('#688176', 0, 12, 112, 3); p(gold, 0, 15, 112, 1);
  for (let i = 0; i < 8; i++) {
    const x = 6 + i * 13;
    p(ink, x, 18, 10, 12); p('#92a391', x + 1, 19, 8, 10);
    p(paper, x + 1, 19, 8, 2); p('#435d57', x + 4, 21, 2, 9);
    p(brass, x, 34, 2, 2);
  }
  p('#865535', 46, 6, 21, 16); p(brass, 47, 6, 19, 14);
  for (let i = 0; i < 4; i++) p(ink, 50 + i * 4, 9, 2, 8);
});

for (const state of ['vacant','out','held','returned']) for (let n = 1; n <= 4; n++) {
  sprite('peg:' + state + ':' + n, 15, 22, p => {
    const off = state === 'held' ? 2 : 0;
    p(ink, 5, 0, 5, 4); p(brass, 6, 0, 3, 2);
    p(ink, 1 + off, 4, 12, 15);
    const tag = state === 'vacant' ? '#4a5046' : state === 'held' ? '#d88750' : state === 'out' ? '#96c3ab' : '#e4c17e';
    p(tag, 2 + off, 5, 10, 12); p(tag, 2, 12, 10, 6);
    p(paper, 2 + off, 5, 8, 1); numeral(p, n, 5 + off, 8, state === 'vacant' ? paper : ink);
    if (state === 'held') { p(ink, 6, 14, 2, 2); p(rust, 1, 17, 10, 2); }
    if (state === 'out') { p('#276255', 5, 14, 4, 1); p('#276255', 6, 15, 2, 1); }
    if (state === 'returned') { p(wood, 1, 14, 12, 7); p(gold, 1, 14, 12, 1); p(brass, 6, 15, 2, 6); }
  });
}

sprite('apron:crate', 18, 16, p => {
  p(ink, 0, 0, 18, 16); p('#935c38', 1, 1, 16, 14);
  p('#d19952', 1, 1, 16, 3); p(gold, 1, 1, 14, 1);
  p('#c1813c', 1, 13, 16, 2); p(shade, 7, 1, 4, 14);
  p(brass, 8, 5, 2, 4); p(gold, 8, 5, 2, 1);
});
for (let frame = 0; frame < 6; frame++) {
  sprite('door:' + frame, 40, 32, p => {
    p(ink, 0, 0, 40, 32); p('#493329', 2, 3, 36, 28); p('#986336', 4, 6, 32, 18);
    p('#e4aa62', 6, 6, 28, 8); p('#5c3b2a', 18, 5, 3, 21);
    const open = [0, 7, 15, 15, 9, 0][frame];
    for (const x of [2, 21 + open]) {
      p('#855736', x, 3, 17 - open, 26); p('#b77e44', x, 4, 2, 25);
      for (const y of [6, 22]) p(shade, x, y, 17 - open, 3);
    }
    p('#978468', 0, 30, 40, 2);
  });
  for (const load of ['full','empty']) sprite('cart:' + load + ':' + frame, 32, 28, p => {
    if (load === 'full') {
      p(shade, 5, 2, 21, 14); p('#ce974b', 6, 2, 19, 12);
      p(gold, 6, 2, 18, 2); p('#75502f', 14, 2, 4, 9);
    }
    p(ink, 2, 10, 28, 13); p('#714c31', 4, 13, 24, 8); p(brass, 1, 9, 30, 3);
    p('#4e5550', 3, 19, 26, 3); p('#ccd0af', 3, 19, 24, 1);
    for (const x of [8, 24]) {
      p(ink, x - 4, 21, 8, 7); p('#667268', x - 2, 22, 4, 5);
      p(paper, x + [-2,-1,1,1,0,-2][frame], [23,22,23,25,26,25][frame], 2, 1);
      p('#b9ac83', x - 1, 13, 2, 5);
    }
  });
  sprite('scale:' + frame, 20, 27, p => {
    p(shade, 6, 9, 8, 16); p(ink, 3, 0, 14, 14);
    p(brass, 4, 1, 12, 12); p(paper, 5, 2, 10, 10); p(shade, 9, 6, 2, 3);
    p(rust, [6,7,9,12,9,6][frame], 4, 2, 3);
    p(ink, 0, 23, 20, 4); p('#b1bba4', 0, [21,22,23,23,22,21][frame], 20, 2);
  });
  sprite('latch:' + frame, 28, 12, p => {
    p(ink, 0, 0, 28, 4); p('#b5bda0', 0, 0, 28, 1);
    for (const x of [0, 17 + frame * 2]) {
      p(brass, x, 2, 11 - frame * 2, 8); p(shade, x, 8, 11 - frame * 2, 2);
    }
    if (frame < 4) p(hot, 11 - frame * 2, 4, 3, 2);
  });
}

// Overlay only the back and boots. Face, held tools and safety gear remain readable.
sprite('kit:jo', 24, 32, p => {
  p('#6c432c', 8, 20, 8, 6); p('#a76335', 9, 20, 6, 5); p(brass, 10, 21, 4, 1);
});
sprite('kit:wynn', 24, 32, p => {
  p(shade, 1, 14, 8, 13); p('#aa7442', 2, 15, 6, 10); p('#dfab69', 1, 16, 8, 2); p(brass, 4, 18, 2, 7);
});
sprite('kit:elin', 24, 32, p => {
  p(moss, 5, 15, 5, 12); p(paper, 3, 14, 4, 10); p('#e1c585', 5, 14, 2, 10); p(rust, 3, 18, 4, 2);
});
sprite('kit:dev', 24, 32, p => {
  p(ink, 3, 17, 8, 8); p(brass, 4, 18, 6, 6); p(paper, 5, 19, 4, 4); p(rust, 7, 20, 2, 2);
});
for (const [district, tint, highlight] of [
  ['timber', '#68503c', '#b7946c'], ['iron', '#6e4338', '#a9664b'], ['glass', '#44555b', '#92a49d'],
  ['old', '#504b40', '#8f846e'], ['ancient', '#234042', '#6b8a73'],
]) {
  for (let edge = 0; edge < 4; edge++) sprite('trim:' + district + ':' + edge, 16, 16, p => {
    const mark = (x: number, y: number, color: string, w = 1, h = 1) => {
      if (edge === 0) p(color, x, y, w, h);
      if (edge === 1) p(color, 16 - y - h, x, h, w);
      if (edge === 2) p(color, 16 - x - w, 16 - y - h, w, h);
      if (edge === 3) p(color, y, 16 - x - w, h, w);
    };
    mark(0, 0, tint, 16); mark(3, 1, tint, 10);
    if (district === 'timber') { mark(1, 0, highlight, 4); mark(12, 1, highlight, 2); mark(10, 1, wood); }
    if (district === 'iron') { mark(3, 1, highlight, 2); mark(11, 1, highlight, 2); mark(6, 0, shade, 4); }
    if (district === 'glass') { mark(5, 1, highlight, 3); mark(3, 2, highlight, 2); }
    if (district === 'old') { mark(1, 0, highlight, 3); mark(6, 0, ink, 1, 2); mark(11, 0, ink, 1, 2); }
    if (district === 'ancient') { mark(5, 1, highlight, 6); mark(7, 2, tint, 2); }
  });
}
sprite('fault', 16, 16, p => {
  p('#79678b', 2, 9, 4, 1); p('#b7a5d4', 6, 8, 4, 1); p('#79678b', 10, 7, 3, 1);
  p('#b7a5d4', 3, 12, 5, 1);
});
sprite('ruins', 16, 16, p => {
  p('#5a4437', 2, 8, 2, 6); p('#5a4437', 9, 9, 2, 4);
  p('#827662', 1, 10, 11, 1); p('#58574d', 3, 12, 6, 1);
});
sprite('brass:gauge', 16, 16, p => {
  p(ink, 4, 3, 8, 10); p(brass, 4, 4, 8, 8); p(paper, 5, 5, 6, 6);
  p(rust, 8, 6, 2, 3); p(ink, 7, 8, 2, 2);
});
for (const state of ['chalk', 'signed']) sprite('branch:' + state, 16, 16, p => {
  p(ink, 3, 3, 10, 9); p(state === 'signed' ? brass : '#827759', 4, 4, 8, 7);
  p(state === 'signed' ? ink : paper, 5, 6, 5, 1); p(state === 'signed' ? ink : paper, 5, 8, 3, 1);
  p(shade, 7, 12, 2, 3);
});
sprite('journal', 12, 12, p => {
  p(shade, 0, 0, 12, 12); p(paper, 1, 1, 10, 10); p(moss, 3, 3, 6, 1); p(moss, 3, 5, 4, 1);
  p(rust, 5, 0, 2, 3); p(wood, 4, 8, 5, 1);
});
