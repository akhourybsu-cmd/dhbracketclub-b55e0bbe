// A read-only projector. Keep the film separate from the game and its live
// refresh cycle, including when a watch changes hands while the film is up.
(()=>{
  'use strict';
  const audio=window.VacancyAudio;
  const glyphs={
    play:'<path fill="currentColor" d="M7 4l13 8-13 8Z"/>',
    pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
    next:'<path d="m7 5 8 7-8 7M18 5v14"/>',
    prev:'<path d="m17 5-8 7 8 7M6 5v14"/>',
    close:'<path d="m5 5 14 14M5 19 19 5"/>',
    list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
    reel:'<circle cx="11" cy="11" r="9"/><path d="M11 20h11M11 6v1m0 8v1M6 11h1m8 0h1" stroke-width="2.5"/>'
  };
  const icon=key=>'<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+glyphs[key]+'</svg>';
  const src=art=>'assets/'+art+(art==='gate'?'.jpg':'.webp');
  const stamp=e=>e.day?'Day '+e.day:e.mark||'From the register';
  const focus=el=>el?.focus({preventScroll:true});
  const control=(id,label,mark,show=false)=>'<button type="button" data-film="'+id+'" aria-label="'+label+'">'+
    (mark?icon(mark):'')+(show?label:'')+'</button>';
  function button(where){
    const attr=where==='title'?'data-arrival':where==='yard'?'data-do':'data-action';
    return '<button type="button" class="film-ticket ticket-'+where+'" '+attr+'="film" aria-haspopup="dialog">'+
      '<span>'+icon('play')+'</span>Watch from Day 1</button>';
  }
  let current;
  function open(s,member,onReturn){
    if(current)return;
    const reel=window.VacancyReel.cut(s,member);
    const from=document.activeElement;
    const backLabel=from?.classList.contains('ticket-yard')?'Back to Six Fronts':
      from?.classList.contains('ticket-journal')?'Back to Journal':
      from?.classList.contains('ticket-title')?'Back to title':'Back to game';
    const doc=document.createElement('dialog');
    doc.className='vac-film';
    doc.setAttribute('aria-label','Vacancy · The story so far');
    doc.innerHTML='<div class="vf-screen" aria-hidden="true"></div><div class="vf-haze"></div>'+
      '<header><strong>'+icon('reel')+'Vacancy</strong>'+window.VacancyFeedback.switchMarkup()+control('close','Close film','close')+'</header>'+
      '<div class="vf-stage"><section class="vf-copy" aria-live="polite" aria-atomic="true"><small></small><h2></h2><p></p></section></div>'+
      '<footer><div class="vf-meter" aria-hidden="true"></div><div class="vf-controls">'+
        control('list','Chapters','list',true)+'<span class="vf-count"></span>'+
        control('prev','Previous scene','prev')+control('toggle','Pause','pause')+control('next','Next scene','next')+
      '</div></footer>'+
      '<section class="vf-index" hidden><div><h2>Chapters</h2>'+control('back','Back to film','play',true)+'</div>'+
        '<nav aria-label="Chapters"></nav></section>'+
      '<section class="vf-end" hidden><small>The story so far</small><h2>You’re caught up.</h2>'+
        control('again','Watch again','play',true)+control('done',backLabel,null,true)+'</section>';
    const get=selector=>doc.querySelector(selector);
    const btn=id=>get('[data-film="'+id+'"]');
    const screen=get('.vf-screen'),copy=get('.vf-copy'),meter=get('.vf-meter'),list=get('.vf-index'),end=get('.vf-end');
    // Show the motel immediately. The first still is already preloaded by
    // the title screen, even on WebKit where animation setup can lag behind.
    screen.innerHTML='<img class="vf-old" data-lens="arrival" alt="" src="assets/arrival.webp">';
    let chapter=0,frame=0,timer,waitForArt,started=0,remaining=0,version=0,paused=false,ready=false;
    const showing=()=>list.hidden&&end.hidden;
    const live=()=>current?.doc===doc;
    // Change the elements themselves. In a top-layer dialog WebKit can
    // leave the underlying caption painted after an ancestor class change.
    function showOverlay(panel){
      list.hidden=panel!==list;
      end.hidden=panel!==end;
      get('.vf-stage').hidden=!!panel;
      get('footer').hidden=!!panel;
      get('.vf-haze').classList.toggle('vf-dim',!!panel);
    }
    const close=()=>{
      if(!live())return;
      current=null;
      clearTimeout(timer);clearTimeout(waitForArt);
      document.removeEventListener('visibilitychange',visibility);
      doc.close?.();doc.remove();
      document.body.classList.remove('vf-open');
      onReturn();
      if(from?.isConnected)focus(from);
    };
    current={doc,close};
    const count=i=>reel[i].frames.length;
    function move(direction){
      if(direction>0&&frame===count(chapter)-1){
        if(chapter===reel.length-1){
          clearTimeout(waitForArt);clearTimeout(timer);version++;
          showOverlay(end);
          sync();
          focus(btn('done'));
        }else draw(chapter+1,0);
      }else if(direction<0&&frame===0){
        if(chapter)draw(chapter-1,count(chapter-1)-1);
      }else draw(chapter,frame+direction);
    }
    function sync(){
      if(started){
        remaining=Math.max(0,remaining-(performance.now()-started));
        started=0;
      }
      clearTimeout(timer);
      const play=!paused&&showing()&&ready;
      doc.classList.toggle('vf-playing',play);
      btn('toggle').innerHTML=icon(paused?'play':'pause');
      btn('toggle').setAttribute('aria-label',paused?'Play':'Pause');
      if(play){
        started=performance.now();
        timer=setTimeout(()=>{if(live()&&showing())move(1);},remaining);
      }
    }
    function draw(i,j){
      chapter=i;frame=j;
      const row=reel[i],{art,text}=row.frames[j];
      const duration=Math.min(14500,Math.max(4700,2100+text.split(/\s+/).length*305));
      const shot=++version;
      ready=false;started=0;remaining=duration;
      clearTimeout(waitForArt);
      get('.vf-count').textContent=(i+1)+' / '+reel.length;
      btn('prev').disabled=!(i||j);
      get('.vf-copy small').textContent=stamp(row)+'   ·   '+row.place;
      get('.vf-copy h2').textContent=row.title;
      get('.vf-copy p').textContent=text;
      get('.vf-stage').scrollTop=0;
      meter.replaceChildren(...row.frames.map((v,k)=>{
        const bar=document.createElement('span');
        bar.className=k===j?'vf-here':k<j?'vf-past':'';
        bar.style.setProperty('--read',duration+'ms');
        return bar;
      }));
      const img=new Image();
      img.alt='';img.dataset.lens=art;
      const readyToRead=()=>{
        if(!live()||version!==shot||ready)return;
        ready=true;
        if(!j&&row.cue&&showing()&&!paused)audio?.play(row.cue);
        sync();
        const next=row.frames[j+1]||reel[i+1]?.frames[0];
        if(next&&next.art!==art)new Image().src=src(next.art);
      };
      img.onload=()=>{
        if(!live()||version!==shot)return;
        clearTimeout(waitForArt);
        const old=screen.lastElementChild;
        if(old){
          old.style.transform=getComputedStyle(old).transform;
          old.className='vf-old';
          while(screen.firstElementChild!==old)screen.firstElementChild.remove();
        }
        img.className=(i+j)%2?'vf-out':'vf-in';
        screen.append(img);
        readyToRead();
      };
      img.onerror=()=>{img.onerror=null;img.src=src('arrival');};
      waitForArt=setTimeout(readyToRead,1800);

      doc.classList.toggle('vf-exterior',['arrival','motel','gate','ferry','county','spare/mile-nine'].includes(art));
      sync();
      img.src=src(art);
    }
    function chapters(){
      showOverlay(list);
      sync();
      const nav=get('.vf-index nav');
      if(!nav.childElementCount){
        for(const [i,row] of reel.entries()){
          const entry=document.createElement('button');
          entry.type='button';entry.dataset.film='jump';entry.dataset.chapter=i;
          entry.innerHTML='<img loading="lazy" alt=""><span><small></small><b></b></span>'+icon('play');
          entry.querySelector('small').textContent=stamp(row)+' · '+row.place;
          entry.querySelector('b').textContent=row.title;
          const thumbnail=entry.querySelector('img');
          if(Math.abs(i-chapter)<6)thumbnail.loading='eager';
          thumbnail.src=src(row.frames[0].art);
          nav.append(entry);
        }
      }
      nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
      const active=nav.children[chapter];
      active.setAttribute('aria-current','true');
      focus(active);
      active.scrollIntoView?.({block:'center'});
    }
    function back(index){
      showOverlay();
      if(index!==undefined)draw(index,0);
      else sync();
      focus(btn('list'));
    }
    function toggle(){paused=!paused;sync();}
    function visibility(){
      if(document.hidden&&!paused)toggle();
    }
    doc.addEventListener('click',event=>{
      const target=event.target.closest('[data-film]');
      if(!target)return;
      switch(target.dataset.film){
        case 'done':case 'close':close();break;
        case 'list':chapters();break;
        case 'jump':back(Number(target.dataset.chapter));break;
        case 'back':back();break;
        case 'prev':move(-1);break;
        case 'next':move(1);break;
        case 'toggle':toggle();break;
        case 'again':
          showOverlay();
          paused=false;draw(0,0);focus(btn('toggle'));break;
      }
    });
    doc.addEventListener('close',close);
    doc.addEventListener('cancel',event=>{event.preventDefault();if(!list.hidden)back();else close();});
    doc.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.altKey||event.ctrlKey||event.metaKey)return;
      if(event.key==='Escape'){
        event.preventDefault();
        if(!list.hidden)back();else close();
        return;
      }
      if(!showing())return;
      switch(event.key){
        case 'ArrowRight':move(1);break;
        case 'ArrowLeft':move(-1);break;
        case 'Home':draw(0,0);break;
        case 'End':draw(reel.length-1,count(reel.length-1)-1);break;
        case ' ':if(event.target.closest('button')&&event.target!==btn('toggle'))return;toggle();break;
        default:return;
      }
      event.preventDefault();
    });
    // If a phone leaves the app, keep the place and wait for an explicit
    // resume. No elapsed-time catch-up or surprise audio on return.
    let down;
    const stage=get('.vf-stage');
    stage.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
    stage.addEventListener('pointercancel',()=>{down=null;});
    stage.addEventListener('pointerup',e=>{
      if(!down)return;
      const dx=e.clientX-down[0],dy=e.clientY-down[1];
      down=null;
      if(Math.abs(dx)>54&&Math.abs(dx)>2*Math.abs(dy)&&showing())move(dx<0?1:-1);
    });
    document.addEventListener('visibilitychange',visibility);
    document.body.append(doc);
    document.body.classList.add('vf-open');
    if(doc.showModal)doc.showModal();else doc.setAttribute('open','');
    window.VacancyFeedback.syncControls();
    draw(0,0);focus(btn('toggle'));
  }
  window.VacancyCinema={button,open,active:()=>!!current,close:()=>current?.close()};
})();
