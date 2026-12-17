// The shared album records earned endings, never who was on the crew or
// which ending came first. The third line belongs to the completed pair.
(() => {
  'use strict';
  const messages={
    lunchpail:[
      'The girl with the blue pail read me the dumpling recipe off her sleeve. I’ve got flour all over the fare box.',
      'Eleven coats in that picture. I asked how she knew her dad. She said he always waves with both hands.',
      'The girl brought me a dumpling wrapped in a copy of that picture. There’s a thumbprint in the flour right over her dad.'
    ],
    doublebill:[
      'Three rows of headlights and I still looked round for a mirror. Imagine being nervous at your own wedding twice.',
      'The baker ran that bit of film backward. His mother took the braid apart so he could have another go.',
      'The baker wants his mother on the big screen. I said fine, but he’ll have to bring enough bread for three rows of cars.'
    ],
    shoes:[
      'The porter ran straight through a puddle in those boots. Came back and did it again, slow, so I’d see.',
      'Bob says cut him a belt like mine. Where does he expect me to find a boot that long?',
      'I stitched a pocket on the porter’s cart for the cobbler. He’s doing house calls now.'
    ],
    foulball:[
      'Bea says the trees along that ditch get the first apples. I told her that’s foul territory. She says come and get ’em.',
      'I waited behind the shortstop at the fountain. Takes him a while to notice he’s had enough.',
      'Bea washes her apples at the fountain. The shortstop holds one under the stream till she takes it away.'
    ],
    duet:[
      'The boy asked what I’d like to hear. First time in thirty years anybody’s asked me that on this platform.',
      'The chapel folks came to hear their bell. Six of them turned round to go to church when it rang.',
      'The boy can hold that note longer than the chapel bell. We timed him on the station clock.'
    ],
    drip:[
      'We take a lot of calls about that missing sixth note. Mostly people whistling it down the phone.',
      'A keeper asked for directions again. I got as far as the tides for next Tuesday before he hung up.',
      'If a keeper asks where we broadcast from, I put him through to the pups. They’ve yet to give us away.'
    ],
    saucers:[
      'I left the bent arrow on every cup. The man who washes up can find his old table by it.',
      'That first rain jar’s got the tallest motel sign in the county. You can see it from the ferry.',
      'I put a cup under the lip of the jar. When both arrows point the same way, you’re right under the drip.'
    ],
    wakecall:[
      'I went to the café to see those coats for myself. Put my hand on a sleeve. Still warm.',
      'Twelve’s dark on the board. I still lay my hand over the bulb when the collectors walk in.',
      'Three voices on the dock line this morning. They wanted to know if anybody at the café had found a glove.'
    ],
    afloat:[
      'When the pot came back down the hill, somebody had scrubbed the bottom. I’d forgotten it was blue.',
      'The surveyors want to know when the porch is serving lunch again. They’ve marked it on the chart.',
      'I’m using that good survey line to haul the soup pot up the hill. Take the lid off before you send it back.'
    ],
    linen:[
      'The conductor still punches one ticket for the car on the siding. Under passengers he writes ‘Too many to count.’',
      'The dye master asked what shade the wings were. I held out my finger and let him have a look.',
      'A blue moth rode on my cuff from the mill to the siding. Got off at the right window, too.'
    ],
    knuckles:[
      'I told that boy his soup was a little light on the beans. Today he stood there and counted mine into the bowl.',
      'He paid off the last bean on Friday. Turned up Saturday to help with the carts. I paid him, of course.',
      'He unloads my cart and I mind his soup. He’s taken to weighing the onions when I leave.'
    ],
    stars:[
      'That crow won’t open the curtain till we’re all quiet. The ushers would like to hire him.',
      'A little boy brought a button still sewn to his shirt. We let him pay when he grows out of it.',
      'Somebody put that brass hinge on the ticket booth. Now the crow can let himself in to work the curtain.'
    ],
    static:[
      'That pilot swears he was wide awake. I’ve got six minutes of him snoring on the weather tape.',
      'The toll clerk came out in his oilskins. There wasn’t a cloud over the cut.',
      'The survey boat gets the snoring. The toll office gets the rain. Somebody ought to put me in charge of music.'
    ],
    glove:[
      'That catcher keeps lifting his new mitt to his nose. I think he misses the smell of honey.',
      'The queen took to the cedar box. On game nights I find half the swarm sitting on the lid facing the park.',
      'I rubbed a little wax from the cedar box into the new mitt. He held it up to me from home plate.'
    ],
    greenrow:[
      'The potter tuned those crocks by ear. Listen next time it rains. The little one fills up first.',
      'Walked a mile past my house looking for that green light. I never knew it was how I found my way home.',
      'Green through the bottle, gold through the neck. I keep one on the sill so I can have it either way.'
    ],
    forward:[
      'Another card for the onion stall. There’s a fish on the envelope, addressed to the kitten.',
      'Her dad called back to say good night. Took them another hour.',
      'He reads the cards aloud to her down the phone. She says the kitten knows his voice.'
    ],
    ashes:[
      'The foreman rubbed the bread times off the board. Three passengers missed their train waiting for a loaf.',
      'The baker’s taking orders by station now. Two rye, one white, and a pie as far as the junction.',
      'The traveling bakery’s got its own line on the board. Somebody chalked in a return time for the pie tins.'
    ],
    bushel:[
      'I can hear the spring under my stool. Took me a week to quit lifting my feet.',
      'I thought I’d miss stall six. Turns out everybody stops for a drink and I get to see them twice.',
      'The kids sit on the high boards by the tap. I can tell how many are out there by the pairs of feet.'
    ],
    regatta:[
      'My boss found that little drawing of a ferry. Wanted to know who won. I said the boat did.',
      'We’ve tied the plug to my wrist. If the trough runs dry this time, the judges know who to blame.',
      'The kids drew a grandstand on the side of the trough. They’ve given me a very flattering hat.'
    ],
    pearbell:[
      'That buck stops the whole road just to taste one pear. There’s a driver now who gets out to peel it for him.',
      'Two fawns asleep in their own lane, noses through the rails. Never seen that buck stand so still.',
      'The drivers keep count as the little ones come down the lane. Nobody moves till the old buck comes through.'
    ],
    porch:[
      'I took the street off the books. Funny how far you can follow that little boat lamp once your eyes adjust.',
      'The county sent a man to read the meter. First time I’ve seen a meter reader in a rowboat.',
      'From the tower I can see the two lights touch when the boat gets home.'
    ],
    caption:[
      'The ticket boss came to hear the sheriff. Laughed harder than anybody till he heard himself say ‘No refunds.’',
      'Somebody in the balcony proposed. She wrote it out underneath the picture. Whole house waited for the answer.',
      'She puts the hard words on the cloth and lets the last row say them with her. You should hear us do the sheriff.'
    ],
    halftime:[
      'Bed six wants Number Four to know she heard the whistle. She made me play it back three times.',
      'Coach stayed to call the supper cart down the hall. Closest finish of the season, he says.',
      'Coach called a foul on Four from the foot of her bed. Four phoned the ward to appeal.'
    ],
    icebox:[
      'The owner had a word about the socks on the balcony. They’re to hang in pairs, like newlyweds.',
      'The fan quit ticking for a minute and woke the whole lunchroom up.',
      'We can hear that fan from the balcony. Six turns to get a sock on. We’ve timed it.'
    ]
  };
  function reply(id,entry){
    if(!Object.hasOwn(messages,id))return '';
    const [left,right]=entry?.ends??[];
    if(left>0)return messages[id][right>0?2:0];
    return right>0?messages[id][1]:'';
  }
  window.VacancyCallerMemories={reply};
})();
