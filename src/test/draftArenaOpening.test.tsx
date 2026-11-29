import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftFormatSelector } from '@/components/drafts/DraftFormatSelector';
import { useDraftArenaOpening } from '@/components/drafts/useDraftArenaOpening';

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
  vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: false } as MediaQueryList));
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

function Lobby() {
  const { key, pathname } = useLocation();
  const opening = useDraftArenaOpening(key, true);
  return <><DraftFormatSelector /><output aria-label="Location">{pathname}</output><output aria-label="Opening">{String(opening)}</output></>;
}

describe('Draft Arena entrance', () => {
  it.each([
    ['/drafts/my-room', 'Classic'],
    ['/drafts/lineup/my-room', 'Lineup'],
    ['/drafts/my-room/magazine?live=1', 'LIVE'],
  ])('keeps the correct format selected inside %s', (path, label) => {
    render(<MemoryRouter initialEntries={[path]}><DraftFormatSelector /></MemoryRouter>);
    expect(screen.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'location');
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(1);
  });

  it('leaves the format selector clear when viewing season records', () => {
    render(<MemoryRouter initialEntries={['/drafts?tab=season']}><DraftFormatSelector /></MemoryRouter>);
    expect(document.querySelector('[aria-current]')).toBeNull();
  });
  it('lets a member enter another format during the opening without a modal or focus trap', () => {
    render(<MemoryRouter initialEntries={['/drafts']}><Lobby /></MemoryRouter>);
    expect(screen.getByLabelText('Opening')).toHaveTextContent('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    const lineup = screen.getByRole('link', { name: 'Lineup' });
    lineup.focus();
    expect(lineup).toHaveFocus();
    fireEvent.click(lineup);
    expect(screen.getByLabelText('Location')).toHaveTextContent('/drafts/lineup');
    expect(lineup).toHaveAttribute('aria-current', 'page');
    expect(screen.getByLabelText('Opening')).toHaveTextContent('false');
    fireEvent.click(screen.getByRole('link', { name: 'LIVE' }));
    expect(screen.getByLabelText('Location')).toHaveTextContent('/drafts/live');
    expect(screen.getByLabelText('Opening')).toHaveTextContent('false');
  });

  it('finishes in under half a second and remains quiet when returning to the lobby', () => {
    const first = renderHook(() => useDraftArenaOpening('first', true));
    expect(first.result.current).toBe(true);
    act(() => vi.advanceTimersByTime(480));
    expect(first.result.current).toBe(false);
    first.unmount();
    expect(renderHook(() => useDraftArenaOpening('return', true)).result.current).toBe(false);
  });

  it('preserves a direct room or management entry and its return to the lobby', () => {
    const view = renderHook(({ key, lobby }) => useDraftArenaOpening(key, lobby), {
      initialProps: { key: 'notification', lobby: false },
    });
    expect(view.result.current).toBe(false);
    view.rerender({ key: 'return', lobby: true });
    expect(view.result.current).toBe(false);
  });

  it('skips the sequence with reduced motion or in a hidden tab and stops when backgrounded', () => {
    vi.mocked(window.matchMedia).mockImplementation(() => ({ matches: true } as MediaQueryList));
    const reduced = renderHook(() => useDraftArenaOpening('one', true));
    expect(reduced.result.current).toBe(false);
    reduced.unmount();
    vi.mocked(window.matchMedia).mockImplementation(() => ({ matches: false } as MediaQueryList));
    sessionStorage.clear();
    const view = renderHook(() => useDraftArenaOpening('two', true));
    expect(view.result.current).toBe(true);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(view.result.current).toBe(false);
    sessionStorage.clear();
    expect(renderHook(() => useDraftArenaOpening('hidden', true)).result.current).toBe(false);
  });
});
