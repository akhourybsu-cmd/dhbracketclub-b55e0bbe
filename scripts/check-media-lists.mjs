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
    'export const useClub = () => ({club:{id:window.club,name:"Review Club"},membership:{club_id:window.club}});',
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
const film = films.find((row) => row.title === 'Dune') ?? films[0];
const second = films.find((row) => row.title !== film.title);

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
    if (starters.some((item) => item.artwork === pathname)) return route.fulfill({ path: 'public' + pathname });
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
      calls.push(args.action);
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
  const capture = async (key) => {
    await page.screenshot({ path: join(shots, width + '-' + key + '.png'), animations: 'disabled' });
    const clipped = await page.locator('html,main,[role="dialog"],input,textarea').evaluateAll((nodes) =>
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
    await expect(main.getByRole('heading', { name: 'Everlist' })).toBeVisible();
    await expect(main.getByRole('button', { name: 'Add pick' })).toBeEnabled();
    await capture('welcome');
    const search = dialog.getByRole('searchbox', { name: 'Search' });
    const score = dialog.getByLabel('Score', { exact: true });
    const review = dialog.getByLabel('Review', { exact: true });
    const row = (item) =>
      main.locator('article').filter({ has: page.getByText(item.title, { exact: true }) }).first();
    async function add(item, rating, text) {
      await press(main.getByRole('button', { name: 'Add pick' }).first());
      // The ID query cannot match any local title or subtitle. Its result
      // must travel through the Edge handler before it can be selected.
      await search.fill(item === second ? item.external_id : item.title);
      await expect(dialog.getByRole('status')).toHaveText(/^\d+ results?$/);
      const result = dialog.getByRole('button').filter({ has: page.getByText(item.title, { exact: true }) })
        .first();
      await expect.poll(() => result.locator('img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
      await capture(item === second ? 'remote-search' : 'search');
      await press(result);
      await expect(dialog.getByRole('link')).toHaveAttribute('href', item.url);
      await score.fill('10.1');
      await expect(button('Save pick')).toBeDisabled();
      await score.fill(rating);
      await review.fill(text);
      await capture(item === second ? 'second-editor' : 'editor');
      await press(button('Save pick'));
      await expect(dialog).toHaveCount(0);
      await expect(row(item)).toContainText(rating);
    }
    const note = 'Worth a second watch.';
    await add(film, '0.0', note);
    assert.ok(calls.includes('search') && calls.includes('verify'));
    await page.reload();
    await expect(row(film)).toContainText(note);
    await add(second, '8.7', '');
    await expect(row(film)).toContainText('#2');
    await press(row(film).getByRole('button').first());
    await expect(dialog).toContainText(note);
    await press(button('Edit pick'));
    await expect(score).toHaveValue('0.0');
    await score.fill('9.9');
    await press(button('Raise by 0.1'));
    await expect(score).toHaveValue('10.0');
    await press(button('Save changes'));
    await expect(dialog).toHaveCount(0);
    await expect(row(film)).toContainText('#1');
    await expect(row(film)).toContainText('10.0');
    assert.deepEqual((await entries(alice, club)).map((r) => r.score).sort((a, b) => a - b), [87, 100]);
    await capture('list');
    await press(main.getByRole('button', { name: 'Books', exact: true }));
    await expect(row(film)).toHaveCount(0);
    await press(main.getByRole('button', { name: 'All', exact: true }));
    await expect(row(film)).toContainText('10.0');

    actor = bob;
    await page.reload();
    await press(main.getByRole('button', { name: 'People', exact: true }));
    await press(main.getByRole('button').filter({ hasText: 'Alice' }).first());
    await expect(row(film)).toContainText('10.0');
    await expect(button('Edit ' + film.title)).toHaveCount(0);
    await press(row(film).getByRole('button').first());
    await expect(dialog).toContainText(note);
    await expect(button('Edit pick')).toHaveCount(0);
    await capture('reviews');
    await press(button('Rate this pick'));
    await score.fill('7.6');
    await review.fill('A different take.');
    await press(button('Save pick'));
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(row(film)).toContainText('7.6');
    await press(row(film).getByRole('button').first());
    await expect(dialog).toContainText(note);
    await expect(dialog).toContainText('A different take.');
    await capture('compare');
    await press(dialog.getByRole('button', { name: 'Open Alice’s list' }));
    await press(main.getByRole('button', { name: /Both rated/ }));
    await expect(row(film)).toContainText('You 7.6');
    await expect(row(second)).toHaveCount(0);
    await capture('shared');
    await press(main.getByRole('button', { name: /New to you/ }));
    await expect(row(second)).toContainText('#2');
    await expect(row(film)).toHaveCount(0);
    await press(main.getByRole('button', { name: 'Club', exact: true }));
    await expect(main.locator('article')).toHaveCount(3);
    await expect(row(film)).toContainText('A different take.');
    await capture('activity');
    await press(row(film).getByRole('button').first());
    await press(button('Edit pick'));
    await press(button('Remove'));
    await press(button('Keep it'));
    await expect(score).toHaveValue('7.6');
    await press(button('Remove'));
    await press(button('Remove pick'));
    await expect(dialog).toHaveCount(0);
    // Closing the editor starts the post-delete refresh. Wait for its rendered
    // result before disabling the club, or the in-flight read is rightly denied.
    await expect(main.locator('article')).toHaveCount(2);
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
      'navigation, search, add, edit, reorder, reload, compare, remove, hide',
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
