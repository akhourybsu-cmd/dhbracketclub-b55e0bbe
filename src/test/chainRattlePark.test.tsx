import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  authoredChainHole,
  simulateChainShot,
  type ChainFlight,
} from '../../supabase/functions/_shared/arcade/chainRattle';
import * as pixels from '@/components/pocket/chain-rattle/coursePixels';
import { aimGuide } from '@/components/pocket/chain-rattle/aimGuide';
import { IDLE_GUIDE_POWER, OPEN_AIR_TEE, simulateOpenAirShot } from '@/lib/arcade/chainOpenAir';
import { ChainCourseView } from '@/components/pocket/chain-rattle/ChainCourseView';
import { ChainFlightView } from '@/components/pocket/chain-rattle/ChainFlightView';
import { CHAIN_DISCS, STARTER_DISC } from '@/lib/arcade/chainDiscs';
import { useChainFeedback } from '@/components/pocket/chain-rattle/useChainFeedback';

function brush() {
  return {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
    putImageData: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Chain Rattle park art', () => {
  it('draws safe island, water, causeway and bounds from the authored terrain', () => {
    const g = brush();
    const hole = authoredChainHole('keepers-green', 0, 0);
    pixels.paintGround(g, hole);
    const data = vi.mocked(g.putImageData).mock.calls[0][0].data;
    const rgb = (x: number, y: number) =>
      Array.from(data.slice(4 * (y * 160 + x), 4 * (y * 160 + x) + 3));
    const water = rgb(100, 30),
      puttingGreen = rgb(125, 40),
      causeway = rgb(85, 65);
    expect(water[2]).toBeGreaterThan(water[0]);
    for (const land of [puttingGreen, causeway]) expect(land[0]).toBeGreaterThan(land[2]);
    expect(rgb(0, 0)).not.toEqual(puttingGreen);
    expect(data[3]).toBe(255);
  });

  it('keeps repeat aiming cheap, previews bend, suppresses the guide during replay and marks OB on screen', () => {
    const g = brush();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(g);
    const ground = vi.spyOn(pixels, 'paintGround');
    const arrow = vi.spyOn(pixels, 'paintAim');
    const resting = vi.spyOn(pixels, 'paintDisc');
    const hole = authoredChainHole('orchard', 0, 0);
    const view = render(<ChainCourseView hole={hole} lie={hole.tee} aimDegrees={324} bend={-1} />);
    expect(view.getByRole('img', { name: /orchard disc golf course/i })).toBeInTheDocument();
    expect(arrow).toHaveBeenLastCalledWith(g, aimGuide(hole.tee, 324, -1));
    view.rerender(<ChainCourseView hole={{ ...hole }} lie={hole.tee} aimDegrees={328} bend={1} />);
    expect(ground).toHaveBeenCalledTimes(1);
    expect(arrow).toHaveBeenLastCalledWith(g, aimGuide(hole.tee, 328, 1));
    const off = { x: 200, y: 18, z: 0 };
    const flight: ChainFlight = {
      frames: [{ ...hole.tee, z: 2 }, off],
      events: [{ ...off, kind: 'bounds', tick: 1 }],
      ticks: 1,
      landing: off,
      outcome: 'bounds',
    };
    view.rerender(
      <ChainCourseView hole={hole} lie={hole.tee} flight={flight} frame={1} reducedMotion />,
    );
    expect(arrow).toHaveBeenCalledTimes(2);
    expect(resting).toHaveBeenLastCalledWith(g, { x: 156, y: 18 }, 0, true, STARTER_DISC);
    expect(flight.landing).toEqual(off);
  });

  it('turns the guide and real late flight to the same side at every heading', () => {
    const lie = { x: 80, y: 64 };
    const clear = {
      ...authoredChainHole('orchard', 0, 0),
      tee: lie,
      basket: { x: 3, y: 3 },
      obstacles: [],
      patches: [],
      wind: { x: 0, y: 0 },
    };
    for (const heading of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const radians = (heading * Math.PI) / 180;
      const sideways = (x: number, y: number) =>
        Math.cos(radians) * (y - lie.y) - Math.sin(radians) * (x - lie.x);
      for (const side of [-1, 1] as const) {
        const guide = aimGuide(lie, heading, side, 'standard', 80);
        for (const dash of guide.dashes) {
          for (const mark of dash) expect(sideways(...mark)).toBeCloseTo(0, 4);
        }
        expect(sideways(...guide.trail[0])).toBeCloseTo(0, 4);
        expect(Math.sign(sideways(...guide.tip))).toBe(side);
        expect(Math.hypot(guide.tip[0] - lie.x, guide.tip[1] - lie.y)).toBeLessThan(33);
        for (const profile of ['standard', 'touch', 'hook'] as const) {
          const flight = simulateChainShot(clear, lie, [heading, 80, side], true, profile);
          expect(Math.sign(sideways(flight.landing.x, flight.landing.y))).toBe(side);
        }
        // Both wings sit behind the tangent at the tip, including on diagonals.
        const last = guide.trail[guide.trail.length - 2];
        for (const wing of guide.wings) {
          const along =
            (wing[0] - guide.tip[0]) * (guide.tip[0] - last[0]) +
            (wing[1] - guide.tip[1]) * (guide.tip[1] - last[1]);
          expect(along).toBeLessThan(0);
        }
      }
    }
    const offset = (profile: 'standard' | 'hook' | 'touch', power: number) =>
      aimGuide(lie, 0, 1, profile, power).tip[1] - lie.y;
    expect(offset('touch', 90)).toBeLessThan(offset('standard', 90));
    expect(offset('standard', 90)).toBeLessThan(offset('hook', 90));
    expect(offset('hook', 10)).toBeLessThan(offset('touch', 90));
  });

  it('samples a mold’s early turn and late finish with the detected airborne line, including a finish beyond the release bearing', () => {
    const lie = { x: 35, y: 45 };
    for (const mold of [
      'park-issue',
      'windfall',
      'tree-swallow',
      'lamplighter',
      'quarry-line',
      'daybreak',
    ] as const) {
      const profile = `mold-v1:${mold}` as const;
      for (const model of [undefined, 'park-v2'] as const) {
        for (const bend of [-1, 1] as const) {
          const wind = { x: 0.03, y: -0.07 };
          const guide = aimGuide(lie, 0, bend, profile, 100, wind, model);
          const flight = simulateOpenAirShot([0, 100, bend], profile, wind, model);
          const touch = flight.events.find((e) => e.kind === 'land')!.tick;
          // A single transform scales ground samples into the small glyph.
          // This check would reject a Bézier chosen from the mold's ratings.
          const sampled = flight.frames[touch];
          const baseline = guide.trail[0];
          const xScale = (guide.tip[0] - baseline[0]) / (sampled.x - OPEN_AIR_TEE.x);
          const yScale = (guide.tip[1] - baseline[1]) / (sampled.y - OPEN_AIR_TEE.y);
          for (let i = 1; i < guide.trail.length; i++) {
            const step = flight.frames[Math.round((touch * i) / (guide.trail.length - 1))];
            expect(guide.trail[i][0] - baseline[0]).toBeCloseTo(
              (step.x - OPEN_AIR_TEE.x) * xScale,
              5,
            );
            expect(guide.trail[i][1] - baseline[1]).toBeCloseTo(
              (step.y - OPEN_AIR_TEE.y) * yScale,
              5,
            );
          }
          expect(Math.hypot(guide.tip[0] - lie.x, guide.tip[1] - lie.y)).toBeLessThan(45);
          expect(xScale).toBeGreaterThan(0);
          expect(yScale).toBeGreaterThan(0);
        }
      }
    }
    const turning = aimGuide(lie, 0, -1, 'mold-v1:tree-swallow', 85);
    expect(Math.max(...turning.trail.map((sample) => sample[1]))).toBeGreaterThan(turning.tip[1]);
    expect(turning.tip[1]).toBeGreaterThan(lie.y);
    expect(turning.midDirection).toBe('right');
    expect(aimGuide(lie, 0, -1, 'mold-v1:quarry-line', 100).tip[1]).toBeLessThan(lie.y);
  });

  it('uses the same idle and charged geometry under reduced motion and leaves actual baskets and barriers out of the preview', () => {
    const g = brush();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(g);
    const arrow = vi.spyOn(pixels, 'paintAim');
    const hole = authoredChainHole('orchard', 0, 0),
      props = { hole, lie: hole.tee, aimDegrees: 320, bend: -1 as const };
    const view = render(<ChainCourseView {...props} />);
    expect(view.getByRole('img')).toHaveAttribute('data-guide-power', String(IDLE_GUIDE_POWER));
    view.rerender(<ChainCourseView {...props} reducedMotion power={0} />);
    const uncharged = arrow.mock.lastCall![1];
    expect(uncharged.charge).toBe(1);
    view.rerender(
      <ChainCourseView
        {...props}
        power={90}
        hole={{ ...hole, obstacles: [], patches: [], basket: hole.tee }}
      />,
    );
    const charged = arrow.mock.lastCall![1];
    expect(charged.trail).not.toEqual(uncharged.trail);
    view.rerender(<ChainCourseView {...props} reducedMotion power={90} />);
    expect(arrow.mock.lastCall![1]).toBe(charged);
    const calls = arrow.mock.calls.length;
    view.rerender(<ChainCourseView {...props} overview />);
    expect(arrow).toHaveBeenCalledTimes(calls);
    expect(view.getByRole('img')).not.toHaveAttribute('data-guide-power');
  });

  it('distinguishes every disc by its stamped silhouette, besides the flight plate and rim colors', () => {
    const silhouettes = new Set<string>();
    for (const disc of CHAIN_DISCS) {
      const g = brush();
      const marks: string[] = [],
        colors = new Set<unknown>();
      vi.mocked(g.fillRect).mockImplementation((x, y, w, h) => {
        colors.add(g.fillStyle);
        if (g.fillStyle === disc.ink) marks.push([x, y, w, h].join(','));
      });
      pixels.paintDiscPlate(g, 20, 20, disc);
      expect(colors).toContain(disc.face);
      expect(colors).toContain(disc.rim);
      expect(marks.length).toBeGreaterThan(4);
      silhouettes.add(marks.join('/'));
    }
    expect(silhouettes.size).toBe(CHAIN_DISCS.length);
  });

  it('keeps the selected disc during its flight and always presents a leader replay with the standard issue', () => {
    const g = brush();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(g);
    const drawDisc = vi.spyOn(pixels, 'paintDisc');
    const hole = authoredChainHole('orchard', 0, 0);
    const special = CHAIN_DISCS.find((item) => item.id !== STARTER_DISC.id)!;
    const shot = [340, 10, -1] as const;
    const flight = simulateChainShot(hole, hole.tee, shot);
    const playback = { hole, lie: hole.tee, shot, flight };
    const props = {
      playback,
      disc: special,
      profile: special.profile,
      settled: true,
      reducedMotion: true,
      onLand: vi.fn(),
      onEvent: vi.fn(),
    };
    const view = render(<ChainFlightView {...props} />);
    expect(drawDisc.mock.lastCall?.[4]).toEqual(special);
    expect(view.getByRole('img')).toHaveAttribute('data-disc', special.id);
    view.rerender(<ChainFlightView {...props} playback={{ ...playback, leader: true }} />);
    expect(drawDisc.mock.lastCall?.[4]).toEqual(STARTER_DISC);
    expect(view.getByRole('img')).toHaveAttribute('data-flight-profile', 'standard');
  });

  it('projects low catches into the chain silhouette while an overhead shot clears its band', () => {
    expect(pixels.displayAltitude(0)).toBe(0);
    expect(pixels.displayAltitude(2.5)).toBeGreaterThan(6);
    expect(pixels.displayAltitude(2.5)).toBeLessThan(15);
    expect(pixels.displayAltitude(7)).toBeGreaterThan(15);
  });

  it('fades foreground trees while the disc is at canopy height and keeps trunks visible', () => {
    const hole = authoredChainHole('orchard', 0, 0);
    const tree = hole.obstacles[0];
    const g = brush();
    const opacity = vi.spyOn(g, 'globalAlpha', 'set').mockImplementation(() => {});
    pixels.paintObstacle(g, tree, { x: tree.x, y: tree.y - 10 });
    expect(opacity).toHaveBeenCalledWith(0.28);
    expect(vi.mocked(g.fillRect).mock.invocationCallOrder[0]).toBeLessThan(
      opacity.mock.invocationCallOrder[0],
    );
    opacity.mockClear();
    pixels.paintObstacle(g, tree, { x: tree.x + 20, y: tree.y });
    expect(opacity).not.toHaveBeenCalled();
  });
});

describe('Chain Rattle device feedback', () => {
  it('synthesizes one rim clang or a longer chain rattle, then releases voices on eject', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    const stop = vi.fn(),
      close = vi.fn().mockResolvedValue(undefined);
    const oscillate = vi.fn(() => ({
      type: 'sine',
      frequency: param,
      connect: vi.fn(),
      start: vi.fn(),
      stop,
    }));
    const device = {
      state: 'running',
      currentTime: 0,
      destination: {},
      createOscillator: oscillate,
      createGain: () => ({ gain: param, connect: vi.fn() }),
      close,
    };
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          return device;
        }
      },
    );
    const view = renderHook(useChainFeedback);
    expect(oscillate).not.toHaveBeenCalled();
    act(() => view.result.current.cue('rim'));
    expect(oscillate).toHaveBeenCalledTimes(2);
    act(() => view.result.current.cue('catch'));
    expect(oscillate).toHaveBeenCalledTimes(7);
    view.unmount();
    expect(stop).toHaveBeenCalledTimes(14);
    expect(close).toHaveBeenCalledOnce();
  });

  it('honors club mute, independent haptics, device reduce motion and persistent cartridge settings', () => {
    const audio = vi.fn(),
      vibrate = vi.fn();
    vi.stubGlobal('AudioContext', audio);
    vi.stubGlobal('navigator', { vibrate });
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(window, 'matchMedia').mockReturnValue(
      Object.assign(new EventTarget(), { matches: true }) as MediaQueryList,
    );
    localStorage.setItem('dh-club-sound-enabled', 'false');
    const a = renderHook(useChainFeedback);
    expect(a.result.current.prefs.reducedMotion).toBe(true);
    act(() => a.result.current.cue('catch'));
    expect(audio).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
    act(() => a.result.current.setPreference('sound', false));
    localStorage.setItem('dh-club-sound-enabled', 'true');
    act(() => a.result.current.cue('catch'));
    expect(audio).not.toHaveBeenCalled();
    expect(vibrate).toHaveBeenCalledWith([11, 14, 8]);
    act(() => a.result.current.setPreference('haptics', false));
    a.unmount();
    const b = renderHook(useChainFeedback);
    expect(b.result.current.prefs).toEqual({ sound: false, haptics: false, reducedMotion: true });
    act(() => b.result.current.cue('rim'));
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});
