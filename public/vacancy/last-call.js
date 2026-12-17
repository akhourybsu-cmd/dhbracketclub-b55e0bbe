// Reading copies for the motel desk. Derive every personal page from the
// member's own signed record. Only the yard files belong to the whole club.
(() => {
  'use strict';
  const {chapter,homecoming,tune}=window.VacancySpareData;

  const prologue=[
    'The woman at the counter had a little boy asleep on her shoulder. “Are you full?” she whispered. Bob took his own key off the hook.',
    'She had walked most of the way from the bridge with the boy on one hip. When Bob showed her the room she stood in the doorway, rocking from foot to foot, long after he’d put the child down.',
    '“I can pay you Friday,” she said.',
    '“Can you make soup?”',
    'By morning the river had taken the power lines down and the woman had found a pot big enough for everybody. Bob turned the NO VACANCY sign around. On the back he wrote the first shift list.'
  ];
  const county=[
    'The first time you see a dead man walk, he’s carrying an umbrella into Vale’s department store. He sets it on the returns counter, waits for a receipt and goes back out into the rain.',
    'By closing time you’ve seen him do it four times.',
    '“Watch where he puts his feet,” Bob says. “That sidewalk’s still good all the way down to the ferry.”',
    'That’s how you learn Bellwether. Some of the dead keep their old hours. Some of the living will sell you a dry crossing and collect the toll again on your way home.'
  ];
  const key=[
    'Your first night, the room key catches halfway round. Bob shows you how to lift the door by the knob.',
    '“If the water comes up again, who wakes everybody?” you ask.',
    'He hands you the flashlight.',
    'The people in the end rooms take the first watch. The cook saves them a plate. At midnight Bob counts out what the motel can spare for the next day. You put your name down for a shift.'
  ];
  const between={
    table:'The letter smells faintly of the stove. Somebody has used the back to keep score.',
    carbon:'Inez has traced the holes in the ticket along the margin. One round, one square.',
    still:'The paper is stiff where it got wet. Along the bottom edge, Della has drawn the path out of the nursery.'
  };
  const walk=[
    'At dusk Eddie saw the bus take the turn without slowing. He had driven that bend for nineteen years. Even with an empty load he always had to brake.',
    'Eddie ran for the nursery. Della sent the families out through the missing panes. Two workers went back to shut off the heat in the potting shed.'
  ];
  const vigil='The workers were Sal Finch and Ada Pike. Each night at closing they used to leave a flat of bruised tomatoes by the road. For a long time afterward people still pulled over there.';

  function marta(me){
    const aid=me.aid;
    if(!aid)return '';
    if(aid.status==='delivered')return aid.crate==='water'?
      'Marta kept the last bottle of your water for the walk. Halfway there she tipped it into the hollow of Eddie’s cap so a little dog could drink.':
      'Marta passed your food down the line. The heel of the loaf made the whole trip in a child’s pocket. He was saving it for his father.';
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
      case 'listen':return 'Eddie has written on the back of the photograph again. “Had to show the little one how to sleep between two sheets. She’d been sleeping in her coat.”';
      case 'terms':return 'Your first price list comes back wrapped around two apples. Beside the total Della has written “One each.”';
      case 'demand':return me.apology?
        'Della sends your apology back with a phone number in the margin. “It’s mine. If you need to find somebody, start with me.”':
        'The strip of paper still covers every name. At the bottom Della has written “Eight families, all accounted for.”';
      case 'count':return 'You find the spring from the bad seat in an envelope. “Count that one next time,” Eddie has written.';
      case 'times':return 'Eddie presses his thumb into the round hole. “For a week I thought I’d done something wrong.” He asks to see the box again.';
      case 'bench':return 'Someone has painted the brick under the bench the same blue as the other three legs.';
      case 'peel':return 'Your strip of paper fits the blank on the route map. Inez glues it down and puts a dictionary on it overnight.';
      case 'wait':return 'The evening driver’s widow calls. Della told her you’d wait while she found the words. You pull up a chair.';
      default:return null;
    }
  }

  function letter(me){
    const post=me.letters||{};
    return [
      post.table===0?'Della has amended your pancake recipe again. Under “Twelve, if you watch them” she’s added “Watch Eddie.”':
        post.table===1?'Your plate is waiting in the diner. The tape with your name on it survived the washing up.':'',
      post.carbon===0?'When you close the register, the two halves of the coffee ring meet.':
        post.carbon===1?'Inez still carries the fare in the blue pail. She’s lined the bottom with wax paper.':'',
      post.still===0?'The seedling on the radio has put out a second leaf. You move the cup an inch to the left so the first one can still get the sun.':
        post.still===1?'You unfold Della’s strip of till paper. Eight marks. Beside each one, you put a small tick.':'',
      marta(me)
    ].filter(Boolean);
  }

  function afterword(ending,me){
    switch(ending){
      case 'allied':return [
        'Della is downstairs at the motel. You can hear her through the floorboards, trying to get eight families to agree on an hour for breakfast.',
        'One of the children can’t sleep. Eddie takes him down the hall. At every door they stop and read the name out loud.',
        'By the time they reach the last one, he’s asleep on Eddie’s shoulder.'
      ];
      case 'wary':return [
        'At Union Market the eight families sleep upstairs among the rolls of dress cloth. Nell asks the porters to take their boots off on the stairs.',
        'At the lay-by you help her carry the coats out of the rain. By the time you finish there’s one left on the rail, a little brown one.',
        '“That’s mine,” says Nell. “Would you mind holding it open?” Her hands are full of other people’s things.'
      ];
      case 'hostile':return [
        'At Mercy Hill, Eddie walks the length of the gym and checks on all eight families. The children have pulled their cots into the painted circle at center court.',
        'The motel gate stays shut. In Marigold’s passenger book the room they saved for us is still marked HELD.',
        me.relief?'Your letter made it up the hill. Someone has drawn a small arrow from the word HELD to the side door of the gym.':
          'Bob puts his thumb on the word. “If it was the other way round,” he says, and leaves it there.'
      ];
    }
  }

  function pages(s,p){
    const me=p?.north, ending=s.north?.ending;
    if(!me?.matched||!Object.hasOwn(chapter.endings,ending))return [];
    const scene=(art,title,lines,button)=>({art,title,lines,button});
    const record=homecoming.outcome[ending];
    const notes=letter(me);
    return [
      scene('yard','The second punch',[
        'The clerk stops the tape from Yard 17 just as the first voice answers. Inez sets the old returns box on the counter. Its cord trails on the floor.',
        '“Eddie makes the round hole.” She slips a morning fare into the slot. Inside the box a little hammer falls.',
        'Out comes the same ticket with a square hole beside the round one. MARIGOLD. SIX P.M.',
        '“That second punch calls the bus for lost property. The day we buried the evening driver, it went out at six on the dot.”',
        'You look down at the loose cord. “How do we stop it?”'
      ],'Open the county ledger'),
      scene('sweeper','Lost property',[
        'The clerk opens the county ledger. Under PASSENGERS RETURNED somebody has written a number in blue pencil.',
        '“That’s how many coats the Sweepers brought in,” Della tells you over the phone. “Eddie’s in that count. I was talking to him while I read it.”',
        'You find Sal and Ada on the same list. Della waits while you take their names off the list of people who got home.',
        '“Leave the coats on the pegs,” she says. “Get the people out. How many of those towns can you reach?”'
      ],'Listen past the bells'),
      scene('ferry','Two taps',[
        'The clerk plays the roll call again. This time you hear the warning before each stop. “Stay clear of the bus. Call when you’re home.” After the old mill comes a clatter like rain on tin.',
        'Inez puts you through to the mill. “Otis? Was that you on the tape?”',
        '“That was half the town,” says Otis Green. “We had one phone. We passed it down the breakfast table.”',
        'He taps twice against the mouthpiece. “There. That’s me. I’m home.”',
        'By midnight you and Inez have passed the warning to every stop in the book.'
      ],'Check on the families'),
      scene(ending,chapter.endings[ending].title,afterword(ending,me),'Take the morning watch'),
      scene('diner','The first name',[
        'The woman Bob gave his last key to comes in for her shift. She gets the soup started. Her boy stands on the brass rail so he can see over the counter.',
        'You show him the new page in the register. There’s a column for the last place somebody was seen and a blank for the person who heard them get home.',
        '“What about Bob?”',
        'You look down the page. In all the time he’s kept this book nobody’s ever put him in it.'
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
      'With all nine accounts on the counter, the clerk fits the torn edge of the county map to a crease in the returns book. The line on the wallpaper runs straight to his desk.',
      files[5]===0?'“One of the seven umbrellas was mine,” he says. “Somebody took it back for me.”':
        'He points to the wet ring in the photograph. “I remember her coming in. Soaked to the skin, holding that umbrella shut.”',
      'He takes an eighth umbrella from under the desk. Someone has drawn a footpath in white ink across the black silk. Each rib marks a turn.',
      files[8]===0?'The woman who laughed on the tape recognizes her handwriting. “I told you I’d get that back to you.”':
        'From the breakfast table at the mill a woman calls to ask if the ink held. “Last turn’s a little farther on now. The willow came down.”',
      'When the next family sets out on foot, the clerk opens the umbrella for them. It’s a fine, clear day.'
    ]};
  }

  window.VacancyLastCall={prologue,county,key,between,walk,vigil,pages,archive};
})();
