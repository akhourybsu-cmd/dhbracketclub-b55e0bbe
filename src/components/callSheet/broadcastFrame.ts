import { stadiumX, trackAt, type PublicSnap } from "./filmData";
import { ballControl } from "./playback";

type Spot = [number, number];
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// A soft camera dead zone absorbs backfield adjustments, but the distance from
// the center is bounded even on an end-to-end return. This is a pure projection
// of the current frame. Pausing, seeking and changing speed give the same view.
function follow(start: number, at: number, radius: number) {
  const delta = at - start;
  return at - delta / Math.hypot(1, delta / radius);
}
export function broadcastCamera(snap: PublicSnap, ball: Spot | null, aspect: number, wide: boolean) {
  const width = wide ? Math.max(126, 64 * aspect) : clamp(aspect * 44, 50, 103);
  const height = width / aspect;
  const los = stadiumX(snap.before, snap.before.yard);
  const start = los + snap.before.direction * width * 0.09;
  const x = follow(start, ball?.[0] ?? los, width * 0.17);
  const y = follow(26.65, ball?.[1] ?? 26.65, height * 0.21);
  return [
    wide ? 50 - width / 2 : clamp(x - width / 2, -13, 113 - width),
    wide || height > 75 ? 26.65 - height / 2 : clamp(y - height / 2, -height * 0.17, 53.3 - height * 0.83),
    width,
    height,
  ];
}

export function ballFrame(snap: PublicSnap, fraction: number) {
  const ball = trackAt(snap.ball.path, fraction);
  const control = ballControl(snap, fraction);
  // Never use ball.carrier here. That is the FINAL carrier, including on picks.
  const holder = control?.kind === "held" ? snap.actors.find((a) => a.id === control.holder) : undefined;
  const direction = holder && holder.side !== snap.before.offense ? -snap.before.direction : snap.before.direction;
  let tail: Spot | null = null, lift = 0;
  if (ball && control?.kind === "flight") {
    const end = snap.ball.control?.find((c) => c.t > control.t)?.t ?? 1;
    const progress = (fraction - control.t) / (end - control.t);
    lift = Math.sin(Math.PI * progress);
    tail = trackAt(snap.ball.path, Math.max(control.t, fraction - 0.042));
  }
  return { ball, control, holder, direction, lift, tail };
}
