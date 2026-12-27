// Lamp Row keeps unfinished arrangements here. Only a confirmed quote crosses
// the club bridge. Nothing about visits, previews or the tour is a purchase.
(() => {
  'use strict';
  const H=window.VacancyHomes, Art=window.VacancyHomeArt, Street=window.VacancyHomeStreet;
  const porch=['paint','roof','door','yard'], inside=['wall','shelf','bed','table','floor'];
  const labels={paint:'Paint',roof:'Roof',door:'Door',yard:'Yard',wall:'Walls',shelf:'Shelf',bed:'Bed',table:'Table',floor:'Floor'};
  const points={paint:[96,114],roof:[60,48],door:[130,139],yard:[218,165],
    wall:[57,67],shelf:[206,98],bed:[94,186],table:[290,221],floor:[169,256]};
  const item=(design,k)=>H.catalog[k].find(c=>c.id===design[k]);
  const owned=(home,k,c)=>home.owned.includes(k+':'+c.id);
  const stars=h=>h.starCount??h.stars.length;
  const number=h=>'№ '+String(h.lot).padStart(2,'0');
  const enabled=(s,p)=>!!(s.lampRow===1&&p?.home&&H&&Art&&Street);

  window.VacancyHomeUI=({esc,icon,room})=>{
    let u, seen='';
    const tourKey=(s,p)=>['vacancy:lamp-row:1',room,s.colony.established,p.home.lot].join(':');
    function introduced(s,p){
      if(p.home.built||seen===tourKey(s,p))return true;
      try{return localStorage.getItem(tourKey(s,p))==='1';}catch{return false;}
    }
    function remember(s,p){
      seen=tourKey(s,p);
      try{localStorage.setItem(seen,'1');}catch{ /* A tour can be replayed. */ }
    }
    const find=(s,lot)=>s.survivors.find(p=>p.home?.lot===lot);
    const btn=(act,text,opts={})=>'<button type="button" class="'+(opts.cls||'btn secondary')+'" data-action="lamp-'+act+'"'+
      (opts.id!=null?' data-id="'+esc(opts.id)+'"':'')+(opts.label?' aria-label="'+esc(opts.label)+'"':'')+
      (opts.on!=null?' aria-pressed="'+opts.on+'"':'')+(opts.disabled?' disabled':'')+'>'+text+'</button>';
    const primary=(act,text,disabled=false)=>btn(act,text,{cls:'btn lr-primary',disabled});
    const note=t=>t?'<p class="lr-note">'+esc(t)+'</p>':'';
    const ribbon=(text,cls='')=>'<span class="lr-ribbon '+cls+'">'+text+'</span>';
    const count=h=>ribbon('★ '+stars(h)+' '+(stars(h)===1?'star':'stars'),'lr-stars');
    function link(s,p,where,who=p){
      if(!enabled(s,p)||!who?.home)return '';
      const h=who.home, mine=who===p;
      if(!mine&&!h.built)return '';
      if(where==='profile')return btn('open',icon('home')+(mine&&!h.built?'Build my cabin':'Visit '+(mine?'my cabin':esc(who.name)+'’s cabin'))+' · '+number(h),{id:h.lot,cls:'btn secondary lr-profile'});
      const first=!introduced(s,p);
      if(where==='colony'&&!first)return '';
      const ready=h.hearth&&H.quote(s,p,'rest').action;
      const clue=ready?'Rest for +1 energy':stars(h)?stars(h)+(stars(h)===1?' wooden star':' wooden stars'):'Visit neighbors';
      const hint=first?'A free cabin is waiting for you':h.built?'My cabin '+number(h)+' · '+clue:'Build free · Visit neighbors';
      return btn('open','<span class="lr-postcard">'+Art.cottage(h.built?h.design:{...H.defaults,paint:'sage',yard:'planters'},
        {night:true,uid:'lr-link-'+where,hearth:h.hearth,stars:stars(h)})+'</span><span><strong>Lamp Row</strong><small>'+esc(hint)+'</small></span>'+icon('chevron'),{cls:'lr-link lr-'+where});
    }
    function open(s,p,lot){
      if(!enabled(s,p))return false;
      const host=find(s,Number(lot)), first=!introduced(s,p);
      u={lot:host?.home.lot||p.home.lot,view:first&&!host?.home.built?'intro':host?.home.built?'visit':'row',inside:true,slot:'wall'};
      if(!first&&host===p&&!p.home.built)edit(p,false);
      return true;
    }
    function edit(p,interior){
      u={lot:p.home.lot,view:'edit',version:p.home.version,key:p.keyNo,draft:{...p.home.design},
        inside:interior,slot:interior?'wall':'paint'};
    }
    function dirty(p){return !!u.draft&&Object.keys(labels).some(k=>p.home.design[k]!==u.draft[k]);}
    function stale(p){return u.draft&&(u.version!==p.home.version||u.key!==p.keyNo);}
    function visit(lot,inside=true){u={view:'visit',lot,inside};}
    function row(lot){u={view:'row',lot};}
    function leaveEdit(p){
      if(p.home.built)visit(p.home.lot,u.inside);
      else row(p.home.lot);
    }
    function quote(s,p,op){
      if(stale(p))return {error:'Another device changed your cabin. Open the latest version to continue.'};
      return H.quote(s,p,op,op==='star'?u.lot:u.draft);
    }
    function choose(s,p,action,id){
      if(!enabled(s,p)||!u)return 'close';
      delete u.message;
      if(u.view==='intro')remember(s,p);
      switch(action){
        case 'back':
        case 'close':
          if(u.confirm){
            delete u.confirm;
            break;
          }
          if(u.view==='edit'&&dirty(p)){
            u.confirm=action==='close'?'discard-close':'discard';
            break;
          }
          if(action==='close')return 'close';
          if(u.view==='edit')leaveEdit(p);
          else if(u.view==='visit'||u.view==='intro')row(u.lot);
          else return 'parent';
          break;
        case 'discard':
          if(u.confirm==='discard-close')return 'close';
          leaveEdit(p);break;
        case 'intro':u.view='intro';break;
        case 'row':row(u.lot);break;
        case 'mine':
          if(p.home.built)visit(p.home.lot);
          else edit(p,false);
          break;
        case 'visit':{
          const host=find(s,Number(id));
          if(host?.home.built)visit(host.home.lot);
          else if(host===p)edit(p,false);
          break;
        }
        case 'edit': edit(p,u.inside);break;
        case 'face':u.inside=id==='inside';u.slot=u.inside?'wall':'paint';break;
        case 'pin':case 'slot':if(labels[id])u.slot=id;break;
        case 'pick':if(u.draft&&H.catalog[u.slot].some(c=>c.id===id))u.draft[u.slot]=id;break;
        case 'review':u.confirm='save';break;
        case 'fire':u.confirm='hearth';u.inside=true;break;
        case 'build':case 'save':case 'star':case 'rest':case 'hearth':{
          const offer=quote(s,p,action);
          if(offer.error){u.message=offer.error;break;}
          return offer.action;
        }
      }
    }
    function settled(s,p,op){
      if(!enabled(s,p))return;
      if(op==='star')visit(u.lot,u.inside);
      else visit(p.home.lot,op==='save'?u.inside:true);
      u.message={
        build:'Your key turns. The cabin is yours. Neighbors can visit now.',
        save:'All set. Your neighbors will see the changes.',
        hearth:'The fire’s going. Rest here once a day.',
        rest:'You warmed up by the fire. +1 energy.',
        star:'You hung a wooden star by the door.'
      }[op];
    }
    function scene(design,h,night,mode){
      const interior=mode!=='intro'&&u.inside;
      const opts={night:night||mode==='intro',hearth:h.hearth||u.confirm==='hearth',stars:stars(h),uid:'lr-main'};
      const pins=mode==='edit'&&!u.confirm?(interior?inside:porch).map(k=>{
        const [x,y]=points[k];
        return '<span class="lr-pin" style="left:'+100*x/(interior?400:260)+'%;top:'+100*y/(interior?300:200)+'%">'+
          btn('pin','<i></i>',{cls:'lr-hot',label:'Edit '+labels[k],on:k===u.slot,id:k})+'</span>';
      }).join(''):'';
      const desc=(interior?inside:porch).map(k=>labels[k]+', '+item(design,k).name).join('. ');
      return '<div class="lr-stage '+(interior?'lr-inside':'lr-outside')+(opts.night?' lr-dark':'')+'"><div class="lr-scene">'+
        '<div role="img" aria-label="'+esc(desc)+'">'+(interior?Art.interior(design,opts):Art.cottage(design,opts))+'</div>'+pins+'</div></div>';
    }
    function faces(){
      return '<div class="lr-faces" role="group" aria-label="View cabin">'+
        btn('face','Outside',{cls:'lr-face',on:!u.inside,id:'outside'})+btn('face','Inside',{cls:'lr-face',on:u.inside,id:'inside'})+'</div>';
    }
    function choices(p){
      const h=p.home, k=u.slot;
      const tabs=(u.inside?inside:porch).map(slot=>btn('slot',labels[slot],{id:slot,on:k===slot,cls:'lr-tab'})).join('');
      const tiles=H.catalog[k].filter(c=>h.built||!c.cost).map(c=>{
        const selected=c.id===u.draft[k];
        return btn('pick',Art.sample(k,c.id)+'<strong>'+esc(c.name)+'</strong><small>'+
          (c.cost?(owned(h,k,c)?'Owned':c.cost+' scrap'):'Free')+'</small>',{on:selected,id:c.id,cls:'lr-tile'});
      }).join('');
      return '<div class="lr-tabs" role="group" aria-label="Choose what to change">'+tabs+'</div><div class="lr-swatches lr-'+k+'" role="group" aria-label="'+labels[k]+'">'+tiles+'</div>';
    }
    function panel(s,p,night,updating,notice,nested){
      if(!enabled(s,p)||!u)return '';
      const h=p.home, target=find(s,u.lot);
      if(!target||u.view==='visit'&&!target.home.built)row(h.lot);
      const host=find(s,u.lot), mine=p===host, home=host.home;
      let title='Lamp Row', kicker='Behind the motel', body='',foot='',top='',art='',info='',back='Row';
      const coins=ribbon(icon('bag')+esc(p.salvage)+' scrap');
      const page=u.view;
      if(page==='intro'){
        art=scene({...H.defaults,paint:'sage',door:'sun',yard:'planters'},h,true,'intro');
        info='<h3>There’s a key with your name on it.</h3>'+
          '<p>We found a stack of good lumber behind the motel. Enough for a little cabin apiece. Yours is '+number(h)+'. Pick a door we’ll recognize.</p>'+
          '<p>Build for free. Everyone at this motel can visit and hang a wooden star. Try a neighbor’s door anytime.</p>'+
          note('Decorations change the look only. Your own scrap buys extras, including a '+H.hearthCost+'-scrap fireplace. Rest there for +1 energy once a day when you’re home.');
        foot=btn('row','Walk the row')+primary('mine',h.built?'My cabin':'Build free');
      }else if(page==='row'){
        const houses=H.row(s).filter(f=>f.home.built).length;
        kicker=houses+' '+(houses===1?'cabin':'cabins')+' · Behind the motel';
        back=nested?'Back':'Exit';
        top=btn('intro',icon('book')+' Guide',{cls:'lr-guide'});
        const hint=s.survivors.length>1?'Move along the row and pick a door to visit.':
          h.built?'Your porch light is on. New neighbors will join you here.':'Pick your plot to build the first cabin on Lamp Row.';
        body='<div class="lr-lane">'+Street.view(s,p,u.lot)+'<p>'+hint+'</p></div>';
        foot=primary('mine',icon('home')+(h.built?'My cabin · '+number(h):'Build my cabin · Free'));
      }else{
        title=mine?'My cabin':host.name+'’s cabin';
        kicker='Lamp Row · '+number(home);
        if(page==='edit'){
          title=h.built?'Decorate':'Build my cabin';
          back=h.built?'Cabin':'Row';
          top=coins;
          const offer=quote(s,p,h.built?'save':'build');
          art=scene(u.draft,h,night,page);
          if(stale(p)&&!u.confirm?.startsWith('discard')){
            info=note(offer.error);
            foot=primary('edit','Load latest design');
          }else if(u.confirm==='save'){
            const bought=Object.keys(labels).filter(k=>item(u.draft,k).cost&&!owned(h,k,item(u.draft,k)));
            info='<h3>Bring these home?</h3><ul class="lr-list">'+bought.map(k=>{
              const c=item(u.draft,k);
              return '<li>'+esc(c.name)+'<b>'+c.cost+' scrap</b></li>';
            }).join('')+'</ul>'+note(offer.error||'Pay once with your own scrap. You can use these pieces again for free.');
            foot=btn('back','Edit')+primary('save','Buy & save · '+offer.cost+' scrap',!!offer.error);
          }else if(u.confirm){
            info='<h3>Leave your changes behind?</h3>'+note('Nothing has been spent. Your preview will be lost.');
            foot=btn('discard','Discard')+primary('back','Keep editing');
          }else{
            const cost=offer.cost;
            const blocked=offer.error&&(dirty(p)||!h.built);
            info=faces()+choices(p)+note(blocked?offer.error:!h.built?'Free to build. Redecorate anytime.':
              cost?'Pay once. Keep each piece forever.':'Try any finish. Review purchases before paying.');
            foot=primary(h.built?(offer.cost?'review':'save'):'build',
              cost>p.salvage?'Short by '+(cost-p.salvage)+' scrap':!h.built?'Build cabin · Free':cost?'Review · '+cost+' scrap':'Save changes',!!offer.error);
          }
        }else{
          art=scene(home.design,home,night,page);
          top=count(home);
          if(u.confirm==='hearth'){
            const offer=quote(s,p,'hearth');
            title='Fireplace';back='Cabin';top=coins;
            info='<h3>A seat by the fire</h3><p>Rest to recover 1 energy. Once per motel day, while you’re off duty with at least 1 energy missing. Resets at midnight.</p>'+
              note(offer.error||'A permanent addition. Only your own scrap is spent. Your maximum energy stays the same.');
            foot=btn('back','Cancel')+primary('hearth','Install · '+H.hearthCost+' scrap',!!offer.error);
          }else{
            info=faces();
            if(mine){
              const offer=quote(s,p,home.hearth?'rest':'hearth');
              const rest=home.hearth?btn('rest',icon('lightning')+'Rest +1',{disabled:!!offer.error}):btn('fire','Fireplace · '+H.hearthCost+' scrap');
              info+='<div class="lr-mantel"><strong>'+(home.hearth?'By the fire':'Add a fireplace')+'</strong>'+coins+'</div>'+
                note(home.hearth?(offer.error||'Rest for 1 energy. Available again after midnight.'):'Rest for +1 energy once a day when you’re off duty.');
              foot=rest+primary('edit',icon('tool')+'Decorate');
            }else{
              info+='<ul class="lr-list lr-finds">'+(u.inside?inside:porch).map(k=>'<li>'+labels[k]+'<b>'+esc(item(home.design,k).name)+'</b></li>').join('')+'</ul>';
              const offer=quote(s,p,'star'),placed=home.stars.includes(h.lot);
              info+=note(placed?'Your wooden star hangs by the door.':offer.error||'A little thank-you. One free wooden star per neighbor’s cabin.');
              foot=btn('row','Walk the row')+primary('star',placed?'★ Star left':'☆ Leave a star',!!offer.error);
            }
          }
        }
      }
      const status=notice||u.message;
      const content=body||'<div class="lr-layout">'+art+'<div class="lr-info">'+info+'</div></div>';
      return '<div class="scrim lr-scrim'+(updating?' updating':'')+'"><section role="dialog" aria-modal="true" aria-labelledby="drawer-title" data-item="" data-panel="lamp" data-page="'+page+'" class="drawer lr-panel">'+
        '<header class="lr-head">'+btn('back',icon('chevron')+back,{cls:'lr-back'})+'<div><small>'+esc(kicker)+'</small><h2 id="drawer-title" tabindex="-1">'+esc(title)+'</h2></div>'+top+
        btn('close',icon('close'),{label:'Close Lamp Row',cls:'lr-close'})+'</header>'+
        '<div class="drawer-body lr-body">'+content+'</div><footer class="drawer-foot lr-foot">'+
        (status?'<div class="lr-result" role="'+(notice?'alert':'status')+'">'+(notice?'':icon('check'))+esc(status)+'</div>':'')+foot+'</footer></section></div>';
    }
    // Keep the underlying map, street and game shell intact while flipping
    // through swatches. A real club update still uses the full render path.
    function preview(panelNode,s,p,night,button){
      const sc=panelNode.querySelector('.lr-body').scrollTop;
      const scrim=panelNode.parentElement;
      const template=document.createElement('template');
      template.innerHTML=panel(s,p,night,true,'',false);
      const next=template.content.querySelector('.lr-panel');
      scrim.replaceChildren(next);
      next.querySelector('.lr-body').scrollTop=sc;
      const match=Array.from(next.querySelectorAll('button')).find(el=>
        el.dataset.action===button.dataset.action&&el.dataset.id===button.dataset.id);
      (match||next.querySelector('#drawer-title')).focus({preventScroll:true});
    }
    return {link,open,choose,panel,settled,enabled,preview,
      capture:root=>{if(u?.view==='row')u.lot=Street.current(root)??u.lot;},
      attach:root=>{if(u?.view==='row')Street.focus(root,u.lot);},
      pan:(root,id)=>{u.lot=Street.pan(root,Number(id))??u.lot;}};
  };
})();
