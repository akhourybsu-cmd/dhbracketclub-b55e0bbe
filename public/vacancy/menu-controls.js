// Local navigation only. Only the named view controls can be reached by
// swiping or using the arrows. A choice, purchase or pledge needs its own tap.
(() => {
  'use strict';
  const selectors=['.game-nav','.tier-tabs','.crew-filters','.pack-tabs','.motel-tabs',
    '.sk-bindings','.journal-index','.line-dial','.file-turn','.walk-switch'];
  const allowed=new Set(['nav','board-tier','tier','crew-filter','crew-tab','ledger','guide',
    'action-filter','story','skTab','line','album','journal-filter','flip-shift','walk-switch']);
  const active='[aria-current="page"],[aria-pressed="true"]';
  const parts=bar=>Array.from(bar.children).filter(el=>
    el.matches('span[aria-current]')||el.matches('button:enabled')&&allowed.has(el.dataset.action));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function adjacent(ids,id,step){
    const index=ids.indexOf(id);
    if(index<0||ids.length<2||Math.abs(step)!==1)return;
    return ids[(index+step+ids.length)%ids.length];
  }
  function rail(ids,id,{mission,status,esc,icon}){
    const at=ids.indexOf(id);
    if(ids.length<2||at<0)return '';
    const turn=step=>{
      const other=mission(adjacent(ids,id,step));
      const state=status(other);
      const tag=({locked:'Locked',active:'On shift',recruiting:'Recruiting'})[state.phase]||'';
      const label=(step<0?'Previous shift, ':'Next shift, ')+other.name+(tag?', '+tag:'');
      return '<button type="button" data-action="flip-shift" data-id="'+step+'" aria-label="'+esc(label)+'">'+
        icon('chevron')+'<span>'+(tag?'<small>'+tag+'</small>':'')+esc(other.name)+'</span></button>';
    };
    return '<nav class="file-turn" aria-label="Browse shifts">'+turn(-1)+
      '<b aria-live="polite">'+(at+1)+' / '+ids.length+'</b>'+turn(1)+'</nav>';
  }
  // Reveal the choices, including the last row above the fixed navigation.
  // Never scroll just because the club refreshed an already open section.
  document.addEventListener('click',event=>{
    const sign=event.target.closest?.(':is(.vac-fold,.shift-fold,.fx-fold)>summary');
    if(!sign||sign.parentElement.open)return;
    const group=sign.parentElement;
    requestAnimationFrame(()=>{
      if(!group.open||!group.isConnected)return;
      const viewport=group.closest('.fx-body,.drawer-body,.operations');
      const space=viewport&&viewport.scrollHeight>viewport.clientHeight
        ?viewport.clientHeight:innerHeight-(document.querySelector('.game-nav')?.offsetHeight||0);
      group.scrollIntoView?.({block:group.offsetHeight>space-20?'start':'nearest',behavior:'instant'});
    });
  });
  window.VacancyMenus=root=>{
    const places=new Map();
    const shifts=()=>[...root.querySelectorAll('.board-grid .mission-row[data-action=mission]')].map(el=>el.dataset.id);
    function bookmark(view,next,rail){
      const pos=rail&&view!==next?places.get(next):null;
      places.set(view,{top:window.scrollY,
        opened:[...root.querySelectorAll('.main-view :is(.vac-fold,.shift-fold)[open]')].map(el=>el.dataset.project),
        ops:root.querySelector('.operations')?.scrollTop||0});
      return pos;
    }
    function restore(pos){
      if(pos?.opened?.length)for(const el of root.querySelectorAll('.main-view :is(.vac-fold,.shift-fold)')){
        if(pos.opened.includes(el.dataset.project))el.open=true;
      }
      window.scrollTo({top:pos?.top||0,behavior:'instant'});
      const ops=root.querySelector('.operations');
      if(ops&&pos)ops.scrollTop=pos.ops;
    }
    // The game rebuilds the shell from the current club snapshot. Run flourishes
    // on deliberate menu changes only, never on a background refresh.
    function arrive(lastView,previousPanel){
      const nav=root.querySelector('.game-nav');
      const here=nav?.querySelector('[aria-current]');
      if(!here||!lastView||lastView===here.dataset.id||reduced.matches||previousPanel)return;
      const from=parts(nav).find(el=>el.dataset.id===lastView);
      if(!from)return;
      here.style.setProperty('--from-x',(from.offsetLeft-here.offsetLeft)+'px');
      here.style.setProperty('--from-y',(from.offsetTop-here.offsetTop)+'px');
      here.classList.add('key-turn');
    }
    function select(button){
      if(!allowed.has(button.dataset.action))return;
      const selector=selectors.find(name=>button.closest(name));
      if(!selector||selector==='.game-nav')return;
      const bar=button.closest(selector);
      const list=parts(bar);
      const index=list.indexOf(button);
      if(index<0)return;
      const turn=selector==='.file-turn';
      const direction=turn?Number(button.dataset.id):Math.sign(index-list.findIndex(el=>el.matches(active)));
      queueMicrotask(()=>{
        const current=root.querySelector(selector);
        if(!current||current.closest('[inert]'))return;
        const choice=parts(current)[index];
        if(!choice||(!turn&&!choice.matches(active)))return;
        if(choice.tagName==='SPAN')choice.tabIndex=-1;
        choice.focus({preventScroll:true});
        if(!direction||reduced.matches)return;
        const page=root.querySelector('.drawer-body')||root.querySelector('.board-grid,.survivor-grid,#journal-stack,.lodge-assignments .mission-list');
        page?.animate?.([{opacity:.66,translate:(12*direction)+'px 0'},{opacity:1,translate:'0 0'}],
          {duration:170,easing:'cubic-bezier(.18,.7,.24,1)'});
        if(selector!=='.walk-switch')
          choice.animate?.([{scale:'.95',filter:'brightness(1.18)'},{scale:'1.015'},{scale:'1'}],190);
      });
    }
    function move(bar,step,relative){
      const list=parts(bar);
      if(list.length<2)return false;
      const flip=bar.matches('.file-turn');
      const index=relative?list.indexOf(relative):list.findIndex(el=>el.matches(active));
      if(index<0&&!flip)return false;
      const target=flip?list[step<0?0:1]:!Number.isFinite(step)?list[step<0?0:list.length-1]:
        list[(index+step+list.length)%list.length];
      if(!target||target.matches(active))return false;
      target.click();
      return true;
    }
    const selector=selectors.join(',');
    function blocked(node){
      return !node?.isConnected||node.closest('[inert],[hidden],[aria-busy=true]')||!root.contains(node);
    }
    // When a player unfolds a note at the bottom of a small screen, reveal
    // the answer above the dock or purchase controls. Never jump on a sync.
    root.addEventListener('click',e=>{
      const note=e.target.closest('summary')?.parentElement;
      if(!note||note.open||!note.matches('.crew-stat details,.cart-inspect,.shift-breakdown,.guide-chapter'))return;
      requestAnimationFrame(()=>{
        if(!note.open||blocked(note))return;
        const bounds=note.getBoundingClientRect();
        const drawer=note.closest('.drawer');
        const body=note.closest('.drawer-body');
        const view=body&&getComputedStyle(body).overflowY!=='visible'?body:drawer;
        const low=drawer?.querySelector('.drawer-foot')||root.querySelector('.game-nav');
        const edge=low&&['sticky','fixed'].includes(getComputedStyle(low).position)&&
          low.getBoundingClientRect().width>window.innerWidth*.5?low.getBoundingClientRect().top:innerHeight;
        const bottom=Math.min(innerHeight,view?.getBoundingClientRect().bottom??innerHeight,edge);
        const top=view?.getBoundingClientRect().top||0;
        const delta=Math.min(bounds.bottom-bottom+12,bounds.top-top-12);
        if(delta>0)(view||window).scrollBy({top:delta,behavior:reduced.matches?'instant':'smooth'});
      });
    });
    root.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing||blocked(e.target))return;
      const bar=e.target.closest(selector);
      if(!bar)return;
      const vertical=bar.matches('.game-nav')&&bar.offsetHeight>bar.offsetWidth;
      const step=vertical?{ArrowUp:-1,ArrowDown:1}[e.key]:{ArrowLeft:-1,ArrowRight:1}[e.key];
      const jump=!bar.matches('.file-turn')&&({Home:-Infinity,End:Infinity})[e.key];
      if(!step&&!jump)return;
      e.preventDefault();
      if(!e.repeat)move(bar,step||jump,e.target.closest('button,span[aria-current]'));
    });
    // Leave vertical scrolling, pinch zoom, the OS edge gesture, 3D cameras
    // and puzzle boards entirely alone. Only listen for movement on the strips.
    let swipe;
    root.addEventListener('touchstart',e=>{
      swipe=null;
      const hit=e.touches[0];
      if(e.touches.length!==1||hit.clientX<22||hit.clientX>window.innerWidth-22)return;
      const bar=e.target.closest(selector);
      if(!bar||blocked(bar)||bar.scrollWidth>bar.clientWidth+1)return;
      swipe={bar,x:hit.clientX,y:hit.clientY,id:hit.identifier};
    },{passive:true});
    root.addEventListener('touchcancel',()=>{swipe=null;},{passive:true});
    root.addEventListener('touchend',e=>{
      const start=swipe;
      swipe=null;
      const hit=e.changedTouches[0];
      if(!start||!hit||hit.identifier!==start.id||blocked(start.bar))return;
      const dx=hit.clientX-start.x,dy=hit.clientY-start.y;
      if(Math.abs(dx)<40||Math.abs(dx)<Math.abs(dy)*2)return;
      // With pan-y Chromium may have already discarded tap synthesis by
      // touchend. Such events are non-cancelable but still a real swipe.
      if(e.cancelable)e.preventDefault();
      move(start.bar,dx<0?1:-1);
    },{passive:false});
    return {select,arrive,bookmark,restore,shifts,adjacent,rail};
  };
})();
