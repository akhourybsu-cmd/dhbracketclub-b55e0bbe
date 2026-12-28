// Keep one history stop for the open drawer. Never serialize a form, a
// command or its receipt in session history. Rebuild from the current save.
(() => {
  'use strict';
  window.VacancyTrail = ({root,ui,render,close,reading,locked}) => {
    const parents=[];
    const preview=new Set(['mission','game-menu','walk-nav','walk-service','ledger','place','guide','recommendations','requests','story','clock','line',
      'album','keepsake','freight','report','character','register','dispatches','spare','raids','raid-path','desk']);
    let pending=false;
    const marker='vacancyPanel';
    const hasStop=()=>history.state?.[marker]===true;
    function sync(){
      if(!ui.drawer)parents.length=0;
      if(pending||window.parent===window)return;
      try{
        if(ui.drawer&&!hasStop())history.pushState({[marker]:true},'');
        else if(!ui.drawer&&hasStop()){
          pending=true;
          history.back();
        }
      }catch{
        // Embedded browsers may disable History. Close and Escape still work.
        pending=false;
      }
    }
    function before(kind,id){
      const prev=ui.drawer;
      if(!prev||kind===prev.kind||!preview.has(prev.kind))return;
      if(prev.kind==='mission'&&kind!=='character')return;
      const top=parents.at(-1);
      if(top?.drawer.kind===kind&&top.drawer.id===id){
        parents.pop();
        return;
      }
      const body=root.querySelector('.drawer-body');
      if(!body)return;
      const {action,id:target}=document.activeElement?.dataset||{};
      parents.push({
        drawer:{...prev},spare:ui.spare,packOpen:ui.packOpen,find:ui.find,role:ui.role,
        scroll:body.scrollTop,outer:body.parentElement.scrollTop,action,target,
        expanded:[...body.querySelectorAll('details[open]')].map(el=>el.dataset.project||el.dataset.section).filter(Boolean)
      });
      if(parents.length>8)parents.shift();
    }
    function back(){
      if(!ui.drawer||locked()){sync();return;}
      if(ui.drawer.kind==='lamp'&&root.querySelector('.lr-panel:not([data-page="row"]) .lr-back')){
        root.querySelector('.lr-back').click();
        return;
      }
      if(ui.drawer.reel?.wide){
        root.querySelector('.travel-full [data-id="back"]').click();
        return;
      }
      if(ui.drawer.inspect&&root.querySelector('.inspect-site')){
        root.querySelector('.inspect-site').click();
        return;
      }
      if(ui.drawer.kind==='walk-service'&&(ui.drawer.order||ui.drawer.receipt)){
        root.querySelector('[data-action="walk-shelf"]').click();
        return;
      }
      if(ui.drawer.expandedStation&&root.querySelector('[data-action="walk-collapse"]')){
        root.querySelector('[data-action="walk-collapse"]').click();
        return;
      }
      const previous=parents.pop();
      if(!previous){close();return;}
      reading();
      ui.drawer=previous.drawer;
      ui.spare=previous.spare;
      ui.packOpen=previous.packOpen;
      ui.find=previous.find;
      ui.role=previous.role||'';
      ui.packAdded=ui.toast=ui.notice=ui.pendingMission=ui.replacing='';
      ui.returnPage=ui.draft=null;
      render();
      const body=root.querySelector('.drawer-body');
      if(!body)return;
      for(const d of body.querySelectorAll('details[data-project],details[data-section]')){
        d.open=previous.expanded.includes(d.dataset.project||d.dataset.section);
      }
      body.scrollTop=previous.scroll;
      body.parentElement.scrollTop=previous.outer;
      const link=[...body.parentElement.querySelectorAll('button[data-action]:not(:disabled)')]
        .find(el=>el.dataset.action===previous.action&&el.dataset.id===previous.target);
      (link||document.getElementById('drawer-title'))?.focus({preventScroll:true});
    }
    window.addEventListener('popstate',()=>{
      if(pending){pending=false;sync();return;}
      if(!hasStop()&&ui.drawer)back();
    });
    return {before,back,sync,parent:()=>parents.at(-1)?.drawer,nested:()=>parents.length>0,clear:()=>{parents.length=0;}};
  };
})();
