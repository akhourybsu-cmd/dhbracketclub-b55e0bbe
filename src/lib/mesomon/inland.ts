import { say } from './data/dialogue';
import { millChoices, millHint, millState, nextLevel } from './mill';
import type { DialogueChoice, DialogueLine, MesomonSaveV1, MillAction, StoryEvent } from './types';

export const ROAD_STEPS = [
  ['road_arrived', 'Nia was at the gate before me. We followed white handprints up the road.'],
  ['road_carter', 'The flour carter took Edda to the mill. She left something at the lookout.'],
  ['road_stone', 'Rillik found the old landing mark on the west bank.'],
  ['road_rail', 'East bank. Each turn fills two notches or drains three.'],
  ['road_wheel_open', 'The bridge floated level with the path. We can cross to the lookout.'],
  ['road_page', 'I shaded the blank sheet with Edda’s pencil. She took the north line.'],
  ['road_complete', 'Edda rang back from the north line. Nia and I signed the survey together.'],
] as const;

export function roadObjective(save: MesomonSaveV1) {
  const f = save.questFlags;
  if (f.road_complete) return save.player.mapId === 'inland'
    ? 'Mile One complete. Explore the orchards or head south to Port Marche.'
    : 'Mile One complete. Visit the quay or return to the mill through the north gate.';
  if (save.player.mapId !== 'inland') return 'Take the inland road through the gate north of the market.';
  if (!f.road_carter) return 'Find the flour carter up the road to the left.';
  if (!f.road_stone) return 'Read the survey stone on the west bank with Rillik.';
  if (!f.road_rail) return 'Cross the creek. Check the rail on the east bank.';
  if (!f.road_wheel_open) return 'Use the mill wheel to float the bridge to notch ' + millState(save).target + '.';
  if (!f.road_page) return 'Cross the floating bridge. Search the lookout to the right.';
  return 'Show Nia the rubbing by the road back to town.';
}

export function firstLight(save: MesomonSaveV1) {
  const tone = save.questFlags.response_tone;
  return [
    ...say('Port Marche', 'At first light the last paving stone drops into place.'),
    ...say('Tavian', 'I went to wake you. Your bed was made.'),
    ...say('Nia', tone === 'wry' ? 'So was the cook’s. He says you owe him a mug.' :
      tone === 'direct' ? 'I slept in my boots. You said first light.' :
      'Four years, Tav. I wasn’t missing the knock this time.'),
    ...say('Nia', 'There. Flour on the gatepost. His cart went left.'),
  ];
}

interface Encounter {
  lines: DialogueLine[];
  onFinish?: StoryEvent;
  id?: string;
  choices?: DialogueChoice[];
}

function panel(save: MesomonSaveV1, message?: string): Encounter {
  const { level, target } = millState(save);
  return {
    id: 'road-wheel-' + level + (message ? '-stop' : ''),
    lines: say('Mill wheel', message ?? ('Water ' + level + '/6. Float the bridge to ' + target + '.')),
    choices: millChoices,
  };
}

export function turnWheel(save: MesomonSaveV1, action: MillAction): Encounter | null {
  const f = save.questFlags;
  if (action === 'leave' || !f.road_carter || !f.road_stone || !f.road_rail || f.road_wheel_open) return null;
  const { level, target } = millState(save);
  const next = nextLevel(level, action);
  if (next === level) return panel(save, action === 'fill' ? 'No room for two. Drain first.' : 'Less than three. Fill first.');
  f.road_level = next;
  if (next !== target) return panel(save);
  f.road_wheel_open = true;
  return {
    id: 'bridge-afloat',
    lines: [
      ...say('Mile One', 'The iron pins slide home. Wet planks settle against the bank.'),
      ...say('Tavian', 'Go on, then. You’ve had a paw on that first board for ages.'),
    ],
  };
}

// Called on a cloned session only after the engine verifies reach and phase.
export function roadEncounter(save: MesomonSaveV1, id: string): Encounter | null {
  const f = save.questFlags;
  const { level, target } = millState(save);
  const reply = (speaker: string, ...lines: string[]) => ({ lines: say(speaker, ...lines) });
  switch (id) {
    case 'road-nia': {
      if (f.road_complete) return reply('Nia', 'Two names on the chart. I’m keeping this copy.');
      if (f.road_page) return {
        onFinish: 'road-complete',
        lines: [
          ...say('Nia', f.road_bell ? 'You traced the wire? Good. Three pulls.' : 'Three short pulls. Give me the line.'),
          ...say('Mile One', 'The bell rings three times. A drop falls from the eaves.'),
          ...say('Tavian', 'Try it ag—'),
          ...say('Mile One', 'Two quick taps. A pause. One last tap, very soft.'),
          ...say('Nia', 'That’s how she knocks. So she won’t wake the baby upstairs.'),
          ...say('Tavian', 'She made it to the north station.'),
          ...(f.whistle_imitation ? say('Mile One', 'Rillik whistles the reply. It gets the last note wrong again.') : []),
          ...say('Mile One', 'Tavian dates the chart. He slides the pencil over to Nia.'),
          ...say('Nia', 'You used to sign for both of us.'),
          ...say('Tavian', 'I used to do a lot of things.'),
          ...say('Mile One', 'Two names in the margin. One paw print in the flour.'),
        ],
      };
      if (!f.road_carter) return reply('Nia', 'I’ll splice this bell cord. Ask the man by the cart about Edda.');
      if (f.road_wheel_open) return reply('Nia', 'I heard the pins catch. What did she leave at the lookout?');
      if (f.road_rail && f.road_stone) return reply('Nia', 'If the wheel sticks, step away. Try Current Sense beside it.');
      return reply('Nia', 'A survey mark on each bank. Start at the stone by the water.');
    }
    case 'road-carter': {
      if (f.road_complete) return reply('Carter', 'Heard that bell all the way from the cart. Good news, was it?');
      if (f.road_page) return reply('Carter', 'Nia’s got the cord mended. Go on.');
      if (f.road_carter) return reply('Carter', f.road_wheel_open ? 'Mind your footing on those planks.' :
        'Find the stone on the west bank and the rail on the east. Then try the wheel.');
      f.road_carter = true;
      return { lines: [
        ...say('Carter', 'Brass lamp? Rode up with me yesterday. Held it out over the creek.'),
        ...say('Tavian', 'Edda Venn. Do you know where she went?'),
        ...say('Carter', 'Lost sight of her past the mill. Left her pad at the lookout.'),
        ...say('Carter', 'Bridge floats. Check the stone here and the rail across the creek.'),
        ...say('Tavian', 'Old survey marks. Rillik, can you find them?'),
      ] };
    }
    case 'road-stone':
    case 'road-rail': {
      f.companion_released = true;
      const west = id === 'road-stone';
      const key = west ? 'road_stone' : 'road_rail';
      const first = !f[key];
      f[key] = true;
      return { lines: [
        ...(first ? say('Mile One', west ? 'Rillik wipes the moss off a row of cuts. One shines blue.' :
          'Rillik noses a brass plate out from under the rail.') : []),
        ...say('Field note', west ? 'West stone · The bridge locks at notch ' + target + '.' :
          'East rail · Fill adds two. Drain takes three. The gauge holds six.'),
        ...(first && f.road_stone && f.road_rail && f.road_carter ? say('Tavian', 'That’s both. Let’s try the wheel upstream.') : []),
      ] };
    }
    case 'road-wheel':
      if (f.road_wheel_open) return reply('Tavian', 'Both pins are in. The bridge will hold.');
      if (!f.road_carter || !f.road_stone || !f.road_rail) return reply('Tavian', roadObjective(save));
      return panel(save);
    case 'road-page': {
      if (!f.road_wheel_open) return null;
      if (f.road_page) return reply('Edda’s page', 'North station. Three pulls when you get here. I’ll answer.');
      f.road_page = true;
      return { lines: [
        ...say('Mile One', 'A pad tied to the rail. A pencil tucked into the binding.'),
        ...say('Tavian', 'She sharpened it for me. All that way, and the page is blank.'),
        ...say('Mile One', 'Rillik catches a claw in a groove in the paper.'),
        ...say('Tavian', 'Wait. She tore off the top sheet.'),
        ...say('Mile One', 'He rubs the flat of the lead across the page. White letters rise.'),
        ...say('Edda’s page', 'Tav. The mill bell rang with the cord cut. I felt it in my teeth.'),
        ...say('Edda’s page', 'I’m following the line to the north station.'),
        ...say('Edda’s page', 'Three pulls when you get here. I’ll answer.'),
        ...say('Tavian', 'Nia’s been fixing that cord all morning.'),
      ] };
    }
    case 'road-basket':
      if (f.road_basket) return reply('Tavian', 'An apple core. Rillik even ate the label.');
      f.road_basket = true;
      save.inventory.tincture = (save.inventory.tincture ?? 0) + 1;
      return reply('Field note', 'Nia packed apples and a healing tincture. Tincture +1.');
    case 'road-bell':
      if (f.road_complete) return reply('Mile One', 'The clapper is still warm.');
      f.road_bell = true;
      return reply('Tavian', f.road_page ? 'Three pulls. We can do that from Nia’s end.' :
        'The cord runs all the way down to Nia. A second wire leads north.');
    default: return null;
  }
}

export function roadSense(save: MesomonSaveV1, byWheel: boolean) {
  const { level, target } = millState(save);
  if (byWheel && !save.questFlags.road_wheel_open && save.questFlags.road_stone && save.questFlags.road_rail) {
    return millHint(level, target) === 'fill' ? 'Rillik nudges the intake. Try Fill (+2).' : 'Rillik paws at the spillway. Try Drain (−3).';
  }
  return roadObjective(save);
}
