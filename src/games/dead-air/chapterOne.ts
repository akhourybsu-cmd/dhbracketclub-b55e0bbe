export type ChapterCommand = 'previous' | 'next' | 'inspect' | 'tune' | 'side';
type Feed = 'house' | 'tape';
type Position = 0 | 1 | 2;
type Notice = 'scene' | 'door' | 'scuffs' | 'lamp' | 'wrong-cue' | 'hold' | 'shutter' | 'credit' | 'receipt';

export interface ChapterState {
  section: 'continuity' | 'stand-by';
  feed: Feed;
  door: Position;
  behind: boolean;
  latchOpen: boolean;
  frame: number;
  panelKey: Position;
  panelStep: Position;
  receipt: boolean;
  creditFiled: boolean;
  notice: Notice;
}

export interface ChapterView {
  speaker: string;
  line: string;
  actionLabel: string;
  secondaryLabel?: string;
  previousLabel?: string;
  nextLabel?: string;
  hint: string;
}

export const doors = ['Harbor', 'Garden', 'Kitchen'] as const;
export const panelKeys = ['Lamp', 'Hold', 'Roll'] as const;

export const rehearsal = [
  { speaker: 'Rehearsal · 1 / 4', line: 'Ruth steps under the weather shutter. Someone hands her a slate marked STAND BY.' },
  { speaker: 'Rehearsal · 2 / 4', line: 'The lamp flashes. Ruth still has both hands in her pockets. “Bulb works,” someone says.' },
  { speaker: 'Rehearsal · 3 / 4', line: 'Ruth raises an open palm. The crew stops. She holds it there until the set goes quiet.' },
  { speaker: 'Rehearsal · 4 / 4', line: 'She circles one finger. The shutter rolls up and daylight spills across her shoes.' },
] as const;

const doorClues: Record<Feed, readonly string[]> = {
  house: [
    'The brass handle comes away in Nell’s hand. Behind it, plain plywood. She slips it back on.',
    'A real latch, on the back of a painted door. From this side Nell can just brush it with a fingertip.',
    'White tiles and a blue kettle, all brushstrokes. Even the steam is painted on.',
  ],
  tape: [
    'A stagehand dabs white paint on the harbor waves. The floorboards in front are spotless.',
    'Twin heel marks turn sideways at the garden gate. A stagehand slipped behind this flat.',
    'Someone has chalked KETTLE BACK TO PROPS on the floor. The painted door has no hinges.',
  ],
};

export function newChapter(): ChapterState {
  return {
    section: 'continuity', feed: 'house', door: 0, behind: false, latchOpen: false,
    frame: 0, panelKey: 0, panelStep: 0, receipt: false, creditFiled: false, notice: 'scene',
  };
}

function position(value: unknown): Position {
  return value === 1 || value === 2 ? value : 0;
}

function validNotice(state: ChapterState, value: unknown): Notice {
  if (state.section === 'continuity') {
    if (value === 'scuffs' && state.door === 1 && state.feed === 'tape' && !state.behind) return value;
    if (value === 'door' && !state.behind) return value;
    return 'scene';
  }
  if (state.feed === 'tape') return 'scene';
  if (value === 'receipt' && state.receipt) return value;
  if (state.panelStep === 2) return state.creditFiled ? 'credit' : 'shutter';
  if (value === 'hold' && state.panelStep === 1) return value;
  if (value === 'lamp' || value === 'wrong-cue') return value;
  return 'scene';
}

/** Decode a stored puzzle without allowing broken positions or dialogue to strand a player. */
export function readChapter(value: unknown): ChapterState {
  const state = newChapter();
  if (!value || typeof value !== 'object') return state;
  const raw = value as Record<string, unknown>;
  if (raw.section !== 'continuity' && raw.section !== 'stand-by') return state;
  state.section = raw.section;
  state.feed = raw.feed === 'tape' ? 'tape' : 'house';
  if (raw.section === 'continuity') {
    state.behind = raw.behind === true;
    state.door = state.behind ? 1 : position(raw.door);
    state.latchOpen = raw.latchOpen === true;
  } else {
    state.latchOpen = true;
    const frame = raw.frame;
    state.frame = typeof frame === 'number' && Number.isInteger(frame) && frame >= 0 && frame < rehearsal.length ? frame : 0;
    state.panelKey = position(raw.panelKey);
    state.panelStep = position(raw.panelStep);
    state.receipt = raw.receipt === true;
    state.creditFiled = state.panelStep === 2 && raw.creditFiled === true;
  }
  state.notice = validNotice(state, raw.notice);
  return state;
}

function nextPosition(index: Position, command: 'previous' | 'next'): Position {
  return ((index + (command === 'next' ? 1 : 2)) % 3) as Position;
}

function continuityStep(s: ChapterState, command: Exclude<ChapterCommand, 'tune'>): ChapterState {
  if (command === 'previous' || command === 'next') {
    return s.behind ? s : { ...s, door: nextPosition(s.door, command), notice: 'scene' };
  }
  if (command === 'side') return s.behind ? { ...s, behind: false, notice: 'scene' } : s;
  if (s.behind) {
    if (s.feed === 'tape') return { ...s, feed: 'house', notice: 'scene' };
    if (!s.latchOpen) return { ...s, latchOpen: true };
    return { ...newChapter(), section: 'stand-by', latchOpen: true };
  }
  if (s.feed === 'tape' && s.door === 1) {
    return s.notice === 'scuffs' ? { ...s, behind: true, notice: 'scene' } : { ...s, notice: 'scuffs' };
  }
  if (s.notice === 'door') return { ...s, door: nextPosition(s.door, 'next'), notice: 'scene' };
  return { ...s, notice: 'door' };
}

function standByStep(s: ChapterState, command: Exclude<ChapterCommand, 'tune'>): ChapterState {
  if (s.feed === 'tape') {
    if (command === 'side') return s;
    const frame = command === 'inspect' ? (s.frame + 1) % rehearsal.length
      : Math.min(rehearsal.length - 1, Math.max(0, s.frame + (command === 'next' ? 1 : -1)));
    return { ...s, frame };
  }
  if (command === 'side') return { ...s, receipt: true, notice: 'receipt' };
  if (s.notice === 'receipt') return command === 'inspect' ? { ...s, notice: s.panelStep === 2 ? (s.creditFiled ? 'credit' : 'shutter') : 'scene' } : s;
  if (s.panelStep === 2) {
    if (command !== 'inspect') return s;
    return s.creditFiled ? { ...s, feed: 'tape', notice: 'scene' } : { ...s, creditFiled: true, notice: 'credit' };
  }
  if (command === 'previous' || command === 'next') return { ...s, panelKey: nextPosition(s.panelKey, command), notice: 'scene' };
  if (s.panelKey === 0) return { ...s, panelStep: 0, notice: 'lamp' };
  if (s.panelKey === 1) return { ...s, panelStep: 1, notice: 'hold' };
  return s.panelStep === 1 ? { ...s, panelStep: 2, notice: 'shutter' } : { ...s, panelStep: 0, notice: 'wrong-cue' };
}

export function chapterStep(state: ChapterState, command: ChapterCommand): ChapterState {
  if (command === 'tune') {
    return { ...state, feed: state.feed === 'house' ? 'tape' : 'house', notice: 'scene' };
  }
  return state.section === 'continuity' ? continuityStep(state, command) : standByStep(state, command);
}

function continuityView(s: ChapterState): ChapterView {
  if (s.behind) {
    const base = { speaker: 'Behind the Garden flat', secondaryLabel: 'Step out', hint: 'Keep Nell behind the flat and tune to HOUSE. She can reach the latch from here.' };
    if (s.feed === 'tape') return { ...base, line: 'Nell stands sideways in the stagehand’s tracks. A square of clean wood marks where the latch will go.', actionLabel: 'Tune to HOUSE' };
    if (s.latchOpen) return { ...base, line: 'A crew map unfolds from the back of the flat. Someone pencilled a route to the weather booth and signed it R.B.', actionLabel: 'Take crew map' };
    return { ...base, line: 'The latch is right under Nell’s thumb.', actionLabel: 'Lift latch' };
  }
  const label = doors[s.door];
  const view = {
    speaker: 'Continuity · ' + label,
    actionLabel: 'Inspect ' + label,
    previousLabel: 'Previous door', nextLabel: 'Next door',
    hint: 'Look for a path a stagehand could walk in TAPE. A painted handle can’t open a painted door.',
  };
  if (s.notice === 'scuffs') return { ...view, actionLabel: 'Follow scuffs', line: doorClues.tape[1] };
  if (s.notice === 'door') return { ...view, actionLabel: 'Next door', line: doorClues[s.feed][s.door] };
  const line = s.feed === 'house'
    ? ['A harbor, a garden, a kitchen. Three doors stand in a row. On the first, the blue paint has cracked along the waves.', 'Hollyhocks climb the painted garden gate. There’s a sliver of light at one edge.', 'A kettle hangs beside the kitchen door. One patch of blue paint still shines.'][s.door]
    : ['A strip of masking tape under the harbor reads TAKE THREE.', 'Two dark scuffs break the white dust under the garden gate.', 'The kitchen waits under its work light. A chalk arrow on the floor points to props.'][s.door];
  return { ...view, line };
}

export function chapterView(s: ChapterState): ChapterView {
  if (s.section === 'continuity') return continuityView(s);
  const hint = 'Step through TAPE. Watch Ruth’s hands when the lamp flashes, then try her two cues on the HOUSE panel.';
  if (s.feed === 'tape') return {
    ...rehearsal[s.frame], hint, actionLabel: s.frame === rehearsal.length - 1 ? 'Rewind rehearsal' : 'Next frame',
    previousLabel: s.frame > 0 ? 'Previous frame' : undefined,
    nextLabel: s.frame < rehearsal.length - 1 ? 'Next frame' : undefined,
  };
  if (s.notice === 'receipt') return {
    speaker: 'Bellwether Shoe Repair', line: '“R. Bell. Both heels, rubber. Paid.” The paper is folded to the width of a coat pocket.',
    actionLabel: 'Back to panel', hint: 'The receipt stays with Nell’s reel.',
  };
  const secondaryLabel = s.receipt ? 'Read receipt' : 'Check coat pocket';
  if (s.panelStep === 2) return s.creditFiled ? {
    speaker: 'Chapter 1 · Filed', line: 'Nell slips Ruth’s card inside the reel can, name up. This time it will travel with the picture.',
    actionLabel: 'Review rehearsal', secondaryLabel, hint: 'The crew credit is filed. A work coat still hangs beside the panel.',
  } : {
    speaker: 'Weather shutter · Crew credit', line: 'Daylight catches the card behind the shutter. RUTH BELL — FLOOR DIRECTOR. The lettering is in her own hand.',
    actionLabel: 'File crew credit', secondaryLabel, hint: 'The card belongs with the sign-off reel.',
  };
  const panelLine = s.panelStep === 1 ? 'HOLD is lit. The relay is waiting for the next cue.'
    : 'Three keys beneath a closed shutter. Across the glass, Nell’s receiver picks up a rehearsal.';
  return {
    speaker: 'Stand By · ' + panelKeys[s.panelKey],
    line: s.notice === 'lamp' ? 'The bulb blinks on and goes dark. Just a lamp test. The shutter hasn’t moved.'
      : s.notice === 'wrong-cue' ? 'The relay clicks once and lets go. Ruth gave the crew a cue before she rolled.'
      : panelLine,
    actionLabel: 'Press ' + panelKeys[s.panelKey], secondaryLabel,
    previousLabel: 'Previous key', nextLabel: 'Next key', hint,
  };
}
