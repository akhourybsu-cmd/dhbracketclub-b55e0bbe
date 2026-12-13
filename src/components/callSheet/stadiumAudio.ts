import type { SoundCategory, SoundSettings } from "@/hooks/useSoundSettings";
import type { FilmCue } from "./filmCues";

type Cue = FilmCue | "key" | "page" | "stamp" | "filed";
type Source = OscillatorNode | AudioBufferSourceNode;
interface Voice { channel: SoundCategory; dispose: () => void }

// One noise buffer supplies leather, paper, pad collisions and the stands.
// Varying the band and envelope matters more than a large sample library here.
function makeBuffer(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 71237;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  return buffer;
}

class Mix {
  private readonly output: GainNode;
  private readonly noise: AudioBuffer;
  private readonly voices = new Set<Voice>();
  private readonly crowd: Voice[] = [];
  private offset = 0;

  constructor(readonly ctx: AudioContext, level: number) {
    this.output = ctx.createGain();
    this.output.gain.value = level;
    this.output.connect(ctx.destination);
    this.noise = makeBuffer(ctx);
  }

  volume(level: number) {
    this.output.gain.setTargetAtTime(level, this.ctx.currentTime, 0.012);
  }

  private voice(channel: SoundCategory, source: Source, start: number, level: number, attack: number,
    duration?: number, filter?: BiquadFilterNode) {
    const envelope = this.ctx.createGain();
    const gain = envelope.gain;
    gain.setValueAtTime(0, start);
    gain.linearRampToValueAtTime(level, start + attack);
    if (duration) gain.exponentialRampToValueAtTime(0.0001, start + duration);
    if (filter) source.connect(filter).connect(envelope);
    else source.connect(envelope);
    envelope.connect(this.output);
    const voice = {
      channel,
      dispose: () => {
        if (!this.voices.delete(voice)) return;
        source.onended = null;
        source.stop();
        source.disconnect();
        filter?.disconnect();
        envelope.disconnect();
      },
    };
    source.onended = voice.dispose;
    this.voices.add(voice);
    if ("buffer" in source) {
      this.offset = (this.offset + 0.371) % this.noise.duration;
      source.start(start, this.offset);
    } else source.start(start);
    if (duration) source.stop(start + duration);
    else this.crowd.push(voice);
  }

  private band(channel: SoundCategory, hz: number, peak: number, attack: number, duration?: number, delay = 0, q = 1) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = hz;
    filter.Q.value = q;
    this.voice(channel, source, this.ctx.currentTime + delay, peak, attack, duration, filter);
  }

  private tone(channel: SoundCategory, from: number, to: number, peak: number, duration: number,
    delay = 0, wave: OscillatorType = "sine") {
    const osc = this.ctx.createOscillator();
    const at = this.ctx.currentTime + delay;
    osc.type = wave;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    this.voice(channel, osc, at, peak, 0.006, duration);
  }

  stands(audible: boolean) {
    if (!audible) {
      for (const voice of this.crowd.splice(0)) voice.dispose();
    } else if (!this.crowd.length) {
      // Overlapping vocal bands with different starting offsets in the same buffer.
      this.band("ambient", 380, 0.17, 0.45, undefined, 0, 1.4);
      this.band("ambient", 845, 0.14, 0.65, undefined, 0, 1.9);
      this.band("ambient", 1840, 0.052, 0.8, undefined, 0, 1.3);
    }
  }

  silence(channel?: SoundCategory) {
    if (!channel || channel === "ambient") this.stands(false);
    for (const voice of this.voices) if (!channel || voice.channel === channel) voice.dispose();
  }

  play(cue: Cue, settings: SoundSettings, home = true) {
    if (this.voices.size >= 18) return;
    const { ui, rewards, combat, ambient } = settings.categories;
    if (cue === "key" || cue === "page" || cue === "stamp") {
      if (!ui) return;
      if (cue === "page") {
        this.band("ui", 2200, 0.2, 0.022, 0.16);
        this.band("ui", 980, 0.19, 0.03, 0.13, 0.04);
      } else {
        const firm = cue === "stamp";
        this.tone("ui", firm ? 280 : 640, firm ? 86 : 290, 0.22, firm ? 0.11 : 0.048, 0, "triangle");
        this.band("ui", firm ? 1000 : 2620, 0.22, 0.002, 0.055);
      }
      return;
    }
    if (cue === "filed") {
      if (rewards) {
        this.tone("rewards", 392, 392, 0.12, 0.18, 0, "triangle");
        this.tone("rewards", 587, 587, 0.15, 0.31, 0.074, "triangle");
      }
      return;
    }
    if (cue === "turnover" || cue === "firstDown" || cue === "touchdown" || cue === "score") {
      const big = cue === "touchdown";
      const swell = cue === "firstDown" ? 0.24 : big ? 0.65 : 0.48;
      if (ambient) {
        this.band("ambient", home ? 675 : 410, swell, 0.28, big ? 3.1 : 2.15);
        this.band("ambient", home ? 1740 : 960, swell * 0.61, 0.42, 2.6, 0.09);
      }
      if (rewards && (big || cue === "score")) {
        // Short stands-brass punctuation. A full cadence belongs to a touchdown.
        (big ? [196, 262, 330, 392] : [262, 330]).forEach((freq, i) => {
          this.tone("rewards", freq * 0.99, freq, 0.09, 0.51, 0.23 + i * 0.122, "triangle");
          this.tone("rewards", freq * 1.48, freq * 1.5, 0.044, 0.4, 0.24 + i * 0.122, "triangle");
        });
      }
      return;
    }
    if (!combat) return;
    switch (cue) {
      case "snap":
      case "catch":
        this.band("combat", 1410, 0.34, 0.003, 0.11);
        this.tone("combat", cue === "catch" ? 225 : 325, 96, 0.22, 0.095, 0, "triangle");
        break;
      case "kick":
        this.tone("combat", 244, 57, 0.35, 0.28);
        this.band("combat", 720, 0.54, 0.004, 0.32);
        this.band("combat", 2540, 0.21, 0.003, 0.105);
        break;
      case "pass":
        this.band("combat", 1590, 0.19, 0.044, 0.23);
        break;
      case "loose":
      case "tackle":
      case "sack":
        this.band("combat", 440, 0.69, 0.006, 0.39);
        this.band("combat", 1680, 0.4, 0.003, 0.14);
        this.tone("combat", 148, 51, 0.32, 0.24);
        if (cue === "sack") this.band("combat", 590, 0.44, 0.007, 0.25, 0.09);
        if (cue === "loose") this.tone("combat", 249, 120, 0.27, 0.12, 0.089);
        break;
      case "period":
        this.tone("combat", 186, 181, 0.12, 0.75, 0, "sawtooth");
        this.tone("combat", 277, 271, 0.1, 0.8, 0, "triangle");
        break;
      default: {
        const count = cue === "final" ? 3 : cue === "whistle" ? 1 : 2;
        for (let i = 0; i < count; i++) {
          const delay = i * (cue === "flag" ? 0.135 : 0.24) + 0.05;
          const duration = i + 1 < count ? 0.145 : 0.32;
          // Two close, falling pitches give the referee's whistle a short trill.
          this.tone("combat", 2220, 2100, 0.046, duration, delay);
          this.tone("combat", 2245, 2120, 0.03, duration, delay);
          this.band("combat", 2340, 0.145, 0.014, duration, delay, 6);
        }
      }
    }
  }
}

export class StadiumAudio {
  private mix?: Mix;
  private film = false;
  private settings?: SoundSettings;
  private level = 0;

  configure(settings: SoundSettings, level: number) {
    this.settings = settings;
    this.level = settings.master ? level : 0;
    if (!this.level) return this.close();
    this.mix?.volume(level);
    for (const channel of Object.keys(settings.categories) as SoundCategory[]) {
      if (!settings.categories[channel]) this.mix?.silence(channel);
    }
    this.mix?.stands(this.film && settings.categories.ambient);
  }

  // Only invoked by the shell's actual input handlers. No unlock on a timer,
  // storage change, replay advance, visibility change or route entry.
  unlock() {
    if (!this.level || document.hidden || typeof AudioContext === "undefined") return;
    try {
      this.mix ??= new Mix(new AudioContext(), this.level);
      const { ctx } = this.mix;
      if (ctx.state !== "running") {
        void ctx.resume().catch(() => {
          if (this.mix?.ctx === ctx) this.close();
        });
      }
      this.mix.stands(this.film && !!this.settings?.categories.ambient);
    } catch {
      this.close();
    }
  }

  playing(active: boolean) {
    this.film = active;
    if (!active) {
      this.mix?.silence();
    } else this.mix?.stands(!!this.settings?.categories.ambient);
  }

  play(cue: Cue, home?: boolean) {
    if (!this.mix || !this.settings || document.hidden) return;
    this.mix.play(cue, this.settings, home);
  }

  close() {
    const mix = this.mix;
    this.mix = undefined;
    mix?.silence();
    if (mix) void mix.ctx.close().catch(() => {});
  }
}
