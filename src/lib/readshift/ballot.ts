import type { RsGuess } from './dbTypes';
import { DEFAULT_SCORING } from './constants';

export interface ReadBallot {
  picks: Record<string, string>;
  strong: string | null;
}

export function loadBallot(rows: RsGuess[], reader: string): ReadBallot {
  const own = rows.filter(row => row.reader_user_id === reader);
  const picks: Record<string, string> = {};
  for (const row of own) if (row.guessed_user_id) picks[row.answer_id] = row.guessed_user_id;
  const strong = own.filter(row => row.is_strong_read).map(row => row.answer_id).sort()[0] ?? null;
  return { picks, strong };
}

export function chooseAuthor(ballot: ReadBallot, id: string, person: string, armStar: boolean): ReadBallot {
  const picks = { ...ballot.picks };
  if (picks[id] === person) {
    delete picks[id];
    return { picks, strong: ballot.strong === id ? null : ballot.strong };
  }
  picks[id] = person;
  return { picks, strong: armStar ? id : ballot.strong };
}

// One changed card per request. Compare both the guess and the previous star
// so another device can't silently overwrite an edit or move a newer star.
export function pickArgs(round: string, reader: string, before: ReadBallot, after: ReadBallot) {
  const id = [...Object.keys(before.picks), ...Object.keys(after.picks)]
    .find(key => before.picks[key] !== after.picks[key]) ?? after.strong ?? before.strong;
  if (!id) throw new Error('Choose an answer.');
  return {
    _round_id: round,
    _reader: reader,
    _answer: id,
    _guess: after.picks[id] ?? null,
    _starred: after.strong === id,
    _expected_guess: before.picks[id] ?? null,
    _expected_star: before.strong,
  };
}

export const strongTotal = DEFAULT_SCORING.correctReadPoints + DEFAULT_SCORING.strongReadBonus;
