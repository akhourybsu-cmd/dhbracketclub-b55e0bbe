import { useLayoutEffect } from 'react';
import { isDHGamesRoute, isHandheldRoute } from '@/lib/appNavigation';
import { useTheme } from 'next-themes';

const COLORS = {
  dark: '#0d1210',
  light: '#e9eeea',
} as const;

// Match the edges of fixed-palette games even when the club uses light mode.
// Showdown follows the member's theme.
const GAME_COLORS: Record<string, string> = {
  'dh-games': '#090e15', pinball: '#081725', vaultbound: '#090e15', lockbox: '#090e15',
  'call-sheet': '#080f17', 'deep-claim': '#100f0e', landfall: '#102e40',
  nexus: '#070b12', readshift: '#150b20', 'rune-delve': '#091315',
  'vacancy-colony': '#101e1c', journey: '#141210', narrative: '#0c121b',
};

/** Keeps browser/PWA chrome visually attached to the active app theme. */
export function useThemeChrome(pathname: string) {
  const { resolvedTheme, theme } = useTheme();

  useLayoutEffect(() => {
    document.dispatchEvent(new Event('dh:route-changed'));
    const handheld = isHandheldRoute(pathname);
    const game = isDHGamesRoute(pathname);
    document.documentElement.toggleAttribute('data-dh-games', game);
    const gameColor = game ? GAME_COLORS[pathname.split('/')[1].toLowerCase()] : undefined;
    const active = !gameColor && !handheld && (resolvedTheme ?? theme) === 'light' ? 'light' : 'dark';
    const color = gameColor ?? (handheld ? '#102224' : COLORS[active]);

    let themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!themeColor) {
      themeColor = document.createElement('meta');
      themeColor.name = 'theme-color';
      document.head.appendChild(themeColor);
    }
    themeColor.content = color;

    let colorScheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (!colorScheme) {
      colorScheme = document.createElement('meta');
      colorScheme.name = 'color-scheme';
      document.head.appendChild(colorScheme);
    }
    colorScheme.content = active;
    if (game) return () => document.documentElement.removeAttribute('data-dh-games');
  }, [resolvedTheme, theme, pathname]);
}
