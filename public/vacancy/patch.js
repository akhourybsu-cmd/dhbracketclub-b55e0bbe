// Every switchboard starts as a connected tree of copper traces. Rotating the
// tiles is the only mutation, so every pattern has at least one solution.
(() => {
  'use strict';
  const W=globalThis.VacancyWorld;
  // Animation keeps counting clockwise past a full turn. Only the remainder
  // describes the four contacts, just like the saved and submitted digits.
  function rotate(mask,turns){
    const n=turns%4;
    return ((mask<<n)|(mask>>(4-n)))&15;
  }
  function adjacent(i,size){
    const x=i%size;
    return [i>=size?i-size:-1,x<size-1?i+1:-1,i<size*(size-1)?i+size:-1,x>0?i-1:-1];
  }
  function board(s,p){
    const serial=p.patch?.solved||0;
    const size=serial<3?3:serial<8?4:5,n=size*size;
    const source=Math.floor(n/2);
    // The introductory pattern is shared. Later boards vary by settlement and
    // completion number, independently of the loot and mission streams.
    let seed=serial?Math.imul(serial,0x9e3779b1)^s.colony.established:827;
    function draw(max){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return Math.floor(seed/4294967296*max);
    }
    const solution=Array(n).fill(0),frontier=[];
    function grow(i){
      adjacent(i,size).forEach((j,d)=>{
        if(j>=0&&!solution[j]&&j!==source)frontier.push([i,j,d]);
      });
    }
    grow(source);
    while(frontier.length){
      const [i,j,d]=frontier.splice(draw(frontier.length),1)[0];
      if(solution[j])continue;
      solution[i]|=1<<d;
      solution[j]=1<<((d+2)%4);
      grow(j);
    }
    const turns=serial?solution.map(mask=>{
      const k=draw(4);
      return rotate(mask,k)===mask&&draw(3)?1:k;
    }):[1,3,2,2,0,3,1,1,2];
    // Keep a minimum of two scrambled corners even on a lucky draw.
    let twists=solution.filter((mask,i)=>rotate(mask,turns[i])!==mask).length;
    for(let i=0;twists<2&&i<n;i++)if(solution[i]!==15&&rotate(solution[i],turns[i])===solution[i]){
      turns[i]=1;twists++;
    }
    const tiles=solution.map((mask,i)=>rotate(mask,4-turns[i]));
    return {size,source,tiles,serial,solution};
  }
  function trace(b,turns){
    const tiles=b.tiles.map((mask,i)=>rotate(mask,Number(turns[i])));
    const lit=new Set([b.source]);
    for(const i of lit)adjacent(i,b.size).forEach((j,d)=>{
      if(j>=0&&(tiles[i]&(1<<d))&&(tiles[j]&(1<<((d+2)%4))))lit.add(j);
    });
    return {tiles,lit,complete:lit.size===tiles.length};
  }
  // Follow the intended circuit out from power. An arbitrary dark tile may
  // be far from the break, and a lit tile can still point the wrong way.
  function hint(b,turns){
    const {tiles,complete}=trace(b,turns);
    if(complete)return null;
    const path=new Set([b.source]);
    for(const i of path){
      if(tiles[i]!==b.solution[i]){
        for(let steps=1;steps<=3;steps++){
          if(rotate(tiles[i],steps)===b.solution[i])return {i,steps};
        }
      }
      adjacent(i,b.size).forEach((j,d)=>{
        if(j>=0&&(b.solution[i]&(1<<d)))path.add(j);
      });
    }
    return null;
  }
  const payable=(s,p)=>p.patch?.paid!==W.period(s)&&p.salvage<99;
  function submit(s,p,target){
    if(!p||p.condition!=='Ready'||s.colony.displaced)throw Error('The switchboard needs a survivor and a working motel.');
    const b=board(s,p);
    const [serial,turns]=typeof target==='string'?target.split('/'):[];
    if(serial!==String(b.serial)||target!==serial+'/'+turns||turns?.length!==b.tiles.length||
       !/^[0-3]+$/.test(turns)||!trace(b,turns).complete)throw Error('Check the current board and connect every light.');
    const paid=payable(s,p);
    if(paid)p.salvage++;
    p.patch={solved:b.serial+1,paid:paid?W.period(s):p.patch?.paid??null};
  }
  globalThis.VacancyPatch={board,trace,hint,submit,payable};
})();
