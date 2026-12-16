import {plot,census,book,focusIndustry,terms,act,costFor,crewCost,value,W} from '../../supabase/functions/landfall/engine.mjs'
// Test opponent for building reproducible city snapshots. Uses the same orders, prices, permits and balances as a player.
export function rival(s,u,center){
 let p=s.p[u],r=plot(center).r,a=census(s)[r],b=book(s,u),cash=p.cash
 if(s.d>=terms||cash<3200)return
 let ids=b.ids.map(Number).filter(i=>plot(i).r===r),send=(k,i,n,price)=>act(s,u,{k,i,n,price})
 if(a.traffic&&cash>14000&&!a.transit)send('fund',center)
 if(s.d%6===4&&ids.length>4){
 let i=ids.find(i=>s.lots[i].b&&!s.lots[i].ask)
 if(i)send('list',i,Math.ceil(value(i,s.lots[i])*(s.economy===2?1:1.1)))
 }
 if(s.d%3===2){
 let i=ids.find(i=>s.lots[i].b&&!s.lots[i].ask&&s.lots[i].lv<3&&costFor(s,s.lots[i].b)+1800<p.cash&&crewCost(s,u,s.lots[i].b)<=p.crews)
 if(i){send('build',i,s.lots[i].b);return}
 }
 let n=a.traffic?4:a.beds<=a.pop?2:[3,4,5,1,3][s.d%5]
 if(s.d%7===0&&p.cash>=11500)n=focusIndustry(s.d,r)
 if(crewCost(s,u,n)>p.crews)return
 let choices=[]
 for(let y=-10;y<=10;y++)for(let x=-10;x<=10;x++){
 let i=center+x+y*W,t=plot(i)
 if(!t||t.r!==r||s.lots[i]||Math.hypot(x,y)<2.8||p.cash<t.price+costFor(s,n)+1300)continue
 let score=(t.z===n?4:0)+t.near.filter(j=>s.lots[j]?.o===u).length*4-Math.hypot(x,y)-t.price/1000
 choices.push({i,score,price:t.price})
 }
 let top=choices.sort((a,b)=>b.score-a.score)[0]
 if(top&&p.permits){send('buy',top.i,0,top.price);send('build',top.i,n)}
}
