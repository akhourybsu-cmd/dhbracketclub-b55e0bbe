import { describe, expect, it } from 'vitest';
import {
  chapterStep, chapterView, doors, newChapter, panelKeys, readChapter, rehearsal, type ChapterCommand, type ChapterState,
} from '@/games/dead-air/chapterOne';

function play(start: ChapterState, ...commands: ChapterCommand[]) {
  return commands.reduce(chapterStep, start);
}
function saveAndReload(state: ChapterState) {
  return readChapter(JSON.parse(JSON.stringify(state)));
}
function garden() {
  return play(newChapter(), 'next', 'tune', 'inspect', 'inspect');
}
function weatherBooth() {
  return play(garden(), 'tune', 'inspect', 'inspect');
}

describe('Dead Air · Continuity', () => {
  it('has three distinct painted doors to inspect in each feed', () => {
    let room = newChapter();
    const descriptions = new Set<string>();
    for (const feed of ['house', 'tape']) {
      expect(room.feed).toBe(feed);
      for (const door of doors) {
        expect(chapterView(room).actionLabel).toBe('Inspect ' + door);
        room = chapterStep(room, 'inspect');
        descriptions.add(chapterView(room).line);
        room = chapterStep(room, 'next');
      }
      room = chapterStep(room, 'tune');
    }
    expect(descriptions.size).toBe(6);
    expect(room.behind).toBe(false);
  });

  it('keeps the front of the Garden flat out of reach of the HOUSE latch', () => {
    const front = play(newChapter(), 'next', 'inspect');
    expect(chapterView(front).line).toMatch(/fingertip/);
    expect(front).toMatchObject({ behind: false, latchOpen: false });
    for (let i = 0; i < 3; i++) {
      const state = play(front, ...Array<ChapterCommand>(i).fill('next'), 'inspect', 'side', 'inspect');
      expect(state).toMatchObject({ section: 'continuity', latchOpen: false });
    }
  });

  it('restores the inspected scuffs, position behind the flat, latch and map across reloads', () => {
    const scuffs = play(newChapter(), 'next', 'tune', 'inspect');
    expect(chapterView(saveAndReload(scuffs)).actionLabel).toBe('Follow scuffs');
    const behind = chapterStep(saveAndReload(scuffs), 'inspect');
    expect(saveAndReload(behind)).toEqual(behind);
    expect(behind).toMatchObject({ door: 1, feed: 'tape', behind: true, latchOpen: false });
    expect(chapterStep(behind, 'previous')).toEqual(behind);
    const present = chapterStep(saveAndReload(behind), 'tune');
    expect(present).toMatchObject({ feed: 'house', behind: true, latchOpen: false });
    expect(chapterView(present).actionLabel).toBe('Lift latch');
    const map = chapterStep(saveAndReload(present), 'inspect');
    expect(chapterView(saveAndReload(map)).actionLabel).toBe('Take crew map');
    expect(chapterStep(saveAndReload(map), 'inspect')).toMatchObject({ section: 'stand-by', feed: 'house', panelStep: 0 });
  });

  it('lets Nell step back out and follow the route again without closing the latch', () => {
    const open = play(garden(), 'tune', 'inspect');
    const front = chapterStep(open, 'side');
    expect(front).toMatchObject({ door: 1, feed: 'house', behind: false, latchOpen: true });
    const back = play(front, 'tune', 'inspect', 'inspect');
    expect(chapterView(back).actionLabel).toBe('Tune to HOUSE');
    expect(chapterView(chapterStep(back, 'inspect')).actionLabel).toBe('Take crew map');
  });
});

describe('Dead Air · Stand By', () => {
  it('allows the rehearsal to be studied in either direction and identifies the lamp test without sound', () => {
    let scene = play(weatherBooth(), 'tune');
    expect(scene.frame).toBe(0);
    expect(chapterStep(scene, 'previous').frame).toBe(0);
    scene = chapterStep(scene, 'next');
    expect(chapterView(scene).line).toMatch(/hands in her pockets/);
    const hold = chapterStep(scene, 'next');
    const roll = chapterStep(hold, 'next');
    expect(chapterView(hold).line).toMatch(/open palm/);
    expect(chapterView(roll).line).toMatch(/circles one finger/);
    expect(chapterStep(roll, 'next').frame).toBe(rehearsal.length - 1);
    expect(saveAndReload(chapterStep(roll, 'previous'))).toEqual(hold);
    expect(chapterStep(roll, 'inspect').frame).toBe(0);
    expect(play(hold, 'inspect', 'tune')).toMatchObject({ section: 'stand-by', feed: 'house', panelStep: 0 });
  });

  it('requires the two HOUSE cues in order and never counts the lamp as a hand signal', () => {
    const start = weatherBooth();
    expect(chapterView(start).actionLabel).toBe('Press ' + panelKeys[0]);
    expect(play(start, 'inspect')).toMatchObject({ notice: 'lamp', panelStep: 0 });
    const wrong = play(start, 'previous', 'inspect');
    expect(wrong).toMatchObject({ panelKey: 2, panelStep: 0, notice: 'wrong-cue' });
    const hold = play(start, 'next', 'inspect');
    expect(hold).toMatchObject({ panelKey: 1, panelStep: 1 });
    expect(play(hold, 'previous', 'inspect', 'previous', 'inspect').panelStep).toBe(0);
    expect(chapterStep(hold, 'inspect').panelStep).toBe(1);
    expect(start).toEqual(weatherBooth());
  });

  it('restores the first correct input and releases the credit only when Roll follows Hold', () => {
    const original = play(weatherBooth(), 'next', 'inspect');
    const resumed = saveAndReload(original);
    expect(resumed).toEqual(original);
    const review = play(resumed, 'tune', 'next', 'next', 'next', 'tune');
    expect(review.panelStep).toBe(1);
    expect(review.panelKey).toBe(1);
    const finished = play(saveAndReload(review), 'next', 'inspect');
    expect(finished).toMatchObject({ panelStep: 2, receipt: false, feed: 'house' });
    expect(chapterView(finished).line).toMatch(/RUTH BELL.*FLOOR DIRECTOR/);
    expect(saveAndReload(finished)).toEqual(finished);
  });

  it('allows the receipt to be collected before the panel or after filing the credit', () => {
    const early = play(weatherBooth(), 'side');
    expect(saveAndReload(early)).toEqual(early);
    expect(early).toMatchObject({ panelStep: 0, receipt: true });
    expect(chapterView(early).line).toMatch(/R\. Bell.*heels/);
    const solved = play(early, 'inspect', 'next', 'inspect', 'next', 'inspect');
    expect(solved).toMatchObject({ panelStep: 2, receipt: true });

    const late = play(weatherBooth(), 'next', 'inspect', 'next', 'inspect', 'inspect');
    expect(late).toMatchObject({ panelStep: 2, receipt: false });
    const receipt = chapterStep(saveAndReload(late), 'side');
    expect(chapterView(receipt).speaker).toBe('Bellwether Shoe Repair');
    expect(receipt).toMatchObject({ panelStep: 2, receipt: true });
    expect(play(saveAndReload(receipt), 'inspect', 'side')).toEqual(receipt);
  });

  it('files the credit only on request and remembers filing through the rehearsal, receipt and reload', () => {
    const shutter = play(weatherBooth(), 'next', 'inspect', 'next', 'inspect');
    const fromPocket = play(shutter, 'side', 'inspect');
    expect(fromPocket.creditFiled).toBe(false);
    expect(chapterView(fromPocket).actionLabel).toBe('File crew credit');
    const filed = chapterStep(saveAndReload(fromPocket), 'inspect');
    expect(filed.creditFiled).toBe(true);
    const afterRevisit = play(filed, 'inspect', 'next', 'tune', 'side', 'inspect');
    expect(saveAndReload(afterRevisit)).toMatchObject({ creditFiled: true, panelStep: 2, receipt: true });
    expect(chapterView(saveAndReload(afterRevisit)).actionLabel).toBe('Review rehearsal');
    expect(readChapter({ section: 'stand-by', panelStep: 0, creditFiled: true }).creditFiled).toBe(false);
  });

  it('safely decodes malformed or unrelated saves at reachable positions', () => {
    for (const value of [null, 'ruth', [], { section: 'unknown' }]) expect(readChapter(value)).toEqual(newChapter());
    expect(readChapter({ section: 'stand-by', panelStep: 7, frame: -1, panelKey: '2', receipt: 1, notice: 'credit' }))
      .toMatchObject({ panelStep: 0, frame: 0, panelKey: 0, receipt: false, notice: 'scene' });
    expect(readChapter({ section: 'continuity', door: 2, behind: true, notice: 'receipt' }))
      .toMatchObject({ door: 1, behind: true, receipt: false, notice: 'scene' });
  });
});

describe('chapter checkpoints', () => {
  it('restores the same dialogue, controls and next move at every reachable puzzle position', () => {
    const commands: ChapterCommand[] = ['previous', 'next', 'inspect', 'tune', 'side'];
    const queue = [newChapter()];
    const visited = new Set<string>();
    for (let i = 0; i < queue.length; i++) {
      const state = queue[i];
      const key = JSON.stringify(state);
      if (visited.has(key)) continue;
      visited.add(key);
      const restored = saveAndReload(state);
      expect(chapterView(restored)).toEqual(chapterView(state));
      for (const command of commands) {
        const next = chapterStep(state, command);
        expect(chapterView(chapterStep(restored, command))).toEqual(chapterView(next));
        if (!visited.has(JSON.stringify(next))) queue.push(next);
      }
    }
  });
});
