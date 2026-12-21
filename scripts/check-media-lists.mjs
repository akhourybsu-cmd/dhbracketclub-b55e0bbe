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

async function check(width, height, theme) {
  const touch = width < 1024;
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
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
    const { origin: host, pathname } = new URL(req.url());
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
          verify: async (category, id) =>
            starters.find((row) => row.category === category && row.external_id === id),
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
    if (pathname === '/rest/v1/rpc/media_lists_entries') {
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
    const clipped = await page.locator('html,main,.dh-media,.dh-media .bar,.dh-media .rank-row,dialog[open],.sheet,input,textarea').evaluateAll((nodes) =>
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
    const spotlight = main.locator('.hero');
    await expect(main.locator('.brand')).toContainText('Everlist');
    await expect(main.getByRole('button', { name: 'Add pick', exact: true })).toBeEnabled();
    const slide = async (id) => {
      const title = starters.find((item) => item.external_id === id).title;
      const back = spotlight.locator('img.backdrop');
      await expect(spotlight.getByRole('heading')).toHaveText(title);
      await expect.poll(() => back.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    };
    await slide('tt15239678');
    await capture('welcome');
    const next = spotlight.locator('.pagination button');
    await press(next.nth(1));
    await slide('tt10562854');
    await press(next.nth(2));
    await slide('44933');
    await press(next.nth(3));
    await slide('tt6161168');
    await capture('spotlight');
    await press(spotlight.getByRole('button', { name: 'Details' }));
    await expect(dialog.getByRole('link', { name: 'Spotlight artwork source' })).toBeVisible();
    await press(dialog.getByRole('button', { name: 'Close' }));

    if (touch) await press(button('Search Everlist'));
    else await page.keyboard.press('/');
    await dialog.getByLabel('Category', {exact:true}).selectOption('people');
    await dialog.getByRole('searchbox').fill('Bob');
    await press(dialog.getByRole('button', { name: 'Bob', exact: true }));
    await expect(main.locator('.profile-top h1')).toHaveText('Bob');
    assert.equal(new URL(page.url()).searchParams.get('view'), 'u-' + bob);
    await navigate('People');
    await expect(main.locator('.member').filter({ hasText: 'Bob' })).toContainText('0 picks');
    await expect(main.getByText('Carol', { exact: true })).toHaveCount(0);
    await navigate('Discover');
    const search = dialog.getByRole('searchbox');
    const score = dialog.getByLabel('Your score', { exact: true });
    const review = dialog.getByRole('textbox', { name: /Review/ });
    const row = (item) =>
      main.locator('.rank-row').filter({ has: page.getByText(item.title, { exact: true }) });
    async function add(item, rating, text) {
      await press(main.getByRole('button', { name: 'Add pick', exact: true }));
      const remote = item === second;
      if (remote) await dialog.getByRole('combobox').selectOption('movie');
      // The release ID cannot match a local title or subtitle. This second
      // result must travel through the Edge handler before selection.
      const term = remote ? item.external_id : item.title;
      await search.fill(term);
      await expect.poll(() => calls.some(c => c.action === 'search' && c.query === term &&
        c.category === (remote ? 'movies' : 'all'))).toBe(true);
      const result = dialog.locator('.result').filter({ has: page.getByText(item.title, { exact: true }) });
      await expect.poll(() => result.locator('img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
      await capture(remote ? 'remote-search' : 'search');
      await press(result);
      await expect(dialog.getByRole('link')).toHaveAttribute('href', item.url);
      await score.fill('10.1');
      await expect(button('Save ranking')).toBeDisabled();
      await score.fill(rating);
      await expect(dialog.locator('.projection')).toContainText('#1 of ' + (remote ? '2' : '1'));
      await review.fill(text);
      await capture(remote ? 'second-editor' : 'editor');
      await press(button('Save ranking'));
      await expect(dialog).toHaveCount(0);
      await navigate('My lists');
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

    actor = bob;
    await page.reload();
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
    await expect(main.getByRole('heading', { name: 'Club favorites' })).toBeVisible();
    await expect(main.getByRole('heading', { name: 'Recent reviews' })).toBeVisible();
    await capture('discover');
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
    // Closing the editor starts the post-delete refresh. Wait for its rendered
    // result before disabling the club, or the in-flight read is rightly denied.
    await expect(clubRows).toHaveCount(2);
    await expect(main.getByText('A different take.')).toHaveCount(0);
    assert.deepEqual((await entries(bob, club)).map((r) => r.user_id), [alice, alice]);
    await db.query('update club_installed_assets set visible_to_members=false where club_id=$1', [club]);
    await page.reload();
    await expect(page).toHaveURL(origin + '/dashboard');
    assert.deepEqual(errors, []);
    console.log(
      'PASS',
      width,
      height,
      theme,
      'navigation, spotlight, search, add, edit, reorder, reload, roster, compare, reviews, activity, remove, hide',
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
