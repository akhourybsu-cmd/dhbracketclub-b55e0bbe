// node scripts/check-flamingo.mjs [chromium|webkit] [private-campaign.json]
// Only the auth envelope is simulated. The four roles use the real PostgreSQL RPCs.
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

const isWebKit = process.argv[2]==='webkit';
const out = await mkdtemp(join(tmpdir(),'flamingo-'));
console.log('Captures',out);
const expect = pw.configure({timeout:18000});
const {db,rpc,edition}=await tableDb(process.argv[3]);
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser,page;
const errors=[];
try{
  await server.listen();
  const base=server.resolvedUrls.local[0].replace(/\/$/,'');
  browser=isWebKit?await webkit.launch():await chromium.launch({executablePath:existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
  for(const [member,width,height] of [[1,393,852],[3,320,568],[2,667,320],[4,1280,800]]){
    console.log('Checking',width);
    const touch=width<1000;
    page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:'block',reducedMotion:width===320?'reduce':'no-preference'});
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>errors.push(e.message));
    let lost, retried=false;
    await page.exposeFunction('flamingoRpc',async(name,args)=>{
      try {
        const data=await rpc(member,name,args);
        if (member===1 && name==='fp_act' && args.p_action.op==='say') {
          if (!lost) {
            lost=args.p_request;
            return {data:null,error:{code:'',message:'Connection interrupted'}};
          }
          retried=lost===args.p_request;
        }
        return {data,error:null};
      }
      catch(e) {return {data:null,error:{code:e.code,message:e.message}};}
    });
    await installHomeFixture(page,{mesomon:true,pocket:{installedSlugs:['narrative-rpg'],flamingo:true,admin:member===1,userId:identifier(member),clubId:club}});
    await page.route('**/src/hooks/useOnboardingStatus.ts*',route=>route.fulfill({contentType:'text/javascript',body:"export const useOnboardingStatus=()=>({state:'approved',loading:false});"}));
    const button=name=>page.getByRole('button',{name,exact:true});
    const press=async name=>{
      const el=typeof name==='string'?button(name):name;
      return touch?el.tap():el.click();
    };
    const check=async name=>{
      await page.locator('.fp-game').evaluate(async root => {
        const entries = root.getAnimations({subtree:true}).filter(animation=>
          animation.effect?.getTiming().iterations!==Infinity);
        await Promise.allSettled(entries.map(animation=>animation.finished));
      });
      const bad=await page.locator('.fp-game').evaluate(root=>{
        const nodes=root.querySelectorAll('button,a,summary,.fp-scroll,.fp-cover,dialog[open],input,textarea,.fp-sheet-foot');
        const problems=[];
        for (const n of root.querySelectorAll('.fp-book li button>span')) {
          if (n.getBoundingClientRect().height>parseFloat(getComputedStyle(n).fontSize)*1.7)
            problems.push('wrapped chapter number '+n.textContent);
        }
        for(const n of nodes){
          const b=n.getBoundingClientRect();
          if(!b.width || !b.height)continue;
          if(n.matches('.fp-jump') && b.top<root.querySelector('.fp-stage .fp-scroll').getBoundingClientRect().bottom-1)
            problems.push('latest overlays the story');
          if(n.scrollWidth>n.clientWidth+2||b.x < -1||b.right>innerWidth+1)
            problems.push(n.className+' '+n.textContent.slice(0,40));
          if(n.matches('dialog[open],.fp-sheet-foot,nav button,.fp-top button,.fp-dock button') && (b.bottom>innerHeight+1 || b.y< -1))problems.push('clipped '+n.className+' '+b.y+' to '+b.bottom+' of '+innerHeight);
        }
        return problems;
      });
      await page.screenshot({path:join(out,width+'-'+name+'.png')});
      assert.deepEqual(bad,[],name);
    };
    await page.goto(base+'/narrative',{waitUntil:'domcontentloaded',timeout:60000});
    await expect(button('Enter the scene')).toBeVisible({timeout:45000});
    await page.evaluate(()=>document.fonts.ready);
    await check('title');
    if(member===1){
      await press('Read the book');
      await check('book');
      await press(page.getByText(edition.chapters[0].title,{exact:true}));
      await expect(page.locator('.fp-reader article p').first()).toContainText(edition.chapters[0].body.slice(0,30));
      await press('Larger type');
      await check('reading');
      await press('Night reading');
      await check('night');
      await page.locator('.fp-reader .fp-scroll').evaluate(el=>el.scrollTop=el.scrollHeight/2);
      await page.waitForTimeout(250);
      await page.reload({waitUntil:'domcontentloaded',timeout:60000});
      await expect(button('Read chapter 2')).toBeAttached();
      await expect(button('Night reading')).toHaveAttribute('aria-pressed','true');
      assert.ok(await page.locator('.fp-reader .fp-scroll').evaluate(el=>el.scrollTop>0));
      await press('Chapters');
      await press(page.getByText(edition.chapters[7].title,{exact:true}));
      await press('Join the scene');
    }else await press('Enter the scene');
    await expect(page.locator('.fp-setup blockquote')).toContainText(edition.scene.opening);
    await check('scene');
    await press('Take a part');
    const part=edition.parts[member-1];
    await check('cast');
    await press('Choose '+(part?.name??'Game master'));
    await check('confirm');
    await press('Take this part');
    await expect(page.locator('.fp-brief p')).toHaveText(part?.aside??edition.common);
    await check('brief');
    await press('Go to scene');
    if (member===3){
      await press('Case file');
      await press(page.locator('summary').filter({hasText:edition.cards[6].name}));
      await check('case-file');
      await press('Show the room');
      await press('Show everyone');
      await expect(page.locator('.fp-turn').last()).toContainText('cassette');
    } else if (member===4){
      await press('Case file');
      await press(page.locator('summary').filter({hasText:edition.cards.at(-1).name}));
      await press('Review cue');
      await expect(button('Release cue')).toBeDisabled();
      await page.locator('.fp-check input').check();
      await press('Release cue');
      await expect(page.locator('.fp-turn').last()).toContainText(edition.cards.at(-1).text);
      await press('Answer the table');
      await press('Dialogue');
      await page.locator('textarea').fill('What does it cost?');
      await press('Taco');
      await check('direct');
      await page.locator('textarea').press('Control+Enter');
      await expect(page.locator('.fp-turn').last()).toContainText('What does it cost?');
      await press('Write chapter 9');
      await page.getByLabel('Chapter title').fill('Chapter nine');
      await page.locator('textarea').fill('At the table.');
      // A concurrent player posts while the director is still writing. The draft must survive.
      const {revision}=await rpc(1,'fp_view');
      await rpc(1,'fp_act',{p_request:randomUUID(),p_revision:revision,p_action:{op:'ooc',body:'One more thing.'}});
      await press('Publish chapter');
      await press('Review latest turn');
      await expect(page.locator('.fp-review')).toContainText('One more thing.');
      await expect(page.locator('textarea')).toHaveValue('At the table.');
      await expect(page.getByLabel('Chapter title')).toHaveValue('Chapter nine');
      await press('Publish chapter');
      await expect(page.locator('.fp-reader h2')).toHaveText('Chapter nine');
      await press('Chapters');
      await press('Scene');
      await check('history');
      await press('New scene');
      const location=page.getByLabel('Place',{exact:true});
      await location.fill('Ocean Boulevard');
      await press('The Gilded Horn');
      await expect(location).toHaveValue(edition.scene.place);
      await press('Sunrise Drive-In');
      await expect(location).toHaveValue('Sunrise Drive-In');
      await expect(button('Sunrise Drive-In')).toHaveAttribute('aria-pressed','true');
      await check('locations');
      await page.setViewportSize({ width:320, height:568 });
      await check('locations-phone');
      await page.setViewportSize({ width,height });
      await page.getByLabel('Opening',{exact:true}).fill('The projector flickers twice.');
      await page.getByLabel('Question for the players').fill('Which screen?');
      await press('Open scene');
      await expect(page.locator('.fp-stage-art')).toHaveAttribute('data-location','drive');
      await check('drive-in');
    } else {
      await press('Play as '+part.name);
      await expect(button('Send to table')).toBeDisabled();
      const typing=page.locator('textarea');
      await expect(typing).toBeFocused();
      await press(member===1?'Say':'Act');
      await typing.fill('Move '+member);
      await typing.press('End');
      await typing.press('Enter');
      await expect(typing).toHaveValue('Move '+member+'\n');
      await press('Close');
      await press('Case file');
      await press('Scene');
      await press('Play as '+part.name);
      await expect(typing).toHaveValue('Move '+member+'\n');
      await expect(button(member===1?'Say':'Act')).toHaveAttribute('aria-pressed','true');
      await check('move');
      if(member===1 || width===667) {
        const available=width===667?148:320;
        await page.evaluate(height=>{
          const v=window.visualViewport;
          Object.defineProperties(v,{height:{value:height,configurable:true},offsetTop:{value:20,configurable:true}});
          v.dispatchEvent(new Event('resize'));
        },available);
        await page.waitForFunction(()=>document.querySelector('dialog[data-keyboard]'));
        await check('keyboard');
        const measured=await page.evaluate(()=>{
          const v=window.visualViewport;
          const box=document.querySelector('dialog[data-keyboard]').getBoundingClientRect();
          const edit=document.querySelector('[data-reply]').getBoundingClientRect();
          const send=document.querySelector('.fp-sheet-foot button').getBoundingClientRect();
          const modes=document.querySelector('.fp-modes').getBoundingClientRect();
          delete v.height; delete v.offsetTop;
          v.dispatchEvent(new Event('resize'));
          return [box.top,box.bottom,send.top,send.bottom,edit.top,edit.bottom,modes.top,modes.bottom];
        });
        assert.ok(measured.every(y=>y>=19 && y<=available+21),'Keep composer above keyboard '+measured);
      }
      await press('Send to table');
      await expect(page.locator('.fp-turn').last()).toContainText('Move '+member);
      await press('Play as '+part.name);
      await expect(typing).toHaveValue('');
      await press('Close');
      if(member===1) {
        assert.ok(retried);
        await expect(page.locator('.fp-turn')).toHaveCount(1);
      }
    }
    await page.reload({waitUntil:'domcontentloaded',timeout:60000});
    await expect(button('Take a part')).toHaveCount(0);
    await expect(button(member===4?'Answer the table':'Play as '+part.name)).toBeVisible();
    await check('resume');
    await press('How to play');
    await check('help');
    await page.keyboard.press('Escape');
    await press('Back to title');
    await press(page.getByRole('link',{name:'Back to DH Games'}));
    await expect(page.locator('.dh1-info h2')).toHaveText('The Flamingo Protocol');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS night reading, four members, keyboard clearance, draft resume, Ctrl+Enter, drive-in, dropped response, dialogue, cues, case file, saved draft on conflict, new chapter, reload and disc shelf');
} catch(err) {
  console.error(errors);
  if(page && !page.isClosed())await page.screenshot({path:join(out,'error.png')});
  throw err;
} finally {
  await browser?.close();
  await server.close();
  await db.close();
}
