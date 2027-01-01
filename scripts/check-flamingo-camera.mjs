// node scripts/check-flamingo-camera.mjs [chromium|webkit] [optional private art directory]
// Uses a synthetic edition, real PostgreSQL policies and a simulated model.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect as pw, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { installHomeFixture } from './dh-home-fixture.mjs';
import { tableDb, identifier, club } from './fixtures/flamingo-db.mjs';

const isWebKit=process.argv[2]==='webkit';
const out=await mkdtemp(join(tmpdir(),'fp-camera-'));
console.log('Captures',out);
const expect=pw.configure({timeout:10000});
const {db,rpc,edition}=await tableDb();
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'});
let browser,page;
const errors=[];
try{
  const sample=k=>readFile(process.argv[3]?join(process.argv[3],k+'.webp'):'src/games/flamingo/art/cameras.webp');
  for(const actor of ['tony','klassic','taco','boilon','catalina','darla','slick','donnie']){
    await db.query('insert into fp_portraits values(1,$1,$2)',[actor,new Uint8Array(await sample(actor))]);
  }
  for(const k of ['ring','palm','napkin','warning','tape','insurance','tank','polaroid']){
    await db.query('insert into fp_illustrations values(1,$1,$2,$3,$4)',
      [k,new Uint8Array(await sample(k)),'Front of '+k,k==='polaroid'?'Private inscription':null]);
  }
  const view=id=>rpc(id,'fp_view');
  const move=async(id,op,data)=>rpc(id,'fp_act',{p_action:{op,...data},p_request:randomUUID(),p_revision:(await view(id)).revision});
  for(const [index,part] of ['klassic','taco','boilon','gm'].entries())await move(index+1,'claim',{part});
  await move(4,'focus',{part:'boilon'});
  await server.listen();
  const base=server.resolvedUrls.local[0].replace(/\/$/,'');
  const executablePath=process.env.FP_BROWSER_PATH || (!isWebKit && existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  browser=await (isWebKit?webkit:chromium).launch({executablePath});
  const button=name=>page.getByRole('button',{name,exact:true});
  const press=name=>button(name).click();
  const summary=name=>page.locator('summary').filter({hasText:name}).click();
  const snap=async name=>{
    await page.screenshot({path:join(out,name+'.png')});
    const overflow=await page.locator('.fp-game').evaluate(root=>[...root.querySelectorAll('button,dialog[open],.fp-scroll,summary,select,.fp-slate')]
      .filter(n=>n.clientWidth>0 && n.scrollWidth>n.clientWidth+2).map(n=>n.className));
    assert.deepEqual(overflow,[],name);
  };
  async function seat(member,width,height,reducedMotion='no-preference'){
    await page?.close();
    const table=await view(member);
    await rpc(member,'fp_mark_read',{p_campaign:table.id,p_revision:table.revision});
    const touch=width<1000;
    page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:'block',reducedMotion});
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.exposeFunction('flamingoRpc',async(name,args)=>{
      try{return {data:await rpc(member,name,args),error:null};}
      catch(e){errors.push(name+': '+e.message);return {data:null,error:{code:e.code,message:e.message}};}
    });
    await page.exposeFunction('flamingoNpc',async(name,body)=>body.tool==='fp_narrate'?{data:{...body.flamingo,review:{
      draft:'Tony looks at the clock.',intent:'Time is running out.',shot:'tony',clarify:'',corrections:[],issues:[],
      limited:false,evidence:[{label:'The booth',text:'Something happened.'}]
    }}}:{data:{...body.flamingo,draft:body.draft.trim()}});
    await installHomeFixture(page,{mesomon:true,pocket:{installedSlugs:['narrative-rpg'],flamingo:true,admin:false,userId:identifier(member),clubId:club}});
    await page.route('**/src/hooks/useOnboardingStatus.ts*',route=>route.fulfill({contentType:'text/javascript',body:"export const useOnboardingStatus=()=>({state:'approved',loading:false});"}));
    await page.goto(base+'/narrative?view=scene',{waitUntil:'domcontentloaded',timeout:60000});
    await expect(button('Case file')).toBeVisible({timeout:60000});
    await page.evaluate(()=>document.fonts.ready);
  }
  await seat(2,320,568);
  await press('Case file');
  await expect(page.locator('.fp-headshots img')).toHaveCount(5);
  await expect(page.locator('[data-shot=polaroid],[data-shot=tank],[data-shot=palm]')).toHaveCount(0);
  await expect(page.locator('[data-shot=ring] img')).toBeVisible();
  await snap('case');
  await press(edition.cards[0].name);
  await expect(page.locator('.fp-bio')).toContainText(edition.cards[0].text);
  await snap('bio');
  await seat(3,393,852);
  await press('Case file');
  await summary('Airstrip Polaroid');
  await press('Inspect Airstrip Polaroid');
  await press('Zoom in');
  await press('Fit image');
  await press('Turn over');
  await expect(page.locator('.fp-reverse')).toHaveText('Private inscription');
  await snap('owner');
  await press('Close inspection');
  await summary('Airstrip Polaroid');
  await summary(edition.cards[6].name);
  await expect(page.locator('.fp-evidence img')).toBeVisible();
  await snap('ring');
  await press('Show the room');
  await snap('confirm');
  await press('Show everyone');
  await expect(page.locator('.fp-insert[data-step="2"] [data-shot=palm] img')).toBeVisible();
  await snap('reveal');
  await press('Skip reveal');
  await expect(page.locator('.fp-cut')).toHaveCount(0);
  const after=await view(3);
  assert.equal(after.scene.focus,'gm');
  assert.deepEqual(after.reveals,['ring']);
  await press('Inspect The tiny cassette');
  await expect(page.locator('.fp-loupe img')).toBeVisible();
  await snap('inspection');
  await press('Close inspection');
  await press('Refresh table');
  await snap('scene');
  await expect(page.locator('.fp-cut')).toHaveCount(0);
  assert.equal((await view(3)).revision,after.revision);
  console.log('PASS owner, private reverse, zoom, reveal, skip, replay prevention');
  await seat(4,1280,800);
  await press('Answer the table');
  await expect(page.locator('select option[value=polaroid],select option[value=tank]')).toHaveCount(0);
  await expect(page.locator('select option[value=palm]')).toHaveCount(1);
  await page.locator('textarea[data-reply]').fill('Tony looks at the clock');
  await press('Refine narration');
  await expect(page.getByLabel('Camera shot')).toHaveValue('');
  await press('Use suggested shot · Tony Madone');
  await expect(page.getByLabel('Camera shot')).toHaveValue('tony');
  assert.equal((await view(4)).revision,after.revision);
  await snap('narrator');
  await press('Back');
  await press('Dialogue');
  await press(edition.cards[0].name);
  await page.locator('textarea[data-reply]').fill('What did you hear, Taco?');
  await page.getByLabel('Camera shot').selectOption('tony');
  await press('Choose next turn · Open floor');
  await press('Taco');
  await snap('dialogue');
  await press('Send to table');
  await expect(page.locator('.fp-turn').last()).toContainText('What did you hear, Taco?');
  await expect(page.locator('.fp-stage-art > [data-shot=tony] img')).toBeVisible();
  const t=await view(2);
  assert.equal(t.scene.focus,'taco');
  assert.equal(t.messages.at(-1).shot,'tony');
  assert.equal(t.messages.at(-1).speakerId,'tony');
  await seat(2,393,852);
  await expect(button('Reply as Taco')).toBeVisible();
  await expect(page.locator('.fp-stage-art > [data-shot=tony] img')).toBeVisible();
  await snap('question');
  await expect(page.locator('.fp-stage-art > [data-shot=taco] img')).toBeVisible();
  await snap('taco');
  await press('Story so far');
  await page.locator('.fp-recap-cut').filter({hasText:'cassette'}).click();
  await expect(page.locator('.fp-reel-body [data-shot=palm] img').first()).toBeVisible();
  await snap('replay');
  await page.locator('.fp-reel-body .fp-evidence').click();
  await expect(page.locator('.fp-inspection[open]')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await press('Close inspection');
  await expect(page.locator('.fp-frame-copy')).toContainText('cassette');
  await press('Live scene');
  assert.equal((await view(2)).revision,t.revision);
  console.log('PASS GM approval, Tony to Taco, recap and unchanged revision');
  await page.emulateMedia({reducedMotion:'reduce'});
  await move(3,'share',{card:'polaroid'});
  await press('Refresh table');
  await expect(button('Inspect Airstrip Polaroid')).toBeVisible();
  await expect(page.locator('.fp-cut')).toHaveCount(0);
  await press('Inspect Airstrip Polaroid');
  await expect(page.locator('.fp-loupe img')).toBeVisible();
  await expect(button('Turn over')).toHaveCount(0);
  await press('Close inspection');
  assert.equal((await view(2)).scene.focus,'taco');
  await seat(4,375,667);
  await press('Write chapter 9');
  await page.getByLabel('Chapter title').fill('At the booth');
  await page.locator('textarea').fill('Tony waited.');
  await page.getByLabel('Chapter illustration').selectOption('palm');
  await expect(page.locator('.fp-direct img')).toBeVisible();
  await page.getByLabel('Chapter illustration').scrollIntoViewIfNeeded();
  await expect(page.getByLabel('Chapter illustration')).toBeInViewport({ratio:.98});
  await snap('cover');
  await press('Publish chapter');
  await expect(page.locator('.fp-reader .fp-illustrated [data-shot=palm] img')).toBeVisible();
  await snap('chapter');
  assert.equal((await view(2)).chapters.at(-1).shot,'palm');
  assert.deepEqual(errors,[]);
  console.log('PASS reduced motion, another seat sees only the front, chapter art saved');

  await seat(4,393,852);
  await press('Case file');
  await summary('Continuity record');
  await page.getByLabel('Follow',{exact:false}).first().selectOption('palm');
  await expect(page.locator('.fp-witnesses')).toContainText('Taco');
  await expect(page.locator('.fp-trail')).toContainText('Boilón showed');
  await snap('continuity-before');
  await press('Scene');
  await press('Answer the table');
  const original='Taco had heard the tiny cassette himself.';
  await page.locator('textarea[data-reply]').fill(original);
  const old=(await view(4)).revision;
  await press('Refine narration');
  await press('Use original');
  await press('Send original');
  await expect(page.locator('dialog [role=alert]')).toContainText('No confirmed playback');
  assert.equal((await view(4)).revision,old);
  assert.match(errors.pop()??'',/^fp_act: No confirmed playback/);
  await press('Back');
  await expect(page.locator('textarea[data-reply]')).toHaveValue(original);
  await page.locator('textarea[data-reply]').fill('Boilón plays the tiny cassette for Taco.');
  await summary('Record a story change');
  await page.locator('.fp-change select').first().selectOption('hear');
  await page.locator('.fp-change select').nth(1).selectOption('palm');
  await expect(page.locator('.fp-change select').nth(2)).toHaveValue('boilon');
  await page.getByLabel('Microcassette player available').check();
  await page.locator('.fp-attendees button').filter({hasText:'Taco'}).click();
  await page.locator('.fp-change .fp-over').scrollIntoViewIfNeeded();
  await snap('continuity-change');
  await press('Refine narration');
  await press('Use original');
  await press('Send original');
  await expect(page.locator('.fp-turn').last()).toContainText('Boilón plays the tiny cassette');
  assert.equal((await view(4)).continuity.events.at(-1).kind,'hear');
  await press('Case file');
  await summary('Continuity record');
  await page.locator('.fp-memory select').first().selectOption('palm');
  await expect(page.locator('.fp-trail')).toContainText('Heard by Taco');
  await page.locator('.fp-memory select').nth(1).selectOption(String(after.revision));
  await expect(page.locator('.fp-trail')).not.toContainText('Heard by Taco');
  await seat(2,320,640);
  await press('Case file');
  await summary('What Taco knows');
  await expect(page.locator('.fp-trail')).toContainText('Heard by Taco');
  await expect(page.locator('.fp-witnesses')).toHaveCount(0);
  await snap('continuity-player');
  assert.deepEqual(errors,[]);
  console.log('PASS mobile continuity record, rejected original, retained draft, witnessed playback, earlier facts and player scope');
} catch(e) {
  console.error('Browser errors',errors.slice(-3));
  if(page && !page.isClosed())await page.screenshot({path:join(out,'error.png')}).catch(()=>{});
  throw e;
} finally {
  await browser?.close();await server.close();await db.close();
}
