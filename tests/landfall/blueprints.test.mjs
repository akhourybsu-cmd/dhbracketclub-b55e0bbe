import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import { act, book, cost, fresh, H, names, plot, W } from '../../supabase/functions/landfall/engine.mjs'

// Execute the actual self-contained client planner with the server engine.
// No DOM, transport, order handler, or client progression state is involved.
const html=readFileSync(new URL('../../src/games/landfall/index.html',import.meta.url),'utf8')
const planner=html.slice(html.indexOf('const blueprints='),html.indexOf('let pinned,planKey'))
const terrain=Array.from({length:W*H},(_,i)=>plot(i))
const groups=names.map((_,r)=>{
  const all=terrain.filter(t=>t?.r===r)
  return {all,mid:all[Math.floor(all.length/2)]}
})
const u='one'
function company(){
  const s=fresh(123)
  act(s,u,{k:'join'},'Amber')
  act(s,'two',{k:'join'},'Brook')
  const api=runInNewContext(planner+'\n;({blueprints,inspectDesign,findDesigns,projectIncome})',
    {s,u,act,book,cost,W,terrain,groups})
  return {...api,s,home:s.p[u].home}
}

test('all thirteen projects fit a region and match the cost and income of actual orders',()=>{
  const {s,home,blueprints,findDesigns,inspectDesign,projectIncome}=company()
  assert.equal(new Set(blueprints.map(d=>d.name)).size,13)
  const before=structuredClone(s)
  for(const {id,name} of blueprints){
    const candidates=findDesigns(id,home)
    assert.ok(candidates.length>1&&candidates.length<=12,name)
    const project=inspectDesign(candidates[0])
    assert.equal(project.blocked,false,name)
    assert.equal(new Set(project.slots.map(v=>v.i)).size,project.slots.length)
    const sim=structuredClone(s)
    const p=sim.p[u]
    p.cash=project.spend
    p.crews=project.crews
    p.permits=project.permits
    const expected=projectIncome(project)
    for(const {i,b,tier,land} of project.slots){
      assert.equal(terrain[i].r,project.r)
      if(land)assert.equal(terrain[i][land],true)
      if(!sim.lots[i])act(sim,u,{k:'buy',i,price:terrain[i].price})
      while(sim.lots[i].lv<tier)act(sim,u,{k:'build',i,n:b})
    }
    assert.equal(book(sim,u).net,expected,name)
    assert.deepEqual([p.cash,p.crews,p.permits],[0,0,0])
    assert.deepEqual(s,before)
  }
  const link=inspectDesign(findDesigns(0,home)[0])
  assert.equal(link.built,1)
  assert.ok(terrain[home].near.includes(link.next.i))
  assert.equal(link.next.b,4)
  assert.ok(link.spend<s.p[u].cash)
})

test('ownership, rotations, listings and block completion are rechecked against live deeds',()=>{
  const {s,home,findDesigns,inspectDesign,projectIncome}=company()
  for(const turn of [0,1,2,3]){
    const other=inspectDesign({id:0,origin:home,turn}).next.i
    assert.equal(other,home+[1,W,-1,-W][turn])
  }
  const pin=findDesigns(1,home)[0],lot=inspectDesign(pin).next.i
  assert.equal(inspectDesign({...pin,turn:4}),undefined)
  assert.equal(inspectDesign({...pin,id:13}),undefined)
  assert.equal(inspectDesign({...pin,origin:0}),undefined)
  act(s,'two',{k:'buy',i:lot,price:plot(lot).price})
  assert.equal(inspectDesign(pin).blocked,true)
  act(s,'two',{k:'list',i:lot,n:plot(lot).price})
  assert.equal(inspectDesign(pin).blocked,true)
  act(s,u,{k:'buy',i:lot,price:plot(lot).price})
  assert.equal(inspectDesign(pin).permits,1)
  act(s,u,{k:'list',i:lot,n:plot(lot).price})
  const before=structuredClone(s)
  projectIncome(inspectDesign(pin))
  assert.deepEqual(s,before)
  act(s,u,{k:'list',i:lot,n:0})
  for(const {i,b} of inspectDesign(pin).slots){
    if(!s.lots[i])act(s,u,{k:'buy',i,price:plot(i).price})
    act(s,u,{k:'build',i,n:b})
  }
  assert.equal(inspectDesign(pin).spend,0)
  assert.equal(inspectDesign(pin).built,2)
  act(s,u,{k:'sell',i:lot})
  assert.equal(inspectDesign(pin).built,1)
  act(s,u,{k:'buy',i:lot,price:plot(lot).price})
  act(s,u,{k:'build',i:lot,n:1})
  assert.ok(inspectDesign(pin).blocked)
})
