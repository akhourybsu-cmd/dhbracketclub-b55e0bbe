import { activeShifts } from '@/lib/deepClaim/crewPresentation';
import type { DeepClaimPoint, DeepClaimSnapshot, DeepClaimTile, DeepClaimWorld } from '@/lib/deepClaim/types';
import { BUILDING_ART } from './artManifest';
import { nightSprite } from './nightAtlas';
import { paintLamp } from './frontierScene';

export interface NightLandmarks {
  prospectPins?: readonly (DeepClaimPoint & { name: string })[];
  namedBranch?: DeepClaimPoint & { name: string };
  shiftName?: string;
  lastLanding?: { depth: number; crew: string };
}
export interface TransferCue { id: string; units: number }
export type District = 'timber' | 'iron' | 'glass' | 'old' | 'ancient';
const names = { timber: 'Timber Cut', iron: 'Iron Steps', glass: 'Glass Fault', old: 'Old Works', ancient: 'Ancient Deep' };
export const district = (y: number): District => y < 50 ? 'timber' : y < 150 ? 'iron' : y < 300 ? 'glass' : y < 600 ? 'old' : 'ancient';
export const districtName = (y: number) => y < 1 ? 'The Yard' : names[district(y)];
type Canvas = CanvasRenderingContext2D;
type Peg = 'vacant' | 'held' | 'returned' | 'out';
export type Light = 'day' | 'dusk' | 'night';

function lightAt(s: DeepClaimSnapshot): Light {
  if (!s.company) return 'day';
  try {
    const hour = Number(new Intl.DateTimeFormat('en-US', { hourCycle: 'h23', hour: '2-digit', timeZone: s.company.timezone }).format(Date.parse(s.server_now)));
    if (hour >= 20 || hour < 5) return 'night';
    return hour < 8 || hour >= 17 ? 'dusk' : 'day';
  } catch { return 'day'; }
}

/** Slots show who's out. A returned crate is a reminder, never another busy worker. */
export function yardState(snapshot: DeepClaimSnapshot) {
  const jobs = activeShifts(snapshot.expeditions);
  const staged = snapshot.expeditions.filter(job => job.status === 'ready' && Object.values(job.cargo ?? {}).some(value => value > 0));
  const office = snapshot.management;
  const status = office?.order?.status;
  const held = status === 'held';
  const pegs: Peg[] = [];
  for (let i = 0; i < Math.min(4, snapshot.company?.crew_slots ?? 0); i++) {
    if (i < jobs.length) pegs.push('out');
    else if (held && i === jobs.length) pegs.push('held');
    else if (i - jobs.length - Number(held) < staged.length) pegs.push('returned');
    else pegs.push('vacant');
  }
  const arrivals = jobs.filter(job => job.stage === 'travel').map(job => Date.parse(job.started_at));
  return {
    pegs, staged: staged.length, staffed: (office?.manager_level ?? 0) > 0,
    desk: held ? 'held' : status === 'working' || status === 'wrapping' ? 'out' : staged.length ? 'returned' : 'vacant',
    departures: arrivals.length ? Math.max(...arrivals) : null,
    journal: office?.stories?.journal?.status === 'kept' || snapshot.discoveries?.some(entry => entry.kind === 'survey_journal' && entry.status === 'kept'),
    light: lightAt(snapshot),
  } as const;
}

export interface DistrictCell {
  name: District;
  edges: number;
  disconnected: boolean;
  mainLanding: boolean;
  branch: boolean;
}
const worlds = new WeakMap<DeepClaimTile[], WeakMap<DeepClaimTile, DistrictCell>>();
/** Traverse only disclosed cells, once per immutable terrain revision. Match the
 * dispatcher's open-cell rule. Missing and unexcavated neighbors never get art. */
export function indexDistricts(world: DeepClaimWorld) {
  const previous = worlds.get(world.tiles);
  if (previous) return previous;
  const index = new WeakMap<DeepClaimTile, DistrictCell>();
  const width = world.width, offsets = [-width, 1, width, -1];
  const open = new Set([48]);
  for (const tile of world.tiles) if (!tile.remaining) open.add(tile.y * width + tile.x);
  const reached = new Set([48]), queue = [48];
  for (let i = 0; i < queue.length; i++) {
    const key = queue[i], x = key % width;
    for (const step of offsets) {
      if ((x === 0 && step === -1) || (x === width - 1 && step === 1)) continue;
      const next = key + step;
      if (!reached.has(next) && open.has(next)) { reached.add(next); queue.push(next); }
    }
  }
  for (const tile of world.tiles) {
    if (tile.terrain !== 'excavated') continue;
    const key = tile.y * width + tile.x;
    const edges = Number(!open.has(key - width)) | Number(tile.x === width - 1 || !open.has(key + 1)) * 2
      | Number(!open.has(key + width)) * 4 | Number(tile.x === 0 || !open.has(key - 1)) * 8;
    index.set(tile, {
      name: district(tile.y), edges, disconnected: !reached.has(key),
      mainLanding: tile.x === 48 && tile.y > 0 && tile.y % 10 === 0 && reached.has(key) && (edges & 5) !== 5,
      branch: Math.abs(tile.x - 48) === 1 && reached.has(key) && reached.has(tile.y * width + 48),
    });
  }
  worlds.set(world.tiles, index);
  return index;
}

const pixel = (c: Canvas, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h);
};
function plate(c: Canvas, n: number, x: number, y: number) {
  const number = String(n);
  pixel(c, '#151d20', x, y, number.length * 4 + 3, 9);
  pixel(c, '#ad8e53', x, y, number.length * 4 + 3, 1);
  for (let i = 0; i < number.length; i++) nightSprite(c, 'digit:' + number[i], x + 2 + 4 * i, y + 2);
}

/** Cached district edge trim never appears on unmined ore or on undisclosed ground. */
export function paintDistrictTrim(c: Canvas, info: DistrictCell, tile: DeepClaimTile, x: number, y: number) {
  for (let edge = 0; edge < 4; edge++) if (info.edges & (1 << edge)) nightSprite(c, 'trim:' + info.name + ':' + edge, x, y);
  if (info.name === 'glass' && tile.formation === 'crystal_cavern') nightSprite(c, 'fault', x, y);
  if (info.name === 'old' && tile.formation === 'ruins') nightSprite(c, 'ruins', x, y);
  if (info.disconnected) {
    for (let i = 0; i < 4; i++) {
      // Three stepped marks break the contour of each exposed face.
      for (let a = 1; a < 14; a += 5) if (info.edges & (1 << i)) {
        const horizontal = i % 2 === 0, edge = i === 0 || i === 3 ? 0 : 15;
        pixel(c, '#efae74', x + (horizontal ? a : edge), y + (horizontal ? edge : a), horizontal ? 3 : 1, horizontal ? 1 : 3);
      }
    }
  }
}

export function paintLandmark(c: Canvas, cell: DistrictCell, tile: DeepClaimTile, branch: NightLandmarks['namedBranch']) {
  const x = tile.x * 16, y = tile.y * 16;
  if (cell.disconnected) return;
  if (cell.mainLanding) plate(c, tile.y, x + (tile.y < 10 ? 4 : tile.y < 100 ? 2 : 0), y + 4);
  else if (branch && branch.x === tile.x && branch.y === tile.y) nightSprite(c, 'branch:signed', x, y);
  else if (cell.branch && (cell.edges & 1)) nightSprite(c, 'branch:chalk', x, y);
  else if (tile.x === 48 && tile.y % 10 === 5 && cell.name === 'ancient') nightSprite(c, 'brass:gauge', x, y);
}

type Yard = ReturnType<typeof yardState>;
export function paintShiftOffice(c: Canvas, state: Yard, landmarks: NightLandmarks, now: number, motion: boolean) {
  const x = BUILDING_ART.mine_office.x * 16;
  const desk = state.staffed ? state.desk : 'vacant';
  nightSprite(c, 'desk:' + desk, x + 11, -54);
  if (state.staffed) {
    if (desk === 'vacant') pixel(c, '#c4a05c', x + 14, -51, 22, 19);
    const pose = desk === 'out' ? 'writing' : desk === 'held' || desk === 'returned' ? 'handover' : 'listening';
    nightSprite(c, 'desk:ruth:' + pose, x + 13, -57);
    if (motion && pose === 'writing') pixel(c, '#f2d490', x + 29, -38 + Math.floor(now / 280) % 2, 7, 2);
    paintLamp(c, x + 9, -34, '#ffb852', 9);
  }
  pixel(c, '#302b26', x + 40, -54, 64, 27);
  pixel(c, '#8b6943', x + 41, -53, 62, 3);
  const drop = motion && state.departures ? Math.max(0, Math.min(1, 1 - (now - state.departures) / 250)) : 0;
  for (const [i, peg] of state.pegs.entries()) {
    nightSprite(c, 'peg:' + peg + ':' + (i + 1), x + 42 + i * 15, -50 - (peg === 'out' ? drop * 6 : 0));
  }
  if (state.journal) nightSprite(c, 'journal', x + 44, -25);
  if (landmarks.shiftName) {
    pixel(c, '#462f21', x + 29, -63, 54, 9);
    pixel(c, '#deb16a', x + 30, -62, 52, 7);
    c.save(); c.font = 'bold 6px monospace'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#2f221e';
    c.fillText(landmarks.shiftName, x + 56, -58, 48); c.restore();
  }
}

export const TRANSFER_MS = 900;
export function paintDelivery(c: Canvas, state: Yard, elapsedMs: number) {
  const x = BUILDING_ART.warehouse.x * 16;
  const receiving = elapsedMs >= 0 && elapsedMs < TRANSFER_MS;
  const frame = receiving ? Math.floor(elapsedMs / (TRANSFER_MS / 6)) : 0;
  nightSprite(c, 'door:' + frame, x + 52, -32);
  nightSprite(c, 'scale:' + frame, x - 12, -29);
  if (receiving) {
    nightSprite(c, 'cart:' + (frame < 3 ? 'full' : 'empty') + ':' + frame, x - 48 + [0, 36, 66, 66, 35, 0][frame], -31);
    if (frame === 3) nightSprite(c, 'apron:crate', x + 58, -22);
    if (frame >= 4) paintLamp(c, x + 96, -27, '#a0d48a', 13);
  }
  if (state.staged > 0) {
    nightSprite(c, 'apron:crate', x + 93, -18);
    if (state.staged > 1) nightSprite(c, 'apron:crate', x + 101, -33);
    plate(c, state.staged, x + 98, -14);
  }
}

export function paintCage(c: Canvas, state: Yard, landing: NightLandmarks['lastLanding'], now: number, motion: boolean) {
  if (state.departures != null && motion && now >= state.departures && now < state.departures + 900) {
    nightSprite(c, 'latch:' + Math.min(5, Math.floor((now - state.departures) / 150)), 48 * 16 - 14, -13);
  }
  if (landing && landing.depth >= 600) plate(c, landing.depth, 48 * 16 - 7, -45);
}

/** Window lights are restricted to built floors. No upgrade is implied by the night palette. */
export function paintBunkLights(c: Canvas, level: number) {
  const x = BUILDING_ART.workers_quarters.x * 16;
  for (let room = 0; room < 5; room++) {
    if (room !== 2) pixel(c, '#ffc978', x + 16 + room * 27, -26, 4, 10);
    if (level >= 2) pixel(c, '#ffdf9b', x + 23 + room * 27, -51, 4, 10);
  }
}
