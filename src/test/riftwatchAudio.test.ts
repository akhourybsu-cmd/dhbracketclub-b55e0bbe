import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RiftwatchAudio } from '@/lib/riftwatch/audio';

class DeferredAudioContext {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  onstatechange: (() => void) | null = null;
  finishResume!: () => void;
  finishSuspend!: () => void;
  resume = vi.fn(() => new Promise<void>(resolve => {
    this.finishResume = () => { this.setState('running'); resolve(); };
  }));
  suspend = vi.fn(() => new Promise<void>(resolve => {
    this.finishSuspend = () => { this.setState('suspended'); resolve(); };
  }));
  close = vi.fn(async () => { this.setState('closed'); });
  setState(state: string) {
    this.state = state;
    this.onstatechange?.();
  }
  createGain() {
    return { connect: vi.fn(), disconnect: vi.fn(), gain: {
      value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
    } };
  }
  createOscillator() {
    return { connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(),
      frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } };
  }
}

describe('Riftwatch Web Audio lifecycle', () => {
  let device: DeferredAudioContext;
  let audio: RiftwatchAudio;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    device = new DeferredAudioContext();
    vi.stubGlobal('AudioContext', class { constructor() { return device; } });
    audio = new RiftwatchAudio();
  });
  afterEach(() => {
    audio.dispose();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  it('silences a late unlock if the player has already paused', async () => {
    audio.unlock();
    audio.unlock();
    audio.pause();
    device.finishResume();
    await vi.advanceTimersByTimeAsync(0);
    expect(device.suspend).toHaveBeenCalledTimes(1);
    device.finishSuspend();
    await vi.advanceTimersByTimeAsync(0);
    expect(device.state).toBe('suspended');
    expect(device.resume).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('resumes exactly one music loop when play returns during suspension', async () => {
    audio.unlock();
    device.finishResume();
    await vi.advanceTimersByTimeAsync(0);
    audio.pause();
    audio.play();
    device.finishSuspend();
    await vi.advanceTimersByTimeAsync(0);
    expect(device.resume).toHaveBeenCalledTimes(2);
    device.finishResume();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    audio.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(device.onstatechange).toBeNull();
  });
  it('recovers after the device interrupts and restores sound mid-flight', async () => {
    audio.unlock();
    audio.play();
    device.finishResume();
    await vi.advanceTimersByTimeAsync(0);
    device.setState('interrupted');
    expect(vi.getTimerCount()).toBe(0);
    device.setState('running');
    audio.play();
    expect(vi.getTimerCount()).toBe(1);
  });
});
