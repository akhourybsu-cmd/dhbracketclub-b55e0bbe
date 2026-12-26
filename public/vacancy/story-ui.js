// All story links open a view. Signing a reply, pledging or joining still happens there.
(() => {
  'use strict';
  const story=window.VacancyStory;
  const pictures={motel:'motel.webp',ferry:'ferry.webp',county:'county.webp',crew:'crew.webp',gate:'gate.jpg',
    register:'spare/register.webp',diner:'spare/diner.webp','mile-nine':'spare/mile-nine.webp'};
  const art=id=>'<img src="assets/'+pictures[id]+'" alt="" decoding="async">';
  const folderTabs=[['now','Catch up'],['stories','Stories'],['timeline','Timeline']];
  // One office postmark throughout the register. No date is inferred for old letters.
  const postmark='<svg class="story-postmark" viewBox="0 0 86 52" fill="none" stroke="currentColor" aria-hidden="true">'+
    '<circle cx="58" cy="26" r="24" stroke-width="2"/><circle cx="58" cy="26" r="21"/>'+
    '<path d="M40 20h36M40 32h36M44 25H34C20 25 18 19 2 22M38 31C21 32 16 25 3 29M39 17C21 18 16 11 3 15M54 13h8m-8 26h8"/>'+
    '<text x="58" y="29.5" text-anchor="middle" fill="currentColor" stroke="none">MOTEL</text></svg>';
  const envelope='<svg viewBox="0 0 56 44" class="mail-art" aria-hidden="true">'+
    '<path d="M4 10 49 5l4 32-45 5Z" fill="#a67944" stroke="#402b1a"/>'+
    '<g stroke="#62472c" stroke-linejoin="round"><rect x="2" y="7" width="49" height="31" rx="2" fill="#ead1a2"/>'+
    '<path d="m3 37 21-18h5l21 18" fill="#f8e1b4"/><path d="m2 8 23 18h3L51 8" fill="#fff0c8"/>'+
    '<circle cx="26.5" cy="24" r="6" fill="#ad422e"/><path d="M24 22h5m-5 2h4m-4 2h3" stroke="#ffc87e"/></g></svg>';
  function mailLink(s,p,icon){
    const {mine,shared,road}=window.VacancyLetters.read(s,p);
    if(!mine.length&&!shared.length&&!road.length)return '';
    const waiting=road.filter(row=>row.canReply).length;
    const count=[waiting?waiting+' awaiting reply':road.length&&road.length+' from North Road',
      mine.length&&mine.length+' under your key',shared.length&&shared.length+' for the motel'].filter(Boolean);
    return '<button type="button" class="mail-link" data-action="story" data-id="letters">'+envelope+
      '<span><strong>Letters</strong><small>'+count.join(' · ')+'</small></span>'+icon('chevron')+'</button>';
  }
  function mailPages(mail,focus,esc,icon,deadline){
    const groups=[['Under your key',mail.mine],['For the motel',mail.shared]];
    const selected=[...mail.mine,...mail.shared].find(note=>note.id===focus);
    if(focus&&!selected){
      if(focus.startsWith('list-'))return '<p class="story-blank">A newer passenger list has come in. Check County leads for the latest entry.</p>'+
        '<button class="btn" data-action="story" data-id="county">Open County leads</button>';
      return '<p class="story-blank">The clerk has no copy of this letter under your key.</p>';
    }
    const first=selected||mail.mine[0]||mail.shared[0];
    if(!first&&!mail.road.length)return '<p class="story-blank">There are no letters at the desk right now.</p>';
    const pending=mail.road.some(row=>row.canReply);
    const road=mail.road.length?'<section class="story-stack mail-stack road-mail"><h3>North Road</h3>'+
      (pending?'<p class="story-caption">Reply by '+esc(deadline)+'. Writing back is free and won’t change your vote.</p>':'')+
      mail.road.map(row=>'<button type="button" class="story-event" data-action="road-page" data-id="mail:'+row.id+'">'+
        '<span><small>'+esc(row.from)+'</small><strong>'+esc(row.title)+'</strong><span>'+
        (row.canReply?'Read and reply':row.answered?'Read your reply':'Filed without a reply')+'</span></span>'+icon('chevron')+'</button>').join('')+
      '</section>':'';
    function page(note){
      return '<details class="story-page mail-note" data-project="letter-'+esc(note.id)+'"'+(note===first?' open':'')+'>'+
        '<summary>'+envelope+'<span><small>'+esc(note.from)+'</small><strong>'+esc(note.title)+'</strong></span>'+icon('chevron')+'</summary>'+
        '<div>'+postmark+'<small class="mail-about">'+esc(note.about)+'</small>'+
        note.lines.map(line=>'<p>'+esc(line)+'</p>').join('')+'<p class="mail-signed">— '+esc(note.from)+'</p></div></details>';
    }
    if(selected&&mail.shared.includes(selected))groups.reverse();
    const filed=groups.map(([name,letters])=>{
      if(!letters.length)return '';
      const rows=letters.includes(selected)?[selected,...letters.filter(l=>l!==selected)]:letters;
      return '<section class="story-stack mail-stack"><h3>'+name+'</h3>'+rows.map(page).join('')+'</section>';
    }).join('');
    return pending&&!selected?road+filed:filed+road;
  }
  function link(now,{icon,esc}){
    return '<button type="button" class="story-book" data-action="story" data-id="now">'+
      '<span><strong>The story so far</strong><span><small>Next</small> '+esc(now.title)+'</span></span>'+icon('chevron')+'</button>';
  }
  function sign(now,{icon,esc}){
    return '<button type="button" class="story-sign" data-action="story" data-id="now">'+icon('book')+
      '<strong>Where next?</strong><span>'+esc(now.title)+'</span>'+icon('chevron')+'</button>';
  }
  function panel(s,id,member,{esc,trigger,icon,clock}){
    const {topics,byId,reports,opening}=story.book(s,member);
    const player=s.survivors.find(v=>v.id===member);
    const mail=window.VacancyLetters.read(s,player);
    const hasMail=!!(mail.mine.length||mail.shared.length||mail.road.length);
    const readingLetter=id?.startsWith('letters/');
    const tabs=hasMail||id==='letters'||readingLetter?[...folderTabs,['letters','Letters']]:folderTabs;
    const current=Object.hasOwn(byId,id)?byId[id]:null;
    const tab=current?'stories':readingLetter?'letters':tabs.some(([key])=>key===id)?id:'now';
    const jump=(item,cls='btn')=>trigger(item.action,item.label,{id:item.id,cls,icon:'chevron'});
    const topic=row=>'<button type="button" class="story-folder" data-action="story" data-id="'+row.id+'">'+
      art(row.art)+'<span><strong>'+esc(row.title)+'</strong><small>'+esc(row.status)+'</small></span>'+icon('chevron')+'</button>';
    const banner=(image,label,title,line)=>'<div class="story-cover">'+art(image)+'<div><small>'+esc(label)+'</small><h3>'+esc(title)+'</h3></div></div>'+
      '<p class="story-lead">'+esc(line)+'</p>';
    const pending=window.MotelReturns.pending(s,player);
    const waiting=new Set(pending.map(r=>r.id));
    const report=(r,illustrated=false)=>{
      const section=byId[story.category(r)]||byId.motel;
      const result=window.MotelReturns.closedNotice(s,r)||(window.VacancyBriefing.crossing(r)==='Failure'?'Survivor stranded':r.outcome);
      return '<button type="button" class="story-event" data-action="report" data-id="'+esc(r.id)+'">'+
        (illustrated?art(section.art):'')+
        '<span><small>'+esc(clock(r.minute))+(waiting.has(r.id)?' · New':'')+
        '</small><strong>'+esc(r.title)+'</strong><span>'+esc(section.title)+' · '+esc(result)+'</span></span>'+icon('chevron')+'</button>';
    };
    const read=(entry,i)=>{
      // Timed refreshes may add another page. Keep disclosures by their identity, not their position.
      const key='story-'+current.id+'-'+entry.label+'-'+entry.title;
      const body=entry.lines.map(text=>'<p>'+esc(text)+'</p>').join('')+(entry.go?jump(entry.go,'btn secondary'):'');
      return '<details class="project story-page" data-project="'+esc(key)+'"'+(i===0&&!entry.sealed?' open':'')+
        '><summary><span><small>'+esc(entry.label)+'</small><strong>'+esc(entry.title)+'</strong></span>'+icon('chevron')+'</summary>'+
        '<div>'+body+'</div></details>';
    };
    const chapterTabs='<div class="motel-tabs story-tabs" role="group" aria-label="Story log">'+tabs.map(([key,label])=>
      '<button type="button" data-action="story" data-id="'+key+'" aria-pressed="'+(tab===key)+'">'+label+'</button>').join('')+'</div>';
    let body,foot='';
    if(current){
      const copy=current.entries.map(read).join('');
      body=banner(current.art,current.status,current.title,current.lead)+
        (copy?'<div class="story-stack">'+copy+'</div>':'<p class="story-blank">The first entry will go here.</p>');
      foot=jump(current.next);
    }else if(tab==='letters'){
      body=mailPages(mail,id.split('/')[1],esc,icon,s.north?.deadline?clock(s.north.deadline):'');
    }else if(tab==='stories'){
      body='<div class="story-folders">'+topics.map(topic).join('')+'</div>';
    }else if(tab==='timeline'){
      body='<p class="story-caption">Highlights from the last 120 reports, newest first. Routine shifts appear once. Earlier decisions stay in Stories.</p>'+
        (reports.length?window.MotelReturns.grouped(s,reports,r=>report(r),waiting,icon,true):
          s.reports.length?'<p class="story-blank">No story entries in the latest reports. The Journal still has the shift records.</p>':
          '<p class="story-blank">Your first shift will go here.</p>')+
        (reports.length<s.reports.length?trigger('nav','All shift reports',{id:'journal',icon:'journal',cls:'btn secondary'}):'');
    }else{
      // The story intentionally filters routine shifts. An unread handover
      // can still contain those shifts or an older slip held under this key.
      const latest=reports.find(r=>!window.MotelReturns.closedNotice(s,r));
      const inbox=pending.length?trigger('dispatches','Review '+pending.length+' unread '+(pending.length===1?'report':'reports'),
        {id:pending[0].id,icon:'journal',cls:'btn secondary story-inbox'}):'';
      const {now,also}=window.VacancyGuidance.plan(s,player);
      const focus=byId[now.topic];
      const start=byId.motel.entries[0];
      const first=opening&&now.topic==='motel'&&(!player||!player.lastActive)&&!Object.keys(s.runs).length;
      const day='Day '+window.ColonyEngine.day(s.minute,s);
      const context=also?'<section class="story-other"><small>Also · '+esc(also.label)+'</small><h3>'+esc(also.title)+'</h3>'+
        '<p class="story-bridge">'+esc(also.why)+'</p>'+jump(also.next,'btn secondary')+'</section>':'';
      body=banner(first?'motel':focus.art,day+' · '+(first?'From the register':now.label),
        first?start.title:now.title,first?start.lines[0]:now.why)+
        (first&&start.lines.length>1?'<button type="button" class="story-continue" data-action="story" data-id="motel">'+
          icon('book')+'Read the rest of “'+esc(start.title)+'”'+icon('chevron')+'</button>':'')+
        (first?'<div class="story-first"><small>First shift</small><h3>'+esc(now.title)+'</h3><p class="story-bridge">'+esc(now.why)+'</p></div>':'')+
        inbox+context+
        (latest?'<section class="story-recent"><h3>Latest story</h3>'+report(latest,true)+
          '<p class="story-bridge">'+esc(story.report(latest,s))+'</p></section>':'')+
        '<div class="story-folders">'+topic(focus)+(also&&also.topic!==now.topic?topic(byId[also.topic]):focus!==byId.motel?topic(byId.motel):'')+'</div>';
      foot=jump(now.next);
    }
    return {kicker:'Journal · Story log',title:'The story so far',tabs:chapterTabs,body,foot};
  }
  window.VacancyStoryUI={link,sign,panel,mailLink};
})();
