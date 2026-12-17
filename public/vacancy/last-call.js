// Reading copies for the motel desk. Derive every personal page from the
// member's own signed record. Only the yard files belong to the whole club.
(() => {
  'use strict';
  const {chapter,homecoming,tune}=window.VacancySpareData;

  const prologue=[
    'The woman at the counter had a little boy asleep on her shoulder. “Are you full?” she whispered. Bob took his own key off the hook.',
    'She’d carried him all the way from the bridge. Even after she laid him on the bed she stood there for a while, rocking from foot to foot.',
    '“I can pay you Friday,” she said.',
    '“Can you make soup?”',
    'By morning the river had taken down the power lines. The woman had found a pot big enough for everybody. Bob turned the NO VACANCY sign over and wrote the first shift list on the back.'
  ];
  const county=[
    'The first time you see a dead man walk, he’s carrying an umbrella into Vale’s department store. He sets it on the returns counter, waits a moment, picks it up again and goes back out into the rain.',
    'By closing time you’ve seen him do it four times.',
    '“Watch where he puts his feet,” Bob says. “That sidewalk’s still good all the way down to the ferry.”',
    'That’s how you learn Bellwether. Some of the dead keep their old hours. Some of the living will sell you a dry crossing and collect the toll again on your way home.'
  ];
  const key=[
    'Your first night, the room key catches halfway round. Bob shows you how to lift the door by the knob.',
    '“If the water comes up again, who wakes everybody?” you ask.',
    'He hands you the flashlight.',
    'At midnight Bob brings a plate out to the people on watch. He finds you on the steps, shining the light on the high-water mark. You trade him the flashlight for a pencil and put your name down for tomorrow.'
  ];
  const between={
    table:'There’s flour in the fold. On the back somebody has kept a tally.',
    carbon:'Inez has traced the holes in the ticket along the margin. One round, one square.',
    still:'The paper is stiff where it got wet. Along the bottom edge, Della has drawn the path out of the nursery.'
  };
  const decisionBridge='At noon Inez rang the nursery with the decision. The next call came six hours later. On the clerk’s tape you hear two bells from the lay-by, then Della’s voice.';
  const walk=[
    'Eddie tells you what happened just before the bus reached the lay-by. He saw it take the bend below the nursery without slowing. In nineteen years on that road he’d never made the turn without touching the brake.',
    'Eddie ran to warn Della. She got the families out through the gaps where they’d lifted the panes. Two night workers went back to shut off the heat in the potting shed.'
  ];
  const vigil='The two who went back were Sal Finch and Ada Pike. At closing time they used to leave a flat of bruised tomatoes by the road. For a long time afterward people still pulled over there.';
  const yardLead='At the fence the clerk holds his recorder up to the dispatch loudspeaker. Two bells, just like the ones at the lay-by.';

  function marta(me){
    const aid=me.aid;
    if(!aid)return '';
    if(aid.status==='delivered')return aid.crate==='water'?
      'Marta saved the last bottle of your water for the walk. A little girl went down the line pouring a capful into every outstretched hand.':
      'Marta passed your food down the line. The heel of a loaf made the whole trip in a boy’s pocket. He was saving it for his dad.';
    if(aid.status==='returned')return 'Your crate was still under the counter when the vote closed. Bob put it back with your things. The space for Marta’s signature stayed empty.';
    // A demand closes the counter. In that branch the only apology was
    // already spent reopening it, before this crate could be pledged.
    if(aid.status==='broken')return me.apology&&me.answer!=='demand'?
      'Marta tucked your apology into the empty space on her packing list. “I’m glad you wrote,” she said.':
      'Marta drew a line through the crate you took back and divided the rest again. This time she did the sums in pencil.';
    return '';
  }

  // Each first conversation has a consequence beyond the original note
  // filed at the vote. A late arrival never inherits somebody else's reply.
  function correspondence(me){
    switch(me.answer){
      case 'listen':return 'Below Della’s writing on the photograph, Eddie has added a line. “Gave the cot to the little one. She’d been sleeping in her coat.”';
      case 'terms':return 'Della’s price list comes wrapped around two apples. Beside the total she’s written “One each.”';
      case 'demand':return me.apology?
        'Della sends your apology back with a phone number in the margin. “It’s mine. If you need to find somebody, start with me.”':
        'The strip of paper still covers every name. At the bottom Della has written “Eight families, all accounted for.”';
      case 'count':return 'Eddie sends you the spring from the bad seat on his morning bus. “You can count that one now.”';
      case 'times':return 'Eddie opens his brass punch and looks at the little round tooth. “I’ve been checking that damn thing every morning.”';
      case 'bench':return 'The woman at the lay-by comes back with a tin of paint. The brick under the bench is the same blue as the legs now.';
      case 'peel':return 'Your strip of paper fits the blank on the route map. Inez glues it down and puts a dictionary on it overnight.';
      case 'wait':return 'The evening driver’s widow calls. “Della says you don’t mind if I take a minute.” You pull up a chair.';
      default:return null;
    }
  }

  function letter(me){
    const post=me.letters||{};
    return [
      post.table===0?'Della has changed your pancake recipe again. Under “Twelve, if you watch them” she’s added “Watch Eddie.”':
        post.table===1?'Your plate is waiting in the diner. The tape with your name on it survived the washing up.':'',
      post.carbon===0?'The register falls open at the ticket. The two halves of the coffee ring meet.':
        post.carbon===1?'Inez still carries the fare in the blue pail. She’s lined the bottom with wax paper.':'',
      post.still===0?'The seedling on the radio has put out a second leaf. You turn the cup a little so both get the sun.':
        post.still===1?'You unfold Della’s strip of till paper. Eight marks. Beside each one, you put a small tick.':'',
      marta(me)
    ].filter(Boolean);
  }

  function afterword(ending,me){
    switch(ending){
      case 'allied':return [
        'Della is downstairs at the motel, trying to get eight families to agree on an hour for breakfast. You can hear her through the floorboards.',
        'A little boy in the hall can’t find his room. Eddie lifts him high enough to read the names the families picked for their doors.',
        '“That one,” the boy says. Then, “Can we do the rest?”'
      ];
      case 'wary':return [
        'At Union Market the eight families sleep upstairs among the rolls of dress cloth. Nell has the porters take their boots off on the stairs.',
        'Down at the lay-by you help her sort the coats. Two still have the nursery keys in the pockets. You put those aside for Sal’s family and Ada’s.',
        'Nell turns the last coat inside out. “There,” she says, showing you a name sewn into the lining. “I know where she’s sleeping.”'
      ];
      case 'hostile':return [
        'At Mercy Hill, Eddie walks the length of the gym and checks on all eight families. The children have pulled their cots into the painted circle at center court.',
        'Back at the motel, the gate stays shut. In Marigold’s passenger book the room they saved for us is still marked HELD.',
        me.relief?'Your letter made it up the hill. On the back of the reply Eddie’s drawn a map from our gate to the side door of the gym.':
          '“If it was the other way round,” Bob begins. He looks down at the word again.'
      ];
    }
  }

  function pages(s,p){
    const me=p?.north, ending=s.north?.ending;
    if(!me?.matched||!Object.hasOwn(chapter.endings,ending))return [];
    const scene=(art,title,lines,button)=>({art,title,lines,button});
    const record=homecoming.outcome[ending];
    const notes=letter(me);
    // Hired replacements can share a portrait. Only Rafi's own ten-duty
    // memory tells this member where the knocks came from.
    const rafi=chapter.people.find(person=>person.id==='rafi');
    const knowsKnocks=p.staff?.people?.some(worker=>worker.history>=10 &&
      worker.portrait===rafi.id && worker.name===rafi.name);
    return [
      scene('yard','The second punch',[
        'Back at the motel the clerk stops the tape from Yard 17. Inez sets a tin box from the nursery on the counter. A cut wire hangs loose. Above the slot it says REQUEST RETURN.',
        '“You’d think you were booking a ride home,” she says. “Watch.”',
        'She feeds it a morning fare. Click. Beside the round hole Eddie made, there’s a square hole. MARIGOLD. SIX P.M.',
        'Inez turns the box over. LOST PROPERTY. “When that wire was hooked up, it rang a bell at the yard. They sent the bus and the Sweepers for whatever got left behind.”',
        me.answer==='wait'?'You remember the funeral Della went to on Tuesday. The evening bus is still keeping that man’s hours.':
          '“We buried the evening driver on Tuesday,” she says. “His bus went out at six on the dot.”'
      ],'Open the county ledger'),
      scene('sweeper','Lost property',[
        'The clerk opens the county ledger to Marigold. Under PASSENGERS RETURNED, the very first name is Eddie’s.',
        '“They got his coat,” Della says over the phone. “He was right here beside me when they put him down as home.”',
        'Sal and Ada are in the same column. You run a finger down the page. Every name has a coat number beside it.',
        '“Della, how do we know who got home?”',
        '“We ask.”'
      ],'Listen past the bells'),
      scene('ferry','Two taps',[
        'The clerk starts the tape again. A voice calls the stops. After the old mill comes a clatter like rain on tin.',
        'Inez rings the mill. “Otis? Can you hear this?” She holds the receiver to the speaker.',
        '“That’s half the town,” says Otis Green. “One phone between us. We passed it down the breakfast table.”',
        knowsKnocks?'Two taps on the mouthpiece. Rafi told you what his little brother meant by that. I’m home. Before Otis can say another word you tap twice in answer.':
          'He taps twice against the mouthpiece. “There. That’s me. I’m home.”',
        'By midnight you and Inez have rung every stop in the book. “Keep clear of the bus. Take the footpath. Call us when you get home.”'
      ],'Check on the families'),
      scene(ending,chapter.endings[ending].title,afterword(ending,me),'Take the morning watch'),
      scene('diner','The first name',[
        'The woman Bob gave his last key to comes in for her shift. She gets the soup started. Her boy stands on the brass rail so he can see over the counter.',
        'You show him the page you’ve ruled in the register. A space for a name, a space for where they got to, a space for who heard them say so.',
        '“What about Bob?”',
        'You turn back to the first page. All this time Bob’s been writing people in. Nobody’s ever written him in.'
      ],'Hand him the pencil'),
      scene('register','The last key',[
        'The boy prints BOB on the first line. He carries the book to the office chair, where Bob has fallen asleep with his feet on a box of towels.',
        '“Are you home?” he whispers.',
        'Bob keeps his eyes shut. One hand comes out from under the blanket.',
        'Twice, very softly, he taps the arm of the chair.'
      ],'Back to the motel')
    ].map((page,index)=>index===3?{...page,notes,keepsake:record.keepsake,
      reply:correspondence(me)}:page);
  }

  // The files are shared, including those recovered on an unsuccessful trip.
  // No single route or victory is enough to reconstruct the entire log.
  function archive(s){
    if(!s.north?.yard)return null;
    const files=window.VacancyRaids.archive(s).files;
    if(!Array.from({length:tune.yard.files},(_,i)=>files[i]).every(pick=>pick===0||pick===1))return null;
    return {title:'The eighth umbrella',lines:[
      'The clerk lays out all nine accounts from Yard 17. There’s a pencil line on the wallpaper in the route office. It picks up where the county map tears off.',
      files[5]===0?'“One of the seven umbrellas in that churn is mine,” he says. “I wondered for years whose I’d got instead.”':
        'He points to the wet ring in the photograph. “I remember the woman who brought that one here. Soaked to the skin, holding it shut.”',
      'He takes an eighth umbrella from under the desk. Someone has drawn a footpath in white ink across the black silk. Each rib marks a turn.',
      'Laid against the drawing of the office wall, the path goes all the way to the mill.',
      files[8]===0?'The clerk rings the mill. The woman who laughed on the tape answers. “You found my map,” she says, and there’s that laugh again.':
        'The clerk rings the mill. A woman at the breakfast table asks if the ink held. “Last turn’s a little farther on now. The willow came down.”',
      'When the next family sets out on foot, the clerk opens the umbrella for them. It’s a fine, clear day.'
    ]};
  }

  window.VacancyLastCall={prologue,county,key,between,decisionBridge,walk,vigil,yardLead,pages,archive};
})();
