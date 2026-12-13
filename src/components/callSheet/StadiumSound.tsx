import { useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useSoundSettings } from "@/hooks/useSoundSettings";
import { StadiumAudio } from "./stadiumAudio";
import { StadiumContext } from "./useFilmSound";

const volumeKey = "csf:film:audioLevel";
const enabledKey = "csf:sound";
const defaultVolume = 0.28;

function preference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: number | boolean) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // A private browsing session can still control the mixer.
  }
}
function readMix() {
  const volume = Number(preference(volumeKey) ?? defaultVolume);
  const level = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : defaultVolume;
  return { level, enabled: preference(enabledKey) !== "false" && level > 0 };
}

// Radix portals are outside the main shell. Keep capture scoped to this game's
// surfaces, including their keyboard-triggered controls.
const surfaces = ".csf-shell, .csf-opening-screen, .csf-game-menu, .csf-office-dialog, .cs-library-dialog, .csf-lock-review";

export function StadiumSoundProvider({ children }: { children: ReactNode }) {
  const { settings } = useSoundSettings();
  const [audio] = useState(() => new StadiumAudio());
  const [{ level, enabled }, setMix] = useState(readMix);
  const available = settings.master && Object.values(settings.categories).some(Boolean);

  useLayoutEffect(() => {
    audio.configure(settings, enabled && available ? level : 0);
  }, [audio, settings, level, enabled, available]);

  useEffect(() => {
    function click(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest(surfaces)) return;
      const control = target.closest("button, summary, [role=button], [role=tab], input[type=checkbox]");
      if (!control || control.matches(":disabled,[aria-disabled=true],[data-csf-sound]")) return;
      audio.unlock();
      if (control.closest("nav, .csf-office-tabs, .cs-index-list") || control.matches("summary, [aria-haspopup=dialog]")) {
        audio.play("page");
      } else {
        audio.play(control.matches(".cs-primary,.csf-primary,.csf-film-primary") ? "stamp" : "key");
      }
    }
    function keydown(event: KeyboardEvent) {
      if (event.key === " " && event.target instanceof Element && event.target.matches(".csf-shell .csf-film")) {
        audio.unlock();
      }
    }
    function visibility() {
      if (document.hidden) audio.close();
    }
    function storage(event: StorageEvent) {
      if (event.key === volumeKey || event.key === enabledKey || event.key === null) setMix(readMix());
    }
    document.addEventListener("click", click, true);
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("storage", storage);
    return () => {
      document.removeEventListener("click", click, true);
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("storage", storage);
      audio.close();
    };
  }, [audio]);

  function change(next: boolean, volume: number) {
    if (!available) return;
    setMix({ enabled: next, level: volume });
    remember(enabledKey, next);
    remember(volumeKey, volume);
    audio.configure(settings, next ? volume : 0);
    if (next) {
      audio.unlock();
      if (!enabled) audio.play("key");
    }
  }
  return (
    <StadiumContext.Provider value={{
      audio, available, enabled: enabled && available, level,
      toggle: () => change(!enabled, level || defaultVolume),
      setLevel: value => change(value > 0, value),
    }}>
      {children}
    </StadiumContext.Provider>
  );
}

export function StadiumSoundButton() {
  const sound = useContext(StadiumContext);
  if (!sound || typeof AudioContext === "undefined") return null;
  const label = !sound.available ? "Muted in DH Club sound settings" : sound.enabled ? "Mute Call Sheet" : "Unmute Call Sheet";
  return (
    <button type="button" data-csf-sound="" aria-label="Sound" title={label}
      disabled={!sound.available} aria-pressed={sound.enabled} onClick={sound.toggle}>
      {sound.enabled ? <Volume2 size={17} aria-hidden /> : <VolumeX size={17} aria-hidden />}
      <span>Sound</span>
    </button>
  );
}

export function StadiumSoundControls() {
  const sound = useContext(StadiumContext);
  if (!sound || typeof AudioContext === "undefined") return null;
  return (
    <>
      <StadiumSoundButton />
      <label>
        {sound.available ? "Game volume" : "Muted in DH Club"}
        <input type="range" min="0" max="1" step=".01" value={sound.level}
          disabled={!sound.available} onChange={(event) => sound.setLevel(event.target.valueAsNumber)} />
      </label>
    </>
  );
}
