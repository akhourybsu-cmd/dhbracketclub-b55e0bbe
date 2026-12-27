import type { NarrativeVariant } from '../types';
import { bramGateReport, closingEvidence, closingSupper, DIALOGUES, gleamwingOffer, say } from './dialogue';

const line = (speaker: string, ...text: string[]): NarrativeVariant => ({ lines: say(speaker, ...text) });
const after = (fact: string, speaker: string, ...text: string[]): NarrativeVariant => ({
  when: { all: [fact] }, lines: say(speaker, ...text),
});

export const REMARKS: Record<string, NarrativeVariant[]> = {
  'nia-repeat': [
    { when: { all: ['visited:ship-rail'] }, once: 'nia-crane', lines: [
      ...say('Tavian', 'I could see our crane from miles out.'),
      ...say('Nia', 'I still go up there to watch the boats.'),
      ...say('Nia', 'Workshop first, Tav. Left past the market.'),
    ] },
    line('Nia', 'Left past the market. Edda gave me a key to save her window.'),
  ],
  'workshop-nia': [
    after('clues_complete', 'Nia', 'Bram’s on the east quay. Go ahead. I’ll lock up.'),
    { when: { all: ['clue_map', 'clue_hook'] }, lines: say('Nia', 'Her case, the tide stairs… What’s she measuring on the chart?') },
    { when: { all: ['clue_chart', 'clue_hook'] }, lines: say('Nia', 'Try the map on the bench. She’ll have marked the spot.') },
    { when: { all: ['clue_chart', 'clue_map'] }, lines: say('Nia', 'Look at the hook by the door. What’s missing?') },
    after('clue_hook', 'Nia', 'A long trip, then. Try the field map.'),
    after('clue_map', 'Nia', 'The old stairs. What did she take with her?'),
    after('clue_chart', 'Nia', 'All those pinholes. Where did she stand to listen?'),
    line('Nia', 'You did those charts with her. What are the pinholes for?'),
  ],
  'bram-early': [
    { when: { all: ['clue_map'] }, lines: [
      ...say('Tavian', 'Edda circled these stairs on her map.'),
      ...say('Bram', 'Three people on the pumps. Keep the steps clear until they’re up.'),
    ] },
    after('visited:bram', 'Bram', 'Still waiting on the pump crew. Try the workshop, Tav.'),
    { lines: [...say('Bram', 'Mind the chain. I need these steps clear for the pump crew.'), ...say('Tavian', 'Did Edda come up this way?'), ...say('Bram', 'Can’t leave the pump. Have you checked her workshop?')] },
  ],
  bram: [{
    when: { all: ['visited:bram'] },
    lines: [
      ...say('Bram', 'Pump crew’s clear. What did you find at the workshop?'),
      ...say('Tavian', 'She marked these stairs. When did you last see her?'),
      ...bramGateReport,
    ],
  }],
  'bram-repeat': [
    { when: { all: ['heard:edda-lamp-oil'] }, once: 'bram-lamp',
      lines: [...say('Tavian', 'Seli sold Edda a bottle of lamp oil. Was her lamp lit?'),
        ...say('Bram', 'Struck a match on this rail. Saw the light go round the bend.')] },
    after('rift_sealed', 'Bram', 'First time all day the water’s stayed below that chalk line.'),
    after('gate_opened', 'Bram', 'Heard the wheel catch. Those paws are off the bars now. Good work.'),
    line('Bram', 'Through here, down the stairs. Keep one hand on the rail.'),
  ],
  chart: [{
    when: { all: ['visited:bell-worker'] },
    lines: [
      ...say('Tavian', 'The ink’s the tide. A pinhole each time she heard the second beat.'),
      ...say('Nia', 'Look. Same gap between each pair, even where the tide turns.'),
      ...say('Tavian', 'I wonder if that’s the bell the rigger heard.'),
    ],
  }],
  'chart-repeat': [line('Tavian', 'The pinholes keep going, right through slack water.')],
  'field-map-repeat': [line('Tavian', 'Old tide stairs, east quay. Then under the wharf.')],
  'satchel-hook-repeat': [line('Tavian', 'The dents match her long case. I used to carry it for her.')],
  'sense-eddy-repeat': [
    after('sluice_open', 'Tavian', 'Only a trickle through the seam now. The crossing’s dry.'),
    line('Tavian', 'There’s a drain here. The sluice should clear the boards.'),
  ],
  'sense-channel-repeat': [
    after('rift_sealed', 'Tavian', 'Foam’s coming down over the lip again.'),
    line('Tavian', 'Still running up toward the chamber.'),
  ],
  gleamwing: [{
    when: { all: ['visited:lamp-keeper'], none: ['rift_sealed', 'visited:gleamwing'] },
    lines: [
      ...say('Port Marche', 'Moths crowd the lantern. A Gleamwing beats against the glass.'),
      ...say('Tavian', 'So that’s where the lamp keeper’s moths went.'),
      ...gleamwingOffer,
    ],
  }],
  'tressel-retry': [line('Port Marche', 'Tressel curls its tail around the nest and digs in.')],
  'boss-retry': [line('Tavian', 'Let’s guard against that double pulse this time.')],
  'page-repeat': [
    after('chapter_complete', 'Tavian', 'I’d have stepped over her note. Rillik knew where to look.'),
    line('Tavian', 'The page is safe in my coat. Back to Edda’s workshop.'),
  ],
  closing: [{
    when: { all: ['heard:flour-carter'] },
    lines: [
      ...closingEvidence,
      ...say('Tavian', 'The road keeper said to ask the flour carter.'),
      ...say('Nia', 'I know his cart. White handprints all over the reins.'),
      ...closingSupper,
    ],
  }],
  'closing-after': [
    { when: { tone: 'warm' }, lines: [...say('Nia', 'I missed you too. I kept every letter. Even the seasick one.'), ...DIALOGUES['closing-after']] },
    { when: { tone: 'wry' }, lines: [...say('Nia', 'Good. I’ll go bang on his shutters.'), ...DIALOGUES['closing-after']] },
    { when: { tone: 'direct' }, lines: [...say('Nia', 'I’ll have my boots on. I know where the first cart loads.'), ...DIALOGUES['closing-after']] },
  ],
  'closing-repeat': [
    after('ending_seen', 'Nia', 'I’ve packed breakfast. Meet you at the north gate.'),
    after('heard:flour-carter', 'Nia', 'Flour cart loads at six. We’ve got time for another bowl.'),
    line('Nia', 'Sit. Tell me about the places on all those envelopes.'),
  ],
  'fisher-early': [
    after('visited:fisher', 'Fisher', 'See how it curls its toes? If I could just get it to relax.'),
    line('Fisher', 'Poor thing. Hear it panting? Loop’s tight round its foot.', 'Easy, love. I can buy another net.'),
  ],
  'fisher-repeat': [line('Fisher', 'See those tracks? It’s putting weight on that foot again.')],
  'pell-pending': [line('Pell', 'Reeds east of the pier. I’d show you, but my boots are full.')],
  'pell-repeat': [
    after('whistle_imitation', 'Pell', 'I can play it properly. I like Rillik’s version better.'),
    line('Pell', 'String through the hole, string round my wrist. Give it a tug.'),
  ],
  'seli-gift': [
    { when: { all: ['whistle_returned'] }, once: 'seli-whistle',
      lines: say('Seli', 'There’s that whistle. I hear you got your boots wet.', 'This tincture’s yours, Tav. Keep the lid on tight.') },
    after('rift_sealed', 'Seli', 'Tav! Let me look at you. You used to fit under this counter.', 'Here’s a tincture. Bring me the empty jar when you’ve done.'),
    line('Seli', 'Here’s your old jar, Tav. I can still read your name under the lid.', 'Fresh tincture. Mind the midges. They’ve all come up here.'),
  ],
  'seli-rest': [
    { when: { all: ['whistle_returned'] }, once: 'seli-whistle',
      lines: say('Seli', 'Hear Pell out front? Bring your lot round to the quiet side.', 'I’ll fill the blue bowl. Let them have a good drink.') },
    line('Seli', 'Bring them round to the shade. The blue bowl’s clean.', 'There. Let them drink their fill.'),
  ],
  'seli-repeat': [
    { when: { all: ['whistle_returned'] }, once: 'seli-whistle',
      lines: say('Seli', 'I can find Pell with my eyes shut again. Your doing, I hear.') },
    { once: 'edda-lamp-oil', lines: say('Seli', 'Edda bought a whole bottle of lamp oil yesterday. First time.') },
    after('rift_sealed', 'Seli', 'Midges are back over the water. I can dry my jars in peace.'),
    line('Seli', 'Empty jars on the bottom shelf, love. I’ll wash them later.'),
  ],
  'ship-rail': [
    after('visited:ship-rail', 'Tavian', 'Nia always beat me to the top of that crane.'),
    line('Tavian', 'A deckhand once asked what home looked like. I drew him that crane.'),
  ],
  dockworker: [
    after('rift_sealed', 'Dock worker', 'You can cross now. First slack I’ve had all day.'),
    { when: { all: ['visited:merchant'] }, once: 'onion-lighter',
      lines: [...say('Tavian', 'Are those the onions for the market?'), ...say('Dock worker', 'Aye. Fancy holding this rope while I fetch them?')] },
    after('visited:dockworker', 'Dock worker', 'Wet to the elbow, and I’ve been on dry land all day.'),
    line('Dock worker', 'Step over here, clear of the line. See it jump when the water drops?'),
  ],
  'bell-worker': [
    after('rift_sealed', 'Crane rigger', 'Hear the creak as the load comes up? I can work by ear again.'),
    { when: { all: ['clue_chart'], none: ['visited:bell-worker'] }, lines: [
      ...say('Crane rigger', 'Heard my lift bell ring. Had my hand on the clapper.'),
      ...say('Port Marche', 'He taps the rhythm on the rail.'),
      ...say('Tavian', 'Those gaps. Just like the pinholes on Edda’s chart.'),
    ] },
    after('visited:bell-worker', 'Crane rigger', 'Two rings means lift. What I heard came from under the boards.'),
    line('Crane rigger', 'Heard my lift bell ring. Had my hand on the clapper.', 'Put my ear to the boards. The sound’s coming from below us.'),
  ],
  'lamp-keeper': [
    after('rift_sealed', 'Lamp keeper', 'Moths on the lamp again. I’ll leave that pane till tomorrow.'),
    after('visited:lamp-keeper', 'Lamp keeper', 'See them round the shop lamps? Usually they like the water.'),
    line('Lamp keeper', 'I brush moths off this glass every hour. Today, not one.'),
  ],
  merchant: [
    after('rift_sealed', 'Merchant', 'Smell the onions? One sack split. Those go in my own pot.'),
    after('visited:merchant', 'Merchant', 'Told three customers their supper’s still on a boat. Your turn.'),
    line('Merchant', 'Half those onions are sold. The other half’ll sprout at sea.'),
  ],
  'rope-worker': [
    {
      when: { all: ['visited:harbor-crane'] },
      once: 'crane-bearing',
      lines: [
        ...say('Tavian', 'A crane bearing for a pie weight. Would that be your pie?'),
        ...say('Rope maker', 'Apple. Tell Nia her slice is on the sill. I washed the bearing.'),
      ],
    },
    after('rift_sealed', 'Rope maker', 'Still dry in the middle. Lay it out and we can save it.'),
    after('visited:rope-worker', 'Rope maker', 'Blue thread means Nia’s. Got tired of buying her own rope back.'),
    line('Rope maker', 'Twists left, see? My gran taught me on this very hook.'),
  ],
  'harbor-sign': [line('Harbor board', 'North to the market. Northwest to Venn’s workshop.', 'Old tide stairs on the east quay. Arrival pier to the south.')],
  'inland-gate': [
    { when: { all: ['page_found'] }, once: 'flour-carter', lines: [
      ...say('Tavian', 'Edda took this road with her long case. Who might’ve passed her?'),
      ...say('Road keeper', 'Ask the flour carter in the morning. He offers people lifts.'),
    ] },
    after('heard:flour-carter', 'Road keeper', 'Canvas hood on his cart. White handprints all along the back.'),
    line('Road keeper', 'Hear that hollow knock? Road’s shut till we lift these stones.'),
  ],
  'harbor-crane': [line('Nia’s repair tag', 'New bearing. Took the old one for a pie weight? Wash it. — Nia')],
  'departure-pier': [
    after('road_arrived', 'Tavian', 'Somebody else has my bunk by now. Hope they like the top one.'),
    after('chapter_complete', 'Tavian', 'My bag can stay at Edda’s tonight. I don’t have a ship to catch.'),
    after('page_found', 'Tavian', 'I need to show Nia the route on Edda’s page.'),
    line('Tavian', 'I sat here waiting for Nia. Never even told her when I sailed.'),
  ],
  'workshop-note': [
    after('clues_complete', 'Edda’s note', 'The second voice is not echo. Echo follows. This one waits.'),
    line('Edda’s note', 'Listen again when the tide stops. Bring a dry pencil this time.'),
  ],
  kettle: [
    after('page_found', 'Tavian', 'The lid’s rattling again. Nia must’ve got the fire to draw.'),
    line('Tavian', 'Bone dry. Edda always left enough in here for my cup.'),
  ],
  'tide-lattice': [
    after('gate_opened', 'Tavian', 'Blue fur on the bars. The gap underneath is clear.'),
    line('Port Marche', 'A paw gropes through the bars. Water drains away beneath it.'),
  ],
  'nia-stairs': [
    after('rift_sealed', 'Nia', 'Boards are steady. I’ll get the kettle on at Edda’s.'),
    { when: { all: ['rillik_bonded'] }, once: 'nia-sees-crystal', lines: [
      ...say('Nia', 'Hold still, Tav. Where’d the blue one come from?'),
      ...say('Tavian', 'Down on the plank. Rillik put its paw there.'),
      ...say('Nia', 'Whole harbor to swim in, and it came back to you.'),
    ] },
    { when: { all: ['whistle_imitation', 'companion_released', 'heard:nia-sees-crystal'] }, once: 'nia-whistle', lines: [
      ...say('Port Marche', 'Two notes and a squeak.'),
      ...say('Nia', 'Pell, give it a rest!'),
      ...say('Port Marche', 'Rillik’s ears fold flat.'),
      ...say('Nia', 'Oh. Sorry, little one.'),
    ] },
    after('rillik_bonded', 'Nia', 'I’ve tied off the bad board. Keep to the wall on your way back.'),
    after('gate_opened', 'Nia', 'Over on the lower landing, Tav. Look who’s come back.'),
    after('brace_found', 'Nia', 'Slide that timber under the wheel. I’ve got the weight.'),
    line('Nia', 'Bring up that loose timber down the steps. I’ve got the wheel.'),
  ],
  'maintenance-plaque': [line('Maintenance marks', 'Lift weight. Lower handle. Cross when the boards are dry.')],
  'chamber-markings': [
    after('rift_sealed', 'Tavian', 'There’s the date. I stood on Edda’s case to cut the last digit.'),
    line('Tavian', 'That crooked cut’s mine. My very first survey with Edda.'),
  ],
};
