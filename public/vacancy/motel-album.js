// The depot ledger outlives the report feed. Read the original key numbers
// and signatures, even when their owners have left or passed on a room.
(() => {
  'use strict';
  const W=window.VacancyWorld;
  const M=window.VacancyMap;
  const plan=(s,p)=>W.roadSign(s,p?.id,window.ColonyEngine.availableSupplies(s));
  const face=s=>'<svg aria-hidden="true" viewBox="0 0 270 100">'+M.signFace(M.signStage(s))+'</svg>';
  const count=q=>q.payments.length+' of '+q.total/q.cost+' receipts';
  function link(s){
    const q=plan(s);
    if(!q.visible)return '';
    return '<button type="button" class="keepsake-link" data-action="keepsake" data-id="'+(q.done?'lights':'book')+'">'+
      face(s)+'<span><b>'+(q.done?'The night it lit up':'The roadside sign')+'</b><small>'+
      (q.done?'Replay · Signed by the crew':count(q)+' · Bob’s depot')+'</small></span></button>';
  }

  // Revisit this scene in any order without mutating reports or marks read.
  const pages=[
    ['lights','Two short taps','neon',[
      'The letters blink on. A driver gives two short taps on the horn. Bob waves until the taillights disappear.',
      'Then, from the kitchen, two taps back.'
    ]],
    ['kitchen','A wooden spoon','diner',[
      'The boy from the bridge is standing on a chair, wooden spoon in hand. His mother ducks as he swings. He hits the rim of the soup pot again.',
      '“Now they know we heard them,” he says.'
    ]],
    ['counter','The first shift list','office',[
      'In the morning Bob brings the old NO VACANCY sign down from the office wall. There’s a little room left under the first shift list.',
      'He writes down the boy’s name. Beside it, in the column for duties, he prints WELCOME.'
    ]]
  ];
  function panel(s,p,id,{esc,trigger,icon,clock}){
    const q=plan(s,p);
    const i=q.done?pages.findIndex(([key])=>key===id):-1;
    const turn=(key,title)=>trigger('keepsake',title,{id:key,icon:'book'});
    if(i>=0){
      const [key,title,photo,paragraphs]=pages[i];
      const scene=i===0?'<div data-street-scene="Motel office" aria-hidden="true"></div>':
        '<img alt="" src="assets/sites/'+photo+'.webp">';
      const prev=i?trigger('keepsake','Previous',{id:pages[i-1][0],cls:'btn secondary'}):'';
      const next=i===pages.length-1?turn('book','Signed receipts'):turn(pages[i+1][0],'Turn page');
      return {kicker:'The night it lit up · '+(i+1)+' / '+pages.length,title,
        body:'<article class="keepsake-print"><div class="keepsake-scene" data-print="'+key+'">'+scene+
          '</div>'+paragraphs.map(line=>'<p>'+esc(line)+'</p>').join('')+'</article>',foot:prev+next};
    }

    const receipts=q.payments.map(row=>'<li><span><b>'+esc(row.choice)+'</b><small>'+esc(clock(row.minute))+
      '</small></span><em>'+esc(W.signedBy(row,p)||'Signature missing')+'</em></li>').join('');
    const stopped=s.colony.displaced;
    const hint=q.done?'Bob kept the receipts in the suitcase the letters came in.':
      'Each signature pays for one repair. The motel keeps the sign even if you move. It gives no bonuses.';
    const review=q.done?turn('lights','Replay the night'):stopped?
      trigger('mission','Find shelter',{id:'resettle',icon:'home'}):
      trigger('sign-project','See work at Bob’s depot',{icon:'tool'});
    return {kicker:'Bob’s depot · '+count(q),title:'The roadside sign',
      body:'<section class="keepsake-ledger">'+face(s)+'<p>'+hint+'</p>'+
        (receipts?'<ol aria-label="Sign repairs">'+receipts+'</ol>':'')+
        (q.done?'':'<p><b>Next · '+esc(q.next)+'</b> · '+q.cost+' shared supplies</p>'+
          (q.reason?'<p>'+esc(q.reason)+'</p>':''))+'</section>',foot:review};
  }
  window.VacancyAlbum={link,panel,scenes:(s,p)=>plan(s,p).done?pages:[]};
})();
