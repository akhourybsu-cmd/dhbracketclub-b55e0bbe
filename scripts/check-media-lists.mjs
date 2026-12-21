// node scripts/check-media-lists.mjs [webkit]
// Render the real DH shell, asset guard, API client and Everlist. Playwright
// intercepts every request, including the Edge Function and Supabase RPCs.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, expect, webkit } from '@playwright/test';
import { build } from 'vite';
import { createFixture } from '../tests/media-lists/database.mjs';
import { handleMedia } from '../supabase/functions/media-lists/handler.ts';
import { resolveLink } from '../supabase/functions/media-lists/links.ts';

const origin = 'https://everlist.test';
const shots = await mkdtemp(join(process.env.EVERLIST_SHOTS ?? tmpdir(), 'everlist-'));
const web = process.argv.includes('webkit');
const client = String.raw`
  import { createRoot } from 'react-dom/client';
  import { BrowserRouter, Routes, Route } from 'react-router-dom';
  import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
  import { ThemeProvider } from 'next-themes';
  import { AppLayout } from '@/components/AppLayout';
  import { AssetGuard } from '@/components/auth/AssetGuard';
  import MediaListsPage from '@/pages/MediaListsPage';
  import { Toaster } from '@/components/ui/sonner';
  import '@/index.css';
  createRoot(document.getElementById('root')).render(
    <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
      <ThemeProvider attribute="class" forcedTheme={window.theme}>
        <Toaster />
        <BrowserRouter>
          <AppLayout>
            <Routes>
              <Route path="/media-lists" element={<AssetGuard slug="media-lists"><MediaListsPage /></AssetGuard>} />
              <Route path="/dashboard" element={<p>Test home</p>} />
            </Routes>
          </AppLayout>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
`;
const replacements = {
  'contexts/AuthContext': 'export const useAuth = () => ({user:{id:window.member}});',
  'contexts/ClubContext':
    'export const useClub = () => ({club:{id:window.club,name:"Review Club",status:"active"},membership:{club_id:window.club}});',
  'hooks/useNotifications': 'export const useNotifications = () => ({items:[], unreadCount:0});',
  'hooks/useUnreadChannels': 'export const useUnreadChannels = () => ({unreadChannels:[]});',
  'components/feats/DHScoreCard': 'export const DHScoreSync = () => null;',
  'components/celebrations/KrisBirthdayGate': 'export const KrisBirthdayGate = () => null;',
};
const entry = resolve('everlist-smoke.tsx');
const { output } = await build({
  configFile: false,
  publicDir: false,
  envFile: false,
  logLevel: 'error',
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(origin),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '"fixture"',
  },
  resolve: { alias: { '@': resolve('src') } },
  esbuild: { jsx: 'automatic' },
  plugins: [{
    name: 'isolated-dh',
    enforce: 'pre',
    resolveId(id) {
      if (id === entry) return entry;
    },
    load(id) {
      if (id === entry) return client;
      return replacements[id.replace(resolve('src') + '/', '').replace(/\.tsx?$/, '')];
    },
  }],
  build: {
    write: false,
    rollupOptions: {
      input: entry,
      output: { inlineDynamicImports: true },
      onwarn(warn, report) {
        if (warn.code !== 'MODULE_LEVEL_DIRECTIVE') report(warn);
      },
    },
  },
});
const assets = new Map(output.map((asset) => ['/' + asset.fileName, asset]));
const script = output.find((asset) => asset.isEntry).fileName;
const css = output.find((asset) => asset.fileName.endsWith('.css')).fileName;
const html =
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/${css}"></head><body><div id="root"></div><script type="module" src="/${script}"></script></body></html>`;

console.log('Screenshots:', shots);
const browser = web ? await webkit.launch() : await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
});

const starters = JSON.parse(await readFile('supabase/functions/media-lists/starters.json', 'utf8'));
const films = starters.filter((row) => row.category === 'movies');
const film = films.find((row) => row.external_id === 'tt0245429');
const second = films.find((row) => row.external_id === 'tt1160419');
assert.ok(film && second, 'two original releases available');

// Fixture provider data. Exercise parsing of a public share URL without a live
// request, and reuse a bundled 16:9 backdrop as the provider thumbnail.
const video = {
  category: 'videos',
  external_id: 'youtube:aqz-KE-bpKQ',
  title: 'Inside Severance',
  subtitle: 'Studio tour',
  artwork: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
  url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
};
const videoLink = 'https://youtu.be/aqz-KE-bpKQ';
const thumbnail = await readFile('public/everlist/feature/severance.webp');
const lookup = async (category, id) => {
  const item = [video, ...starters].find((r) => r.category === category && r.external_id === id);
  assert.ok(item, 'unknown provider ID');
  return item;
};

async function check(width, height, theme) {
  const touch = width < 1024;
  const reduced = width === 320;
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const { db, alice, bob, club, member, server, rows, entries, access } = await createFixture();
  const errors = [];
  const calls = [];
  let actor = alice;
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => errors.push(e.message));
  await db.exec(
    "update profiles set avatar_url=null; insert into club_installed_assets select c.id,p.id,true,true from clubs c cross join platform_assets p where p.slug='rankings'",
  );
  async function respond(route) {
    const req = route.request();
    const { origin: host, pathname, protocol } = new URL(req.url());
    // WebKit routes local object URLs via Playwright. Let the browser decode
    // the authenticated artwork Blob without treating it as a Supabase call.
    if (protocol === 'blob:' && host === origin) return route.continue();
    if (host === 'https://i.ytimg.com' && pathname.startsWith('/vi/aqz-KE-bpKQ/')) {
      // A blocked provider must still let the member rate a verified title
      // when the authenticated image fallback can fetch the same release.
      if (width === 320) return route.abort('failed');
      return route.fulfill({ contentType: 'image/webp', body: thumbnail });
    }
    assert.equal(host, origin);
    if (pathname === '/media-lists' || pathname === '/dashboard') {
      return route.fulfill({
        contentType: 'text/html',
        body: html.replace(
          '<head>',
          `<head><script>Object.assign(window,${JSON.stringify({ member: actor, club, theme })})</script>`,
        ),
      });
    }
    if (assets.has(pathname)) {
      const asset = assets.get(pathname);
      const type = {
        js: 'application/javascript',
        css: 'text/css',
        png: 'image/png',
        webp: 'image/webp',
        woff2: 'font/woff2',
        woff: 'font/woff',
      };
      return route.fulfill({ body: asset.code ?? asset.source, contentType: type[pathname.split('.').pop()] });
    }
    if (starters.some((item) => item.artwork === pathname) ||
        /^\/everlist\/(feature\/[\w-]+\.webp|favicon\.svg|dmsans\.ttf)$/.test(pathname)) {
      return route.fulfill({ path: 'public' + pathname });
    }
    if (pathname === '/favicon.ico') return route.fulfill({ status: 204 });
    if (pathname === '/rest/v1/platform_assets') {
      return route.fulfill({ json: await rows('select * from platform_assets') });
    }
    if (pathname === '/rest/v1/club_installed_assets') {
      return route.fulfill({
        json: await rows(
          'select i.*, to_json(p) asset from club_installed_assets i join platform_assets p on p.id=i.asset_id where i.club_id=$1',
          [club],
        ),
      });
    }
    const args = req.postDataJSON();
    if (pathname === '/functions/v1/media-lists') {
      calls.push(args);
      const response = await handleMedia(
        new Request(req.url(), { method: 'POST', headers: req.headers(), body: req.postData() }),
        {
          authorize: async (token, id) => token === 'fixture' && await access(actor, id) ? 200 : 403,
          search: async (category, query) =>
            starters.filter((row) => row.category === category && (row.title.includes(query) || row.external_id === query)),
          registered: async (category, id) =>
            (await server('select 1 from media_lists_catalog where category=$1 and external_id=$2', category, id))
              .length > 0,
          resolve: resolveLink,
          lookup,
          verify: lookup,
          cover: async item => {
            assert.equal(item.external_id, video.external_id);
            return { data: thumbnail, type: 'image/webp' };
          },
          register: async (item) =>
            server(
              'insert into media_lists_catalog(category,external_id,title,subtitle,artwork,url) values($1,$2,$3,$4,$5,$6)',
              item.category,
              item.external_id,
              item.title,
              item.subtitle,
              item.artwork,
              item.url,
            ),
        },
      );
      assert.equal(response.status, 200);
      if (args.action === 'artwork') {
        return route.fulfill({
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      }
      return route.fulfill({ json: await response.json() });
    }
    assert.equal(args.p_club_id, club);
    if (pathname === '/rest/v1/rpc/dh_presence_directory') {
      assert.ok(await access(actor, club));
      return route.fulfill({
        json: await rows(
          'select p.id, p.display_name, p.avatar_url from profiles p join club_members m on m.user_id=p.id where m.club_id=$1',
          [club],
        ),
      });
    }
    if (pathname === '/rest/v1/rpc/media_lists_entries_v2') {
      return route.fulfill({ json: await entries(actor, club, args.p_after) });
    }
    if (pathname === '/rest/v1/rpc/media_lists_rate') {
      await member(
        actor,
        'select media_lists_rate($1,$2,$3,$4,$5)',
        club,
        args.p_category,
        args.p_external_id,
        args.p_score,
        args.p_review,
      );
    } else if (pathname === '/rest/v1/rpc/media_lists_remove') {
      await member(actor, 'select media_lists_remove($1,$2,$3)', club, args.p_category, args.p_external_id);
    } else throw Error('Unexpected request ' + pathname);
    return route.fulfill({ status: 204 });
  }
  await page.route('**/*', (route) =>
    respond(route).catch((e) => {
      errors.push(e.message);
      return route.abort();
    }));
  const press = async (target) => {
    if (touch) await target.tap();
    else await target.press('Enter');
  };
  const main = page.getByRole('main');
  const dialog = page.getByRole('dialog');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const navigate = async (name) => press(main.locator('nav').getByRole('button', { name, exact: true }));
  const capture = async (key) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(shots, width + '-' + key + '.png'), animations: 'disabled' });
    // A long pasted URL can scroll inside its input. The outer controls and
    // sheet must still fit the viewport.
    const clipped = await page.locator('html,main,.dh-media,.dh-media .bar,.dh-media .rank-row,dialog[open],.sheet,.query,input:not([type=search]),textarea').evaluateAll((nodes) =>
      nodes.filter((el) => el.scrollWidth > el.clientWidth + 2).map((el) => el.tagName)
    );
    assert.deepEqual(clipped, [], key + ' horizontal overflow');
    assert.deepEqual(errors, []);
  };
  try {
    await page.goto(origin + '/dashboard');
    if (touch) await press(button('Open navigation menu'));
    const section = page.getByText('Club life', { exact: true }).locator('..');
    await expect(section.getByRole('link', { name: 'Rankings' })).toHaveAttribute('href', '/rankings');
    await press(section.getByRole('link', { name: 'Everlist' }));
    const welcome = main.locator('.ml-welcome');
    const firstPick = welcome.getByRole('button', { name: 'Add your first pick', exact: true });
    const spotlight = main.getByRole('region', { name: 'Club spotlight' });
    await expect(main.locator('.brand')).toContainText('Everlist');
    await expect(page.locator('[data-mobile-bottom-nav],.app-desktop-sidebar,.app-main-content')).toHaveCount(0);
    await expect(button('Return to DH Club')).toBeVisible();
    // Native scrollbars occupy a few layout pixels on WebKit.
    const shell = await page.locator('.dh-media').evaluate(el => {
      const rect = el.getBoundingClientRect();
      return { left: rect.left, width: rect.width, height: rect.height,
        availableWidth: document.body.clientWidth };
    });
    assert.ok(Math.abs(shell.left) < 1 && Math.abs(shell.width - shell.availableWidth) < 1 && shell.height >= height - 1,
      'Everlist must use the entire viewport ' + JSON.stringify(shell));
    await expect(main.getByRole('button', { name: 'Add pick', exact: true })).toBeEnabled();
    await expect(firstPick).toBeInViewport();
    await expect(spotlight).toHaveCount(0);
    await expect(main.getByRole('heading', { name: 'Explore the catalog' })).toHaveCount(0);
    await expect(main.locator('.tile, img[src^="/everlist/feature/"]')).toHaveCount(0);
    await expect(main.getByRole('button', { name: /^Start with / })).toHaveCount(8);
    const motion = await main.locator('.ml-illustration').evaluate((el) => getComputedStyle(el).animationName);
    assert.equal(motion === 'none', reduced, 'welcome animation must respect motion preferences');
    await capture('welcome');
    await press(button('How it works'));
    await expect(dialog).toBeVisible();
    await press(dialog.getByRole('button', { name: 'Close' }));
    const search = dialog.getByRole('searchbox');
    const searchTop = () => search.evaluate(async input => {
      await document.fonts.ready;
      await Promise.allSettled(input.closest('.sheet').getAnimations().map(animation => animation.finished));
      return input.getBoundingClientRect().top;
    });
    const scope = dialog.getByRole('button', { name: /^Category: / });
    const choices = dialog.getByRole('group', { name: 'Choose category' });
    const option = (name) => choices.getByRole('button', { name, exact: true });
    async function openCategories(current, withPeople = false) {
      await expect(scope).toHaveAccessibleName('Category: ' + current);
      await press(scope);
      await expect(scope).toHaveAttribute('aria-expanded', 'true');
      await expect(choices.getByRole('button')).toHaveCount(withPeople ? 10 : 9);
      await expect(choices.getByRole('button', { pressed: true })).toHaveCount(1);
      await expect(option(current)).toHaveAttribute('aria-pressed', 'true');
      await expect(option('People')).toHaveCount(withPeople ? 1 : 0);
      await expect(dialog.locator('.results')).toBeHidden();
      const badTargets = () => choices.getByRole('button').evaluateAll((nodes) =>
        nodes.filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < -1 || r.right > innerWidth + 1 || el.offsetWidth < 40 || el.offsetHeight < 40;
        }).map((el) => el.textContent));
      await expect.poll(badTargets, {
        message: 'category choices must fit and have touch-sized targets',
      }).toEqual([]);
    }
    async function expectCategory(label) {
      await expect(dialog).toBeVisible();
      await expect(choices).toBeHidden();
      await expect(scope).toHaveAttribute('aria-expanded', 'false');
      await expect(scope).toHaveAccessibleName('Category: ' + label);
    }
    for (const label of ['Movies', 'Books']) {
      await press(button('Start with ' + label));
      await expectCategory(label);
      await expect(dialog.locator('.result')).toHaveCount(0);
      if (label === 'Books') {
        await capture('start-book');
        await openCategories(label);
        await capture('categories');
        if (!touch) {
          await expect(option('Books')).toBeFocused();
          await page.keyboard.press('Home');
          await expect(option('All media')).toBeFocused();
          await page.keyboard.press('ArrowDown');
          await expect(option('Books')).toBeFocused();
        }
        await page.keyboard.press('Escape');
        await expectCategory(label);
        await press(button('Browse starter titles'));
        const books = dialog.locator('.result');
        await expect(books.first()).toContainText('Book');
        await expect(books.first().locator('img.cover-ready')).toBeVisible();
        await capture('starters');
        await expect(books.first().locator('b')).toBeInViewport({ ratio: 0.98 });
        // A grid may fit the sheet while its rows collapse, leaving covers
        // painted on top of the title or the next row of books.
        await expect.poll(() => books.evaluateAll(items => items.filter(
          item => item.scrollHeight > item.clientHeight + 2 || item.scrollWidth > item.clientWidth + 2,
        ).map(item => item.textContent)), { message: 'starter artwork and titles must fit their buttons' }).toEqual([]);
        await press(books.first());
        await expect(dialog.getByRole('button', { name: 'Save ranking' })).toBeDisabled();
        await press(dialog.getByRole('button', { name: 'Back' }));
        await expectCategory(label);
        await expect(books.first()).toContainText('Book');
      }
      await press(dialog.getByRole('button', { name: 'Close' }));
    }

    if (touch) await press(button('Search Everlist'));
    else await page.keyboard.press('/');
    await openCategories('All media', true);
    await capture('search-categories');
    await press(option('People'));
    await expectCategory('People');
    await search.fill('Alice');
    await press(dialog.getByRole('button', { name: 'Clear search' }));
    await expect(search).toHaveValue('');
    await search.fill('Bob');
    assert.ok(!calls.some(c => c.action === 'search'), 'member search must stay local');
    await press(dialog.getByRole('button', { name: 'Bob', exact: true }));
    await expect(main.locator('.profile-top h1')).toHaveText('Bob');
    assert.equal(new URL(page.url()).searchParams.get('view'), 'u-' + bob);
    await navigate('People');
    await expect(main.locator('.member').filter({ hasText: 'Bob' })).toContainText('0 picks');
    await expect(main.getByText('Carol', { exact: true })).toHaveCount(0);
    await navigate('Discover');
    const score = dialog.getByLabel('Your score', { exact: true });
    const review = dialog.getByRole('textbox', { name: /Review/ });
    const row = (item) =>
      main.locator('.rank-row').filter({ has: page.getByText(item.title, { exact: true }) });
    async function add(item, rating, text) {
      const remote = item === second;
      await press(remote ? button('Add pick') : firstPick);
      if (remote) {
        await openCategories('All media');
        await press(option('Movies'));
      }
      await expectCategory(remote ? 'Movies' : 'All media');
      const before = await searchTop();
      // The release ID cannot match a local title or subtitle. This second
      // result must travel through the Edge handler before selection.
      const term = remote ? item.external_id : item.title;
      await search.fill(term);
      await expect.poll(() => calls.some(c => c.action === 'search' && c.query === term &&
        c.category === (remote ? 'movies' : 'all'))).toBe(true);
      const result = dialog.locator('.result').filter({ has: page.getByText(item.title, { exact: true }) });
      await expect.poll(() => result.locator('img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
      await capture(remote ? 'remote-search' : 'search');
      await expect(dialog.locator('.result')).toHaveCount(1);
      const after = await searchTop();
      assert.ok(Math.abs(after - before) <= 2, `search input jumped from ${before} to ${after} on results`);
      await press(result);
      await expect(dialog.getByRole('link')).toHaveAttribute('href', item.url);
      await score.fill('10.1');
      await expect(button('Save ranking')).toBeDisabled();
      await score.fill(rating);
      await expect(dialog.locator('.projection')).toContainText('#1 of ' + (remote ? '2' : '1'));
      await review.fill(text);
      await expect(button('Save ranking')).toBeEnabled();
      await capture(remote ? 'second-editor' : 'editor');
      await press(button('Save ranking'));
      await expect(dialog).toHaveCount(0);
      if (remote) await navigate('My lists');
      else {
        await expect(main.locator('.toast')).toContainText('Ranked #1 in Movies');
        await expect(button('View my list')).toBeVisible();
        await expect(firstPick).toHaveCount(0);
        const personal = main.getByRole('region', { name: 'Your top pick' });
        await expect(personal.getByRole('heading')).toHaveText(item.title);
        await expect(personal).toContainText(rating);
        await expect(personal).toContainText(text);
        await expect(personal.locator('img.cover-ready')).toBeVisible();
        await capture('first-pick');
        await press(button('View my list'));
      }
      await expect(row(item)).toContainText(rating);
    }
    const note = 'Worth a second watch.';
    await add(film, '0.0', note);
    assert.ok(calls.some(c => c.action === 'verify' && c.external_id === film.external_id));
    await page.reload();
    await expect(row(film)).toContainText(note);
    await add(second, '8.7', '');
    await expect(row(film)).toContainText('#2');
    await press(button('Reviews only'));
    await expect(row(film)).toContainText('#2');
    await expect(row(second)).toHaveCount(0);
    await press(button('Reviews only'));
    await press(row(film).locator('.rank-main'));
    await expect(dialog).toContainText(note);
    await press(button('Edit ranking'));
    await expect(score).toHaveValue('0.0');
    await score.fill('8.7');
    await expect(dialog.locator('.projection')).toContainText('Tied for #1');
    await score.fill('9.9');
    await press(button('Raise score'));
    await expect(score).toHaveValue('10.0');
    await press(button('Save changes'));
    await expect(dialog).toHaveCount(0);
    await expect(row(film)).toContainText('#1');
    await expect(row(film)).toContainText('10.0');
    assert.deepEqual((await entries(alice, club)).map((r) => r.score).sort((a, b) => a - b), [87, 100]);
    await capture('list');
    await press(main.getByRole('button', { name: 'Books', exact: true }));
    await expect(row(film)).toHaveCount(0);
    await press(main.getByRole('button', { name: 'All media', exact: true }));
    await expect(row(film)).toContainText('10.0');
    if (touch) {
      await press(button('Show all categories'));
      await expect(option('All media')).toHaveAttribute('aria-pressed', 'true');
      await capture('list-categories');
      await press(option('Movies'));
      await expect(dialog).toHaveCount(0);
      await expect(main.getByRole('button', { name: 'Movies', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(row(film)).toContainText('10.0');
      await press(button('All media'));
    }

    actor = bob;
    await page.reload();
    await navigate('Discover');
    await expect(firstPick).toBeVisible();
    await expect(main.getByText('From your club', { exact: true })).toBeVisible();
    await expect(main).toContainText(film.title);
    await capture('new-member');
    await navigate('People');
    await main.getByRole('searchbox', { name: 'Find people' }).fill('ali');
    const aliceCard = main.locator('.member').filter({ hasText: 'Alice' });
    await expect(aliceCard).toContainText('2 picks');
    await capture('people');
    await press(aliceCard);
    await expect(row(film)).toContainText('10.0');
    await expect(button('DH profile')).toHaveCount(0);
    await expect(row(film).getByRole('button', { name: /^Edit / })).toHaveCount(0);
    await press(row(film).locator('.rank-main'));
    await expect(dialog).toContainText(note);
    await expect(button('Edit ranking')).toHaveCount(0);
    await capture('reviews');
    await press(button('Rank this'));
    await score.fill('7.6');
    await review.fill('A different take.');
    await expect(button('Save ranking')).toBeEnabled();
    await press(button('Save ranking'));
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(row(film)).toContainText('You 7.6');
    await press(row(film).locator('.rank-main'));
    await expect(dialog).toContainText(note);
    await expect(dialog).toContainText('A different take.');
    await expect(dialog.locator('.detail-actions')).toContainText('8.8');
    await capture('compare');
    await press(dialog.locator('.person-link').filter({ hasText: 'Alice' }));
    await press(main.getByRole('button', { name: /Both rated/ }));
    await expect(row(film)).toContainText('You 7.6');
    await expect(row(second)).toHaveCount(0);
    await capture('shared');
    await press(main.getByRole('button', { name: /New to you/ }));
    await expect(row(second)).toContainText('#2');
    await expect(row(film)).toHaveCount(0);
    await press(main.getByRole('button', { name: /Full list/ }));
    await expect(main.locator('.rank-row')).toHaveCount(2);
    await navigate('Discover');
    await expect(spotlight).toBeVisible();
    await expect(firstPick).toHaveCount(0);
    await expect(main.getByRole('heading', { name: 'Explore the catalog' })).toHaveCount(0);
    // Bob sees Alice's latest review first, including his own comparison.
    // Cycling should reach her other title and offer the appropriate action.
    const featuredTitle = spotlight.getByRole('heading');
    await expect(featuredTitle).toHaveText(film.title);
    await expect(spotlight).toContainText('Alice');
    await expect(spotlight).toContainText('You 7.6');
    await expect(spotlight).toContainText(note);
    await expect(button('Edit my score')).toBeVisible();
    await press(button('Next spotlight'));
    await expect(featuredTitle).toHaveText(second.title);
    await expect(button('Rate it too')).toBeVisible();
    await press(button('Previous spotlight'));
    await expect(featuredTitle).toHaveText(film.title);
    await expect(spotlight.locator('img.cover-ready')).toBeVisible();
    await expect(main.getByRole('heading', { name: 'Club favorites' })).toBeVisible();
    await expect(main.getByRole('heading', { name: 'Recent reviews' })).toBeVisible();
    await capture('discover');
    await press(spotlight.getByRole('button', { name: 'Details', exact: true }));
    await expect(dialog).toContainText(film.title);
    await expect(dialog).toContainText(note);
    await capture('spotlight');
    await press(dialog.getByRole('button', { name: 'Close' }));
    // Only a populated library will necessarily have enough content to scroll.
    const scroll = await page.evaluate(() => {
      document.body.scrollTop = 160;
      return document.body.scrollTop;
    });
    if (scroll > 0) {
      await expect(button('Return to DH Club')).toBeInViewport();
      await navigate('Discover');
      await expect.poll(() => page.evaluate(() => document.body.scrollTop)).toBe(0);
    }
    await navigate('Club');
    const clubRows = main.locator('article');
    await expect(clubRows).toHaveCount(3);
    const own = clubRows.filter({ hasText: 'A different take.' });
    await expect(own).toContainText(film.title);
    await capture('activity');
    await press(own.locator('.review-title'));
    await press(button('Edit ranking'));
    await press(button('Remove'));
    await press(button('Cancel'));
    await expect(score).toHaveValue('7.6');
    await press(button('Remove'));
    await press(button('Remove pick'));
    await expect(dialog).toHaveCount(0);
    // Wait for the post-delete refresh before checking the new home state.
    await expect(clubRows).toHaveCount(2);
    await expect(main.getByText('A different take.')).toHaveCount(0);
    assert.deepEqual((await entries(bob, club)).map((r) => r.user_id), [alice, alice]);

    await navigate('Discover');
    await press(button('Videos'));
    await expect(main.getByRole('heading', { name: 'Rank a video' })).toBeVisible();
    await press(button('Add video'));
    await expectCategory('Videos');
    await search.fill('https://example.invalid/unlisted');
    await expect(dialog.getByText(/couldn’t match this link/)).toBeVisible();
    await expect(dialog.locator('.result')).toHaveCount(0);
    await press(dialog.getByRole('button', { name: 'Close' }));
    await press(button('All media'));
    await press(button('Add pick'));
    await dialog.getByLabel('Search catalog').fill(videoLink);
    const clip = dialog.locator('.result').filter({ hasText: video.title });
    const thumb = clip.locator('img.cover-ready');
    await expect(thumb).toBeVisible();
    await expect(thumb).toHaveAttribute('src', width === 320 ? /^blob:/ : video.artwork);
    assert.equal(await thumb.evaluate(img => img.naturalWidth / img.naturalHeight), 16 / 9);
    assert.ok(calls.some(c => c.action === 'resolve' && c.query === videoLink));
    assert.ok(!calls.some(c => c.action === 'search' && c.query.includes('://')), 'never send URLs to keyword providers');
    assert.equal(calls.some(c => c.action === 'artwork' && c.external_id === video.external_id), width === 320);
    await capture('link');
    await press(clip);
    await expect(dialog.getByRole('link', { name: 'View on YouTube' })).toHaveAttribute('href', video.url);
    await score.fill('9.2');
    await review.fill('Watch the production design.');
    await expect(button('Save ranking')).toBeEnabled();
    await dialog.locator('.summary img.video-cover.cover-ready').evaluate(img => img.decode());
    await capture('video-editor');
    await press(button('Save ranking'));
    await expect(dialog).toHaveCount(0);
    await navigate('My lists');
    await press(button('Videos'));
    await expect(row(video)).toContainText('9.2');
    await page.reload();
    await expect(row(video)).toContainText('Watch the production design.');
    assert.deepEqual((await entries(alice, club)).filter(r => r.user_id === bob)
      .map(r => [r.category, r.external_id, r.artwork]), [[video.category, video.external_id, video.artwork]]);
    await row(video).locator('img.video-cover.cover-ready').evaluate(img => img.decode());
    await capture('videos');
    await press(button('Return to DH Club'));
    await expect(page).toHaveURL(origin + '/dashboard');
    await expect(page.getByText('Test home')).toBeVisible();
    await expect(page.locator(touch ? '[data-mobile-bottom-nav]' : '.app-desktop-sidebar')).toBeVisible();
    // Disable while on the dashboard so that no authorized Everlist reads
    // are still in flight. A fresh direct visit should return the member home.
    await db.query('update club_installed_assets set visible_to_members=false where club_id=$1', [club]);
    await page.goto(origin + '/media-lists');
    await expect(page).toHaveURL(origin + '/dashboard');
    assert.deepEqual(errors, []);
    console.log(
      'PASS',
      width,
      height,
      theme,
      'full screen, motion, navigation, welcome, category picker, escape, back, clear search, first pick, club spotlight, search, add, edit, reorder, reload, roster, compare, reviews, activity, remove, video link, artwork, exit, hide',
    );
  } catch (error) {
    await page.screenshot({ path: join(shots, width + '-error.png') });
    console.error(errors, await page.locator('body').innerText());
    throw error;
  } finally {
    await page.close();
    await db.close();
  }
}
try {
  await check(390, 844, 'dark');
  await check(1440, 900, 'light');
  await check(320, 568, 'light');
} finally {
  await browser.close();
}
