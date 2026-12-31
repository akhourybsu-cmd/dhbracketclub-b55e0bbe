// Exercise the real DH1 shell and guarded route handoff with local club data.
// Run with node scripts/check-dh-games.mjs [webkit].
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { tableDb, club, identifier } from './fixtures/flamingo-db.mjs';
import { installHomeFixture } from './dh-home-fixture.mjs';

const web = process.argv.includes('webkit');
const output = process.env.DH1_OUTPUT || await mkdtemp(join(tmpdir(), 'dh1-'));
await mkdir(output, {recursive:true});
const server = await createServer({server:{host:'127.0.0.1', port:0},logLevel:'error'});
const installedSlugs = ['call-sheet-football','nexus-defense','rune-delve','deep-claim','vacancy','landfall','dh-showdown','lockbox','readshift','narrative-rpg','splendid-journey','dead-air'];
const {db,rpc}=await tableDb();
let browser;
console.log('DH1 captures', output);
try {
  await server.listen();
  const base=server.resolvedUrls.local[0].replace(/\/$/,'');
  browser=web ? await webkit.launch() : await chromium.launch({ executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined });
  for (const [width,height] of [[390,844],[320,568],[568,320],[1280,800]]) {
    const touch = width < 1000;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:'block',reducedMotion:width===320?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror', error=>errors.push(error.message));
    await page.exposeFunction('flamingoRpc',async(name,args)=>({data:await rpc(1,name,args),error:null}));
    await installHomeFixture(page,{mesomon:true,pocket:{installedSlugs,flamingo:true,clubId:club,userId:identifier(1)}});
    await page.route('**/src/hooks/useOnboardingStatus.ts*',route=>route.fulfill({contentType:'text/javascript',body:"export const useOnboardingStatus=()=>({state:'approved',loading:false});"}));
    await page.addInitScript(()=>{ localStorage.theme='light';localStorage['dh-lockbox-onboarding-dismissed']='1'; });
    const snap=name=>page.screenshot({path:join(output,width+'-'+name+'.png')});
    const press=locator=>touch?locator.tap():locator.click();
    const button=name=>page.getByRole('button',{name,exact:true});
    const title=page.locator('.dh1-info h2');
    try {
      await page.goto(base+'/dh-games');
      await expect(title).toHaveText('Call Sheet Football',{timeout:35000});
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(570);
      await snap('shelf');
      const errorsInLayout=await page.locator('.dh1').evaluate(root=>{
        const bad=[];
        for(const item of root.querySelectorAll('button, .dh1-header a, .dh1-info, [aria-current=true]')){
          const b=item.getBoundingClientRect();
          if(b.top<-.5||b.bottom>innerHeight+.5||b.left<-.5||b.right>innerWidth+.5||b.width<43.5||b.height<43.5)bad.push([item.outerHTML.slice(0,72),b.toJSON()]);
        }
        if(document.documentElement.scrollWidth>innerWidth)bad.push('overflow');
        return bad;
      });
      assert.deepEqual(errorsInLayout,[]);
      await expect(page.locator('.app-desktop-sidebar')).not.toBeVisible();
      if(touch && !web) {
        const session = await page.context().newCDPSession(page);
        const rect = await page.locator('.dh1-rack a[aria-current=true]').boundingBox();
        const x = Math.round(rect.x + rect.width/2), y = Math.round(rect.y + rect.height/2);
        for (const dx of [0, 10, 42, 75, 85]) {
          await session.send('Input.dispatchTouchEvent', {
            type: dx ? 'touchMove' : 'touchStart', touchPoints: [{x: x-dx, y}],
          });
        }
        await session.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
        await session.detach();
      } else if (touch) {
        // Playwright's WebKit driver exposes tap but no native touchMove.
        const anchor=page.locator('.dh1-rack a[aria-current=true]');
        await anchor.evaluate(node=>{
          for(const [type,clientX] of [['pointerdown',210],['pointermove',115],['pointerup',105]]){
            node.dispatchEvent(new PointerEvent(type,{clientX,clientY:128,pointerId:1,isPrimary:true,bubbles:true}));
          }
        });
      } else await page.keyboard.press('ArrowRight');
      await expect(title).toHaveText('Nexus Defense');
      await page.waitForTimeout(450);
      await expect(page.locator('.dh1-launch')).toHaveCount(0);
      await press(button('Next game'));
      await expect(title).toHaveText('Rune Delve');
      await press(button('All games'));
      const list=page.getByRole('list',{name:'Games'});
      await expect(list.getByRole('link')).toHaveCount(11);
      await page.locator('.dh1-disc .dh1-picture').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
      await snap('collection');
      await press(list.getByRole('link',{name:/Vacancy/}));
      await expect(title).toHaveText('Vacancy');
      await page.waitForTimeout(460);
      await snap('vacancy');
      await press(button('Mute console sound'));
      if(width!==320){
        await press(button('Play game'));
        await expect(page.getByRole('dialog',{name:'Starting Vacancy'})).toBeVisible();
        // Screen capture can outlast the insertion on a software renderer.
        // Test cancellation first. Capture the next, intentional launch.
        await page.keyboard.press('Escape');
        await expect(page.locator('.dh1-launch')).toHaveCount(0);
        await expect(title).toBeVisible();
      }
      await press(button('All games'));
      await press(list.getByRole('link',{name:'Vaultbound'}));
      await expect(title).toHaveText('Vaultbound');
      await snap('vaultbound');
      if(touch) await press(page.locator('.dh1-unit'));
      else await page.keyboard.press('Enter');
      if(!web && width!==320) {
        await page.waitForTimeout(620);
        await snap('load');
      }
      await expect(page).toHaveURL(base+'/vaultbound',{timeout:12000});
      await press(page.getByRole('link',{name:'Back to DH Games'}).first());
      await expect(title).toHaveText('Vaultbound',{timeout:10000});
      await expect(button('Enable console sound')).toBeVisible();
      if (width===320 || width===1280) {
        for (const [name, path, open, back] of [
          ['The Flamingo Protocol', '/narrative', button('Enter the scene'), button('Back to title')],
          ['READSHIFT', '/readshift', page.getByRole('link',{name:'New Game'}), page.getByRole('link',{name:'Back to READSHIFT'})],
        ]) {
          await press(button('All games'));
          await press(list.getByRole('link',{name,exact:true}));
          await expect(title).toHaveText(name);
          await press(page.locator('.dh1-unit'));
          await expect(page).toHaveURL(base+path,{timeout:12000});
          if(path==='/narrative' && width===1280) {
            // The DH1 gesture starts the movie directly and carries the console mute.
            await expect(button('Pause intro')).toBeVisible({timeout:15000});
            await expect(button('Play soundtrack')).toBeVisible();
            await press(button('Skip intro'));
          }
          await expect(open).toBeVisible({timeout:15000});
          const leave=page.getByRole('link',{name:/^(Exit|Back) to DH Games$/});
          await expect(leave).toBeVisible();
          await expect(page.getByText('DH Games',{exact:true})).toHaveCount(0);
          await expect(page.locator('.app-main-content, .app-desktop-sidebar')).toHaveCount(0);
          await snap(name+'-home');
          await press(open);
          await expect(back).toBeVisible({timeout:12000});
          await expect(leave).toHaveCount(0);
          await expect(page.locator('.app-main-content, .app-desktop-sidebar')).toHaveCount(0);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          const bounds=await back.boundingBox();
          assert.ok(bounds.width>=44 && bounds.height>=44 && bounds.y>=0 && bounds.y+44<=height);
          await snap(name+'-setup');
          await press(back);
          await press(leave);
          await expect(title).toHaveText(name);
        }
      }
      if(width===390 && !web) {
        await press(page.locator('.dh1-rack [aria-current=true]'));
        await expect(button('Skip')).toBeVisible();
        await press(button('Skip'));
        await expect(page).toHaveURL(base+'/vaultbound');
        await press(page.getByRole('link',{name:'Back to DH Games'}).first());
        await expect(title).toHaveText('Vaultbound');
        await press(page.getByRole('link',{name:'Compete',exact:true}));
        await expect(page.getByRole('link',{name:/DH Games.*11 games/})).toBeVisible();
        await snap('compete');
      }
      assert.deepEqual(errors, []);
      console.log(width,'PASS');
    } catch(error) {
      console.error(width, errors);
      await snap('failure');
      throw error;
    } finally { await page.close(); }
  }
} finally {
  await db.close();await browser?.close();
  await server.close();
}
