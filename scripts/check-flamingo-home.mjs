// node scripts/check-flamingo-home.mjs [chromium|webkit]
// Real Home, router, scene and PostgreSQL with disposable club members.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect as pw, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';
import { tableDb, identifier, club } from './fixtures/flamingo-db.mjs';

const isWebKit = process.argv[2] === 'webkit';
const out = await mkdtemp(join(tmpdir(), 'fp-home-'));
console.log('Captures', out);
const expect = pw.configure({timeout:20000});
const { db, rpc } = await tableDb();
const server = await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'});
let browser;
let revision = 0;
async function act(member,op,params) {
  const result = await rpc(member,'fp_act',{p_revision:revision,p_action:{op,...params},p_request:randomUUID()});
  revision = result.revision;
}
const errors = [];
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  const executablePath = process.env.FP_BROWSER_PATH || (!isWebKit && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = await (isWebKit ? webkit : chromium).launch({executablePath});
  await act(4,'claim',{part:'gm'});
  await act(1,'claim',{part:'klassic'});
  await act(2,'claim',{part:'taco'});
  await act(4,'narrate',{part:'all',body:'The lights go out. Someone slips a room key across the bar. Who picks it up?'});

  for (const [member,width,height] of [[2,390,844],[1,1280,850],[4,320,568],[3,375,667]]) {
    const touch = width < 1000;
    const page = await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:'block'});
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => errors.push(e.message));
    const calls = [];
    await page.exposeFunction('flamingoRpc',async(name,args)=>{
      calls.push(name);
      try { return {data:await rpc(member,name,args),error:null}; }
      catch(e) { return {data:null,error:{message:e.message,code:e.code}}; }
    });
    await installHomeFixture(page,{mesomon:true,pocket:{
      installedSlugs:['chat','events','feed','draft-arena',...(member===3?[]:['narrative-rpg'])],
      flamingo:true,admin:member===1,userId:identifier(member),clubId:club,
    }});
    await page.route('**/src/hooks/useOnboardingStatus.ts*',route=>route.fulfill({contentType:'text/javascript',body:"export const useOnboardingStatus=()=>({state:'approved',loading:false});"}));
    if (member === 1) await page.addInitScript(() => localStorage.setItem('theme','light'));
    await page.goto(base+'dashboard',{waitUntil:'domcontentloaded',timeout:75000});
    const card = page.getByRole('region',{name:'The Flamingo Protocol'});
    try {
      await expect(page.getByRole('button',{name:'Refresh home'})).toBeVisible();
      if (member===3) {
        await page.waitForLoadState('networkidle');
        await expect(card).toHaveCount(0);
        assert.deepEqual(calls,[]);
        continue;
      }
      await expect(card).toBeVisible();
      await expect(page.locator('html')).toHaveClass(member===1 ? /light/ : /dark/);
      await expect(page.getByText('Static campaign pitch')).toHaveCount(0);
      await card.locator('img').evaluate(img=>img.decode());
      const capture = async label=>{
        await page.evaluate(()=>document.fonts.ready);
        await card.scrollIntoViewIfNeeded();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
        await page.screenshot({path:join(out,label+'.png')});
      };
      if(member===2) {
        await expect(card).toContainText('Anyone in this scene can speak');
        await expect(card).toContainText('Reply as Taco');
        await capture('open');
        await act(4,'focus',{part:'taco'});
        await page.getByRole('button',{name:'Refresh home'}).tap();
        await expect(card).toContainText('Your turn');
        await capture('your-turn');
      } else if(member===1) {
        await expect(card).toContainText('Jo as Taco');
        await capture('named');
      } else {
        await expect(card).toContainText('Continue the scene');
        await capture('gm');
      }
      assert.ok(calls.every(name => name==='fp_home_turn'), 'Home only reads the cue');
      const link=card.getByRole('link');
      if (touch) await link.tap();
      else { await link.focus(); await page.keyboard.press('Enter'); }
      await expect(page).toHaveURL(/\/narrative\?view=scene/);
      await expect(page.locator('.fp-game')).toBeVisible();
      await expect(page.locator('.fp-game')).toContainText(member===4 ? 'I take the key.' : 'Someone slips a room key');
      if (member===1) await act(2,'say',{body:'I take the key.'});
    } catch (e) {
      console.error(page.url(),calls,errors, (await page.locator('body').innerText()).slice(0,500));
      throw e;
    } finally { await page.close(); }
  }
  assert.deepEqual(errors,[]);
  console.log('Flamingo Home passed on '+(isWebKit?'WebKit':'Chromium'));
} finally {
  await browser?.close();
  await server.close();
  await db.close();
}
