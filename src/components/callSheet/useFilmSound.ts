import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import type { PublicSnap } from "./filmData";
import { crossedBeats, filmBeats } from "./filmCues";
import type { playbackPhase } from "./playback";
import type { StadiumAudio } from "./stadiumAudio";

export const StadiumContext = createContext<{
  audio: StadiumAudio;
  enabled: boolean;
  available: boolean;
  level: number;
  toggle(): void;
  setLevel(value: number): void;
} | null>(null);

export function useSheetSound() {
  const audio = useContext(StadiumContext)?.audio;
  return useCallback(() => audio?.play("filed"), [audio]);
}

/** Follow the frames committed by FilmRoom, including its pause, scrubbing and
 * reduced-motion behavior. No concurrent playback clock or delayed callbacks. */
export function useFilmSound(snap: PublicSnap | undefined, replay: number, playing: boolean,
  phase: ReturnType<typeof playbackPhase>, fraction: number) {
  const audio = useContext(StadiumContext)?.audio;
  const beats = useMemo(() => snap ? filmBeats(snap) : [], [snap]);
  const last = useRef({ id: "", frame: -1 });
  useEffect(() => {
    if (!audio || !playing) return;
    audio.playing(true);
    return () => audio.playing(false);
  }, [audio, playing]);

  useEffect(() => {
    if (!snap || !audio) return;
    const id = snap.id + ":" + replay;
    const previous = last.current.id === id ? last.current.frame : -1;
    const frame = phase === "intro" ? -1 : phase === "recap" ? 1 : fraction;
    // Keep the cursor up to date even while paused or muted. A seek must never
    // play the skipped exchanges or a goal the viewer missed.
    last.current = { id, frame };
    if (!playing || frame <= previous) return;
    for (const cue of crossedBeats(beats, previous, frame)) {
      const side = snap.scoringSide ?? (snap.turnover ? snap.after.offense : snap.before.offense);
      audio.play(cue, side === "home");
    }
  }, [audio, snap, replay, fraction, phase, playing, beats]);
}
