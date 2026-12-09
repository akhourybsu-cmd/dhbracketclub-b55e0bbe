// Local PostgREST responses for browser tests. Each fixture instance owns its own picks.
export async function installNflFixture(page, base, theme) {
  const member = 'member';
  const club = 'club';
  const hour = 3_600_000;
  const now = Date.now();
  let serverTime = now;
  await page.clock.setFixedTime(now);
  const timestamp = hours => new Date(now + hours * hour).toISOString();
  const season = { id: 'season', name: 'NFL Season', year: 2026, current_week: 1, status: 'active' };
  const week = { id: 'week', season_id: season.id, week_number: 1, label: 'Week 1', starts_at: timestamp(-1), ends_at: timestamp(168), status: 'partially_locked', featured_game_id: 'next' };
  const team = (abbr, city, name) => ({ id: abbr, abbr, city, name, logo_url: null });
  const teams = [
    team('SF', 'San Francisco', '49ers'), team('LAR', 'Los Angeles', 'Rams'),
    team('GB', 'Green Bay', 'Packers'), team('DET', 'Detroit', 'Lions'),
    team('BUF', 'Buffalo', 'Bills'), team('MIA', 'Miami', 'Dolphins'),
  ];
  const game = (id, away, home, hoursUntilKickoff) => ({
    id, week_id: week.id, season_id: season.id, away_team_id: away, home_team_id: home,
    status: 'scheduled', kickoff_at: timestamp(hoursUntilKickoff), home_score: null, away_score: null,
  });
  const games = [
    { ...game('closed', 'GB', 'DET', -1), pickem_unlock_until: timestamp(2) },
    game('next', 'BUF', 'MIA', 2 / 60),
    game('open', 'SF', 'LAR', 96),
  ];
  const kickoff = id => Date.parse(games.find(game => game.id === id)?.kickoff_at);
  const upcoming = id => serverTime < kickoff(id);
  const peerPicks = [
    { user_id: 'peer', club_id: club, week_id: week.id, game_id: 'closed', picked_team_id: 'DET' },
    { user_id: 'peer', club_id: club, week_id: week.id, game_id: 'next', picked_team_id: 'BUF' },
  ];
  const market = { club_id: club, week_id: week.id, game_id: 'open', market_type: 'passing_yards',
    operator: 'gte', threshold: 200, source_provider: 'espn-roster', subject_external_id: 'qb', status: 'open' };
  const markets = [
    { ...market, id: 'advisory', display_text: 'Questionable Quarterback · 200+ passing yards', availability_status: 'review', availability_note: 'Injury or availability concern.' },
    { ...market, id: 'stale', display_text: 'Pending Recheck Receiver · 4+ receptions', market_type: 'receptions', threshold: 4, availability_status: 'verified', availability_checked_at: null },
    { ...market, id: 'cancelled', display_text: 'Unavailable Running Back · 50+ rushing yards', market_type: 'rushing_yards', threshold: 50, status: 'void', void_reason: 'Player out before kickoff. Pick cancelled; no chain penalty.' },
  ];
  const reads = {
    nfl_seasons: [season], nfl_weeks: [{ ...week, markets: [{ count: markets.length }] }],
    nfl_games: games, nfl_teams: teams, nfl_chain_markets: markets, user_roles: [],
    nfl_weekly_standings: [], nfl_season_standings: [], club_members: [], profiles: [],
    nfl_chain_standings: [], nfl_chain_game_cards: [], nfl_team_records: [],
    nfl_picks: [], nfl_tiebreakers: [],
  };
  let legIds = ['cancelled'];
  const chainWrites = [];
  const pickWrites = [];
  const unexpected = [];
  let pendingWrite;

  const fixtureDocument = await page.request.get(base + '/scripts/fixtures/nfl-availability.html');
  if (!fixtureDocument.ok()) throw new Error('NFL browser fixture could not load.');
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (route.request().isNavigationRequest()) return route.fulfill({ response: fixtureDocument });
    return route.continue();
  });
  // The production client points at this ephemeral Vite origin. No external NFL data is read.
  await page.routeWebSocket('**/realtime/**', () => {});
  const mockModule = (pattern, body) => page.route(pattern, route => route.fulfill({ contentType: 'text/javascript', body }));
  await mockModule('**/src/contexts/AuthContext.tsx*', `const user={id:${JSON.stringify(member)}};export const useAuth=()=>({user,loading:false});`);
  await mockModule('**/src/contexts/ClubContext.tsx*', `const club={id:${JSON.stringify(club)}};export const useClub=()=>({club,isClubAdmin:false,loading:false});`);
  await mockModule('**/src/hooks/useClubAssets.ts*', 'export const useClubAssets=()=>({isInstalled:slug=>slug==="nfl-pickem",loading:false});');
  await page.addInitScript(theme => {
    localStorage.setItem('theme', theme);
    localStorage.setItem('dh-club-sound-enabled', 'false');
  }, theme);

  await page.route('**/rest/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base) return route.abort();
    const name = url.pathname.split('/').pop();
    const method = request.method();
    const json = (value, status = 200) => route.fulfill({ status, json: value });
    if (name === 'get_nfl_chain_board') return json({
      mode: 'per_game_30m', availability_mode: 'pick_then_void', unlocked: true,
      games: games.map(game => ({ game_id: game.id, unlocked: serverTime < kickoff(game.id) - hour / 2 })),
    });
    if (name === 'save_nfl_chain_game' && method === 'POST') {
      const payload = request.postDataJSON();
      chainWrites.push(payload);
      legIds = payload._market_ids;
      return json({ saved: true });
    }
    if (name === 'nfl_picks' && method === 'POST') {
      const payload = request.postDataJSON();
      pickWrites.push(payload);
      const gate = pendingWrite;
      pendingWrite = undefined;
      if (gate) {
        gate.started();
        if (!await gate.wait) return json({ message: 'Could not save pick. Try again.' }, 409);
      }
      if (!upcoming(payload.game_id)) return json({ message: 'Picks locked' }, 409);
      const record = { ...payload, club_id: club, id: 'pick-' + payload.game_id };
      reads.nfl_picks = [...reads.nfl_picks.filter(pick => pick.game_id !== payload.game_id), record];
      return json(record);
    }
    if (name === 'nfl_picks' && method === 'DELETE') {
      const removed = reads.nfl_picks.filter(pick => 'eq.' + pick.id === url.searchParams.get('id') && upcoming(pick.game_id));
      reads.nfl_picks = reads.nfl_picks.filter(pick => !removed.includes(pick));
      return json(removed);
    }
    if (name === 'nfl_tiebreakers' && method === 'POST') {
      if (!upcoming(week.featured_game_id)) return json({ message: 'Tiebreaker locked' }, 409);
      reads.nfl_tiebreakers = [{ ...request.postDataJSON(), id: 'tiebreaker', club_id: club }];
      return json(reads.nfl_tiebreakers[0]);
    }
    if (name === 'nfl_chain_entries' && method === 'GET') return json([{
      id: 'entry', user_id: member, week_id: week.id, season_id: season.id, week, links_risked: legIds.length,
      legs: legIds.map(id => {
        const m = markets.find(row => row.id === id);
        return { market_id: id, status: m.status === 'void' ? 'void' : 'pending', display_text: m.display_text, void_reason: m.void_reason, market: { game_id: 'open' } };
      }),
    }]);
    if (name in reads && method === 'GET') {
      let rows = reads[name];
      if (name === 'nfl_picks') rows = [...rows, ...peerPicks.filter(pick => !upcoming(pick.game_id))];
      for (const [key, filter] of url.searchParams) {
        if (filter.startsWith('eq.') && rows.some(row => key in row)) {
          rows = rows.filter(row => String(row[key]) === filter.slice(3));
        }
      }
      return json(rows);
    }
    unexpected.push(method + ' ' + url.pathname);
    return json({ message: 'Unexpected NFL fixture request' }, 400);
  });
  return { reads, chainWrites, pickWrites, unexpected,
    kickoff,
    async advanceTo(time) {
      serverTime = time;
      await page.clock.setFixedTime(time);
    },
    holdNextPick() {
      let started, release;
      const startedPromise = new Promise(resolve => { started = resolve; });
      const wait = new Promise(resolve => { release = resolve; });
      pendingWrite = { started, wait };
      return { started: startedPromise, release };
    },
  };
}
