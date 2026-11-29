import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useChainThrowControls } from '@/components/pocket/chain-rattle/useChainThrowControls';

const setup = (tap = false) => {
  const commit = vi.fn();
  const hook = renderHook(({ enabled }) => useChainThrowControls(enabled, tap, commit), {
    initialProps: { enabled: true },
  });
  return { ...hook, commit };
};

describe('Chain Rattle throw controls', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  it.each([false, true])('uses identical quantized power with tap-to-throw %s', (tap) => {
    const { result, commit } = setup(tap);
    act(() => {
      result.current.orient(325);
      result.current.pressA();
    });
    act(() => {
      vi.advanceTimersByTime(790);
    });
    act(() => {
      if (tap) result.current.pressA();
      result.current.liftA();
    });
    expect(commit.mock.calls).toEqual([[[325, 79, 1]]]);
    act(() => result.current.liftA());
    expect(commit).toHaveBeenCalledTimes(1);
  });
  it('cancels without spending on B, blur, lost capture and opening a menu', () => {
    const { result, rerender, commit } = setup();
    for (const cancel of [
      () => result.current.flip(),
      () => window.dispatchEvent(new Event('blur')),
      () => result.current.cancelCharge(),
    ]) {
      act(() => {
        result.current.pressA();
        vi.advanceTimersByTime(200);
        cancel();
        result.current.liftA();
      });
      expect(result.current.bend).toBe(1);
    }
    act(() => {
      result.current.pressA();
      vi.advanceTimersByTime(200);
    });
    rerender({ enabled: false });
    act(() => result.current.liftA());
    expect(commit).not.toHaveBeenCalled();
    expect(result.current.power).toBeNull();
  });
  it('rotates one degree per tap, accelerates a hold, and stops immediately on release', () => {
    const { result } = setup();
    act(() => result.current.startAim('left'));
    act(() => result.current.stopAim());
    expect(result.current.aim).toBe(359);
    act(() => result.current.startAim('right'));
    act(() => vi.advanceTimersByTime(600));
    const first = result.current.aim;
    act(() => vi.advanceTimersByTime(600));
    expect(result.current.aim - first).toBeGreaterThan(first);
    act(() => result.current.stopAim());
    const resting = result.current.aim;
    act(() => vi.advanceTimersByTime(500));
    expect(result.current.aim).toBe(resting);
  });
  it('supports tap-ins, caps full power and preserves the selected bend', () => {
    const { result, commit } = setup();
    act(() => {
      result.current.flip();
      result.current.toggleCharge();
      result.current.toggleCharge();
    });
    act(() => {
      result.current.pressA();
      vi.advanceTimersByTime(1800);
      result.current.liftA();
    });
    expect(commit.mock.calls).toEqual([[[0, 1, -1]], [[0, 100, -1]]]);
  });
});
