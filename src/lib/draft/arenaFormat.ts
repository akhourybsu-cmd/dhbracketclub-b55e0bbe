export type ArenaFormat = 'classic' | 'lineup' | 'live';

export function getArenaFormat(pathname: string, search: string): ArenaFormat {
  if (/^\/drafts\/lineup(?:\/|$)/.test(pathname)) return 'lineup';
  if (/^\/drafts\/live(?:\/|$)/.test(pathname) ||
      (/\/magazine\/?$/.test(pathname) && new URLSearchParams(search).get('live') === '1')) return 'live';
  return 'classic';
}
