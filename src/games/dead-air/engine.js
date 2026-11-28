export const WIDTH = 320;
export const HEIGHT = 180;
export const STEP = 1 / 60;
export const SPEED = 88;
export const JUMP = 158;
export const GRAVITY = 440;

export const platforms = [
  { x: 0, end: 64, y: 126, feed: 'both' },
  { x: 64, end: 122, y: 126, feed: 'house' },
  { x: 162, end: 208, y: 114, feed: 'tape' },
  { x: 224, end: 320, y: 126, feed: 'both' },
];

export const activePlatforms = feed => platforms.filter(p => p.feed === 'both' || p.feed === feed);
const overlaps = (x, p) => x + 3.5 > p.x && x - 3.5 < p.end;
const onTop = (x, y, p) => overlaps(x, p) && Math.abs(y - p.y) < 0.05;
const supportAt = (s, feed) => activePlatforms(feed).some(p => onTop(s.x, s.y, p));
const spawnX = { entrance: 31, mark: 110, booth: 250 };

export function makeRoom(checkpoint = 'entrance') {
  if (!Object.prototype.hasOwnProperty.call(spawnX, checkpoint)) checkpoint = 'entrance';
  return { x: spawnX[checkpoint], y: 126, vy: 0, facing: 1, feed: 'house', grounded: true,
    grace: 0.1, buffered: 0, checkpoint, misses: 0, onCamera: false, guided: false, guideSwitched: false };
}

export function tune(s) {
  const next = s.feed === 'house' ? 'tape' : 'house';
  const inside = activePlatforms(next).some(p => p.feed !== 'both' && overlaps(s.x, p) && s.y > p.y + 0.05 && s.y - 16 < p.y + 5);
  if (inside) return 'blocked';
  s.feed = next;
  if (s.grounded && !supportAt(s, next)) {
    s.grounded = false;
    s.grace = 0;
  }
  return next;
}

export function jump(s, assist = false) {
  s.buffered = 0.11;
  if (assist && s.grounded && s.feed === 'house' && s.x >= 105 && s.x <= 122) {
    s.guided = true;
    s.guideSwitched = false;
  } else if (assist && s.grounded && s.feed === 'tape' && s.y === 114) {
    s.guided = true;
    s.guideSwitched = true;
  }
}

export function tick(s, axis, dt = STEP) {
  const events = [];
  if (s.buffered > 0 && (s.grounded || s.grace > 0)) {
    s.vy = -JUMP;
    s.grounded = false;
    s.grace = 0;
    s.buffered = 0;
    events.push('jump');
  }
  s.buffered = Math.max(0, s.buffered - dt);
  if (s.guided) {
    axis = 1;
    if (!s.guideSwitched && s.vy >= 0) {
      s.guideSwitched = true;
      if (s.feed === 'house') events.push(tune(s));
    }
  }
  if (axis) s.facing = Math.sign(axis);
  s.x = Math.max(4, Math.min(WIDTH - 4, s.x + axis * SPEED * dt));
  const previousY = s.y;
  s.vy += GRAVITY * dt;
  s.y += s.vy * dt;
  const floor = activePlatforms(s.feed).find(p => overlaps(s.x, p) && s.vy >= 0 && previousY <= p.y + 0.05 && s.y >= p.y);
  if (floor) {
    s.y = floor.y;
    s.vy = 0;
    s.grounded = true;
    s.grace = 0.1;
    s.guided = false;
    if (floor.feed === 'tape' && !s.onCamera) {
      s.onCamera = true;
      events.push('camera');
    }
    if (floor.x === 224 && s.checkpoint !== 'booth') {
      s.checkpoint = 'booth';
      events.push('booth');
    } else if (floor.feed === 'house' && s.x >= 105 && s.checkpoint === 'entrance') {
      s.checkpoint = 'mark';
      events.push('mark');
    }
  } else {
    s.grounded = false;
    s.grace = Math.max(0, s.grace - dt);
  }
  if (s.y > HEIGHT + 6) {
    const { checkpoint, misses, onCamera } = s;
    Object.assign(s, makeRoom(checkpoint), { misses: misses + 1, onCamera });
    events.push('fall');
  }
  return events;
}

export function interaction(s) {
  if (!s.grounded) return 'none';
  if (s.x >= 259) return s.feed === 'house' ? 'master' : 'empty';
  if (s.x <= 61) return 'monitor';
  if (s.feed === 'tape' && s.x > 157 && s.x < 213) return 'camera';
  return 'none';
}
