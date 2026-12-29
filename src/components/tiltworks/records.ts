import type { Game } from "@/lib/tiltworks/types";

export interface Preferences {
  muted: boolean;
  volume: number;
  haptics: boolean;
  contrast: boolean;
  reduced: boolean;
  subdued: boolean;
  guides: boolean;
  height: number;
  reach: number;
  nudge: "off" | "above" | "lower";
}

export const initialPreferences: Preferences = {
  muted: false, volume: .65, haptics: false, contrast: false, reduced: false,
  subdued: false, guides: false, height: 60, reach: 0, nudge: "above",
};

const settingsKey = "dh:tiltworks:settings:v1";
const clamp = (n: unknown, lo: number, hi: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;

export function loadPreferences(): Preferences {
  try {
    const prefs = JSON.parse(localStorage.getItem(settingsKey) ?? "{}");
    const volume = clamp(prefs.volume, 0, 1, initialPreferences.volume);
    return {
      muted: prefs.muted === true || volume === 0, haptics: prefs.haptics === true, reduced: prefs.reduced === true,
      contrast: prefs.contrast === true, subdued: prefs.subdued === true, guides: prefs.guides === true,
      volume,
      height: clamp(prefs.height, 45, 70, initialPreferences.height),
      reach: clamp(prefs.reach, -12, 12, initialPreferences.reach),
      nudge: prefs.nudge === "off" || prefs.nudge === "lower" ? prefs.nudge : "above",
    };
  } catch {
    return { ...initialPreferences };
  }
}

export function savePreferences(prefs: Preferences) {
  try {
    localStorage.setItem(settingsKey, JSON.stringify(prefs));
  } catch { /* Settings remain in memory for this session. */ }
}

export const bestKey = (member: string, club: string, cabinet: string, version: number) =>
  "dh:tiltworks:best:" + [member, club, cabinet, version].map(String).map(encodeURIComponent).join(":");

export function bestOnDevice(key: string) {
  try {
    const score = Number(localStorage.getItem(key));
    return Number.isSafeInteger(score) && score > 0 ? score : 0;
  } catch { return 0; }
}

type FinishedGame = Pick<Game, "mode" | "phase" | "recovered" | "score">;

export function recordResult(key: string, game: FinishedGame, debug: boolean) {
  const best = bestOnDevice(key);
  if (game.mode !== "standard" || game.phase !== "results" || game.recovered || debug ||
      !Number.isSafeInteger(game.score) || game.score <= best) return { best, saved: false, error: false };
  try {
    localStorage.setItem(key, String(game.score));
    return { best: game.score, saved: true, error: false };
  } catch {
    return { best, saved: false, error: true };
  }
}
