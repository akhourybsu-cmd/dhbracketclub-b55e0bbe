import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openWorld } from '../../supabase/functions/landfall/unify.mjs'
import { atlas } from './frame_fixture.mjs'

test('atlas sectors, open demand and return trip use the current market snapshot', t => {
  const { run, click, list, shades, window } = atlas(t)
  const original = run("u='one';s=fresh(0);act(s,u,{k:'join'},'Oak');s")
  window.upgraded = openWorld(original, 0).state
  run("s=upgraded;sel=s.p[u].home;render();choose()")
  assert.equal(list('#picker .modes button').length, 5)
  assert.equal(list('#picker .marketSectors button').length, 6)
  assert.equal(list('#panel .raceBar').length, 0)
  run("$('picker').close()")
  assert.equal(run('mode'), 'Land')
  run("s=fresh(0,2);act(s,u,{k:'join'},'Oak');sel=s.p[u].home;render()")
  click('#controls button:nth-child(3)')
  assert.equal(list('#picker .marketSectors button').length, 6)
  assert.equal(list('#picker [fill=undefined],#picker [d=undefined]').length, 0)
  click('#picker .marketSectors button:last-child')
  assert.equal(run('mode'), 'Demand')
  assert.equal(run('demandSector'), 6)
  assert.equal(run('labels.length'), 24)
  assert.equal(run('demandAtlas() === demandAtlas()'), true)
  click('#key')
  assert.equal(list('.demandPlaces button').length, 24)
  assert.equal(list('.demandPlaces button.hot').length, 2)
  const top = run('demandAtlas().ranked[0]')
  click('.demandPlaces button')
  assert.equal(run('terrain[sel].r'), top.r)
  click('#panel .trail button')
  assert.equal(run('demandView() && atlasView'), true)
  click('#key')
  const card = list('.demandPlaces button')[0]
  run(`
    const site=groups[demandAtlas().ranked[0].r].all.find(t=>t.road&&!s.lots[t.i])
    act(s,u,{k:'buy',i:site.i,price:site.price})
    act(s,u,{k:'build',i:site.i,n:6})
    controls()
  `)
  const change = top.gap - run('demandAtlas().regions[site.r].gap')
  assert.ok(Math.abs(change - 1) < 1e-8, 'opening a yard uses one tier of the gap')
  assert.equal(list('.demandPlaces button')[0], card, 'a new quote cannot move a touch target')
  assert.equal(Number(card.querySelector('.gap').textContent), run('demandAtlas().regions[site.r].gap'))
  run("$('picker').close()")
  const before = run('JSON.stringify(s)')
  shades.clear()
  run("focusLot(site.i,'tap');sun=2;draw();animateStreets(cv.clientWidth,cv.clientHeight,1)")
  assert.ok(shades.has('#ffcb33'), 'yard crane')
  assert.ok(shades.has('#ffb529'), 'working lift')
  assert.equal(shades.has(undefined), false)
  assert.equal(run('JSON.stringify(s)'), before)
  run("setMode('Best use')")
  assert.equal(list('#legend b').length, 6)
  assert.ok(shades.has(run('ink[6]')), 'road frontage gets a distinct yard stripe')
})

test('a shared yard stays distinct from mixed blocks and stops at highways', t => {
  const { run } = atlas(t, 960, 600)
  run(`
    s=fresh(0,2)
    const square=115+68*W, junction=130+73*W
    function yardBlock(corner) {
      for(const step of [0,-1,-W,-1-W])
        s.lots[corner+step]={o:'builder',b:6,lv:1,hp:100}
      return courtAt(terrain[corner],s.lots[corner])
    }
  `)
  assert.equal(run('yardBlock(square)'), 6)
  assert.notEqual(run('s.lots[square-W].b=4;courtAt(terrain[square],s.lots[square])'), 6)
  assert.equal(run('yardBlock(junction)'), 0)
  assert.equal(run('uninterrupted(terrain[junction],parcelLinks(terrain[junction],s.lots[junction]).same)'), 0)
})

test('the atlas compares local supply after reservations, then updates at the three-week shift', t => {
  const { run, list, click } = atlas(t, 960, 600)
  run(`
    u='one';s=fresh(0,2);act(s,u,{k:'join'},'Oak');sel=s.p[u].home
    const seats=groups[0].all.filter(t=>t.road).slice(0,3)
    for(const t of seats)s.lots[t.i]={o:u,b:6,hp:100,lv:3,reserved:1}
    marketReset(s)
  `)
  for (let sector=1; sector<=6; sector++) {
    run('choose()')
    click('#picker .marketSectors button:nth-child('+sector+')')
    assert.equal(run('demandSector'), sector)
    assert.equal(run('demandAtlas().regions.length'), 24)
  }
  assert.equal(run('marketRegion(s,0,6).supply'), 6)
  const crowded = run('demandAtlas().regions[0]')
  assert.ok(crowded.gap < 0)
  click('#key')
  assert.equal(Number(list('[data-demand-region="0"] .gap')[0].textContent), crowded.gap)
  const snapshot = run('demandAtlas()')
  run('s.d=21;controls()')
  assert.notEqual(snapshot, run('demandAtlas()'))
  assert.notDeepEqual(snapshot.regions, run('demandAtlas().regions'))
})
