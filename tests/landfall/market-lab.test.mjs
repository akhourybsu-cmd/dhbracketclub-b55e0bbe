import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {JSDOM} from 'jsdom'
import {fresh, names, plans, plot} from '../../supabase/functions/landfall/engine.mjs'
import {marketBase, marketClear, marketFee, marketPremium, marketStats} from '../../supabase/functions/landfall/market.mjs'

const component=readFileSync(new URL('../../src/games/landfall/market-lab.html',import.meta.url),'utf8')
const script=component.match(/<script>([\s\S]*?)<\/script>/)[1]
const site=20000
function mount(t,s,b=1){
  const {window:w}=new JSDOM('<!DOCTYPE html>',{runScripts:'outside-only'})
  t.after(()=>w.close())
  // jsdom lacks the browser's modal top layer.
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))}
  Object.assign(w,{s,u:'player',plans,names,plot,marketBase,marketFee,marketPremium,
    marketClear,marketStats,footprint:()=>''})
  const open=w.eval(script+'\nopenMarketLab')
  open(site,b)
  const $=selector=>w.document.querySelector(selector)
  const text=id=>$('#ml-'+id).textContent
  const slide=(id,value)=>{
    const el=$('#ml-'+id)
    el.value=value
    el.dispatchEvent(new w.Event('input'))
  }
  return {$,text,slide,open}
}

test('the lab reproduces the orchard comparison, a rounded tie, and a full market in a classic season',t=>{
  const s=fresh(0),before=structuredClone(s)
  const {$,text,slide,open}=mount(t,s)
  assert.match(text('source'),/No effect on this season/)
  assert.equal(text('decision'),'Reserve one tier')
  assert.equal(text('local'),'$960')
  assert.equal(text('order'),'$1,180')
  assert.equal(text('delta'),'+$220')
  for(const amount of ['$244.50','$68.46','$44.00'])assert.ok(text('daily').includes(amount))
  assert.match(text('crossing'),/60%/)
  slide('demand',6)
  assert.equal(text('decision'),'Both pay the same')
  slide('demand',10)
  assert.equal(text('decision'),'Keep sales local')
  assert.equal(text('local'),'$2,065')
  assert.equal(text('delta'),'+$885')
  open(site)
  assert.equal($('dialog + dialog'),null)
  $('.ml-head button').click()
  assert.equal($('dialog'),null)
  assert.deepEqual(s,before)
})

test('each business and tier supports all presets, the chart, and an empty market',t=>{
  const {$,text,slide}=mount(t,fresh(0))
  for(let b=1;b<=6;b++){
    $('[data-sector="'+b+'"]').click()
    for(let lv=1;lv<=3;lv++){
      $('[data-level="'+lv+'"]').click()
      for(let k=0;k<3;k++){
        $('[data-example="'+k+'"]').click()
        assert.equal($('[data-example][aria-pressed="true"]').dataset.example,String(k))
        assert.doesNotMatch($('dialog').innerHTML,/NaN|Infinity|undefined/)
      }
      slide('supply',0)
      slide('demand',0)
      slide('price',-44)
      assert.match(text('crossing'),/even at full demand/)
      assert.doesNotMatch($('dialog').innerHTML,/NaN|Infinity|undefined/)
    }
  }
  $('[data-show="results"]').click()
  assert.equal($('dialog').dataset.pane,'results')
  assert.match(text('effect'),/40%/)
  assert.equal($('#ml-chart').querySelectorAll('polyline').length,2)
  $('[data-show="controls"]').click()
  $('.ml-reset').click()
  assert.equal(text('local'),'$960')
})

test('pilot starts with actual parcel pricing, excludes its old supply and leaves all orders intact',t=>{
  const s=fresh(0,2)
  s.p={player:{},other:{}}
  s.lots[site]={o:'player',lv:2,b:3,hp:90,care:true,debt:0,reserved:1}
  s.lots[site+1]={o:'other',lv:3,b:3,hp:85,care:true,debt:0}
  const before=structuredClone(s)
  const {$,text,slide}=mount(t,s,3)
  const st=marketStats(s,site,s.lots[site])
  const local=marketClear(3,2,2.55,st.demand,st.price)
  assert.match(text('source'),new RegExp(names[plot(site).r]))
  assert.equal(text('supplyValue'),'2.55 tiers')
  assert.equal(text('local'),'$'+((local.income-local.fees)*5).toLocaleString('en-US'))
  slide('demand',0)
  assert.notEqual(text('demandValue'),st.demand+' units')
  $('.ml-reset').click()
  assert.equal(text('demandValue'),st.demand+' units')
  assert.deepEqual(s,before)
})
