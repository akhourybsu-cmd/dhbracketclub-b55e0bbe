import assert from 'node:assert/strict'
import {fresh,act,rank,settle,day,plot} from '../../supabase/functions/landfall/engine.mjs'
import {rival} from './rival.mjs'
for(let loc of ['a','b'])for(let first of ['a','b']){
 let s=fresh(0),rounds=[]
 for(let u of ['a','b'])act(s,u,{k:'join'},u)
 let h=s.p[loc].home
 for(let j=0;j<90;j++){
 for(let id of [first,first==='a'?'b':'a'])rival(s,id,h)
 settle(s,(j+1)*day)
 if(s.d%7===0||s.d===90)rounds.push(s.crowns[plot(h).r]?.winners.join('')||'-')
 }
 console.log(loc,first,rounds.join(' '),rank(s).map(a=>[a.id,a.worth]))
 assert.equal(s.d,90)
 assert(["a","b"].every(u=>rounds.some(w=>w.includes(u))))
 assert(rank(s).every(a=>a.worth>0&&Number.isFinite(a.worth)))
}
