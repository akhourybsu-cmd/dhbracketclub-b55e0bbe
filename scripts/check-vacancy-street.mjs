// node scripts/check-vacancy-street.mjs [webkit] [--menus | --journey | --crossing | --watch | --world | --walk | --rooms | --life [--night | --dawn | --dusk]] [width ...]
// Render the actual club frame against one disposable, read-only colony.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';
import { labelIssues } from './vacancy-labels.mjs';

const assets = new URL('../public/vacancy/', import.meta.url);
const html = readFileSync(new URL('index.html', assets), 'utf8');
for (const [, name] of html.matchAll(/<script defer src="([a-z-]+)\.js"><\/script>/g)) {
  await import('../supabase/functions/_shared/vacancy-' + name + '.js');
  if (name === 'engine') break;
}
const now = Date.UTC(2026, 11, 12, 21);
const playerId = 'member';
const engine = globalThis.ColonyEngine;
let state = engine.apply(engine.create({ now, seed: 1550 }),
  { type: 'createSurvivor', playerId, name: 'Sal', background: 'cook', strength: 'Intelligence' }, now);
// Independent late-game route. Exercise the actual six entries, then age
// the reports out. The host stays read-only for every subsequent screen.
const watch = process.argv.includes('--watch');
const menus = process.argv.includes('--menus');
const crossing = process.argv.includes('--crossing');
const journey = crossing || process.argv.includes('--journey');
let recruiting, returned;
const world = process.argv.includes('--world');
const rooms = process.argv.includes('--rooms');
const life = process.argv.includes('--life');
const walk = rooms || life || process.argv.includes('--walk');
if(rooms){
  state.survivors[0].salvage=21;
  state.survivors[0].goods.parts=1;
}
if (life) {
  for (const [i,background] of ['mechanic','guide','cook','dispatcher','carpenter'].entries()) {
    state = engine.apply(state, {type:'createSurvivor',playerId:'friend'+i,
      name:['Kay','Rene','Kit','June','Bud'][i],background,strength:i?'Intelligence':'Strength'}, now);
  }
  const hours = process.argv.includes('--night') ? 12 : process.argv.includes('--dusk') ? 9 :
    process.argv.includes('--dawn') ? 21 : 0;
  const start = now + hours * 3600000;
  state = engine.sync(state, start);
  state = engine.apply(state, {type:'join',playerId:'friend4',missionId:'cistern'}, start);
  state = engine.sync(state, start + 60000 * (state.runs.cistern.departsAt-state.minute));
  assert.equal(state.runs.cistern.phase,'active');
}
if (watch || journey || menus) {
  const members = [playerId, 'b', 'c', 'd', 'e', 'f'];
  const act = action => { state = engine.apply(state, action, now); };
  for (const [i, name] of ['June', 'Rene', 'Bud', 'Kelly', 'Toby'].entries()) {
    act({ type: 'createSurvivor', playerId: members[i + 1], name, strength: 'Intelligence', background: 'cook' });
  }
  Object.assign(state.colony, { filter: true, shelter: 5, garden: 2, supplies: 100 });
  for (const id of members) {
    const { target } = globalThis.VacancyWorld.roadSign(state, id, engine.availableSupplies(state));
    act({ type: 'hub', playerId: id, verb: 'roadSign', target });
  }
  state.reports = [];
  const missionId=journey?'ferry':'cistern';
  for (const id of members.slice(0, journey?2:4)) act({ type: 'join', playerId: id, missionId });
  recruiting = state;
  returned = engine.sync(state, now + 60000 * (state.runs[missionId].endsAt-state.minute));
  state = engine.sync(state, now + 60000 * (state.runs[missionId].departsAt - state.minute));
  assert.equal(state.runs[missionId].phase, 'active');
  if(menus){
    state=returned;
    state.colony.town.levels.trade=2;
    state=engine.sync(state,state.syncedAt);
    Object.assign(state.survivors[0],{salvage:40,energy:2,points:1,pack:{coffee:1,mint:1}});
  }
}
for (const save of [state,recruiting,returned]) {
  if (save) for (const field of ['rng', 'lootSeed', 'shopSeed', 'seed']) delete save[field];
}

async function host(page, errors) {
  let snapshot=journey?recruiting:state;
  let revision=1;
  await page.exposeFunction('loadClub', ({ id, op, action }) => {
    if (op !== 'load' || action) errors.push('Unexpected write: ' + op);
    return { source: 'vacancy-host', id, state:snapshot, revision, playerId };
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://vacancy.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({
      contentType: 'text/html',
      body: `<meta name="viewport" content="width=device-width, initial-scale=1">
        <script>addEventListener("message", async e => {
          if (e.data.source === "vacancy-client") e.source.postMessage(await loadClub(e.data), e.origin);
        })</script>
        <iframe style="position:fixed;inset:0;height:100%;width:100%;border:0"
          src="/vacancy/index.html?mode=club#room=club.member"></iframe>`,
    });
    const file = new URL(url.pathname.slice('/vacancy/'.length), assets);
    if (!url.pathname.startsWith('/vacancy/') || !file.href.startsWith(assets.href)) return route.abort();
    return route.fulfill({ path: fileURLToPath(file) });
  });
  await page.goto('https://vacancy.test/');
  return async next=>{
    snapshot=next;
    revision++;
    await page.frameLocator('iframe').locator('#app').evaluate(el=>el.ownerDocument.defaultView.dispatchEvent(new Event('online')));
  };
}

const dir = await mkdtemp(join(tmpdir(), 'vacancy-street-'));
console.log('Screens:', dir);
const safari = process.argv.includes('webkit');
const browser = await (safari ? webkit : chromium).launch({
  executablePath: !safari && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: safari ? [] : ['--enable-unsafe-swiftshader'],
});

async function check(width, height) {
  const touch = width < 1000;
  const fallback = width === 320 && !world && !walk && !crossing;
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: touch, isMobile: touch,
    reducedMotion: crossing || (width === 390 && !world && !life) ? 'no-preference' : 'reduce',
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(60000);
  if (fallback) await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind.includes('webgl') ? null : original.call(this, kind, ...args);
    };
  });
  const game = page.frameLocator('iframe');
  const street = game.locator('.street-stage');
  const button = id => game.locator('[data-action=street][data-id=' + id + ']');
  const place = street.locator('[data-action=place]');
  const press = el => touch ? el.tap() : el.press('Enter');

  async function checkMenus(){
    const hit=selector=>press(game.locator(selector).first());
    const capture=async name=>{
      const issues=await game.locator('#app').evaluate(root=>{
        const bad=[];
        const doc=root.ownerDocument.documentElement;
        if(doc.scrollWidth>doc.clientWidth+1)bad.push('page overflow');
        for(const el of root.querySelectorAll('.file-turn button,.town-sign button,.crew-jump,.journal-index button,.reports-bookmark,.game-nav button')){
          const b=el.getBoundingClientRect();
          if(b.width&&(b.x < -1||b.right>doc.clientWidth+1||b.width<44||b.height<44))bad.push([el.outerHTML.slice(0,100),b.x,b.width,b.height]);
        }
        return bad;
      });
      assert.deepEqual(issues,[],name);
      assert.deepEqual(errors,[]);
      await page.screenshot({path:join(dir,width+'-'+name+'.png'),animations:'disabled'});
    };
    const bars=game.locator('.motel-tabs button');
    await hit('.hud-item.resource');
    if(touch&&!safari){
      await bars.first().scrollIntoViewIfNeeded();
      const box=await bars.first().boundingBox();
      const session=await page.context().newCDPSession(page);
      for(const [type,dx] of [['touchStart',0],['touchMove',-28],['touchMove',-55],['touchEnd',0]]){
        await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:
          [{x:box.x+box.width*.78+dx,y:box.y+box.height/2}]});
      }
      await session.detach();
    }else await bars.first().press('ArrowRight');
    await expect(game.locator('.motel-tabs [aria-pressed=true]')).toHaveAttribute('data-id','stores');
    await hit('.drawer-close');
    await hit('.nav-item[data-id=board]');
    await hit('[data-action=board-tier][data-id="2"]');
    const jobs=game.locator('.board-grid .mission-row');
    const order=await jobs.evaluateAll(els=>els.map(e=>e.dataset.id));
    assert.ok(order.length>1);
    await press(jobs.first());
    await hit('.file-turn button:last-child');
    await expect(game.locator('.drawer')).toHaveAttribute('data-item',order[1]);
    await capture('flip');
    await game.locator('.file-turn button:last-child').press('ArrowLeft');
    await expect(game.locator('.drawer')).toHaveAttribute('data-item',order[0]);
    await page.keyboard.press('Escape');
    await hit('.nav-item[data-id=survivors]');
    await hit('.crew-jump[data-id=pack]');
    await hit('.pack-tabs [data-id=train]');
    await hit('.crew-stat summary');
    await expect(game.locator('.crew-examples').first()).toBeInViewport({ratio:.95});
    await capture('training');
    await hit('.drawer-close');
    await hit('.nav-item[data-id=town]');
    await hit('.fold-town > summary');
    await hit('.town-places [data-id=trade]');
    await hit('.cart-inspect summary');
    await capture('cart');
    await hit('.nav-item[data-id=journal]');
    if(width<820)await hit('.reports-bookmark');
    await hit('.journal-index [data-id=mine]');
    await expect(game.locator('#journal-stack .journal-row').first()).toBeVisible();
    await capture('my-log');
    await hit('.nav-item[data-id=board]');
    await expect(game.locator('.board-view .tier-tabs [aria-pressed=true]')).toHaveAttribute('data-id','2');
    assert.deepEqual(errors,[]);
    console.log(width,'menu navigation, shift browsing, training, cart and journal passed without a write');
  }

  async function checkCrossing(sync) {
    const canvas=game.locator('.map-stage canvas');
    await expect(canvas).toBeVisible({timeout:30000});
    const original=await canvas.elementHandle();
    for(const [phase,save] of [['departure',state],['return',returned]]){
      if(phase==='return')await press(game.locator('.walk-open'));
      await sync(save);
      const scene=game.locator('[data-crossing='+phase+']');
      await expect(scene).toHaveCount(1,{timeout:30000});
      await page.screenshot({path:join(dir,width+'-yard-'+phase+'.png')});
      await expect(scene).toHaveCount(0,{timeout:30000});
      await expect(game.locator('.drawer')).toHaveCount(0);
      assert.equal(await canvas.evaluate((el,original)=>el===original&&el.getContext('webgl').getError()===0,original),true);
      assert.deepEqual(errors,[]);
    }
    await expect(game.locator('.walk-stage')).toBeVisible();
    await expect(game.locator('.walk-stick')).toBeInViewport();
    console.log(width,'courtyard departure and on-foot homecoming passed');
  }

  async function checkJourney(sync) {
    const hit = selector => press(game.locator(selector).first());
    const scene = game.locator('.travel-window');
    const act = id => hit('[data-action=journey][data-id='+id+']');
    // Hold each moving shot with the real pause button. Software WebGL
    // screenshots can take longer than the journey itself.
    async function pauseAt(stage){
      if(width!==390)return;
      await game.locator('#app').evaluate((root,stage)=>{
        const observer=new MutationObserver(()=>{
          const btn=root.querySelector('.travel-play[aria-label="Pause journey"]');
          if(!btn||!root.querySelector('[data-leg="'+stage+'"]'))return;
          observer.disconnect();
          btn.click();
        });
        observer.observe(root,{attributes:true,attributeFilter:['data-leg','aria-label'],childList:true,subtree:true});
      },stage);
    }
    async function shot(name){
      await expect(scene).not.toHaveClass(/preparing/, {timeout:30000});
      assert.deepEqual(await game.locator('.travel').evaluate(labelIssues),[],name);
      assert.deepEqual(await game.locator('.travel').evaluate(el=>{
        const issues=[];
        if(el.scrollWidth>el.clientWidth+1)issues.push('Horizontal overflow');
        for(const btn of el.querySelectorAll('button')){
          const b=btn.getBoundingClientRect();
          if(b.height<44||b.width<44||b.x<0||b.right>innerWidth+1||
            (el.closest('.travel-full')&&(b.y<0||b.bottom>innerHeight+1)))issues.push(btn.outerHTML.slice(0,100));
        }
        const canvas=el.querySelector('canvas');
        if(canvas && canvas.getContext('webgl').getError()!==0)issues.push('WebGL error');
        return issues;
      }),[]);
      assert.deepEqual(errors,[]);
      await page.screenshot({ path:join(dir,width+'-'+name+'.png'), animations:'disabled' });
    }
    await hit('[data-action=nav][data-id=board]');
    await hit('[data-action=board-tier][data-id="2"]');
    await hit('[data-action=mission][data-id=ferry]');
    await expect(scene).toHaveCount(0);
    await pauseAt('grounds');
    await sync(state);
    await expect(scene).toBeVisible({timeout:30000});
    await shot('departure');
    if(fallback)await expect(scene.locator('.watch-cutouts>g')).toHaveCount(2);
    else if(!safari)await expect(scene.locator('canvas')).toBeVisible();
    await act('wide');
    await expect(game.locator('.travel-full')).toBeVisible();
    const auto = width===390 && await scene.locator('canvas').isVisible();
    await pauseAt('road');
    await act('play');
    await expect(scene).toHaveAttribute('data-leg','road',{timeout:30000});
    await shot('road');
    if(auto)await act('play');
    else await act('skip');
    await expect(game.locator('.field-watch')).toBeVisible({timeout:45000});
    await pauseAt('road');
    await sync(returned);
    await expect(game.locator('[data-panel=report] .travel')).toBeVisible({timeout:30000});
    if(!auto)await act('wide');
    await shot('homebound');
    await pauseAt('grounds');
    await act('play');
    await expect(scene).toHaveAttribute('data-leg','grounds',{timeout:30000});
    await shot('arrival');
    await act(auto?'play':'skip');
    await expect(game.locator('.travel-result')).toContainText('supplies',{timeout:30000});
    await act('wide');
    await page.keyboard.press('Escape');
    await expect(game.locator('.travel-full')).toHaveCount(0);
    await shot('receipt');
    assert.deepEqual(errors,[]);
    console.log(width,'departure, road, site, return, report and replay passed');
  }

  async function checkWatch() {
    const hit = selector => press(game.locator(selector).first());
    const scene = game.locator('.drawer [data-street-scene]');
    async function ready() {
      await expect(scene).not.toHaveClass(/preparing/, { timeout: 60000 });
      const canvas = scene.locator('canvas');
      if (fallback || (safari && !await canvas.isVisible())) {
        await scene.locator('img').evaluate(img => img.decode());
      } else {
        await expect(canvas).toBeVisible();
        assert.equal(await canvas.evaluate(c => c.getContext('webgl').getError()), 0);
      }
    }
    async function capture(name) {
      await game.locator('.drawer-body').evaluate(async el => {
        await el.ownerDocument.fonts.ready;
        await Promise.all([...el.querySelectorAll('img')].map(img => img.decode()));
        if (el.scrollWidth > el.clientWidth + 1) throw Error('Drawer overflow');
      });
      assert.deepEqual(errors, []);
      await page.screenshot({ path: join(dir, width + '-' + name + '.png'), animations: 'disabled' });
    }
    await hit('[data-action=mission][data-id=cistern]');
    await hit('.inspect-site');
    await ready();
    await expect(game.locator('.watch-swatch')).toHaveCount(4);
    if (fallback) await expect(scene.locator('.watch-cutouts > g')).toHaveCount(4);
    const field = game.locator('.field-watch');
    async function fits() {
      const problems = await field.evaluate(el=>{
        const errors=[];
        const frame=el.querySelector('[data-street-scene]').getBoundingClientRect();
        if(frame.width<innerWidth-1||frame.height<innerHeight-1)errors.push('Crew camera leaves part of the screen blank');
        for(const button of el.querySelectorAll('button')){
          const r=button.getBoundingClientRect();
          if(r.height<44||r.width<44||r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1)
            errors.push('Button out of reach: '+button.outerHTML.slice(0,96));
        }
        return errors;
      });
      assert.deepEqual(problems,[]);
    }
    await fits();
    await capture('crew');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const member=game.locator('.field-crew [data-id="member"]');
    await press(member);
    await ready();
    await expect(member).toHaveAttribute('aria-pressed','true');
    await expect(field.locator('.field-track strong')).toContainText('Sal');
    await fits();
    if(fallback)await expect(scene.locator('.tracked')).toHaveCount(1);
    await capture('following');
    const canvas=scene.locator('canvas');
    if(await canvas.isVisible()){
      const center=await canvas.evaluate(c=>({x:c.clientWidth/2,y:c.clientHeight/2}));
      if(touch)await canvas.tap({position:center});
      else await canvas.click({position:center});
      await expect(member).toHaveAttribute('aria-pressed','false');
    }
    await page.keyboard.press('Escape');
    await expect(field).toHaveCount(0);
    await expect(game.locator('.inspect-site')).toBeFocused();
    await hit('.inspect-site');
    await ready();
    await hit('.drawer-close');
    await hit('[data-action=nav][data-id=journal]');
    await hit('.keepsake-link');
    await ready();
    await capture('light');
    for (const id of ['kitchen', 'counter', 'book']) {
      await hit('.drawer-foot [data-id=' + id + ']');
      await capture(id);
    }
    await expect(game.locator('.keepsake-ledger li')).toHaveCount(6);
    await hit('.drawer-close');
    await expect(game.locator('.keepsake-link')).toBeVisible();
    assert.deepEqual(errors, []);
    console.log(width, 'crew and ledger passed');
  }

  async function checkWalk() {
    const stage = game.locator('.walk-stage');
    const canvas = game.locator('.map-stage canvas');
    const onMap = game.locator('.walk-open');
    await expect(onMap).toBeVisible({timeout:30000});
    const original = await canvas.elementHandle();
    await snap('walk-map');
    await press(onMap);
    await expect(stage).toBeVisible();
    await expect(game.locator('.walk-stick')).toBeInViewport({ratio:1});
    await expect(game.locator('.walk-stick')).toHaveCSS('touch-action','none');
    await expect(canvas).toHaveCSS('touch-action','none');
    await expect(game.locator('.operations')).toBeHidden();
    await snap('walk-start');
    if (life) {
      const point = await canvas.evaluate(el=>{
        const w=el.ownerDocument.defaultView;
        const camera=w.VacancyStreetRenderer.trailCamera(el.width/el.height,w.VacancyWalk.start());
        const [x,y]=camera.project(-.83,0,4.97);
        return {x:x*el.clientWidth,y:y*el.clientHeight};
      });
      if (touch) await canvas.tap({position:point});
      else await canvas.click({position:point});
      const cue=stage.locator('.walk-neighbor');
      await expect(cue).toHaveText('SurvivorKay',{timeout:60000});
      await expect(stage.locator('.walk-mark')).toBeVisible();
      await expect(cue).toBeInViewport({ratio:1});
      await snap('neighbor');
      if(touch)await press(cue);
      else await page.keyboard.press('e');
      await expect(game.locator('.drawer[data-panel=character]')).toHaveAttribute('data-item','friend0');
      await press(game.locator('.drawer-close'));
      await expect(cue).toHaveText('SurvivorKay');
      await press(stage.locator('.walk-routes'));
      await press(stage.locator('.walk-direct[data-id="Motel office"]'));
      await expect(stage.locator('.walk-line')).toContainText('cistern');
      await snap('life-desk');
      await press(stage.locator('.walk-map'));
      await expect(stage.locator('.walk-enter')).toHaveAttribute('data-id','Motel office');
      assert.equal(await canvas.evaluate(el=>el.getContext('webgl').getError()),0);
      assert.deepEqual(errors,[]);
      console.log(width,'courtyard, greetings, survivor card and active dispatch passed');
      return;
    }
    if (rooms) {
      for (const room of ['Motel office','Diner','Garage','Courtyard','Clinic']) {
        await press(stage.locator('.walk-routes'));
        await press(stage.locator('.walk-direct[data-id="'+room+'"]'));
        await expect(stage.locator('.walk-jobs')).toHaveAttribute('data-id',room);
        await expect(stage.locator('.walk-spot:visible')).toHaveCount(3);
        await snap('inside-'+room.split(' ')[0]);
        const station=stage.locator('[data-spot="1"]');
        await press(station);
        const sheet=game.locator('.walk-sheet');
        const checkSheet=async slot=>{
          const lens=sheet.locator('[data-counter-view="'+slot+'"] canvas');
          await expect(lens).toBeVisible();
          assert.ok(await lens.evaluate((node,before)=>node===before,original),'Expected the same walking canvas');
          await expect(sheet.locator('.walk-switch [aria-pressed=true]')).toHaveAttribute('data-id',String(slot));
          await expect(sheet.locator('.drawer-close')).toBeInViewport({ratio:1});
          const body=sheet.locator('.drawer-body');
          const height=await body.evaluate(b=>({visible:b.clientHeight,needed:b.scrollHeight}));
          assert.ok(height.visible>=Math.min(118,height.needed),room+' reading area collapsed to '+height.visible);
          await expect(body.locator('>*').first()).toBeInViewport({ratio:.45});
          await expect(sheet.locator('.drawer-foot')).toBeInViewport({ratio:.99});
          const faults=await sheet.evaluate(el=>{
            const buttons=el.querySelectorAll('button,.walk-service label');
            return [...buttons].filter(b=>{
              const box=b.getBoundingClientRect();
              return box.width&&(box.width<43.9||box.height<43.9||box.left<0||box.right>el.clientWidth+1);
            }).map(b=>[b.outerHTML.slice(0,90),b.offsetWidth,b.offsetHeight]);
          });
          assert.deepEqual(faults,[],room+' '+slot);
          await page.screenshot({path:join(dir,width+'-'+room.split(' ')[0]+'-'+slot+'.png'),animations:'disabled'});
        };
        await checkSheet(1);
        for(const slot of [2,0,1]){
          const control=sheet.locator('.walk-switch [data-id="'+slot+'"]');
          if(touch)await press(control);
          else await sheet.locator('.walk-switch [aria-pressed=true]').press('ArrowRight');
          await checkSheet(slot);
        }
        if(room==='Motel office'){
          await expect(game.locator('.drawer[data-panel=desk]')).toBeVisible();
          await press(sheet.locator('[data-action=desk-open]').first());
          await expect(game.locator('.fd-work')).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(sheet).toBeVisible();
          await press(game.locator('.drawer-close'));
        }else{
          const props=sheet.locator('.walk-service label');
          if(touch)await press(props.last());
          else{
            const inputs=sheet.locator('.walk-service input');
            await inputs.first().press('Space');
            for(let i=1;i<await inputs.count();i++)await page.keyboard.press('ArrowRight');
          }
          await expect(sheet.locator('.walk-service input').last()).toBeChecked();
          if(room==='Garage'||room==='Courtyard'){
            const target=room==='Garage'?'kit':'parts';
            const prop=sheet.locator('input[id$="-'+target+'"]');
            if(touch)await sheet.locator('label[for$="-'+target+'"]').tap();
            else await prop.press('Space');
            await expect(prop).toBeChecked();
            await expect(sheet.locator('[data-action=walk-review]')).toBeVisible();
            await press(sheet.locator('[data-action=walk-review]'));
            await expect(sheet.locator('.walk-voucher')).toBeInViewport({ratio:.8});
            await expect(sheet.locator('[data-action=walk-confirm]')).toBeInViewport({ratio:1});
            assert.ok(await sheet.locator('canvas').evaluate((node,before)=>node===before,original));
            await page.screenshot({path:join(dir,width+'-'+room+'-slip.png'),animations:'disabled'});
            await press(sheet.locator('[data-action=walk-shelf]'));
            await expect(prop).toBeChecked();
          }
          await press(sheet.locator('[data-action=hub-place]'));
          await expect(game.locator('.game-shell[data-view=town]')).toBeVisible();
          await press(game.locator('.walk-return'));
        }
        await expect(stage.locator('.walk-jobs')).toHaveAttribute('data-id',room);
        await press(stage.locator('.walk-map'));
        await expect(stage.locator('.walk-enter')).toHaveAttribute('data-id',room);
      }
      assert.deepEqual(errors, []);
      console.log(width,'all modeled rooms, real counters, return and fast entry passed');
      return;
    }
    // The near wall of the pool sits just above 40% of the opening frame
    // across the walking lenses. Reaching it must not open a service.
    const box = await canvas.boundingBox();
    const point = {x:box.width * .5, y:box.height * .395};
    if (touch) await canvas.tap({position:point});
    else await canvas.click({position:point});
    const enter = stage.locator('.walk-enter');
    await expect(enter).toHaveAttribute('data-id','Courtyard',{timeout:90000});
    await expect(game.locator('.drawer')).toHaveCount(0);
    await snap('walk-pool');
    const routes = stage.locator('.walk-routes');
    await press(routes);
    await expect(stage.locator('[data-walk-to]')).toHaveCount(5);
    await snap('walk-routes');
    const goal = ({320:'Diner',844:'Garage',568:'Clinic'})[width] || 'Motel office';
    await press(stage.locator('[data-walk-to="' + goal + '"]'));
    await expect(stage.locator('.walk-stop')).toBeVisible();
    await snap('walk-trail');
    await expect(enter).toHaveAttribute('data-id', goal, { timeout: 90000 });
    await expect(enter).toBeInViewport({ratio:1});
    assert.equal(await canvas.evaluate(el => el.getContext('webgl').getError()), 0);
    await snap('walk-arrival');
    if (touch) await press(enter);
    else await page.keyboard.press('e');
    const jobs=stage.locator('.walk-jobs');
    await expect(jobs).toHaveAttribute('data-id',goal);
    await expect(stage.locator('.walk-spot:visible')).toHaveCount(3);
    await snap('walk-interior');
    await page.keyboard.down('ArrowUp');
    await expect(enter).toBeVisible({ timeout:30000 });
    await page.keyboard.up('ArrowUp');
    await snap('walk-counter');
    if (goal==='Motel office'){
      await page.keyboard.press('e');
      await expect(game.locator('.drawer[data-panel=desk]')).toBeVisible();
      await press(game.locator('.drawer-close'));
      await expect(enter).toBeVisible();
    }
    await press(jobs);
    await expect(game.locator('.drawer')).toHaveAttribute('data-item',goal);
    await press(game.locator('.drawer-close'));
    await expect(jobs).toHaveAttribute('data-id',goal);
    if (touch) await press(stage.locator('.walk-map'));
    else await page.keyboard.press('Escape');
    await expect(enter).toHaveAttribute('data-id',goal);
    await expect(stage).toBeVisible();
    assert.ok(await canvas.evaluate((el,initial)=>el===initial,original));
    if (touch) {
      const stick=stage.locator('.walk-stick');
      const rect=await stick.boundingBox();
      const x=rect.x+rect.width/2,y=rect.y+rect.height/2,bottom=rect.y+rect.height-5;
      if (safari) {
        await page.mouse.move(x,y);
        await page.mouse.down();
        await page.mouse.move(x,bottom);
        await expect(enter).toBeHidden({timeout:30000});
        await page.mouse.up();
      } else {
        const input=await page.context().newCDPSession(page);
        await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:bottom}]});
        await expect(enter).toBeHidden({timeout:30000});
        await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await input.detach();
      }
      await press(stage.locator('.walk-map'));
    } else {
      await page.keyboard.down('s');
      await expect(enter).toBeHidden({timeout:30000});
      await page.keyboard.up('s');
      await page.keyboard.press('Escape');
    }
    await expect(onMap).toBeVisible();
    await expect(game.locator('.operations')).toBeVisible();
    assert.deepEqual(errors, []);
    console.log(width,'walk, real place visit, return and manual movement passed');
  }

  async function checkWorld() {
    const scene = game.locator('[data-world-scene] canvas');
    await expect(scene).toBeVisible({timeout:30000});
    const original = await scene.elementHandle();
    const visit = async (name, place) => {
      await expect(game.locator('.world-scene.interactive')).toHaveAttribute('data-world-scene', place);
      assert.ok(await scene.evaluate((el, initial) => initial === el, original), 'World must retain one canvas');
      assert.equal(await scene.evaluate(el => el.getContext('webgl').getError()), 0);
      await snap('world-' + name);
      assert.equal(await game.locator('html').evaluate(el => el.scrollWidth <= innerWidth + 1), true, name + ' overflow');
      if (name === 'journal' || name === 'crew') {
        const lines = await game.locator('.page-view h1').evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects().length;
        });
        assert.equal(lines, 1, name + ' title should fit on one line');
      }
    };
    const select = id => press(game.locator('.nav-item[data-id="' + id + '"]'));
    await visit('motel','Motel grounds');
    await press(game.locator('[data-action=map-layer][data-id="1"]'));
    await visit('county','Bellwether county');
    await press(game.locator('.map-pin[data-id="Ferry landing"]'));
    await visit('dock','Ferry landing');
    await press(game.locator('.drawer-close'));
    await select('town');
    await visit('town','Courtyard');
    await select('board');
    await visit('board','Dispatch room');
    const look = game.locator('.world-look');
    await press(look);
    await expect(look).toHaveAttribute('aria-expanded','true');
    await look.press('ArrowRight');
    await visit('expanded','Dispatch room');
    const previous = game.locator('.world-travel [data-id=prev]');
    const work = game.locator('.world-enter');
    await expect(work).toBeInViewport({ ratio: 1 });
    await press(previous);
    await visit('lobby','Front desk');
    await press(work);
    await expect(game.locator('.drawer[data-panel=desk]')).toBeVisible();
    await visit('desk','Front desk');
    await press(game.locator('.drawer-close'));
    await press(game.locator('.world-travel [data-id=next]'));
    await page.keyboard.press('Escape');
    await expect(look).toHaveAttribute('aria-expanded','false');
    await select('survivors');
    await visit('crew','Bunkhouse');
    await select('journal');
    await visit('journal','Records room');
    await select('map');
    await press(game.locator('.topbar [data-action=clock]'));
    await visit('clock','Motel office');
    await press(game.locator('.drawer-close'));
    await press(game.locator('.lodge-menu'));
    await press(game.locator('.fold-settings>summary'));
    await press(game.locator('.drawer [data-action=world-mode]'));
    await expect(scene).toHaveCount(0);
    await press(game.locator('.drawer [data-action=world-mode]'));
    await visit('return','Motel office');
    console.log(width, 'world navigation, battery mode and WebGL passed');
  }

  async function snap(name) {
    await game.locator('html').evaluate(el => el.ownerDocument.fonts.ready);
    const screenshot = await page.screenshot({ path: join(dir, width + '-' + name + '.png'), animations: 'disabled' });
    // Check the composited pixels. An invalid smoothstep on lower-precision
    // WebKit GPUs painted solid primary-color bands without a WebGL error.
    if (name === 'street' || name === 'next' || name === 'walk-start') {
      const artifacts = await page.evaluate(async png => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + png;
        await img.decode();
        const small = document.createElement('canvas');
        const ctx = small.getContext('2d');
        ctx.drawImage(img, 0, 0, 300, 150);
        const { data } = ctx.getImageData(0, 0, 300, 150);
        let saturated = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 1] < 12 && Math.max(data[i], data[i + 2]) > 240) saturated++;
        }
        return saturated;
      }, screenshot.toString('base64'));
      assert.ok(artifacts < 90, 'Unexpected color bands in ' + width + ' ' + name);
    }
    const issues = await game.locator('html').evaluate(root => {
      const failures = [];
      if (root.scrollWidth > innerWidth + 1) failures.push('Horizontal scroll');
      const seen = [];
      for (const el of root.querySelectorAll('.map-switch, .map-switch button, .motel-sign, .map-stage:has(.walk-open):has(.interactive) :is(.map-heading>div:first-child,.map-key), [data-action=street], .street-stage [data-action=place], .map-canvas:has(.interactive) .map-pin, .walk-open, .walk-map, .walk-routes, .walk-stick, .walk-cue button, .walk-jobs, .walk-spot')) {
        if (el.closest('[inert]') || getComputedStyle(el).visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const id = el.dataset.id || el.className || 'map title';
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ||
            el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) failures.push('Clipped ' + id);
        for (const other of seen) {
          if (other.el.contains(el) || el.contains(other.el)) continue;
          const b = other.rect;
          if (r.left < b.right && r.right > b.left && r.bottom > b.top && r.top < b.bottom)
            failures.push(id + ' overlaps ' + other.id);
        }
        seen.push({ el, rect: r, id });
      }
      return failures;
    });
    assert.deepEqual(issues, [], width + ' ' + name + ' ' + issues.join(', '));
    assert.deepEqual(errors, []);
  }

  try {
    const sync=await host(page, errors);
    await press(game.locator('[data-arrival=enter]'));
    await expect(button('open')).toBeVisible();
    if (menus) return await checkMenus();
    if (crossing) return await checkCrossing(sync);
    if (journey) return await checkJourney(sync);
    if (walk) return await checkWalk();
    if (world) return await checkWorld();
    if (watch) {
      await checkWatch();
      return;
    }
    await snap('map');
    await press(button('open'));
    await expect(street.locator('[data-street-scene]')).not.toHaveClass(/preparing/, { timeout: 60000 });
    const canvas = street.locator('[data-street-scene] canvas');
    const photo = street.locator('[data-street-scene] img');
    if (fallback || (safari && !await canvas.isVisible())) {
      await expect(photo).toBeVisible();
      await expect.poll(() => photo.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    } else {
      await expect(canvas).toBeVisible();
      const { viewport, size, error } = await canvas.evaluate(el => {
        const gl = el.getContext('webgl');
        return {
          viewport: Array.from(gl.getParameter(gl.VIEWPORT)),
          size: [0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight],
          error: gl.getError(),
        };
      });
      assert.equal(error, 0, 'WebGL error');
      assert.deepEqual(viewport, size, 'Camera must fill the resized canvas');
      const { x, y, width: w, height: h } = await canvas.boundingBox();
      await page.mouse.move(x + w * .38, y + h * .46);
      await page.mouse.down();
      await page.mouse.move(x + w * .67, y + h * .53, { steps: 2 });
      await page.mouse.up();
    }
    await snap('street');
    // Stop the idle camera while checking navigation on software renderers.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const first = await place.getAttribute('data-id');
    await press(button('next'));
    await expect(place).not.toHaveAttribute('data-id', first);
    await expect(street.locator('[data-street-scene]')).toHaveAttribute('data-street-scene', await place.getAttribute('data-id'));
    await snap('next');
    await press(button('prev'));
    await expect(place).toHaveAttribute('data-id', first);
    await press(place);
    const drawer = game.locator('.drawer[data-panel=place]');
    await expect(drawer).toHaveAttribute('data-item', first);
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(street).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button('open')).toBeVisible();
    await press(button('open'));
    await press(button('map'));
    await expect(street).toBeHidden();
    await expect(game.locator('.motel-sign')).toBeVisible();
    await expect(game.locator('.motel-air')).toBeVisible();
    await snap('restored');
    await press(game.locator('[data-action=map-layer][data-id="1"]'));
    await expect(game.locator('.county-ink')).toBeVisible();
    await expect(button('open')).toBeHidden();
    await snap('county');
    await press(game.locator('.map-pin[data-id="Ferry landing"]'));
    await press(game.locator('.street-preview'));
    await expect(place).toHaveAttribute('data-id', 'Ferry landing');
    await snap('ferry');
    await press(button('next'));
    await expect(place).toHaveAttribute('data-id', 'Pumping station');
    await snap('station');
    await press(button('map'));
    await expect(game.locator('.map-stage.regional')).toBeVisible();
    await press(game.locator('.nav-item[data-action=nav][data-id=board]'));
    await game.locator('.board-view .site-photo').evaluateAll(images => Promise.all(images.map(i => i.decode())));
    await snap('board');
    await press(game.locator('[data-action=board-tier][data-id="-1"]'));
    await press(game.locator('.board-panel [data-action=mission][data-id=depot]'));
    const control = game.locator('.inspect-site');
    await press(control);
    await expect(control).toHaveAttribute('aria-expanded', 'true');
    const scene = game.locator('.job-site [data-street-scene]');
    await expect(scene).toHaveAttribute('data-street-scene', 'County depot');
    if (fallback || (safari && !await scene.locator('canvas').isVisible())) {
      await scene.locator('img').evaluate(img => img.decode());
    } else {
      await expect(scene.locator('canvas')).toBeVisible();
      await page.keyboard.press('ArrowRight');
      assert.equal(await scene.locator('canvas').evaluate(c => c.getContext('webgl').getError()), 0);
    }
    await snap('inspection');
    await page.keyboard.press('Escape');
    await expect(control).toHaveAttribute('aria-expanded', 'false');
    await press(game.locator('.shift-roles button').last());
    await expect(game.locator('.shift-roles button').last()).toHaveAttribute('aria-pressed', 'true');
    await snap('role');
    await press(game.locator('.drawer-close'));
    await expect(game.locator('.drawer')).toBeHidden();
    assert.deepEqual(errors, []);
    console.log(width + '×' + height + ' street, county tour and assignment board passed');
  } finally {
    await page.close();
  }
}

try {
  const widths = process.argv.slice(2).map(Number).filter(Boolean);
  for (const [width, height] of [[320, 568], [844, 390], [390, 844], [1280, 800], ...(world||walk||watch||journey||menus ? [[568, 320]] : [])]) {
    if (!widths.length || widths.includes(width)) await check(width, height);
  }
} finally {
  await browser.close();
}
