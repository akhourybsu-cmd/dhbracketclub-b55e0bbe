import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chalkLayout } from '@/components/deepClaim/renderer/chalkNotes';
import { DeepClaimCanvas } from '@/components/deepClaim/renderer/DeepClaimCanvas';
import { ShiftPortrait } from '@/components/deepClaim/renderer/ShiftPortrait';
import { ShiftRoutes } from '@/components/deepClaim/ShiftRoutes';
import { districtName, indexDistricts, paintDelivery, paintDistrictTrim, paintLandmark, yardState } from '@/components/deepClaim/renderer/nightScene';
import { SHIFT_ART, shiftProfile } from '@/components/deepClaim/renderer/shiftArt';
import sheet from '@/components/deepClaim/renderer/generated/atlas-v3.json';
import { activeShifts, projectCrewPresentation } from '@/lib/deepClaim/crewPresentation';
import { compareHaulRoute, type HaulPlan } from '@/lib/deepClaim/shiftRoute';
import type { ShiftManagement, ShiftProps } from '@/lib/deepClaim/night';
import type { DeepClaimExpedition, DeepClaimPreview, DeepClaimTile } from '@/lib/deepClaim/types';
import { previewDeepClaim } from '@/lib/deepClaim/service';
import { phaseThreeSnapshot } from './fixtures/deepClaimPhase3';

vi.mock('@/lib/deepClaim/service', () => ({ previewDeepClaim: vi.fn() }));

const open = (x: number, y: number): DeepClaimTile => ({ x, y, material: null, terrain: 'excavated', initial_amount: 0, remaining: 0 });
function company(depth = 15) {
  const snapshot = phaseThreeSnapshot();
  snapshot.management = { management_version: 1, manager_level: 1, art: true, order: null } as ShiftManagement;
  snapshot.company!.crew_slots = 4;
  snapshot.world!.max_depth = Math.max(depth, 49);
  snapshot.world!.tiles = Array.from({ length: depth }, (_, i) => open(48, i + 1));
  snapshot.world!.tiles.push({ x: 49, y: depth, material: 'coal', terrain: 'stone', remaining: 3, initial_amount: 20 });
  return snapshot;
}
function context() {
  const pixels: [string, number, number][] = [];
  const c = { fillStyle: '', fillRect(x: number, y: number) { pixels.push([c.fillStyle, x, y]); } };
  return { pixels, c: c as unknown as CanvasRenderingContext2D };
}
function plan(y = 15): HaulPlan {
  return { site: { x: 48, y: 5 }, target: { x: 49, y }, workerId: 'worker-a', minutes: 20, project: 'rail' };
}
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Night Shift add-on', () => {
  it('has a complete source fallback and stays within its independent budget', () => {
    expect(sheet.version).toBe(3);
    expect(sheet.width * sheet.height * 4).toBeLessThanOrEqual(1024 * 1024);
    expect(sheet.pngBytes).toBeLessThanOrEqual(128 * 1024);
    expect(Object.keys(sheet.frames).sort()).toEqual(Object.keys(SHIFT_ART).sort());
    for (const [key, frame] of Object.entries(sheet.frames)) {
      expect(frame.x + frame.width).toBeLessThanOrEqual(sheet.width);
      expect(frame.y + frame.height).toBeLessThanOrEqual(sheet.height);
      expect(SHIFT_ART[key].blocks.length).toBeGreaterThan(0);
    }
  });
  it('renders all desk states distinctly and keeps the sketch from the confirmed journal', () => {
    expect(new Set(['out','vacant','held','returned'].map(state => JSON.stringify(SHIFT_ART['desk:' + state].blocks))).size).toBe(4);
    const snapshot = company();
    const journal = { id:'one', x: 45, y: 24, at: snapshot.server_now, resolved_at: snapshot.server_now, status:'kept' } as const;
    snapshot.management!.stories = { overlap_at: null, landing: null, journal };
    expect(yardState(snapshot).journal).toBe(true);
    snapshot.management!.stories.journal = { ...journal, status:'sold' };
    expect(yardState(snapshot).journal).toBeFalsy();
  });
  it('reserves 44px chalk targets on known cells and gives controls, workers and reduced zoom priority', () => {
    const pin = { x:48,y:10,name:'Rail head' };
    const notes = { prospectPins: [pin, { ...pin, x:51, name:'Hidden' }] };
    const camera = { x:48,y:10,scale:20 }, size = { width:390,height:500 };
    const visible = new Map(company().world!.tiles.map(tile => [tile.y * 96 + tile.x,tile]));
    const labels = chalkLayout(notes,camera,size,visible,[]);
    expect(labels).toHaveLength(1);
    expect(labels[0].note).toEqual(pin);
    expect(labels[0].bottom-labels[0].top).toBe(44);
    expect(chalkLayout(notes,camera,size,visible,[{left:0,top:0,right:390,bottom:500}])).toHaveLength(0);
    expect(chalkLayout(notes,{ ...camera, scale:11 },size,visible,[])).toHaveLength(0);
  });
  it('switches between the Yard and Overview and paints a named branch without a downloaded sheet', () => {
    const frame = new Set<FrameRequestCallback>();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame.add(callback); return frame.size; });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement) {
      const width = this.matches('canvas,.dc-mine-renderer') ? 390 : 0;
      return { width, height: 500, x: 0, y: 0, left: 0, top: 0, right: width, bottom: 500, toJSON: () => ({}) };
    });
    const c = { fillText: vi.fn(), setLineDash: vi.fn() };
    const context = new Proxy(c, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) });
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation((() => context) as unknown as typeof HTMLCanvasElement.prototype.getContext);
    const snapshot = company(), onSelectTile = vi.fn();
    const branch = { x:49, y:10, name:'Cinder' };
    snapshot.world!.tiles.push(open(49,10));
    render(<DeepClaimCanvas view="mine" selectedTile={null} onSelectBuilding={vi.fn()} snapshot={snapshot}
      onSelectTile={onSelectTile} reducedMotion namedBranch={branch} lastLanding={{depth:608,crew:'Sparks'}} />);
    act(() => { [...frame].forEach(callback => callback(performance.now())); });
    const text = c.fillText.mock.calls.find(([name]) => name === 'Cinder');
    expect(text).toBeDefined();
    const canvas = screen.getByTestId('deep-claim-canvas');
    for (const name of ['pointerdown','pointerup']) {
      const event = new Event(name,{bubbles:true,cancelable:true});
      fireEvent(canvas, Object.assign(event,{ pointerId:1, pointerType:'touch',clientX:text![1],clientY:text![2] }));
    }
    expect(onSelectTile).toHaveBeenCalledWith({x:49,y:10});
    expect(screen.getByText(/Sparks, 608 metres/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Yard close-up'}));
    fireEvent.click(screen.getByRole('button',{name:'Overview of surface buildings'}));
    expect(screen.getByRole('button',{name:'Yard close-up'})).toBeInTheDocument();
  });
  it('shows three distinct Ruth poses and keeps an applicant recognizable after hire and promotion', () => {
    const root = render(<ShiftPortrait name="Ruth" />);
    const poses = ['listening','writing','handover'].map(pose => {
      root.rerender(<ShiftPortrait name="Ruth" pose={pose as 'listening'|'writing'|'handover'} />);
      return screen.getByRole('img', { name: 'Ruth' }).innerHTML;
    });
    expect(new Set(poses).size).toBe(3);
    for (const name of ['Jo Mercer','Wynn Pike','Elin Reed','Dev Holt']) {
      root.rerender(<ShiftPortrait name={name} id="candidate-id" />);
      const first = screen.getByRole('img').innerHTML;
      root.rerender(<ShiftPortrait name={name} id="worker-id" />);
      expect(screen.getByRole('img').innerHTML).toEqual(first);
      expect(SHIFT_ART['kit:' + shiftProfile(name)]).toBeDefined();
      for (const level of [4, 5, 10]) {
        root.rerender(<ShiftPortrait name={name} level={level} />);
        expect(screen.getByRole('img')).toHaveAttribute('data-dc-stripes', String(Math.floor(level / 5)));
      }
    }
  });
  it('distinguishes all five districts without inventing routes or undisclosed chambers', () => {
    expect([0,1,49,50,149,150,299,300,599,600,999].map(districtName)).toEqual(['The Yard','Timber Cut','Timber Cut','Iron Steps','Iron Steps','Glass Fault','Glass Fault','Old Works','Old Works','Ancient Deep','Ancient Deep']);
    const { world } = company(600);
    const loose = open(51, 149), branch = open(47, 12);
    world!.tiles.push(loose, branch);
    const saved = JSON.stringify(world), index = indexDistricts(world!);
    expect(indexDistricts(world!)).toBe(index);
    expect(index.get(loose)).toMatchObject({ disconnected: true, edges: 15 });
    expect(index.get(branch)?.branch).toBe(true);
    expect(index.get(open(51, 150))).toBeUndefined();
    const marks = context();
    paintLandmark(marks.c, index.get(loose)!, loose, { ...loose, name: 'Orphan' });
    expect(marks.pixels).toHaveLength(0);
    const tile = world!.tiles[151], cell = index.get(tile)!;
    paintDistrictTrim(marks.c, cell, tile, 0, 0);
    expect(marks.pixels.map(pixel => pixel[0])).not.toContain('#b7a5d4');
    paintDistrictTrim(marks.c, cell, { ...tile, formation: 'crystal_cavern' }, 0, 0);
    expect(marks.pixels.map(pixel => pixel[0])).toContain('#b7a5d4');
    expect(JSON.stringify(world)).toBe(saved);
  });
  it('numbers simultaneous departures by job ID independently of old returns, with a separate held tag and staged cargo', () => {
    const data = company(), started_at = data.server_now;
    const job = (id: string): DeepClaimExpedition => ({
      id, started_at, completes_at: '2026-11-01T12:20:00Z', stage: 'travel', status: 'active', mode: 'extract',
      path: [{ x: 48, y: 0 }, { x: 48, y: 1 }], target: { x: 49, y: 1 }, worker_ids: ['worker-' + id],
      stages: [{ key: 'travel', starts_at: started_at, ends_at: '2026-11-01T12:02:00Z' }],
      duration_minutes: 20, duration_seconds: 1200, tutorial: false, wages: 2, energy_per_worker: 1, config_version: 3, cargo: null,
    });
    data.workers[0].assigned_job_id = 'a'; data.workers[1].assigned_job_id = 'b';
    data.expeditions = [job('b'), { ...job('c'), status: 'ready', stage: 'ready', started_at: '2026-10-31T12:00:00Z', cargo: { coal: 2 } }, job('a')];
    data.management!.order = { status: 'held' } as ShiftManagement['order'];
    expect(activeShifts(data.expeditions).map(j => j.id)).toEqual(['a','b']);
    expect(projectCrewPresentation(data).crews.map(c => [c.job_id,c.number])).toEqual([['a',1],['b',2]]);
    expect(yardState(data)).toMatchObject({ pegs: ['out','out','held','returned'], staged: 1 });
    expect(data.expeditions[0].id).toBe('b');
  });
  it('shows an arriving cart only during the 900ms transfer and keeps a partial crate at rest', () => {
    const yard = yardState(company());
    const delivery = (elapsed: number, staged = 0) => {
      const ctx = context(); paintDelivery(ctx.c, { ...yard, staged }, elapsed); return ctx.pixels;
    };
    expect(delivery(-1)).toEqual(delivery(900));
    expect(delivery(450)).not.toEqual(delivery(900));
    expect(delivery(900, 1)).not.toEqual(delivery(900));
    expect(delivery(Infinity, 1)).toEqual(delivery(900, 1));
  });
});

describe('Planning a haul route', () => {
  it('counts both ends of an actual path, warns on seam limits and ignores weaker overlapping rails', () => {
    const snapshot = company(), before = JSON.stringify(snapshot);
    const first = compareHaulRoute(snapshot, plan())!;
    expect(first.route).toHaveLength(17);
    expect(first.gained).toBe(13);
    expect(first.workDelta).toBeGreaterThan(0);
    expect(first.improved.quantity).toBe(3);
    expect(first.unchanged).toBe(true);
    expect(first.cap).toBe('Seam limit');
    expect(JSON.stringify(snapshot)).toBe(before);
    snapshot.infrastructure!.push({ id: 'r', job_id: 'installed', key: 'rail', grade: 3, strength: 40, radius: 11, x: 48, y: 6, status: 'installed', installed_at: snapshot.server_now });
    const stronger = compareHaulRoute(snapshot, plan())!;
    expect(stronger.gained).toBe(0);
    expect(stronger.current).toEqual(stronger.improved);
  });
  it('ventilation helps heat only at deep targets in range and never reduces travel', () => {
    const data = company(610);
    const request = { ...plan(610), project: 'ventilation', minutes: 180 } as const;
    const far = compareHaulRoute(data, request)!;
    expect(far.gained).toBe(0);
    const near = compareHaulRoute(data, { ...request, site: { x: 48, y: 610 } })!;
    expect(near.improved.heat).toBeLessThan(near.current.heat);
    expect(near.current.travel).toBe(near.improved.travel);
    expect(near.gained).toBe(1);
  });
  it('rejects an unavailable site, hidden seam, and disconnected tunnel', () => {
    const data = company();
    data.world!.tiles.push(open(50, 7));
    for (const site of [{ x: 50, y: 7 }, { x: 49, y: 15 }, { x: 46, y: 8 }]) expect(compareHaulRoute(data, { ...plan(), site })).toBeNull();
    expect(compareHaulRoute(data, { ...plan(), target: { x: 46, y: 8 } })).toBeNull();
  });
  it('keeps local comparisons free, saves a scoped pin, verifies the exact build and discards changed quotes', async () => {
    const snapshot = company();
    const props = { snapshot, management: snapshot.management!, busy: false, disabled: false, open: vi.fn(), command: vi.fn(), onClose: vi.fn(), onBuild: vi.fn() } as unknown as ShiftProps & { onBuild: ReturnType<typeof vi.fn> };
    vi.mocked(previewDeepClaim).mockResolvedValue({ allowed: true, reasons: [], company_revision: snapshot.revision, wages: 2 } as DeepClaimPreview);
    const root = render(<ShiftRoutes {...props}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Next passage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pin route on this device' }));
    expect(previewDeepClaim).not.toHaveBeenCalled();
    root.unmount();
    render(<ShiftRoutes {...props}/>);
    expect(screen.getByRole('button', { name: 'Choose building site, 2m · Main shaft' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Check build' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Set up build' }));
    expect(previewDeepClaim).toHaveBeenCalledWith(expect.objectContaining({ infrastructure_key: 'rail', target_y: 2, worker_ids: ['worker-a'] }), 3);
    expect(props.onBuild).toHaveBeenCalledWith({ x: 48, y: 2 }, 'rail', 'worker-a', 20);
    fireEvent.click(screen.getByRole('button', { name: 'Ventilation' }));
    expect(screen.queryByRole('button', { name: 'Set up build' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Haul Rail' }));
    expect(screen.queryByRole('button', { name: 'Set up build' })).toBeNull();
    expect(props.command).not.toHaveBeenCalled();
  });
});
