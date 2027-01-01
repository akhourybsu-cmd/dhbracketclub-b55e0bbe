import { partName, seatAvailable, type Focus, type Table, type TurnTable } from './table';

export const onStage = ({ mine, scene }: TurnTable) =>
  mine !== null && (mine === 'gm' || scene.cast.includes(mine));

export function focusName(t: TurnTable, focus: Focus) {
  return focus === 'all' ? 'Open floor' : partName(t, focus);
}

// fp_act allows an interjection. Only the invited character (or the first
// character on an open floor) hands the scene back to the game master.
export function spotlight(t: TurnTable) {
  const { mine, scene, seats } = t;
  const focus = scene.focus;
  const present = onStage(t);
  const gm = mine === 'gm';
  const open = focus === 'all';
  const vacant = open ? !scene.cast.some(id => seats[id]) : !seats[focus];
  const yours = focus === mine;
  const invited = yours || (open && present && !gm);
  const name = focusName(t, focus);
  const member = open || vacant || yours ? '' : seats[focus];
  const who = open ? 'Anyone onstage' : member ? name + ' · ' + member : name;
  const heading = vacant ? (open ? 'No players onstage' : 'Open seat')
    : yours ? 'Your turn' : open ? 'Open floor' : 'Up next';
  const join = seatAvailable(t);
  const action = !mine ? (join ? 'Take a part' : 'View cast')
    : gm ? 'Answer the table' : !present ? 'Table talk'
    : (invited ? 'Reply as ' : 'Chime in as ') + partName(t,mine);

  let hint: string;
  if (!mine) {
    if (!join) hint = t.reserved
      ? 'Follow the scene until the ' + partName(t,t.reserved) + ' seat opens.'
      : 'You’re watching. You can join when a seat opens.';
    else if (vacant && !open && (!t.reserved || t.reserved === focus))
      hint = focus === 'gm' ? 'Take the game master seat to direct the scene.' : 'Choose ' + name + ' in Cast to answer first.';
    else hint = 'Take a part to join in, or follow the story here.';
  } else if (gm) {
    hint = vacant ? (open ? 'Choose a scene with a seated player, or wait for someone to take a part.' : 'That seat is open. Pass the spotlight to a player or open the floor.')
      : yours ? 'Describe what happens or speak for someone in town. Choose who answers next.'
      : open ? 'Any character here can answer. You can also call on someone.'
      : name + ' has the floor. Let them reply or pass the spotlight.';
  } else if (!present) {
    hint = 'You’re offstage. Use table talk until the game master brings you back.';
  } else if (vacant) {
    hint = focus === 'gm' ? 'The game master’s seat is open in Cast. You can still chime in.'
      : name + ' has no player yet. You can chime in while the seat is open.';
  } else if (invited) {
    hint = (open ? 'Anyone here can answer first.' : 'Say something or describe what you try.') +
      (seats.gm ? ' The game master replies next.' : ' The game master seat is still open.');
  } else {
    hint = name + ' is up. You can chime in without taking their turn.';
  }
  return { heading, who, focus, vacant, invited, hint, action };
}

export function latestBeat(t: Table) {
  // A comment or a chapter receipt is never the scene's last line of dialogue.
  const start = t.scene.seq ?? 0;
  return [...(t.story?.recent ?? []),...t.messages].reverse().find(turn =>
    turn.seq > start && turn.kind !== 'ooc' && turn.kind !== 'chapter_transition'
  );
}
