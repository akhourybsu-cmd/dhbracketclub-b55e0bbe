import { formatDistanceToNowStrict } from 'date-fns';

/** Only internal deep links belong in the personal notification inbox. */
export function notificationPath(url: string | null) {
  if (!url || !url.startsWith('/') || url.startsWith('//') || url.includes('\\') || [...url].some(char=>char.charCodeAt(0)<32)) return null;
  return url;
}

export function notificationTime(iso: string) {
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? formatDistanceToNowStrict(date, { addSuffix: true }) : 'Recently';
}

export function notificationCursor(id: string, createdAt: string) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) || !/^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?$/.test(createdAt)) throw new Error('Invalid notification cursor');
  return `created_at.lt.${createdAt},and(created_at.eq.${createdAt},id.lt.${id})`;
}

// Both surfaces honor the active shell's destinations. The bell also filters
// by club. Never infer a source from a member's name or free-form message.
const notificationRoots: Record<string, string> = {
  mention: '/chat', reply: '/chat', reaction: '/chat', chat: '/chat',
  draft: '/drafts', draft_turn: '/drafts', showdown: '/showdown',
  call_sheet: '/call-sheet', deep_claim: '/deep-claim', vacancy: '/vacancy-colony',
  landfall: '/landfall', poll: '/polls', event: '/events', posts: '/posts',
  lore: '/lore', celebrations: '/celebrations', narrative: '/narrative',
  rankings: '/rankings', brackets: '/brackets', pickem: '/nfl',
  portfolio_wars: '/portfolio-wars', lockbox: '/vaultbound?mode=club', nexus: '/nexus',
  runedelve: '/rune-delve', readshift: '/readshift', forge: '/workouts',
  daily_find: '/finds', media_lists: '/media-lists',
};

export function showClubPreview(
  item: { club_id: string | null; url: string | null; type: string },
  club: string | undefined,
  available: (path: string) => boolean,
) {
  return (!item.club_id || item.club_id === club) && notificationSourceAvailable(item, available);
}

export function notificationSourceAvailable(
  item: { url: string | null; type: string },
  available: (path: string) => boolean,
) {
  const path = notificationPath(item.url);
  const root = path?.split(/[/?#]/)[1]?.toLowerCase();
  if (root === 'dh-pocket') {
    const game = new URL(path!, 'https://dh.invalid').searchParams.get('game');
    return available('/dh-pocket') && (!game || available('/dh-pocket?game=' + game));
  }
  if (root === 'pools') return available('/brackets');
  if (root && !available('/' + root)) return false;
  // Mentions can originate in discussions as well as chat.
  if (root && ['mention', 'reply', 'reaction'].includes(item.type)) return true;
  const source = notificationRoots[item.type];
  return !source || available(source);
}
