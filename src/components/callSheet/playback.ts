import type { PublicSnap } from "./filmData";

const clamp = (n: number) => Math.max(0, Math.min(1, n));

export interface SnapTiming {
  intro: number;
  action: number;
  recap: number;
}

/** Speed applies to the recorded movement. The two reading windows use wall-clock time. */
export function snapTiming(snap: PublicSnap | undefined, speed: number, skipHuddle: boolean): SnapTiming {
  const decisive = snap && (
    snap.points > 0 ||
    snap.turnover ||
    snap.credits.some((credit) => credit.stat === "fourthDownAttempts" && credit.value > 0) ||
    (snap.before.down === 4 && snap.after.phase === "final")
  );
  return { intro: skipHuddle ? 300 : 1500, action: 3200 / speed, recap: decisive ? 5000 : 3500 };
}

// Each phase occupies one unit on the transport: 0–1 intro, 1–2 action, 2–3 recap.
// Keeping the position in phase units preserves progress when the viewer changes speed.
export function elapsedAt(position: number, timing: SnapTiming) {
  return clamp(position) * timing.intro + clamp(position - 1) * timing.action + clamp(position - 2) * timing.recap;
}

export function positionAt(elapsed: number, timing: SnapTiming) {
  if (elapsed < timing.intro) return clamp(elapsed / timing.intro);
  const sinceSnap = elapsed - timing.intro;
  if (sinceSnap < timing.action) return 1 + clamp(sinceSnap / timing.action);
  return 2 + clamp((sinceSnap - timing.action) / timing.recap);
}

export function playbackPhase(position: number) {
  return position < 1 ? "intro" : position < 2 ? "action" : "recap";
}

export function recordedFrame(position: number, reducedMotion: boolean) {
  const frame = clamp(position - 1);
  if (!reducedMotion) return frame;
  return frame === 1 ? 1 : frame >= 0.54 ? 0.54 : 0;
}

/** Direct scrubbing selects an actual frame and preserves the full hold at the whistle. */
export function playbackClock(frame: number) {
  return 1 + clamp(frame);
}

/** Still pictures sleep until their next cue. Only moving action needs animation frames. */
export function nextPlaybackCue(position: number, reducedMotion: boolean) {
  if (position < 1) return 1;
  if (position >= 2) return 3;
  if (!reducedMotion) return null;
  return position < 1.54 ? 1.54 : 2;
}

/** Read only control transitions that have already occurred on the recorder. */
export function ballControl(snap: PublicSnap, frame: number) {
  const records = snap.ball.control ?? [];
  let control: (typeof records)[number] | undefined;
  for (const record of records) {
    if (record.t > frame) break;
    control = record;
  }
  return control;
}

export function broadcastCall(snap: PublicSnap, frame: number) {
  const control = ballControl(snap, frame);
  if (frame >= 1) return "Whistle";
  if (!snap.actors.length) return "Stoppage";
  if (control?.kind === "dead") return "Dead ball";
  if (control?.kind === "loose") return "Loose ball";
  if (control?.kind === "flight") return "In flight";
  if (control?.kind === "held" && control.holder) {
    const actor = snap.actors.find((a) => a.id === control.holder);
    if (actor) return `#${actor.number} · ${actor.position}`;
  }
  if (frame === 0) return ["kickoff", "freeKick"].includes(snap.before.phase) ? "On the tee" : "At the line";
  return "Ball in play";
}
