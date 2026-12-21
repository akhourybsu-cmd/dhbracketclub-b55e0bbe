# Everlist release guide

Everlist lives under Club life at `/media-lists`. Its optional Social asset is `media-lists`. Group Rankings and the game libraries are independent. There are no demo accounts or seeded ratings.

Open a reviewer’s list from a review, or select their name in People. **Both rated** shows the two scores together, including a score of zero. **New to you** shows picks you have yet to rate. Both views retain the other member’s original positions within the selected category. Return to **Full list** to see the entire selection.

## Scope and access

Everlist fills the viewport on phones and desktops. The arrow beside DH returns to the dashboard. On mobile the center Add button opens the same picker as Add pick on desktop. Motion follows the device preference. The catalog starts with 288 releases across seven searchable categories. Members can also add videos by link. Some songs share their cover with the album. The four featured backdrops, DM Sans font and license are bundled with the application. Thumbnail provenance is in `public/everlist/sources.json`. Artwork remains the property of its rights holders. Recheck attribution, cache and distribution terms before expanding distribution.

**Discover** invites new members to add their first pick. An empty club offers shortcuts to all eight categories. A member who is the only contributor sees their highest-rated title. As others post, the club spotlight features up to six recently rated titles from other members, giving different reviewers a turn before repeating a reviewer. Category filters, favorites and recent reviews use the current club’s ratings. The starter catalog remains searchable and members can opt into browsing it from the picker. **My lists** opens your own rankings. **People** uses the existing club directory, including members who have yet to post a pick. **Club** shows recent activity. Search all categories together or limit the search to one, then select the exact release. All-category searches return up to four live suggestions per searchable category. A single-category search returns up to 12 live suggestions. The Videos filter searches the current club’s picks.

Open the category button in Search or Add to choose a media type. Switch categories to narrow the same search. Switching to or from People clears the search so member names stay local. Arrow keys move between categories. Escape closes the grid first. On smaller screens the filter button beside the category strip opens the same grid.

Paste a supported public HTTPS link to preview a specific release, or open **Browse starter titles** to explore by cover. Choose a release, check the art and creator, then tap a whole score or use the slider, typing or the plus and minus buttons for tenths. Back returns to the same search or place in the gallery. Only saving a pick registers new catalog metadata.

| Source | Supported links |
| --- | --- |
| YouTube and Vimeo | Individual public videos including YouTube Shorts, watch pages and short links |
| IMDb and TVmaze | Movies, games and shows. IMDb series map to TVmaze |
| Steam | Store pages for games |
| Open Library | Works, editions and ISBNs that resolve to a single work |
| Apple Music, Apple Podcasts and Deezer | Tracks, albums and podcast shows |
| Spotify | Tracks, albums and individual podcast episodes. Show embeds can identify a changing episode and are excluded |

The server extracts a provider ID and constructs the request itself. Private, ambiguous or unsupported links cannot be imported. Provider availability, regional restrictions and missing artwork can prevent verification. Cover previews try the provider and any known alternate size, then request the same release through the authenticated function. Overlapping previews share one fallback download. The function limits image size to 3 MB and checks the host, redirects, image type and file signature. It never accepts an arbitrary image address.

The Edge Function checks the bearer with Supabase Auth and uses the member JWT to check membership and the active, enabled, visible installation. The function resolves only IDs and categories. Client artwork, titles and profile IDs are never authoritative. Only the server registers releases. Existing verified entries can be reused. Source links are on the review and rating screens. The client reads club entries in pages of 250 and renders in groups of 30. Tied scores share rank (1, 1, 3). The viewer's own ID and club scope the query cache.

The People search stays in the browser. Switching from People to media clears the member name. Media search terms go to IMDb (movies and games), TVmaze, Open Library or Apple (audio with Deezer fallback). Live artwork may change. A failed provider leaves matching curated and already rated releases available. No token, scores or reviews go to providers. Club members can see each other’s published reviews. A member can edit or remove only their own picks. The SQL functions derive ownership from auth.uid(). Disabling the asset retains existing data.

## Local verification

With Node 24 and the normal DH Vite environment, install from the lockfile on a clean checkout. PGlite and Playwright are existing dev dependencies. Browser tests need local Chromium and WebKit binaries. All fixtures are disposable.

```sh
npm ci
npm run typecheck
npm run lint:member
npm run test:member
npx vitest run src/test/mediaLists.test.tsx src/test/everlistCovers.test.tsx
node tests/media-lists/database.mjs
node --test tests/media-lists/*.test.mjs
deno check --node-modules-dir=manual --no-lock --no-config supabase/functions/media-lists/index.ts
node scripts/check-media-lists.mjs
node scripts/check-media-lists.mjs webkit
npm run build
```

For live provider checks run `node tests/media-lists/providers.mjs` with public internet access. It uses only public title terms. In a staging club with disposable users, confirm that the deployed function can look up a nonstarter in each category (use a public link for videos), then rate, change, reload and remove it. Check both profiles, a separate club and the hidden installation. Never seed test reviews into a member club.

## Deployment order

**Upgrade from the original DH integration** — Keep the repository SQL and the `media_lists_*` data. Skip the alternate schema in the ZIP under the same migration number. Running it would create a second store and separate members from their previous reviews. Apply `supabase/migrations/20261221210000_media_lists_videos.sql` once before publishing the new client. The migration extends the catalog constraint to YouTube and Vimeo, refreshes the default asset description and adds `media_lists_entries_v2`. The original RPC filters out video rows before pagination for cached browsers. Club visibility, existing reviews and member access stay intact. Deploy the function before the client.

**DH production status** — Version 20261218010000 was applied to the DH Supabase project and recorded in its SQL migration history. The application types were regenerated. Lovable's separate Drizzle journal does not contain this migration. The video upgrade is tracked separately in `drizzle/migrations/0017_media_lists_videos.sql`. Do not replay either migration on production or add duplicate migrations. Use Lovable project chat for future managed schema changes. If an existing-object conflict appears, contact Lovable support for reconciliation.

1. For a new environment, confirm that the target is the DH Supabase project for the selected environment and check its migration history. Apply `supabase/migrations/20261218010000_media_lists.sql` followed by `supabase/migrations/20261221210000_media_lists_videos.sql` through the normal migration runner. On Lovable-managed environments, have the Lovable agent apply and track the schema using its migration process. On standalone Supabase projects with unrelated pending history, run each pending file as a transaction via SQL Editor or `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f "$MIGRATION_PATH"` and record its version through the migration process. Skip an already applied migration. No club is enrolled by the migration.
2. From the repository root run `supabase functions deploy media-lists --project-ref "$PROJECT_REF"` or deploy that function from the synchronized Lovable project. Include the starter JSON import and the function's config in supabase/config.toml. Gateway JWT verification is off for this function because it explicitly calls Auth before using club access. It uses the standard server-provided SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. Never put the service role in Vite.
3. Verify OPTIONS returns 204 with the `X-Everlist-Catalog` header set to `3` and that POST without a token returns 401 from the handler. Publish the GitHub-synchronized DH frontend and confirm the current index references the MediaListsPage chunk and the static thumbnails are served.
4. In the intended club use Club Apps → Social → Everlist → Install, then enable it and set it visible to members. Existing clubs can opt in separately. Confirm Club life → Everlist and the original Rankings link. If there is a problem, disable Everlist in Club Apps. Keep the tables and reviews intact.
