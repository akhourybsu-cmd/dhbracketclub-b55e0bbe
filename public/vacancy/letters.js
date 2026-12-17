// The desk sorts mail from existing receipts. Shared records have no reliable
// author ID. Only the current survivor's North Road card can receive private mail.
(() => {
  'use strict';
  const {chapter,homecoming,inn}=window.VacancySpareData;
  const note=(id,from,title,about,...lines)=>({id,from,title,about,lines:lines.filter(Boolean)});

  // The first conversation, not the ballot. Even a close friend of Della's
  // can belong to a motel that shut its gate.
  function dellasReply(me){
    switch(me.answer){
      case 'listen':return 'I told Eddie somebody had asked who needed a room and I’d given them his name. He made a great fuss. Then he wanted to know if I’d spelled it right.';
      case 'terms':return me.swaps?
        'I still have the stub from our first trade. I’ve written the weights on it twice, once the way you do it and once the way I do. They come out the same.':
        'I put an empty crate on either side of the counter, like we talked about. Now even the little ones know where to put things. This morning I found a marble in each.';
      case 'demand':return me.apology?
        'I read your apology out to Eddie. He wanted to know if I’d changed my mind about the names. I said no. I’d changed my mind about you.':
        'You asked for their names. A woman once told me hers and then stood there while I wrote it down. I still remember how she watched the pen. That’s why I said no.';
      case 'count':return 'Eddie and I counted the seats again. He left one out. I said I knew about the spring. “No,” he said. “This time it’s mine.” He keeps forgetting he can ride too.';
      case 'times':return 'I used to set the kitchen clock by the first bus. After you showed me that second punch on the ticket, I took the clock down. I set it by the ferry now.';
      case 'bench':return 'I was waiting at the lay-by when a fellow sat down beside me. He said he’d always wondered who went to the trouble of moving that heavy bench. I let him think I did it myself.';
      case 'peel':return 'I tried lifting the backs off a few more fares the way you did. On the third one I found a little sum in pencil. My father worked out his whole week’s pay on the back of a ticket.';
      case 'wait':return 'I called the driver’s widow on Friday. We sat with our phones to our ears for a long time. Then she said, “Stay there a minute. I want you to hear the baby laugh.”';
    }
  }

  function personal(s,p){
    if(!window.VacancySpareUI.enabled(s,p)||!s.north?.ending)return [];
    const me=p.north;
    if(!me)return [];
    const letters=[];
    const answer=chapter.answers.find(a=>a.id===me.answer);
    if(answer){
      letters.push(note('della','Della Shaw','The first thing you said','At Marigold you said, “'+answer.line+'”',
        dellasReply(me),me.trust===2?'About breakfast. Come early. I’m better company before the first pot runs out.':''));
    }
    const aid=me.aid;
    if(answer&&aid&&['food','water'].includes(aid.crate)){
      const crate='crate of '+aid.crate;
      if(aid.status==='delivered'){
        letters.push(note('marta','Marta','On the packing slip','You brought Marta a '+crate+'.',
          aid.crate==='food'?'A boy kept the heel of that loaf in his pocket for his dad. When they found each other, his dad broke it in half and handed a piece right back.':
            'That little girl with the bottle cap went right to the end of the line. Then she walked all the way back for me. I’d been counting everybody else.'));
      }else if(aid.status==='broken'){
        const apologized=me.apology&&me.answer!=='demand';
        letters.push(note('marta','Marta','Pencil marks','You took back the '+crate+' you’d set aside.',
          apologized?'I had to rub a hole in the paper to get the sums right. Your apology’s pasted over it. I can write on that page again.':
            'We divided it all again. If you’re ever keeping the book, here’s a trick. Write promises down the left side. Add up the right side. That’s the stuff you can touch.'));
      }else if(aid.status==='returned'){
        letters.push(note('marta','Bob','Still on the counter','The vote ended before you could deliver your '+crate+'.',
          'I put the crate back with your things. Found your name on the slip after the last bus had gone. Sorry I missed you.'));
      }
    }
    if(me.matched){
      const sender={
        allied:['Della Shaw','The window','You matched the blue stitching.',
          'The boy who sleeps by the diner window’s been turning the marigolds every morning. He wants to see if he can get one to look in.'],
        wary:['Nell Ward','Lost and found','You traced the blue slip.',
          'A woman came up to my counter today with both arms full of coats. She’d been a seamstress at the market. “See this stitch?” she said. “I can tell you who I took it in for.”'],
        hostile:['Eddie','On the last page','You found the note beside the motel’s entry.',
          me.relief?'Your letter reached the gym. I read it on the bottom bleacher, where people come to sit when they want a word out of earshot. I’ve kept the seat beside me free.':
            'I went to rub out that line about the room we held for you. Then I remembered a night I was late and somebody held the ferry. I’ll leave it in.']
      }[s.north.ending];
      if(sender)letters.push(note('clue',...sender));
    }
    return letters;
  }

  // The three bar decisions survive relocation. A new passenger list, in
  // contrast, replaces the previous list and can be waiting on a fresh choice.
  function county(t){
    const letters=[];
    if(t.passbook==='return')letters.push(note('list-return','The ferryman','A clean page','The motel returned the last passenger list.',
      'Found a schoolboy copying the names off the list. I asked him what for. He said he wanted a job on the boat. So I turned the page and taught him to draw the river.'));
    if(t.passbook==='keep')letters.push(note('list-keep','The ferryman','Where the book went','The motel kept the last passenger list.',
      'A woman came down to ask which crossing her brother took. I could tell her what the weather was doing that day. I had to send her to you for the rest.'));
    const read=(id,kind,from,title,about,body)=>{
      if(t.decisions[id]!==kind)return;
      letters.push(note(id,from,title,about,body));
    };
    read('enclave-0','favor','Eddie Knox at Vale’s','The returns hatch','The crew delivered the manager’s envelope sealed.',
      'We tried an experiment at closing. I put a letter through the hatch with just THE MOTEL on the front. If you’re reading this, you’re in the delivery book for good.');
    read('enclave-0','stock','Eddie Knox at Vale’s','The returns hatch','The crew opened the envelope for the map inside.',
      'Somebody slid an empty envelope back through the hatch. The clerk weighed it, took a little road map off the rack and weighed that too. She’s been looking out the window ever since.');
    read('insurgent-0','favor','A pilot at Soundings','The bend below the mill','The crew took the pilots’ names out of the tide log.',
      'There was a whole thumb’s width of paper where my name used to be. Enough to draw the two rocks below the mill and the little bit of river you can still get a boat through.');
    read('insurgent-0','stock','A pilot at Soundings','The bend below the mill','The crew traded the tide log with the pilots’ names still in it.',
      'A patrolman on the landing called me by the name my mother used. For half a second I turned around smiling. Then I remembered where he’d got it.');
    read('bandit-0','favor','The driver at the toll gate','Both copies','The crew gave both receipts to the drivers.',
      'The driver behind me saw those two slips on the booth and got out to read them. By the time he got back in his cab he’d taught the whole line to ask for a receipt.');
    read('bandit-0','stock','The driver at the toll gate','Both copies','The crew sold the receipts to the toll office.',
      'I went back for a copy. The girl at the window told me I’d only been through once. I said that was exactly what I’d been trying to tell her.');
    return letters;
  }

  function roadMail(s,p){
    if(!window.VacancySpareUI.enabled(s,p))return [];
    const active=window.VacancyNorth.isOpen(s);
    if(!s.north?.ending&&!(active&&p.north?.answer))return [];
    return homecoming.middle.filter(row=>s.north.mail?.[row.id]<=s.minute).map(row=>{
      const answered=p.north?.letters?.[row.id]!=null;
      return {id:row.id,title:row.label,from:row.voice,answered,canReply:active&&!answered};
    });
  }

  function read(s,p){
    const c=s.colony;
    const shared=county(c.town);
    if(window.VacancySpareUI.enabled(s,p))for(const row of s.stays.signed){
      const reply=window.VacancyStaysUI.letterBack(row);
      const guest=inn.stays.find(stay=>stay.id===row.id);
      if(reply&&guest)shared.push(note('guest-'+row.id,reply.from,guest.title,
        'The motel replied, “'+guest.answers[row.choice][0]+'”',reply.body));
    }
    if(c.settlement>1)shared.push(note('move','Bob','A forwarding address','The crew found a new stretch of dry rooms.',
      'I went back for the sign. Somebody had already been there with a piece of chalk. They’d drawn an arrow and written OUR PLACE at the other end.'));
    if(c.van)shared.push(note('van','The night cook','Two headlamps','The crew got the supply van running.',
      'The first time I heard that motor I put out two extra bowls by mistake. Used to be I could tell how many were coming to supper by the sound of a car in the lot.'));
    if(c.lastHaul!=null)shared.push(note('pail','Bob','The good pail','The crew brought in clean water from the cistern.',
      'Keep the pail with the bent handle for the diner. The boy can carry it with both hands. Yesterday he made it all the way to the stove without spilling a drop. He made me watch him do it again.'));
    return {mine:personal(s,p),shared,road:roadMail(s,p)};
  }

  window.VacancyLetters={read,county};
})();
