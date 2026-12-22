# DH Home

`/dashboard` uses one responsive composition on phone, tablet and desktop. `DashboardPage` owns the base profile/activity/calendar/draft queries and assembles the data. `useHomeSignals` owns independent, cached feature signals; `MobileHome` (the retained export name) presents the same Home at every breakpoint. The legacy desktop dashboard is no longer mounted.

## Hierarchy and themes

Home starts with For you, Your apps, DH Score, Club activity and In focus, subject to availability. Open the three-dot Club extras menu and choose **Customize home**. Members can reorder and hide sections, switch between Clubhouse, Compact and Minimal headers, choose the opening activity tab, toggle the Pocket launcher, arrange up to six shortcuts and select up to four focus cards. Automatic selection follows available apps. The editor keeps one section visible. If a change to the club removes the last selected section, For you remains accessible.

Four presets offer starting points. Each keeps hidden sections, pins, focus picks, the DH Pocket setting and the preferred activity tab. If the usual first section is unavailable, the thumbnail names the first visible section.

| Preset | First section | Header | Wide screens | Shortcuts | Updates before Show all |
| --- | --- | --- | --- | --- | --- |
| Classic | For you | Clubhouse | Auto | Tiles | 5 |
| Launcher | Your apps | Minimal | Split | Rows | 3 |
| Social | Club activity | Compact | Single | Tiles | 8 |
| Scoreboard | DH Score | Clubhouse | Split | List | 3 |

Display lets members set columns, shortcut style and activity length independently. Wide screens can group sections automatically, center a single column or pair sections in equal columns. Small screens always stack sections in reading order. Preview renders a read-only copy of Home with the current draft and available data. Back or Escape in Preview returns to the editor. Reset in Layout restores default layout and display choices while keeping pins and focus picks. Other tabs reset their own controls.

Done saves changed preferences in Supabase Auth user metadata under `dh_home_v2_<clubId>`. The editor discards unsaved changes on cancel and offers a retry after a failed save. The dashboard uses the signed-in session for the initial layout and refreshes the account copy on mount. Existing `dh_home_quickbar_v1:<user>:<club>` pins are respected until a layout is saved. No migration is required for layout preferences.

Light mode uses paper surfaces, deep green ink and restrained category colors. Dark mode uses layered charcoal surfaces and softer accents. Both use the same typography, spacing and information hierarchy. Entrance and hover motion respect reduced motion. Keyboard navigation, native progress labels, 44px controls and portaled sheets are retained.

## Real signals

- DH progress comes from `dh_home_progress(p_club_id)`, an authenticated, membership-checked RPC. It reconciles the same public member cohort as the board before ranking, then returns only the caller's lifetime score, unlocked count, current club standing and up to eight unfinished goal candidates. Private sessions receive no public rank. Pinned goals sort first; Home filters candidates to available features. It never marks achievement reveals as viewed. Opening Home is not an engagement event; evaluation can settle already-earned feats from saved activity.
- The Drop reads the current club's three newest contributions, including title, kind and author. These also enter the activity view when The Drop is enabled, independently of the Feed plugin. Add a Drop opens the actual composer using `?compose=1`; opening it creates no post.
- Portfolio Wars reads the member's active portfolio in the current club, its actual starting capital and up to seven recorded values. Season return uses that starting balance. The chart contains actual observations and is omitted when insufficient data exists. Values are explicitly recorded/as-of values, not live quotes; a chart-fetch failure does not hide a valid recorded portfolio value.
- Home opens standalone games through DH Games and handheld cartridges through DH Pocket. Nexus checks the current device for this member’s saved run in the active club. Only registered current endless checkpoints produce Resume; ended, unregistered and old path-game saves do not. Resume uses `/nexus/battle/endless`.
- FORGE reads the member's latest unfinished freeform session in the current club. Home does not start a workout or create a competition week.
- Feed rows include stored topic/title metadata. Draft urgency continues to use derived pick order instead of trusting a potentially stale current-picker column.

Each feature request has its own query state and a bounded timeout. A failed feature signal cannot blank the rest of Home. Base data also settles independently, retaining successful profile/calendar/activity responses and providing a retry for failed sources. Refresh updates the base data and eligible signals. Cache keys include the account and club; new signal queries only run for available apps.

## Secondary content and navigation

Member preferences control presentation only. The navigation, editor, progress links, feed, onboarding and profile options use current club availability independently of saved choices. Larger app widgets, presence, season and story details, What's New and PWA install remain in Club extras. Admins manage installations in settings.

The bell preview limits updates to the current club and account-wide messages. Both the preview and full inbox omit app notifications with unavailable destinations or source types. The unread count and Mark all read action apply to the whole account. Filtering never changes message history or score totals.

Tracked-goal links use `/feats?goal=<key>` and open the actual feat detail. A new-unlock reveal takes precedence over the detail, then returns to it on dismissal. Empty clubs retain their setup guidance. Availability/visibility checks gate app links, shortcuts, activity and signals.

## Validation

- `npm run test:unit`: includes dashboard scope, partial-source failures, updates, canonical Nexus resume, finite portfolio charts and saved-capital calculations.
- `npx tsc -p tsconfig.app.json --noEmit`, scoped ESLint and `npm run build`.
- `node scripts/test-dh-home-db.mjs`: real PostgreSQL Home/Feats protocol in isolated PGlite. Tests member-only access, fresh/complete careers, thresholds, pinned order, club standing, repeat evaluation without new score, and preserved achievement acknowledgements. Requires the same optional PGlite setup as `docs/DH_FEATS.md`.
- `node scripts/check-dh-home.mjs` against Vite :8080: actual Dashboard/shared shell/signals, goal detail and Drop composer with isolated data/peripheral hooks. Phone and desktop sizes in both themes; readable secondary-text contrast, no horizontal overflow, own-data filters, no feature creation, lazy extras, presets, preview, customization, activity, direct links, scoped Nexus resume, unavailable apps and independent error recovery.
- `node scripts/check-mobile-home-ui.mjs`: shared inbox, notifications, theme contrast, shortcut persistence, enlarged six-pin layout, keyboard focus, reduced motion and live resizing regression checks. These QA scripts perform no live account writes.

The only database addition is migration `20261029050000_dh_home_progress.sql`; existing source records and game economies are unchanged.
