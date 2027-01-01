// node scripts/check-flamingo.mjs [chromium|webkit] [private-campaign.json]
// Simulated auth and model output. Four roles use the real PostgreSQL RPCs.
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
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'});
let browser,page;
const errors=[];
try{
  await server.listen();
  const base=server.resolvedUrls.local[0].replace(/\/$/,'');
  const executablePath=process.env.FP_BROWSER_PATH || (!isWebKit && existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  browser=await (isWebKit?webkit:chromium).launch({executablePath});
  for(const [member,width,height,returning] of [[1,393,852],[3,320,568],[2,667,320],[4,1280,800],[2,375,667,true],[4,320,568,'history']]){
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
    // Simulate final speech results. Each submitted draft still goes through PostgreSQL.
    await page.addInitScript(()=>{
      Object.defineProperty(window,'SpeechRecognition',{value:class {
        start(){}
        stop(){
          const results=Object.assign([{transcript:'the phone rings twice'}],{isFinal:true});
          this.onresult({resultIndex:0,results:[results]});
          this.onresult({resultIndex:0,results:[results]});
          this.onend();
        }
        abort(){}
      }});
    });
    const edits=[];
    let aiCalls=0;
    await page.exposeFunction('flamingoNpc',async(name,body)=>{
      assert.equal(name,'narrative-ai');
      if(body.tool==='fp_narrate'){
        assert.equal(member,4);
        assert.deepEqual(Object.keys(body).sort(),['campaign_id','draft','flamingo','tool']);
        const {revision,mode}=body.flamingo;
        assert.equal(mode,'narrate');
        try{
          await rpc(member,'fp_authorize_edit',{p_campaign:body.campaign_id,p_revision:revision,p_mode:mode});
        }catch(e){
          if(e.code==='40001')return {error:{context:{status:409}}};
          throw e;
        }
        const source={label:'Turn 1',text:'The phone rings twice.'};
        const unclear=body.draft==='he answers it';
        const conflict=body.draft.includes('again');
        const corrected=body.draft.includes('Boilon');
        if(body.draft==='test timeout')return {error:{context:{status:503}}};
        return {data:{...body.flamingo,review:{
          draft:unclear?'':corrected?'Tony looks at Boilón. “Will you get that?”':'The phone rings twice.',
          intent:'Leave the decision to the players.',clarify:unclear?'Who answers the phone?':'',
          corrections:corrected?[{from:'Boilon',to:'Boilón'}]:[],limited:false,evidence:[source],
          issues:conflict?[{message:'Check whether the call already ended.',source}]:[],
        }}};
      }
      if(body.tool==='fp_polish'){
        assert.deepEqual(Object.keys(body).sort(),['campaign_id','draft','flamingo','tool']);
        const {revision,mode}=body.flamingo;
        assert.notEqual(mode,'ooc');
        try{
          await rpc(member,'fp_authorize_edit',{p_campaign:body.campaign_id,p_revision:revision,p_mode:mode});
        }catch(e){
          if(e.code==='42501')return {error:{context:{status:403}}};
          if(e.code==='40001')return {error:{context:{status:409}}};
          throw e;
        }
        edits.push(mode);
        if(member===2)return {error:{context:{status:502}}};
        const draft=body.draft.trim()==='the phone rings twice'?'The phone rings twice.':
          member===1?'Move 1.':body.draft.trim();
        return {data:{mode,revision,draft}};
      }
      assert.equal(member,4);
      assert.deepEqual(Object.keys(body).sort(),['campaign_id','flamingo','tool']);
      assert.equal(body.tool,'npc_response');
      const context=await rpc(member,'fp_npc_context',{
        p_campaign:body.campaign_id,p_revision:body.flamingo.revision,p_card:body.flamingo.speaker,
      });
      assert.equal(context.person.name,edition.cards[0].name);
      if(!aiCalls++)return {error:{context:{status:429}}};
      return {data:{...body.flamingo,anchor:context.question.slice(0,120),draft:'How much time do you need?'}};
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
    const checkKeyboard=async(available,capture)=>{
      await page.evaluate(height=>{
        const v=window.visualViewport;
        Object.defineProperties(v,{height:{value:height,configurable:true},offsetTop:{value:20,configurable:true}});
        v.dispatchEvent(new Event('resize'));
      },available);
      await page.waitForFunction(()=>document.querySelector('dialog[data-keyboard]'));
      await check(capture);
      const caret=await page.locator('textarea[data-reply]').evaluate(el=>({
        atEnd:el.selectionEnd===el.value.length, hidden:el.scrollHeight-el.scrollTop-el.clientHeight,
      }));
      if(caret.atEnd) assert.ok(caret.hidden<3,'Caret below the visible text area by '+caret.hidden);
      const measured=await page.evaluate(()=>{
        const v=window.visualViewport;
        const box=document.querySelector('dialog[data-keyboard]').getBoundingClientRect();
        const edit=document.querySelector('[data-reply]').getBoundingClientRect();
        const send=document.querySelector('.fp-sheet-foot .fp-primary').getBoundingClientRect();
        const modes=document.querySelector('.fp-modes').getBoundingClientRect();
        delete v.height; delete v.offsetTop;
        v.dispatchEvent(new Event('resize'));
        const fields=document.querySelector('.fp-compose').getBoundingClientRect();
        return {coords:[box.top,box.bottom,send.top,send.bottom,edit.top,edit.bottom,modes.top,modes.bottom],
          overlap: Math.max(fields.top - modes.top, edit.bottom - fields.bottom)};
      });
      assert.ok(measured.coords.every(y=>y>=19 && y<=available+21),'Keep composer above keyboard '+measured.coords);
      assert.ok(measured.overlap<2,'Visible modes and editor '+measured.overlap);
    };
    // Observe the browser's actual decoder and playback, without stubbing sound.
    await page.addInitScript(()=>{
      window.fpTrack=[];
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer?.duration>30)window.fpTrack.push({at:args[1],channels:this.buffer.numberOfChannels});
        return start.apply(this,args);
      };
    });
    if(returning==='history'){
      let table=await rpc(4,'fp_view');
      const act=async(id,action)=>{
        table=await rpc(id,'fp_act',{p_request:randomUUID(),p_revision:table.revision,p_action:action});
      };
      const place='Outside the private screening room at the far end of the second floor above the harbor';
      await act(4,{op:'scene',place,cast:['klassic','taco','boilon'],part:'klassic',body:'An elevator opens.',question:'Do you step inside?'});
      const spoken='“Do we have a choice?”';
      await act(1,{op:'say',body:spoken});
      await act(4,{op:'chapter',title:'The last night',body:'The sun was setting.'});
      for(let i=0;i<52;i++)await act(1,{op:'ooc',body:'Chat '+i});
      await rpc(4,'fp_mark_read',{p_campaign:table.id,p_revision:table.revision});
      await page.goto(base+'/narrative?view=scene',{waitUntil:'domcontentloaded',timeout:60000});
      await expect(button('Story so far')).toBeVisible({timeout:45000});
      await expect(button('Write chapter 11')).toHaveCount(0);
      await press('Book');
      await expect(page.locator('.fp-progress')).toHaveCount(0);
      await press('Scene');
      await page.evaluate(()=>document.fonts.ready);
      for(const viewport of [{width,height},{width:667,height:320},{width,height}]){
        await page.setViewportSize(viewport);
        await check('custom-place-'+viewport.width);
        await expect.poll(()=>page.locator('.fp-establish').evaluate(el=>{
          const title=el.querySelector('h2').getBoundingClientRect();
          const recap=el.querySelector('.fp-rewind').getBoundingClientRect();
          const cast=el.querySelector('.fp-cast-strip').getBoundingClientRect();
          return title.top>=recap.bottom-1 && cast.bottom<=el.getBoundingClientRect().bottom+1;
        })).toBe(true);
        await expect.poll(()=>page.locator('.fp-stage>.fp-scroll').evaluate(el=>
          el.scrollHeight-el.scrollTop-el.clientHeight<3 || !!document.querySelector('.fp-jump'))).toBe(true);
      }
      await press('Earlier moves');
      await expect(page.locator('.fp-player p').last()).toHaveText(spoken);
      await act(4,{op:'narrate',body:'The doors close.',part:'all'});
      for(let i=0;i<51;i++)await act(1,{op:'ooc',body:'Later chat '+i});
      await press('Refresh table');
      await expect(button('Write chapter 11')).toBeAttached();
      await press('Answer the table');
      await expect(page.locator('.fp-context')).toContainText('The doors close.');
      await press('Close');
      await press('Book');
      await press(page.locator('.fp-progress summary'));
      await expect(page.locator('.fp-progress article')).toHaveCount(1);
      await expect(page.locator('.fp-progress article')).toContainText('The doors close.');
      await page.close();
      continue;
    }
    await page.goto(base+'/narrative',{waitUntil:'domcontentloaded',timeout:60000});
    const screen=page.locator('.fp-film');
    if(width===320){
      await expect(button('Replay intro')).toBeVisible({timeout:45000});
      await expect(screen).toHaveCount(0);
      assert.deepEqual(await page.evaluate(()=>window.fpTrack),[]);
    }else{
      await expect(button('Start engine')).toBeVisible({timeout:45000});
      assert.deepEqual(await page.evaluate(()=>window.fpTrack),[]);
      if(width===393){
        await check('ignition');
        await press('Start engine');
        await expect.poll(()=>page.evaluate(()=>window.fpTrack.length),{timeout:6000}).toBe(1);
        const [track]=await page.evaluate(()=>window.fpTrack);
        assert.equal(track.channels,2);
        assert.ok(track.at>=0 && track.at<1.5);
        await press('Pause intro');
        await expect(button('Resume intro')).toBeVisible();
        await check('paused');
        const image=()=>screen.locator('canvas').evaluate(n=>n.toDataURL('image/jpeg',.5));
        const still=await image();
        await page.waitForTimeout(220);
        assert.equal((await image())===still,true);
        await press('Resume intro');
        await expect.poll(()=>page.evaluate(()=>window.fpTrack.length)).toBe(2);
        await page.waitForTimeout(500);
        assert.notEqual((await image())===still,true);
        await expect(screen).toHaveCount(0,{timeout:20000});
        await expect(button('Mute soundtrack')).toBeVisible();
        await press('Mute soundtrack');
        const before=await page.evaluate(()=>window.fpTrack.length);
        await press('Replay intro');
        await expect(button('Pause intro')).toBeVisible();
        await expect(button('Play soundtrack')).toBeVisible();
        await page.waitForTimeout(500);
        assert.equal(await page.evaluate(()=>window.fpTrack.length),before);
        await press('Skip intro');
        await expect(screen).toHaveCount(0);
        await page.reload({waitUntil:'domcontentloaded',timeout:60000});
      } else if(width===667){
        // A rejected audio request must leave the visual clock running.
        let blocked=false;
        // Only the audio bytes. The URL module served by Vite has ?import.
        await page.route('**/velvetaine.mp3',route=>{
          blocked=true;
          return route.abort();
        },{times:1});
        await press('Start engine');
        await expect(button('Play soundtrack')).toBeVisible();
        assert.ok(blocked);
        await expect(screen).toHaveCount(0,{timeout:20000});
        assert.deepEqual(await page.evaluate(()=>window.fpTrack),[]);
      } else if(width===1280){
        await press('Start engine');
        await expect(button('Pause intro')).toBeVisible();
        await page.keyboard.press('Escape');
      } else {
        await press('Skip intro');
      }
    }
    await expect(button('Replay intro')).toBeVisible({timeout:45000});
    await expect(screen).toHaveCount(0);
    await expect(page.getByRole('heading',{name:'The Flamingo Protocol'})).toBeVisible();
    if(returning) {
      await expect(page.locator('.fp-return b')).toContainText('new');
      await check('return');
      await press('Return to the table');
      const summary=page.locator('.fp-reel');
      await expect(summary).toContainText('While you were away');
      await expect(summary).toContainText('Chapter nine');
      await expect(summary).toContainText('Sunrise Drive-In');
      await expect(summary).toContainText('Which screen?');
      await expect(summary).toContainText('Your turn');
      await check('away');
      await press('First new move');
      await expect(summary.locator('.fp-frame-copy p')).toHaveText(edition.cards.at(-1).text);
      await check('first-new');
      await expect(button('New scene from here')).toHaveCount(0);
      await press('Earlier');
      await press('Next move');
      await press('Next move');
      await expect(summary.locator('.fp-frame-copy p')).toHaveText('Tony looks at Boilón. “Will you get that?”');
      await press('Next move');
      await expect(summary.locator('.fp-frame-copy p')).toHaveText('“What does it cost?”');
      await page.keyboard.press('ArrowRight');
      await expect(summary).toContainText('Read chapter 9');
      await press('Next move');
      await expect(summary).toContainText('Which screen?');
      await press('Back to recap');
      await press('Live scene');
      await expect(summary).toHaveCount(0);
      const current=await rpc(2,'fp_view');
      const checkMark=()=>rpc(2,'fp_reel',{p_campaign:current.id,p_revision:current.revision});
      await expect.poll(async()=>(await checkMark()).seen).toEqual(current.revision);
      await page.reload({waitUntil:'domcontentloaded',timeout:60000});
      await press('Story so far');
      await expect(summary).toContainText('Story so far');
      await press('Replay moves');
      await expect(summary).toContainText('Which screen?');
      await press('Earlier');
      await expect(summary).toContainText('Read chapter 9');
      await press('Close recap');
      assert.equal((await rpc(2,'fp_view')).revision,current.revision);
      await expect(page.locator('.fp-now')).toContainText('Your turn');
      await press('Case file');
      await press(page.locator('.fp-now'));
      await check('my-turn');
      await press('Reply as Taco');
      const message=page.locator('textarea[data-reply]');
      await message.fill('I look across the lot. '.repeat(90));
      await message.press('End');
      await message.press('Enter');
      await message.press('x');
      await expect(message).toHaveValue(/\nx$/);
      await checkKeyboard(320,'long-reply');
      await message.fill('I count three headlights.');
      await message.dispatchEvent('keydown',{key:'Enter',ctrlKey:true,isComposing:true});
      await expect(message).toBeFocused();
      const before=await rpc(4,'fp_view');
      assert.equal(before.scene.focus,'taco');
      // The director starts a scene on another device while Taco is still typing.
      await rpc(4,'fp_act',{p_request:randomUUID(),p_revision:before.revision,p_action:{
        op:'scene',place:'Ocean Boulevard',cast:['klassic'],part:'klassic',
        body:'The street is quiet.',question:'Which way do you go?',
      }});
      await press('Send to table');
      await press('Review latest turn');
      await expect(page.locator('.fp-reference')).toContainText('Which way do you go?');
      await press('Back to writing');
      await expect(message).toHaveValue('I count three headlights.');
      await expect(button('Send to table')).toBeDisabled();
      await expect(page.locator('.fp-sheet-foot')).toContainText('offstage');
      await check('offstage');
      await press(page.locator('dialog').getByRole('button',{name:'Table talk',exact:true}));
      await expect(message).toHaveValue('');
      await expect(button('Send to table')).toBeDisabled();
      await message.fill('I’ll be back for the next scene.');
      await press('Send to table');
      await expect(page.locator('.fp-turn').last()).toContainText('back for the next scene');
      assert.deepEqual(edits,[]);
      const after=await rpc(2,'fp_view');
      assert.equal(after.scene.focus,'klassic');
      assert.equal(after.messages.at(-1).kind,'ooc');
      assert.ok(!after.messages.some(item=>item.body.includes('three headlights')));
      await expect(page.locator('.fp-now')).toContainText('Mira');
      await expect(page.locator('.fp-dock .fp-btn')).toHaveText('Resume reply');
      await page.reload({waitUntil:'domcontentloaded',timeout:60000});
      await press('Resume reply');
      await expect(message).toHaveValue('I count three headlights.');
      await press('Review latest turn');
      await press('Back to writing');
      await expect(button('Send to table')).toBeDisabled();
      await press('Close');
      await page.close();
      continue;
    }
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
    const cue=page.locator('.fp-now');
    const move=page.locator('.fp-dock .fp-btn');
    await expect(cue).toContainText(member===1 || member===4?'Your turn':'Open seat');
    await expect(cue).toContainText(member===1?part.name:'Game master');
    await check('seated');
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
      await page.setViewportSize({width:375,height:667});
      await press('Answer the table');
      const tony=edition.cards.find(card=>card.id==='tony').name;
      const tableBefore=await rpc(4,'fp_view');
      const input=page.locator('textarea');
      await press('Dictate');
      await expect(button('Refine narration')).toBeDisabled();
      await check('recording');
      await press('Stop dictation');
      await expect(input).toHaveValue('the phone rings twice');
      assert.deepEqual(edits,[]);
      await press('Refine narration');
      await expect(page.locator('.fp-edited')).toHaveText('The phone rings twice.');
      assert.deepEqual(edits,[]);
      await press(page.getByText('Compare original',{exact:true}));
      await expect(page.locator('.fp-copy details').last().locator('p')).toHaveText('the phone rings twice');
      await check('voice-review');
      await press('Back');
      await expect(input).toHaveValue('the phone rings twice');
      await input.fill('he answers it');
      await input.press('Control+Enter');
      await expect(page.locator('.fp-concern')).toContainText('Who answers the phone?');
      await expect(button('Send narration')).toHaveCount(0);
      await press('Clarify my direction');
      await input.fill('test timeout');
      await press('Refine narration');
      await expect(button('Send original')).toBeVisible();
      await expect(page.locator('.fp-edited')).toHaveText('test timeout');
      await press('Back');
      await input.fill('ask Boilon again');
      await press('Refine narration');
      await expect(button('Send narration')).toBeDisabled();
      await expect(page.locator('.fp-spellings')).toContainText('Boilon → Boilón');
      await check('continuity-warning');
      await page.locator('.fp-check input').check();
      await expect(button('Send narration')).toBeEnabled();
      await press('Edit this version');
      await expect(input).toHaveValue('Tony looks at Boilón. “Will you get that?”');
      await input.fill('have Tony ask Boilon to get it');
      await press('Refine narration');
      await press('Use original');
      await expect(page.locator('.fp-edited')).toHaveText('have Tony ask Boilon to get it');
      await press('AI review');
      await expect(button('Send narration')).toBeEnabled();
      assert.equal((await rpc(4,'fp_view')).revision,tableBefore.revision);
      await press('Send narration');
      const approved='Tony looks at Boilón. “Will you get that?”';
      await expect(page.locator('.fp-turn').last()).toContainText(approved);
      const posted=await rpc(2,'fp_view');
      assert.equal(posted.messages.filter(m=>m.kind==='gm_narration' && m.body===approved).length,1);
      assert.equal(posted.revision,tableBefore.revision+1);
      assert.ok(!JSON.stringify(posted.messages).includes('ask Boilon'));
      await press('Book');
      await press(page.locator('.fp-progress summary'));
      await expect(page.locator('.fp-progress article').last()).toContainText(approved);
      await check('story-in-progress');
      await press('Scene');
      await press('Answer the table');
      await input.fill('I’m not done.');
      await press('Table talk');
      await expect(input).toHaveValue('');
      await expect(button('Send to table')).toBeDisabled();
      await press('Dialogue');
      await press(tony);
      await expect(input).toHaveValue('');
      await input.fill('Hold on.');
      await press('Dialogue');
      await press(edition.cards[1].name);
      await expect(input).toHaveValue('');
      await press('Narrate');
      await expect(input).toHaveValue('I’m not done.');
      await press('AI reply');
      await check('ai-voices');
      await press(tony);
      await expect(page.locator('dialog')).toContainText('Give it a minute');
      await press('Try again');
      await expect(page.locator('dialog')).toContainText('How much time do you need?');
      await expect(page.locator('.fp-anchor')).toContainText('From the story');
      await check('ai-preview');
      await press('Back to writing');
      await expect(input).toHaveValue('I’m not done.');
      await press('AI reply');
      await press(tony);
      await press('Replace my draft');
      await expect(input).toHaveValue('How much time do you need?');
      await expect(input).toBeFocused();
      assert.equal((await rpc(4,'fp_view')).revision,posted.revision);
      await press('Narrate');
      await expect(input).toHaveValue('I’m not done.');
      await press('Dialogue');
      await press(edition.cards.find(card=>card.id==='tony').name);
      await expect(input).toHaveValue('How much time do you need?');
      await page.locator('textarea').fill('What does it cost?');
      await press('Choose next turn · Open floor');
      await expect(button('Taco')).toContainText('Jo');
      await check('pick-next');
      await press('Taco');
      await expect(button('Choose next turn · Taco')).toBeVisible();
      await checkKeyboard(320,'director-keyboard');
      await page.setViewportSize({width,height});
      await check('direct');
      await page.locator('textarea').press('Control+Enter');
      await expect(page.locator('.fp-turn').last()).toContainText('What does it cost?');
      await expect(cue).toContainText('Taco · Jo');
      await press('Resume reply');
      await expect(input).toHaveValue('I’m not done.');
      await press('Review latest turn');
      await press('Back to writing');
      await input.fill('');
      await press('Close');
      await press('Write chapter 9');
      await press(page.locator('dialog .fp-progress summary'));
      await expect(page.locator('dialog .fp-progress')).toContainText(approved);
      await press(page.locator('dialog .fp-progress summary'));
      await page.getByLabel('Chapter title').fill('Chapter nine');
      await page.locator('textarea').fill('At the table.');
      // A concurrent player posts while the director is still writing. The draft must survive.
      const {revision}=await rpc(1,'fp_view');
      await rpc(1,'fp_act',{p_request:randomUUID(),p_revision:revision,p_action:{op:'ooc',body:'One more thing.'}});
      await press('Publish chapter');
      await press('Review latest turn');
      await expect(page.locator('.fp-review').first()).toContainText('One more thing.');
      await press('Back to writing');
      await expect(page.locator('textarea')).toHaveValue('At the table.');
      await expect(page.getByLabel('Chapter title')).toHaveValue('Chapter nine');
      await press('Publish chapter');
      await expect(page.locator('.fp-reader h2')).toHaveText('Chapter nine');
      await press('Chapters');
      await expect(page.locator('.fp-progress')).toHaveCount(0);
      await press('Scene');
      await check('history');
      await press('New scene');
      await press('Close');
      await press('Story so far');
      await press('Replay moves');
      await press('Earlier');
      await press('New scene from here');
      await expect(page.locator('.fp-pickup')).toContainText('What does it cost?');
      await expect(button('Open scene')).toBeDisabled();
      await expect(page.getByLabel('Question for the players')).toHaveValue(edition.scene.question);
      await check('revisit');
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
      await expect(cue).toContainText('Open floor');
      assert.deepEqual(edits,['npc','chapter','scene']);
      await check('drive-in');
      await press('Pass spotlight');
      await press('Taco');
      await page.locator('dialog').getByRole('button',{name:'Pass spotlight'}).click();
      await expect(cue).toContainText('Taco · Jo');
    } else {
      await expect(move).toHaveText((member===1?'Reply as ':'Chime in as ')+part.name);
      await press(move);
      await expect(button('Send to table')).toBeDisabled();
      await expect(button('AI reply')).toHaveCount(0);
      const typing=page.locator('textarea');
      await expect(typing).toBeFocused();
      await press(member===1?'Say':'Act');
      await typing.fill('Move '+member);
      await press('Table talk');
      await expect(typing).toHaveValue('');
      await press(member===1?'Say':'Act');
      await expect(typing).toHaveValue('Move '+member);
      await typing.press('End');
      await typing.press('Enter');
      await expect(typing).toHaveValue('Move '+member+'\n');
      await press('Review scene');
      await expect(page.locator('.fp-reference')).toContainText(edition.scene.question);
      await press('Back to writing');
      await expect(typing).toBeFocused();
      if(member===1) {
        await typing.fill('Move 1 saved mid-reply');
        await typing.evaluate(el=>el.setSelectionRange(4,4));
        await page.reload({waitUntil:'domcontentloaded',timeout:60000});
        await press('Resume reply');
        await expect(typing).toHaveValue('Move 1 saved mid-reply');
        assert.equal(await typing.evaluate(el=>el.selectionStart),4);
        await typing.fill('Move 1\n');
      }
      await press('Close');
      await press('Case file');
      await press('Scene');
      await press('Resume reply');
      await expect(typing).toHaveValue('Move '+member+'\n');
      await expect(button(member===1?'Say':'Act')).toHaveAttribute('aria-pressed','true');
      await check('move');
      if(member===1 || width===667) {
        const available=width===667?148:320;
        await checkKeyboard(available,'keyboard');
      }
      await expect(button('Send to table')).toContainText(member===1?'Game master seat open':'No turn change');
      await press('Send to table');
      if(member===1) {
        await expect(page.locator('.fp-edited')).toHaveText('Move 1.');
        assert.equal((await rpc(1,'fp_view')).messages.length,0);
        await press('Send edit');
      }else if(member===2){
        await expect(page.locator('.fp-copy')).toContainText('Your words are safe');
        await check('fallback');
        await press('Send original');
      }
      await expect(page.locator('.fp-turn').last()).toContainText(member===1?'Move 1.':'Move '+member);
      assert.deepEqual(edits,[member===1?'say':'act']);
      await expect(move).toHaveText('Chime in as '+part.name);
      await press(move);
      await expect(typing).toHaveValue('');
      await press('Close');
      if(member===1) {
        assert.ok(retried);
        await expect(page.locator('.fp-turn')).toHaveCount(1);
      }
    }
    await page.reload({waitUntil:'domcontentloaded',timeout:60000});
    await expect(button('Take a part')).toHaveCount(0);
    await expect(move).toHaveText(member===4?'Answer the table':'Chime in as '+part.name);
    await expect(cue).toContainText(member===4?'Taco · Jo':'Open seat');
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
  console.log('PASS dictation, copy review, sending the original on failure, cross-device catchup, chapter and scene replay, AI preview/retry/discard/edit, offstage conflict, long typing, IME, turn guidance, tap-to-pass, scene reference, draft reload with caret, night reading, four members, keyboard clearance, draft resume, Ctrl+Enter, drive-in, dropped response, dialogue, cues, case file, saved draft on conflict, new chapter, reload and disc shelf');
} catch(err) {
  console.error(errors);
  if(page && !page.isClosed())await page.screenshot({path:join(out,'error.png')});
  throw err;
} finally {
  await browser?.close();
  await server.close();
  await db.close();
}
