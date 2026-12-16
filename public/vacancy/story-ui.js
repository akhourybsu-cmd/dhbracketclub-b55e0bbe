// All story links open a view. Signing a reply, pledging or joining still happens there.
(() => {
  'use strict';
  const story=window.VacancyStory;
  const pictures={motel:'motel.webp',ferry:'ferry.webp',county:'county.webp',crew:'crew.webp',gate:'gate.jpg',
    register:'spare/register.webp',diner:'spare/diner.webp','mile-nine':'spare/mile-nine.webp'};
  const art=id=>'<img src="assets/'+pictures[id]+'" alt="" decoding="async">';
  const tabs=[['now','Catch up'],['stories','Stories'],['timeline','Timeline']];
  function link({icon}){
    return '<button type="button" class="story-book" data-action="story" data-id="now">'+art('register')+
      '<span><small>Motel register</small><strong>The story so far</strong><span>Catch up on choices, clues and letters</span></span>'+icon('chevron')+'</button>';
  }
  function panel(s,id,member,{esc,trigger,icon,clock}){
    const {topics,byId,reports,next,focus,opening,lead}=story.book(s,member);
    const current=Object.hasOwn(byId,id)?byId[id]:null;
    const tab=current?'stories':tabs.some(([key])=>key===id)?id:'now';
    const jump=(item,cls='btn')=>trigger(item.action,item.label,{id:item.id,cls,icon:'chevron'});
    const topic=row=>'<button type="button" class="story-folder" data-action="story" data-id="'+row.id+'">'+
      art(row.art)+'<span><strong>'+esc(row.title)+'</strong><small>'+esc(row.status)+'</small></span>'+icon('chevron')+'</button>';
    const banner=(image,label,title,line)=>'<div class="story-cover">'+art(image)+'<div><small>'+esc(label)+'</small><h3>'+esc(title)+'</h3></div></div>'+
      '<p class="story-lead">'+esc(line)+'</p>';
    const report=r=>{
      const section=byId[story.category(r)]?.title||'Motel';
      const result=window.VacancyBriefing.crossing(r)==='Failure'?'Survivor stranded':r.outcome;
      return '<button type="button" class="story-event" data-action="report" data-id="'+esc(r.id)+'"><span><small>'+esc(clock(r.minute))+
        '</small><strong>'+esc(r.title)+'</strong><span>'+esc(section)+' · '+esc(result)+'</span></span>'+icon('chevron')+'</button>';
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
    }else if(tab==='stories'){
      body='<div class="story-folders">'+topics.map(topic).join('')+'</div>';
    }else if(tab==='timeline'){
      body='<p class="story-caption">Newest first, from the last 120 reports. Repeated chores appear once. Find older letters and decisions under Stories.</p>'+
        (reports.length?'<div class="story-events">'+reports.map(report).join('')+'</div>':
          '<p class="story-blank">Your first shift will go here.</p>');
    }else{
      const latest=reports[0];
      const north=byId.north;
      const start=byId.motel.entries[0];
      body=banner(opening?'motel':focus.art,'Day '+window.ColonyEngine.day(s.minute,s)+' · '+(opening?'From the register':focus.title),
        opening?start.title:focus.status,opening?start.lines[0]:lead)+
        (opening?'<p class="story-bridge">'+esc(lead)+'</p>':'')+
        (latest?'<div class="story-recent"><h3>Last entry</h3>'+report(latest)+
          '<p class="story-bridge">'+esc(story.report(latest,s))+'</p></div>':'')+
        '<div class="story-folders">'+topic(focus)+(north&&focus!==north?topic(north):focus!==byId.motel?topic(byId.motel):'')+'</div>';
      foot=jump(next);
    }
    return {kicker:'Journal · Story log',title:'The story so far',tabs:chapterTabs,body,foot};
  }
  window.VacancyStoryUI={link,panel};
})();
