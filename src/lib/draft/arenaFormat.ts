export type ArenaFormat = 'classic' | 'lineup' | 'live';

export function getArenaFormat(pathname: string, search: string): ArenaFormat {
  if (/^\/drafts\/lineup(?:\/|$)/.test(pathname)) return 'lineup';
  if (/^\/drafts\/live(?:\/|$)/.test(pathname) ||
      (/\/magazine\/?$/.test(pathname) && new URLSearchParams(search).get('live') === '1')) return 'live';
  return 'classic';
}

export const arenaFormats = [
  { id: 'classic', to: '/drafts', label: 'Classic', detail: 'Snake draft', menuLabel: 'Draft rooms' },
  { id: 'lineup', to: '/drafts/lineup', label: 'Lineup', detail: 'Roster slots', menuLabel: 'Lineup Drafts' },
  { id: 'live', to: '/drafts/live', label: 'LIVE', detail: 'Hosted event', menuLabel: 'LIVE arena' },
] as const;

export function isArenaSection(pathname: string, search: string) {
  const path = pathname.replace(/\/$/, '');
  return /^\/drafts\/seasons(?:\/|$)/.test(path) ||
    (path === '/drafts' && ['season', 'stats', 'commissioner'].includes(new URLSearchParams(search).get('tab') ?? ''));
}
