import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as engine from '../../supabase/functions/landfall/engine.mjs'
import { marketRegion, marketReset } from '../../supabase/functions/landfall/market.mjs'

const { W, H, fresh, act, plot, names, book, day, settle } = engine
const html = readFileSync(new URL('../../src/games/landfall/index.html',import.meta.url),'utf8')
const planner = html.slice(html.indexOf('const blueprints='),html.indexOf('let pinned,planKey'))
  + html.slice(html.indexOf('const openingCache='),html.indexOf('function openingCards('))
const terrain = Array.from({length:W*H},(_,i)=>plot(i))
const groups = names.map((_,r)=>{
  const all = terrain.filter(t=>t?.r===r)
  return {all,mid:all[Math.floor(all.length/2)]}
})
const u='one'
function example(version){
  const s=fresh(123,version)
  act(s,u,{k:'join'},'A')
  act(s,'two',{k:'join'},'B')
  const api=runInNewContext(planner+'\n;({blueprints,projectedDesign,projectForecast,inspectDesign,findDesigns,openingDesigns,projectIncome})',
    {s,u,...engine,marketRegion,marketReset,terrain,groups,structuredClone})
  return {s,home:s.p[u].home,...api}
}
function advance(s,n=1){
  settle(s,s.start+(s.d+n)*day)
  return book(s,u)
}

test('classic opening compares affordable sites using the same anchor and does not spend',()=>{
  const {s,home,openingDesigns,inspectDesign,findDesigns}=example(1)
  const original=structuredClone(s)
  const choices=openingDesigns(home)
  assert.equal(choices.length,3)
  assert.equal(new Set(choices.map(c=>c.d.id)).size,3)
  for(const {d,index,q} of choices){
    const plan=inspectDesign(findDesigns(d.id,home)[index])
    assert.equal(q.spend,plan.spend)
    assert.ok(q.left>=0 && q.left<=choices[0].q.left)
    assert.equal(q.wait,0)
    assert.equal(q.completed,true)
  }
  assert.deepEqual(s,original)
})

for(const version of [1,2])test('v'+version+' compares all thirteen designs against actual staged orders through seven closes',()=>{
  const {s,home,blueprints,projectedDesign,inspectDesign,findDesigns,projectIncome}=example(version)
  s.p[u].cash=100000
  const original=structuredClone(s),idle=advance(structuredClone(s),7)
  for(const {id,name} of blueprints){
    const plan=inspectDesign(findDesigns(id,home)[0])
    const q=projectedDesign(plan)
    assert.equal(q.closes,7,name)
    assert.ok(Number.isFinite(q.rival),name)
    const mirror=structuredClone(s)
    const p=mirror.p[u]
    p.permits=plan.permits;p.crews=plan.crews
    for(const {i,b,tier} of plan.slots){
      if(!mirror.lots[i])act(mirror,u,{k:'buy',i,price:plot(i).price})
      while(mirror.lots[i].lv<tier)act(mirror,u,{k:'build',i,n:b})
    }
    assert.equal(p.crews,0,name)
    assert.equal(p.permits,0,name)
    assert.equal(p.cash,q.left,name)
    assert.equal(book(mirror,u).net,projectIncome(plan),name)
    // Retain the real crew limit this time, collecting new crews at each close.
    const trial=structuredClone(s)
    let blocked=false
    for(const {i,b,tier} of [...plan.slots].sort((a,b)=>Number(!!s.lots[b.i])-Number(!!s.lots[a.i]))){
      while((trial.lots[i]?.lv||0)<tier){
        while(trial.p[u].crews<engine.crewCost(trial,u,b,trial.lots[i])){
          advance(trial)
          if(trial.d===7){blocked=true;break}
        }
        if(blocked)break
        if(!trial.lots[i])act(trial,u,{k:'buy',i,price:plot(i).price})
        act(trial,u,{k:'build',i,n:b})
      }
      if(blocked)break
    }
    assert.equal(q.wait,blocked?null:trial.d,name)
    assert.equal(q.completed,!blocked,name)
    const after=advance(trial,7-trial.d)
    assert.equal(q.gain,after.worth-idle.worth,name)
    assert.equal(q.net,after.net,name)
    assert.deepEqual(s,original,name)
  }
})

test('v2 single sites price additional tiers, disclose competition and exclude planned orders',()=>{
  const {s,home,projectForecast}=example(2)
  const local=terrain[home]
  const sites=groups[local.r].all.filter(t=>t.road&&!s.lots[t.i])
  const [target,other]=sites
  const q=projectForecast(s,u,target.i,6,2)
  const spend=target.price+2*engine.costFor(s,6)
  assert.equal(q.left,18000-spend)
  assert.equal(q.floor,q.left)
  assert.equal(q.spend,spend)
  assert.equal(q.wait,0)
  assert.equal(q.sector,6)
  const trial=structuredClone(s)
  act(trial,u,{k:'project',i:target.i,n:6,price:target.price})
  act(trial,u,{k:'build',i:target.i,n:6})
  assert.equal(q.gain,advance(trial,7).worth-advance(structuredClone(s),7).worth)
  act(s,u,{k:'queue',i:other.i,n:6,price:15000,floor:0,fill:0})
  const original=structuredClone(s)
  assert.deepEqual(projectForecast(s,u,target.i,6,2),q)
  assert.deepEqual(s,original)
  const orchard=projectForecast(s,u,home,1,3)
  assert.equal(orchard.spend,2*engine.costFor(s,1))
  assert.ok(orchard.rival<orchard.gain)
  assert.equal(projectForecast(s,u,home,1,4),null)
  assert.equal(projectForecast(s,u,home,3),null)
})

test('no phantom builds after the last close or during crew shortages',()=>{
  const {s,home,projectForecast}=example(2)
  s.p[u].crews=0
  assert.equal(projectForecast(s,u,home,1).wait,1)
  assert.equal(projectForecast(s,u,home,1,3).wait,2)
  s.d=89
  const q=projectForecast(s,u,home,1)
  assert.equal(q.closes,1)
  assert.equal(q.gain,0)
  assert.equal(q.wait,null)
  assert.equal(q.completed,false)
  s.d=90
  assert.equal(projectForecast(s,u,home,1),null)
})

test('district comparison fills in one tier per business and both land bills',()=>{
  const {s,home,projectedDesign}=example(2)
  const [first,second]=terrain[home].near
  const q=projectedDesign({slots:[{i:first,b:2},{i:second,b:3}]})
  assert.equal(q.spend,plot(first).price+plot(second).price+engine.costFor(s,2)+engine.costFor(s,3))
  assert.equal(q.left,18000-q.spend)
  assert.equal(q.built,2)
  assert.equal(q.wait,1)
})

test('classic debt service counts automatic mortgages and excludes shared baseline costs',()=>{
  const {s,home,projectForecast}=example(1)
  const i=terrain[home].near[0]
  for(const other of terrain[home].near.slice(1))act(s,u,{k:'buy',i:other,price:plot(other).price})
  s.p[u].cash=plot(i).price
  const q=projectForecast(s,u,i)
  assert.equal(q.floor,0)
  assert.ok(q.interest>0&&q.debt>0)
  const mirror=structuredClone(s)
  act(mirror,u,{k:'buy',i,price:plot(i).price})
  assert.equal(q.debt,advance(mirror,7).debt-advance(structuredClone(s),7).debt)
})
