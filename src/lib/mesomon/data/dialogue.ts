import type { DialogueChoice, DialogueLine } from '../types';

export const say = (speaker: string, ...text: string[]): DialogueLine[] =>
  text.map(line => ({ speaker, text: line }));

export const bramGateReport: DialogueLine[] = [
  ...say('Bram', 'Saw her go down with a lamp. Lost sight of her when the pump jammed.'),
  ...say('Port Marche', 'A clang underfoot. Water pours out between the steps.'),
  ...say('Bram', 'Rillik’s caught behind those bars. One more drop and it’s stuck.'),
  ...say('Nia', 'I know that gate. Tav, give me a hand at the wheel.'),
  ...say('Bram', 'Down you go. I’ll keep the steps clear.'),
];

export const closingEvidence: DialogueLine[] = [
  ...say('Nia', 'Tav. Did you find her?'),
  ...say('Tavian', 'I found her notes. She was a mile inland after the tremor.'),
  ...say('Port Marche', 'Nia smooths the page. Her hands are shaking.'),
  ...say('Nia', 'All day I’ve been picturing her under those stairs.'),
];

export const closingSupper: DialogueLine[] = [
  ...say('Port Marche', 'Nia sets out two bowls. Tavian slides his bag under the bench.'),
  ...say('Tavian', 'The captain can give my bunk away. I’m staying till we find her.'),
  ...say('Nia', 'Last time you left, the ferry cook had to tell me.'),
  ...say('Nia', 'When you set out in the morning, will you wake me?'),
];

export const gleamwingOffer: DialogueLine[] = [
  ...say('Tavian', 'Easy. You’ll wear yourself out. There’s room on the ledge.'),
  ...say('Field note', 'Use Resonant Cry to calm Gleamwing. Resonate offers a bond.'),
];

export const DIALOGUES: Record<string, DialogueLine[]> = {
  captain: [
    ...say('Captain', 'Four years away and you want a bunk on tomorrow’s boat?'),
    ...say('Tavian', 'My old teacher needs a tide reading. I told the survey crew one day.'),
    ...say('Port Marche', 'Tavian unfolds Edda’s letter. The creases have worn through.'),
    ...say('Edda’s letter', 'Come home. Bring the core. The harbor is singing in two voices.'),
    ...say('Captain', 'That green stone on your wrist?'),
    ...say('Tavian', 'Edda taught me to feel the tide through it. One slow beat.'),
    ...say('Tavian', 'Can you see her on the pier? She carries a brass lamp.'),
    ...say('Captain', 'No lamp. Somebody’s about to wave both arms off, though.'),
  ],
  nia: [
    ...say('Nia', 'Tav! Give me that bag.'),
    ...say('Port Marche', 'He holds it out. She gets both arms round him.'),
    ...say('Tavian', 'There’s a letter for you in there. I started it three ports ago.'),
    ...say('Nia', 'Save it for supper. Did you spot Edda from the ship?'),
    ...say('Tavian', 'I thought she’d be here.'),
    ...say('Nia', 'She checked your landing time twice. Then she missed supper.'),
    ...say('Nia', 'I went over after last night’s tremor. Lamp still lit. No answer.'),
    ...say('Nia', 'Come on. I’ve got her workshop key. Northwest, past the market.'),
  ],
  workshop: [
    ...say('Tavian', 'Edda? It’s Tav.'),
    ...say('Port Marche', 'His old chair is tucked under the bench. The leg’s been mended.'),
    ...say('Nia', 'She made me do it twice. Said you’d notice a wobble.'),
    ...say('Tavian', 'I would’ve.'),
    ...say('Nia', 'Help me read her chart, will you? I want to know where she went.'),
  ],
  chart: [
    ...say('Tavian', 'Ink for the tide. A pinhole every time she heard the other beat.'),
    ...say('Nia', 'I can fit my thumb between any two holes.'),
    ...say('Tavian', 'Even here, where the tide turns. The second beat keeps going.'),
  ],
  'field-map': [
    ...say('Nia', 'Paper’s stuck. Here, lift the dry corner.'),
    ...say('Tavian', 'She circled the old tide stairs. This line runs under the wharf.'),
    ...say('Nia', 'Bram keeps those stairs chained. We’ll need him to let us in.'),
  ],
  'satchel-hook': [
    ...say('Nia', 'Her satchel’s gone. Wasn’t there something else on that hook?'),
    ...say('Tavian', 'The long case. See the dents from the buckles?'),
    ...say('Tavian', 'She packs that when she expects to be out for days.'),
  ],
  'clues-complete': [
    ...say('Tavian', 'Hold the map up to the window. She wrote on the back.'),
    ...say('Edda’s note', 'The second voice is not echo. Echo follows. This one waits.'),
    ...say('Quay runner', 'Nia! Bram needs you. Tide’s coming in and his inlet’s gone dry!'),
    ...say('Nia', 'Right where she drew that circle. Meet me on the east quay.'),
  ],
  bram: [
    ...say('Bram', 'Tav Merrow. Mind the chain.'),
    ...say('Tavian', 'Edda marked these stairs on her map. Have you seen her?'),
    ...bramGateReport,
  ],
  'gate-blocked': [
    ...say('Nia', 'Easy on the wheel. See that bracket bend?'),
    ...say('Tavian', 'We need a brace. Something that’ll take the weight.'),
    ...say('Nia', 'There’s a loose timber down the steps. I’ll hold the frame.'),
  ],
  'gate-opened': [
    ...say('Nia', 'Brace is in. Turn it now, Tav.'),
    ...say('Port Marche', 'The gate lifts. Rillik slips under the last bar.'),
    ...say('Tavian', 'Go on. All the way out to sea if you like.'),
    ...say('Port Marche', 'Rillik dives. Another clang. The water drops again.'),
    ...say('Nia', 'Tav, the lower landing!'),
    ...say('Port Marche', 'A plank splits down the middle. A blue head bobs up beside it.'),
  ],
  'first-bond': [
    { bondShot: 'return', speaker: 'Port Marche', text: 'The plank tips. Rillik lands on the high end. Tavian grabs the rail.' },
    { bondShot: 'return', speaker: 'Tavian', text: 'You came back for me.' },
    { bondShot: 'glow', speaker: 'Tavian', text: 'Wait. My cuff’s glowing.' },
    { bondShot: 'glow', speaker: 'Port Marche', text: 'The green Edenite pulses. A ring of light answers on Rillik’s tail.' },
    { bondShot: 'offer', speaker: 'Port Marche', text: 'Tavian lays his hand on the plank, palm up. He waits.' },
    { bondShot: 'touch', speaker: 'Port Marche', text: 'Rillik rests one webbed paw on the brass. The lights beat together.' },
    { bondShot: 'bond', speaker: 'Port Marche', text: 'Under Rillik’s paw, a blue crystal grows beside the green one.' },
    { bondShot: 'bond', speaker: 'Tavian', text: 'I can feel your heartbeat. Is it always that fast?' },
    { bondShot: 'bond', speaker: 'Tavian', text: 'Mine’s racing, too.' },
    { bondShot: 'bond', speaker: 'Field note', text: 'You’ve bonded. Open Start → Companions to call or release Rillik.' },
  ],
  'whistle-accepted': [
    ...say('Pell', 'Seen a silver whistle? Well, tin. Looks silver wet.'),
    ...say('Tavian', 'Where’d you lose it?'),
    ...say('Pell', 'Reeds east of the pier. The water went right over my boots.'),
  ],
  'whistle-returned': [
    ...say('Pell', 'That’s mine. See the tooth mark? Listen.'),
    ...say('Port Marche', 'Two bright notes. On the third, a plug of mud hits Tavian’s boot.'),
    ...say('Pell', 'Sorry. Here, Seli left a tincture for whoever found it.'),
  ],
  'whistle-imitation': [
    ...say('Port Marche', 'Two notes and a squeak. Rillik flattens its ears and squeaks back.'),
    ...say('Pell', 'That last one was a mistake.'),
    ...say('Port Marche', 'Rillik squeaks again. Pell takes a breath and joins in.'),
  ],
  'wrong-catch': [
    ...say('Fisher', 'Hold this edge? Every time I lift the net, its foot twists.'),
    ...say('Tavian', 'Lay it flat. Rillik, hum a little for us?'),
    ...say('Port Marche', 'At the low hum, Muddren uncurls its toes. Tavian slips the loop off.'),
    ...say('Fisher', 'There you go, love. Mud’s all yours.'),
  ],
  gleamwing: [
    ...say('Port Marche', 'Gleamwing beats against the glass. Its shadow fills the passage.'),
    ...gleamwingOffer,
  ],
  'sense-eddy': [
    ...say('Port Marche', 'Rillik puts its cheek to the wall. The cuff pulls at Tavian.'),
    ...say('Tavian', 'A drain behind the stone. That lever should clear the crossing.'),
  ],
  sluice: [
    ...say('Tavian', 'Up with the weight. Now the handle.'),
    ...say('Port Marche', 'The water drains. A bootprint shows in the silt.'),
    ...say('Tavian', 'A work boot. Half the quay wears those. Let’s follow the water.'),
  ],
  tressel: [
    ...say('Port Marche', 'Tressel drags a mouthful of splinters onto the boards.'),
    ...say('Tavian', 'Its nest is soaked. Back up a step, Rillik.'),
    ...say('Port Marche', 'Water knocks beneath them. Tressel drops the splinters and springs.'),
    ...say('Field note', 'Use Resonant Cry to lower agitation. Resonate offers a bond.'),
  ],
  'sense-channel': [
    ...say('Port Marche', 'Rillik follows a line of foam up to the chamber door.'),
    ...say('Tavian', 'Uphill. That’s where the water from the quay’s going.'),
  ],
  'boss-intro': [
    ...say('Port Marche', 'A violet shard falls through a tear in the air and hits the basin.'),
    ...say('Tavian', 'That clang. We heard it when the water dropped at the stairs.'),
    ...say('Port Marche', 'The water rises off the stone. Rillik hums. The shard goes still.'),
    ...say('Tavian', 'It’s waiting. Just like Edda said.'),
    ...say('Port Marche', 'Rillik falls silent. The shard rings out. A mask takes shape.'),
    ...say('Field note', 'Break the Rift Wretch’s Stability. Demons can’t bond.'),
  ],
  'boss-defeated': [
    ...say('Port Marche', 'The last shard slips back through the tear. The water keeps rising.'),
    ...say('Tavian', 'Rillik, can you feel my heartbeat? Just like on the plank.'),
    ...say('Port Marche', 'A paw settles on the blue crystal. The two beats fall together.'),
    ...say('Field note', 'Send three pulses through the cuff to seal the rift.'),
  ],
  sealed: [
    ...say('Port Marche', 'The tear closes. Water slaps down and runs out to sea.'),
    ...say('Tavian', 'The cuff’s still ticking. One beat inland. A fainter one north.'),
    ...say('Port Marche', 'A third fades. Rillik scratches at a loose stone by the basin.'),
  ],
  page: [
    ...say('Port Marche', 'Inside a fold of waxed cloth, one dry page in Edda’s hand.'),
    ...say('Edda’s page', 'Not all doors are opened from the other side.'),
    ...say('Edda’s page', 'After the tremor. One mile inland. Pulse twice as strong.'),
    ...say('Edda’s page', 'Tav, I came back to draw you the route. Inland again at low tide.'),
    ...say('Edda’s page', 'I’ve packed a spare pencil for you. E. Venn.'),
    ...say('Tavian', 'She got out. Nia needs to see this.'),
    ...say('Port Marche', 'He folds the page inside Edda’s letter.'),
  ],
  closing: [
    ...closingEvidence,
    ...say('Nia', 'I know the carters on that road. We’ll ask them in the morning.'),
    ...closingSupper,
  ],
  'closing-after': [
    ...say('Port Marche', 'Tavian digs out the unfinished letter and puts it in Nia’s hand.'),
    ...say('Nia', 'Three ports, Tav, and you got as far as “Dear Nia”?'),
    ...say('Port Marche', 'He lays the cuff by Edda’s map. Rillik slips out of its crystal.'),
    ...say('Port Marche', 'It turns twice in a coil of rope and falls asleep on his boot.'),
    ...say('Port Marche', 'On the map, a point along the inland road pulses once.'),
  ],
};

export const CLOSING_CHOICES: DialogueChoice[] = [
  { id: 'warm', label: 'Warm', text: 'I will. I missed you, Nia.' },
  { id: 'wry', label: 'Wry', text: 'Yes. The cook can hear it from you this time.' },
  { id: 'direct', label: 'Direct', text: 'First light. We go together.' },
];
