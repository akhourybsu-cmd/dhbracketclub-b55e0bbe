export type AssetCategory =
  | 'games'
  | 'social'
  | 'events'
  | 'admin-tools'
  | 'experimental';

export type PlacementArea =
  | 'games'
  | 'navigation'
  | 'community'
  | 'social'
  | 'admin';

export interface PlatformAsset {
  id: string;
  name: string;
  slug: string;
  category: AssetCategory;
  short_description: string;
  full_description: string;
  icon_name: string;
  placement_area: PlacementArea;
  requires_configuration: boolean;
  default_configuration_json: Record<string, unknown>;
  is_active: boolean;
  is_premium: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface InstalledAsset {
  id: string;
  club_id: string;
  asset_id: string;
  installed_by: string | null;
  installed_at: string;
  enabled: boolean;
  visible_to_members: boolean;
  configuration_json: Record<string, unknown>;
  sort_order: number;
  created_at: string;
  updated_at: string;
  asset: PlatformAsset;
}

/** These shared worlds require a member-visible installation even for club admins. */
export function canDiscoverAsset(slug: string, visibleToMembers: boolean, isClubAdmin: boolean) {
  return visibleToMembers || (isClubAdmin && slug !== 'landfall' && slug !== 'vacancy' && slug !== 'media-lists' && slug !== 'narrative-rpg');
}

/** Map from nav path → asset slug for filtering */
export const NAV_ASSET_SLUGS: Record<string, string> = {
  '/showdown':        'dh-showdown',
  '/call-sheet':      'call-sheet-football',
  '/deep-claim':      'deep-claim',
  '/pinball':         'dh-pinball',
  '/landfall':        'landfall',
  '/vacancy-colony':   'vacancy',
  '/dh-pocket?game=bellwake': 'bellwake',
  '/dh-pocket?game=chain-rattle': 'chain-rattle',
  '/riftwatch':       'riftwatch',
  '/mesomon':         'mesomon',
  '/drafts':          'draft-arena',
  '/readshift':       'readshift',
  '/rune-delve':      'rune-delve',
  '/nexus':           'nexus-defense',
  '/nfl':             'nfl-pickem',
  '/pickem':          'nfl-pickem',
  '/brackets':        'brackets',
  '/portfolio-wars':  'portfolio-wars',
  '/vaultbound':      'lockbox',
  '/lockbox':         'lockbox',
  '/chat':            'chat',
  '/events':          'events',
  '/lore':            'lore',
  '/finds':           'daily-find',
  '/feed':            'feed',
  '/polls':           'polls',
  '/media-lists':     'media-lists',
  '/rankings':        'rankings',
  '/posts':           'posts',
  '/shared':          'shared-media',
  '/celebrations':    'birthdays-milestones',
  '/narrative':       'narrative-rpg',
  '/workouts':        'workout-competition',
  '/journey':         'splendid-journey',
};

export const CATEGORY_META: Record<string, { label: string; color: string }> = {
  games:          { label: 'Games',       color: 'hsl(var(--primary))' },
  social:         { label: 'Social',      color: 'hsl(200 80% 55%)' },
  events:         { label: 'Events',      color: 'hsl(38 100% 60%)' },
  'admin-tools':  { label: 'Admin Tools', color: 'hsl(var(--gold))' },
  experimental:   { label: 'Experimental', color: 'hsl(270 70% 65%)' },
};
