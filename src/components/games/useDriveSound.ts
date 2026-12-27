import { useCallback, useEffect, useRef, useState } from 'react';

const key = 'dh-games:mute';

// Short filtered noise for a mechanical detent, loading motor and latch.
// No audio context or playback until a member actually uses the drive.
export function useDriveSound() {
  const context = useRef<AudioContext>();
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  });
  const stop = useCallback(() => {
    const audio = context.current;
    context.current = undefined;
    if (audio) void audio.close().catch(() => undefined);
  }, []);
  useEffect(() => {
    const pause = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', pause);
    return () => { document.removeEventListener('visibilitychange', pause); stop(); };
  }, [stop]);
  function play(action: 'step' | 'insert') {
    if (muted || !window.AudioContext || document.hidden) return;
    try {
      const audio = context.current ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume().catch(() => undefined);
      const noise = (delay: number, length: number, pitch: number, volume: number) => {
        const start = audio.currentTime + delay;
        const source = audio.createBufferSource();
        source.buffer = audio.createBuffer(1, Math.ceil(length * audio.sampleRate), audio.sampleRate);
        const samples = source.buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random()*2-1;
        const filter = audio.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(pitch, start);
        filter.frequency.exponentialRampToValueAtTime(pitch * .46, start + length);
        const out = audio.createGain();
        out.gain.setValueAtTime(0, start);
        out.gain.linearRampToValueAtTime(volume, start + length * .14);
        out.gain.exponentialRampToValueAtTime(.0001, start + length);
        source.connect(filter).connect(out).connect(audio.destination);
        source.start(start);
      };
      noise(0, .065, 1950, .17);
      if (action === 'insert') {
        noise(.32, .62, 810, .14);
        noise(.94, .08, 2400, .22);
        noise(.99, .18, 415, .38);
      }
    } catch { /* Audio availability never gates a launch. */ }
  }
  function toggle() {
    if (!muted) stop();
    setMuted(!muted);
    try { localStorage.setItem(key, muted ? '0' : '1'); } catch { /* Private browsing. */ }
  }
  return { muted, play, toggle, stop };
}
