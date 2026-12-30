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
    // Preserve both open and closed notes. Some guides open their first
    // chapter by default, and a club refresh can reorder or remove entries.
    function notes(body){
      const result=new Map();
      for(const el of body.querySelectorAll('details')){
        const key=el.dataset.project?'project/'+el.dataset.project:el.dataset.section?'section/'+el.dataset.section:
          'note/'+el.querySelector(':scope > summary')?.textContent.trim();
        // A repeated caption isn't an identity. Don't expand a different
        // worker's note on the strength of a matching title.
        result.set(key,result.has(key)?null:el);
      }
      return result;
    }
    function remember(body){
      const saved=new Map();
      for(const [key,node] of notes(body))if(node)saved.set(key,{open:node.open,focused:node.firstElementChild===document.activeElement});
      return saved;
    }
    function restore(body,saved){
      for(const [key,node] of notes(body)){
        const row=saved.get(key);
        if(!node||!row)continue;
        node.open=row.open;
        if(row.focused)node.firstElementChild?.focus({preventScroll:true});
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
      const title=root.querySelector('#drawer-title')?.textContent;
      parents.push({
        drawer:{...prev},spare:ui.spare,packOpen:ui.packOpen,find:ui.find,role:ui.role,
        scroll:body.scrollTop,outer:body.parentElement.scrollTop,action,target,
        title,expanded:remember(body)
      });
      if(parents.length>8)parents.shift();
    }
    function back(){
      if(!ui.drawer||locked()){sync();return;}
      const local=root.querySelector('.drawer-head .menu-return,.drawer-foot .raid-directory');
      if(local){local.click();return;}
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
      toParent();
    }
    // A named return link goes straight to the place it advertises.
    // Escape and device Back also step through local previews first.
    function toParent(){
      if(!ui.drawer||locked()){sync();return;}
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
      restore(body,previous.expanded);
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
    return {before,back,toParent,sync,remember,restore,title:()=>parents.at(-1)?.title,parent:()=>parents.at(-1)?.drawer,nested:()=>parents.length>0,clear:()=>{parents.length=0;}};
  };
})();
