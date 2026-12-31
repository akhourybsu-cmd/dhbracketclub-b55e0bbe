import { VAULTBOUND } from '@/lib/lockbox/brand';
import { BookOpen, FlaskConical, Gamepad2, Joystick, Trophy, Wrench, Boxes } from 'lucide-react';
import { APP_NAV_SECTIONS } from '@/lib/appNavigation';
import { gameLibraryPathForSlug, visibleLibraryGames } from '@/lib/gameLibraries';
import { getOnboarding } from '@/lib/onboarding/registry';
import { NAV_ASSET_SLUGS, type InstalledAsset, type PlatformAsset } from '@/types/assets';

// Match the destinations members actually see. The original "games" metadata
// includes both NFL picks and handheld cartridges, which live in different places.
export const collections = [
  { id: 'club', label: 'Club life', icon: BookOpen },
  { id: 'competitions', label: 'Competitions', icon: Trophy },
  { id: 'games', label: 'DH Games', icon: Joystick },
  { id: 'pocket', label: 'DH Pocket', icon: Gamepad2 },
  { id: 'tools', label: 'Admin tools', icon: Wrench },
  { id: 'beta', label: 'Experimental', icon: FlaskConical },
  { id: 'more', label: 'More apps', icon: Boxes },
] as const;
export type Collection = typeof collections[number]['id'];

const navigation = new Map(APP_NAV_SECTIONS.flatMap(section =>
  section.items.map(item => [NAV_ASSET_SLUGS[item.path], { ...item, section: section.label }] as const)
).filter(([slug]) => !!slug));

export function collectionFor(asset: PlatformAsset): Collection {
  const library = gameLibraryPathForSlug(asset.slug);
  if (library) return library === '/dh-pocket' ? 'pocket' : 'games';
  if (navigation.get(asset.slug)?.section === 'Competitions') return 'competitions';
  if (asset.category === 'experimental') return 'beta';
  if (asset.category === 'admin-tools') return 'tools';
  if (navigation.has(asset.slug) || asset.category === 'social' || asset.category === 'events') return 'club';
  return 'more';
}

// One concrete example on the shelf and a description of what the club can
// actually do in the current edition. Older seed descriptions predate the
// library split, Rune Delve's puzzles and the new solo Nexus rules.
const guides: Record<string, [string, string]> = {
  chat: ['Talk in channels and threads.', 'Give each topic its own channel. Members can reply in threads, share files and react to messages.'],
  events: ['Plan a night and collect RSVPs.', 'Set a time and place for the next meetup. Your club can see the details and tell you who’s coming.'],
  feed: ['Catch up on club activity.', 'See updates from across the club in one feed. Open an update to follow the activity it came from.'],
  'daily-find': ['Trade favorite clips and finds.', 'Members post finds to The Drop, watch clips and react to what friends share.'],
  'media-lists': ['Rank and review your favorites.', 'Look up a title, add it to a personal list and leave a review. Compare your order with friends in the club.'],
  posts: ['Give a conversation its own space.', 'Start a discussion with a post. Replies stay with the original topic so members can catch up later.'],
  'shared-media': ['Find past links and photos.', 'Browse the links, images and clips your club has shared without scrolling back through conversations.'],
  lore: ['Save stories and inside jokes.', 'Keep a shared history of the club. Add the story behind a running joke or record a memorable night.'],
  polls: ['Put a question to a vote.', 'Ask the club a question, set the choices and see how the votes come in.'],
  rankings: ['Compare everyone’s top picks.', 'Start with a shared topic and a set of entries. Members put them in order and compare their rankings.'],
  'birthdays-milestones': ['Remember birthdays and milestones.', 'Members add dates from their profile. Choose how the club celebrates them in Club Settings.'],
  'draft-arena': ['Draft anything, pick by pick.', 'Pick a topic and take turns building rosters. Try a classic draft, fill specific lineup slots or run a live draft together.'],
  'nfl-pickem': ['Make weekly NFL picks.', 'Pick a winner for each game until its kickoff. Follow the scores and see how the club standings change as games go final.'],
  brackets: ['Run a knockout tournament.', 'Build a bracket for your event, invite the club to enter and follow the matchups through the final.'],
  'portfolio-wars': ['Compete with a virtual portfolio.', 'Trade stocks with a simulated account. Compare the value of your holdings with the rest of the club.'],
  'workout-competition': ['Turn workouts into weekly contests.', 'Launch a weekly fitness challenge. Members log workouts, build streaks and compete on the club leaderboard.'],
  'call-sheet-football': ['Coach a team through a season.', 'Build a roster and design your own plays. Lock in a weekly game plan against another coach, then watch the simulation and review the film.'],
  'dh-pinball': ['Play Switchyard 13 pinball.', 'Light both numbers and shoot Station 13 for multiball. Learn the shots in Practice. Each member’s best score stays on their device.'],
  'deep-claim': ['Run a mining company.', 'Hire workers and dispatch crews into a persistent mine. Expeditions continue while you’re away. Sell the haul or invest it in your operation.'],
  'nexus-defense': ['Hold the line against endless waves.', 'Each player defends a central core. Choose upgrades between waves and spend earned credits on weapons for the next run.'],
  'rune-delve': ['Solve a dungeon room by room.', 'Move runestones onto sigils, unlock passages and carry clues between rooms as the puzzles grow more complex.'],
  vacancy: ['Keep a shared motel alive.', 'Each member looks after one survivor. Take shifts, bring back supplies and decide together what to build before the next night.'],
  landfall: ['Build on a shared property map.', 'Run your own company alongside the club. Buy plots, match businesses to demand and compete on net worth over a season.'],
  'dh-showdown': ['Challenge a friend on your schedule.', 'Choose a mini-game and invite one club member. Play at different times, compare the result and offer a rematch.'],
  lockbox: [VAULTBOUND.tagline, VAULTBOUND.description],
  readshift: ['Guess who wrote each answer.', 'Everyone answers a prompt with a secret instruction. Read the anonymous answers and decide who sounds like themselves and who’s bluffing.'],
  'narrative-rpg': ['Three friends. A tape. One very expensive dinner.', 'Read eight chapters set in Velvetaine, 1984. Play one of three friends, run the scene as game master or follow your club’s story as it unfolds.'],
  'splendid-journey': ['Guide a hero through a story.', 'Take up a hero, make choices and follow their consequences. The journey keeps a record of what happened.'],
  mesomon: ['Explore Port Marche with Rillick.', 'Explore a harbor town, meet its residents and bond with a Mesomon. Take your companion into turn-based battles.'],
  'dead-air': ['Tune between two eras of TV.', 'Follow Nell into Studio A. Switch between HOUSE and TAPE to find a missing reel and uncover Ruth’s part in the broadcast.'],
  bellwake: ['Survive the parish until dawn.', 'Steer the Bellkeeper through a growing crowd of enemies. Choose weapons and upgrades as the night unfolds.'],
  'chain-rattle': ['Shape a disc around the trees.', 'Aim a throw, choose its bend and land in the basket. Play the daily challenge or take on a longer course.'],
  riftwatch: ['Defend the sky in a pocket arcade.', 'Move into position, fire through enemy formations and try to beat the club’s best score.'],
};

export function describeAsset(asset: PlatformAsset) {
  const nav = navigation.get(asset.slug);
  const library = gameLibraryPathForSlug(asset.slug);
  const game = library && visibleLibraryGames(library, slug => slug === asset.slug)[0];
  const group = collectionFor(asset);
  const tour = getOnboarding(asset.slug);
  const guide = guides[asset.slug];
  const name = nav?.label ?? game?.title ?? asset.name;
  const short = guide?.[0] || asset.short_description || tour?.shortDescription;
  const description = guide?.[1] || asset.full_description || short;
  const location = game ? (library === '/dh-pocket' ? 'DH Pocket' : 'DH Games')
    : nav?.section ?? ({ navigation: 'Main menu', games: 'Compete', admin: 'Admin tools', social: 'Club life', community: 'Club life' }[asset.placement_area] ?? 'Club menu');
  const search = [name, asset.name, short, asset.slug, asset.category, game?.genre, location, ...(tour?.tags ?? [])]
    .join(' ').toLowerCase();
  return { asset, group, name, short, description, location, path: game?.path ?? nav?.path, tour, search };
}
export type Listing = ReturnType<typeof describeAsset>;

export function setupLink(slug: string, { isAppAdmin, isPlatformOwner }: { isAppAdmin: boolean; isPlatformOwner: boolean }) {
  if (slug === 'workout-competition') return { label: 'Manage workouts', to: '/workouts/admin' };
  if (slug === 'nfl-pickem' && (isAppAdmin || isPlatformOwner)) return { label: 'NFL settings', to: '/pickem/admin' };
  if (slug === 'birthdays-milestones') return { label: 'Celebration settings', to: `/club/settings?tab=apps&tool=${slug}` };
  if (slug === 'chat' && isAppAdmin) return { label: 'Message reports', to: `/club/settings?tab=apps&tool=${slug}` };
  if (slug === 'narrative-rpg') return { label: 'Flamingo table', to: `/club/settings?tab=apps&tool=${slug}` };
}

export function installationStatus(row: InstalledAsset) {
  return !row.enabled ? 'Disabled' : row.visible_to_members ? 'Live' : 'Hidden';
}
