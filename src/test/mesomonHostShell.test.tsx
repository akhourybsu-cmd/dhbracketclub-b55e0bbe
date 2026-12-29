import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, Link, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { useThemeChrome } from '@/hooks/useThemeChrome';
import { isMesomonConsole } from '@/lib/appNavigation';
import { fetchRemoteBuildId, nukeAndReload } from '@/lib/forceUpdate';

vi.mock('@/lib/forceUpdate', () => ({ fetchRemoteBuildId: vi.fn(), nukeAndReload: vi.fn() }));
vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));
vi.mock('sonner', () => ({ toast: vi.fn() }));

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

function Shell() {
  const { pathname } = useLocation();
  useThemeChrome(pathname);
  useAppUpdate();
  return <><Link to="/mesomon">Play</Link><Link to="/vacancy-colony">Play disc</Link><Link to="/compete">Exit</Link></>;
}

function openShell(path: string) {
  history.replaceState({}, '', path);
  return render(<BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Shell /></BrowserRouter>);
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState({}, '', '/');
  document.querySelector('meta[name="theme-color"]')?.remove();
  document.querySelector('meta[name="color-scheme"]')?.remove();
});

describe('Mesomon console identity', () => {
  it('opens and restores the actual document head on cold launches and client navigation', () => {
    const document = new DOMParser().parseFromString(read('index.html'), 'text/html');
    const script = Array.from(document.scripts).find(tag => tag.textContent?.includes('dh:route-changed'));
    const location = { pathname: '/MESOMON/' };
    const link = (rel: string) => document.querySelector(`link[rel="${rel}"]`)?.getAttribute('href');
    const meta = (name: string) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content');
    const originalTitle = document.title;
    expect(script).toBeDefined();
    runInNewContext(script!.textContent!, { document, location });

    expect(document.title).toBe('Mesomon · Port Marche');
    expect(meta('theme-color')).toBe('#102224');
    expect(meta('apple-mobile-web-app-title')).toBe('Mesomon');
    expect(link('manifest')).toBe('/games/mesomon/app.webmanifest');
    expect(link('icon')).toBe('/games/mesomon/icon-192.png');
    expect(link('apple-touch-icon')).toBe('/games/mesomon/icon-192.png');

    for (const path of ['/dh-pocket', '/compete', '/mesomon-news', '/mesomon/save/1', '/dh-pocket', '/mesomon']) {
      location.pathname = path;
      document.dispatchEvent(new Event('dh:route-changed'));
      expect(document.documentElement.hasAttribute('data-mesomon-console')).toBe(isMesomonConsole(path));
      expect(document.documentElement.hasAttribute('data-pocket-console')).toBe(path === '/dh-pocket');
      expect(document.title).toBe(isMesomonConsole(path) ? 'Mesomon · Port Marche' : path === '/dh-pocket' ? 'DH Pocket' : originalTitle);
      expect(link('manifest')).toBe(isMesomonConsole(path) ? '/games/mesomon/app.webmanifest' : '/manifest.webmanifest');
      expect(link('icon')).toBe(isMesomonConsole(path) ? '/games/mesomon/icon-192.png' : '/favicon.png');
      expect(meta('apple-mobile-web-app-title')).toBe(isMesomonConsole(path) ? 'Mesomon' : path === '/dh-pocket' ? 'DH Pocket' : 'DH Club');
    }
  });

  it('publishes separate game and club installs with correctly sized home-screen artwork', () => {
    const game = JSON.parse(read('public/games/mesomon/app.webmanifest'));
    const club = JSON.parse(read('public/manifest.webmanifest'));
    expect(game.id).not.toBe(club.id);
    expect(game.start_url).toBe('/mesomon');
    expect(game.display_override).toContain('fullscreen');
    expect(club.start_url).toMatch(/^\/dashboard/);
    for (const icon of game.icons) {
      const png = readFileSync(resolve(process.cwd(), 'public/games/mesomon', icon.src));
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
    }
  });

  it.each([
    { entry: '/mesomon', gameMounted: false, recover: true },
    { entry: '/mesomon', gameMounted: true, recover: false },
    { entry: '/dh-pocket', gameMounted: true, recover: false },
    { entry: '/compete', gameMounted: true, recover: false },
    { entry: '/readshift', gameMounted: true, recover: false },
  ])('handles a stale bootstrap response from $entry with gameMounted=$gameMounted', async ({ entry, gameMounted, recover }) => {
    const document = new DOMParser().parseFromString(read('index.html'), 'text/html');
    document.documentElement.toggleAttribute('data-mesomon-console', entry === '/mesomon');
    document.documentElement.toggleAttribute('data-pocket-console', entry === '/dh-pocket');
    const script = Array.from(document.scripts).find(tag => tag.textContent?.includes('var forceKill'));
    const location = { href: `https://example.test${entry}`, replace: vi.fn() };
    localStorage.setItem('__dh_build_id__', 'old');
    let respond!: (response: { ok: boolean; text: () => string }) => void;
    const fetch = () => new Promise(resolve => { respond = resolve; });
    runInNewContext(script!.textContent!, {
      document, window: { location }, navigator: {}, URL, localStorage, sessionStorage, fetch,
      console: { warn: vi.fn(), error: vi.fn() },
    });
    if (gameMounted) {
      location.href = entry === '/dh-pocket' ? 'https://example.test/dh-pocket' : 'https://example.test/mesomon';
      document.documentElement.toggleAttribute('data-mesomon-console', entry !== '/dh-pocket' && entry !== '/readshift');
      document.documentElement.toggleAttribute('data-dh-games', entry === '/readshift');
      const consoleShell = document.createElement('main');
      consoleShell.className = 'mm-device';
      document.body.append(consoleShell);
    }
    respond({ ok: true, text: () => '{"buildId":"latest"}' });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(location.replace).toHaveBeenCalledTimes(recover ? 1 : 0);
    expect(sessionStorage.getItem('__dh_nuked__')).toBe(recover ? '1' : null);
  });

  it.each([
    ['/readshift/new', '#150b20'],
    ['/pinball', '#081725'],
    ['/pinball/switchyard-13', '#081725'],
  ])('matches mobile browser color for %s, then restores the club theme', async (path, edge) => {
    vi.mocked(fetchRemoteBuildId).mockResolvedValue('dev');
    openShell(path);
    expect(document.documentElement).toHaveAttribute('data-dh-games');
    const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
    expect(color.content).toBe(edge);
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
    expect(fetchRemoteBuildId).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByText('Exit')); });
    expect(document.documentElement).not.toHaveAttribute('data-dh-games');
    expect(color.content).toBe('#e9eeea');
    expect(fetchRemoteBuildId).toHaveBeenCalled();
  });

  it.each(['/mesomon', '/dh-pocket'])('keeps %s dark, defers updates and restores the club theme on exit', async (path) => {
    vi.useFakeTimers();
    vi.mocked(fetchRemoteBuildId).mockResolvedValue('dev');
    openShell(path);
    const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
    expect(color.content).toBe('#102224');
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await vi.advanceTimersByTimeAsync(40000);
    });
    expect(fetchRemoteBuildId).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByText('Exit')); });
    expect(color.content).toBe('#e9eeea');
    expect(fetchRemoteBuildId).toHaveBeenCalled();
  });

  it.each(['Play', 'Play disc'])('defers a scheduled club update for %s and applies it once on exit', async play => {
    vi.useFakeTimers();
    vi.stubGlobal('__BUILD_ID__', 'local');
    vi.mocked(fetchRemoteBuildId).mockResolvedValue('next');
    await act(async () => { openShell('/compete'); });
    expect(localStorage.getItem('dh_update_last_prompted_remote_v1')).toBe('next');
    await act(async () => { fireEvent.click(screen.getByText(play)); });
    await act(async () => { await vi.advanceTimersByTimeAsync(11000); });
    expect(nukeAndReload).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByText('Exit')); });
    expect(nukeAndReload).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('dh_update_last_nuked_remote_v1')).toBe('next');
  });
});
