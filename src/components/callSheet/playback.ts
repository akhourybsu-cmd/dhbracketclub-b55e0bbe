import type { PublicSnap } from "./filmData";

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Pause on the formation and finished spot while keeping the official tracking clock linear. */
export function recordedFrame(clock: number, skipHuddle: boolean, reducedMotion: boolean) {
  const opening = skipHuddle ? 0 : 0.085;
  if (reducedMotion) return clock >= 0.8 ? 1 : clock >= playbackClock(0.54, skipHuddle) ? 0.54 : 0;
  return clamp((clock - opening) / (0.8 - opening));
}

/** Direct scrubbing selects an actual frame, independently of the transport speed and holds. */
export function playbackClock(frame: number, skipHuddle: boolean) {
  const opening = skipHuddle ? 0 : 0.085;
  return opening + clamp(frame) * (0.8 - opening);
}

/** A still picture can sleep until its next cue. A moving play follows the display clock. */
export function nextPlaybackCue(clock: number, skipHuddle: boolean, reducedMotion: boolean) {
  const firstCue = playbackClock(reducedMotion ? 0.54 : 0, skipHuddle);
  if (clock < firstCue) return firstCue;
  if (clock >= 0.8) return 1;
  return reducedMotion ? 0.8 : null;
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
