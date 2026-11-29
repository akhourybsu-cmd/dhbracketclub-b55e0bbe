import type { PocketDirection } from '@/components/pocket/PocketHandheld';
import { getSoundSettings } from '@/hooks/useSoundSettings';
import { readLocal, writeLocal } from '@/lib/riftwatch/preferences';
import { draw, invalidateFrame } from './art.js';
import { chapterStep, chapterView, newChapter, type ChapterState } from './chapterOne';
import { drawChapterArt } from './chapterArt';
import { interaction, jump, makeRoom, STEP, tick, tune } from './engine.js';
import { newOpening, readCheckpoint, writeCheckpoint, type Checkpoint } from './checkpoint';
import { ending, hints, opening } from './opening';

type Mode = 'title' | 'intro' | 'room' | 'still' | 'outro' | 'chapter' | 'end';
type Horizontal = 'left' | 'right';
type Action = { label: string; invoke: () => void };
type RoomAction = 'monitor' | 'camera' | 'empty' | 'master' | 'none';
type AudioWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
export interface OpeningView {
  mode: Mode;
  speaker: string;
  line: string;
  action?: Action;
  secondary?: Action;
  feed: 'house' | 'tape';
  checkpoint: Checkpoint;
  paused: boolean;
  canRestart: boolean;
  confirmRestart: boolean;
  hint: string;
  assist: boolean;
  muted: boolean;
  reduced: boolean;
  held: PocketDirection | null;
  wipe: number;
  chapter?: ChapterState;
}

const labels: Record<Exclude<RoomAction, 'none'>, string> = {
  monitor: 'View monitor', camera: 'Read mark', empty: 'Inspect deck', master: 'Load master',
};
const bindings: Record<string, 'left' | 'right' | 'up' | 'down' | 'a' | 'b'> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyZ: 'a', KeyX: 'b', Space: 'a', Enter: 'a',
};
const motionQuery = '(prefers-reduced-motion: reduce)';
const horizontal = (value: PocketDirection): value is Horizontal => value === 'left' || value === 'right';

export function createOpening(canvas: HTMLCanvasElement, scope: string, publish: (view: OpeningView) => void,
  moveChoice: (direction: PocketDirection) => void, activateChoice: () => boolean) {
  const graphics = canvas.getContext('2d');
  const media = window.matchMedia(motionQuery);
  const model = { mode: 'title' as Mode, shot: 'wide', room: makeRoom(), reduced: media.matches };
  const saveKey = 'dh:dead-air:save:v1:' + scope;
  const prefsKey = 'dh:dead-air:preferences:v1:' + scope;
  const prefs = readLocal<{ assist?: boolean; muted?: boolean }>(prefsKey);
  let saved = readCheckpoint(saveKey);
  let progress = saved ?? newOpening();
  let lastChapterFrame: ChapterState | null = null;
  let beat = 0;
  let hintLevel = 0;
  let actionKey = '';
  let filmAfter = false;
  let audio: AudioContext | null = null;
  let animation = 0;
  let previous = 0;
  let accumulator = 0;
  let pointerStart = 0;
  let nudge: { direction: Horizontal; until: number } | null = null;
  const keys = new Map<string, Horizontal>();
  let view: OpeningView = {
    mode: 'title', speaker: '', line: '', feed: 'house', checkpoint: 'entrance',
    paused: false, canRestart: false, confirmRestart: false, hint: '', assist: prefs?.assist === true, muted: prefs?.muted === true,
    reduced: model.reduced, held: null, wipe: 0,
  };

  function show(patch: Partial<OpeningView>) {
    view = { ...view, ...patch };
    publish(view);
  }

  function commit() {
    saved = progress;
    writeCheckpoint(saveKey, saved);
  }

  function tone(hz: number, duration = .08) {
    const settings = getSoundSettings();
    if (view.muted || !settings.master || !settings.categories.ambient || document.hidden || view.paused) return;
    try {
      const Audio = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
      if (!Audio) return;
      audio ||= new Audio();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
      const osc = audio.createOscillator();
      const volume = audio.createGain();
      const now = audio.currentTime;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, now);
      volume.gain.setValueAtTime(.0001, now);
      volume.gain.exponentialRampToValueAtTime(.045, now + .012);
      volume.gain.exponentialRampToValueAtTime(.0001, now + duration);
      osc.connect(volume).connect(audio.destination);
      osc.start(now);
      osc.stop(now + duration + .02);
    } catch {
      // Captions and picture carry every important cue.
    }
  }

  function silence() {
    const current = audio;
    audio = null;
    if (current && current.state !== 'closed') void current.close().catch(() => {});
  }

  function clear() {
    keys.clear();
    nudge = null;
    if (view.held !== null) show({ held: null });
  }

  function setMode(mode: Mode, body: Partial<OpeningView>) {
    clear();
    model.mode = mode;
    actionKey = '';
    show({ mode, chapter: undefined, ...body });
  }

  function message(speaker: string, line: string) {
    show({ speaker, line });
  }

  function showTitle() {
    filmAfter = false;
    setMode('title', {
      speaker: 'Chapter 1', line: 'Camera Two', canRestart: !!saved, hint: '',
      action: {
        label: saved ? 'Continue' : 'Tune in',
        invoke: saved ? resume : () => startOpening(false),
      },
      secondary: saved ? { label: 'Replay film', invoke: () => startOpening(true) } : undefined,
    });
  }

  function resume() {
    if (!saved) return;
    progress = saved;
    if (progress.chapterOne) {
      enterChapter(progress.chapterOne);
    } else if (progress.introBeat !== null) {
      beat = progress.introBeat;
      showFilm('intro');
    } else if (progress.replyBeat !== null) {
      beat = progress.replyBeat;
      showFilm('outro');
    } else {
      enterRoom(progress.checkpoint, progress.inspectingMonitor);
    }
  }

  function startOpening(afterSave: boolean) {
    filmAfter = afterSave;
    if (!afterSave) {
      progress = { ...newOpening(), introBeat: 0 };
      commit();
    }
    beat = 0;
    tone(330, .18);
    showFilm('intro');
  }

  function finishFilm() {
    if (filmAfter) {
      filmAfter = false;
      resume();
    } else {
      enterRoom('entrance');
    }
  }

  function showFilm(mode: 'intro' | 'outro') {
    const isIntro = mode === 'intro';
    const choices = isIntro ? opening : ending;
    const [shot, speaker, line] = choices[beat];
    model.shot = shot;
    let label = 'Next';
    if (isIntro && beat === choices.length - 1) label = 'Enter studio';
    if (!isIntro && beat === 1) label = 'Raise hand';
    if (!isIntro && beat === choices.length - 1) label = 'File reel';
    setMode(mode, {
      speaker, line,
      action: { label, invoke: () => advanceFilm(isIntro) },
      secondary: isIntro ? { label: 'Skip film', invoke: finishFilm } : undefined,
    });
  }

  function advanceFilm(isIntro: boolean) {
    beat += 1;
    if (isIntro) {
      if (beat < opening.length) {
        if (!filmAfter) { progress = { ...progress, introBeat: beat }; commit(); }
        showFilm('intro');
      }
      else finishFilm();
      return;
    }
    if (beat < ending.length) {
      progress = { ...progress, replyBeat: beat, story: { ...progress.story, raisedHand: beat >= 2 } };
      commit();
      showFilm('outro');
      return;
    }
    const chapterOne = newChapter();
    progress = { ...progress, replyBeat: null, filedCredits: [...new Set([...progress.filedCredits, 'sign-off-master'])], chapterOne };
    commit();
    enterChapter(chapterOne);
  }

  function enterChapter(state: ChapterState) {
    const scene = chapterView(state);
    setMode(state.panelStep === 2 ? 'end' : 'chapter', {
      chapter: state, feed: state.feed, speaker: scene.speaker, line: scene.line, hint: '',
      action: scene.actionLabel ? { label: scene.actionLabel, invoke: () => playChapter('inspect') } : undefined,
      secondary: scene.secondaryLabel ? { label: scene.secondaryLabel, invoke: () => playChapter('side') } : undefined,
    });
  }

  function playChapter(command: Parameters<typeof chapterStep>[1]) {
    const last = progress.chapterOne;
    if (!last || view.paused) return;
    const next = chapterStep(last, command);
    if (next === last) return;
    progress = {
      ...progress, chapterOne: next,
      filedCredits: next.creditFiled && !last.creditFiled
        ? [...new Set([...progress.filedCredits, 'ruth-bell-floor-director'])] : progress.filedCredits,
      mementos: next.receipt && !last.receipt
        ? [...new Set([...progress.mementos, 'shoe-repair-receipt'])] : progress.mementos,
    };
    commit();
    if (last.feed !== next.feed) {
      if (!model.reduced) show({ wipe: view.wipe + 1 });
      tone(next.feed === 'tape' ? 560 : 315);
    } else if (next.panelStep > last.panelStep || next.receipt !== last.receipt || next.section !== last.section) {
      tone(495, .14);
    }
    enterChapter(next);
  }

  function enterRoom(checkpoint: Checkpoint, monitor = false) {
    model.room = makeRoom(checkpoint);
    model.room.onCamera = progress.story.onCamera;
    if (monitor) model.room.x = makeRoom('entrance').x;
    progress = { ...progress, checkpoint, introBeat: null, inspectingMonitor: monitor };
    commit();
    hintLevel = 0;
    setMode('room', {
      feed: 'house', checkpoint, speaker: checkpoint === 'booth' ? 'Edit booth' : 'Archive pickup',
      line: checkpoint === 'booth' ? 'Find the sign-off master on the desk.' : 'Reach the edit booth on the far side of Studio A.',
      action: undefined, secondary: undefined,
    });
    updateRoom();
    if (monitor) inspect();
  }

  function updateRoom() {
    const room = model.room;
    const target: RoomAction = interaction(room);
    const key = target + '-' + room.feed;
    if (key === actionKey) return;
    actionKey = key;
    show({ feed: room.feed, action: target === 'none' ? undefined : { label: labels[target], invoke: inspect } });
  }

  function inspect() {
    if (model.mode !== 'room' || view.paused) return;
    const target: RoomAction = interaction(model.room);
    if (target === 'master') {
      beat = 0;
      progress = { ...progress, replyBeat: beat };
      commit();
      tone(495, .18);
      showFilm('outro');
    } else if (target === 'monitor') {
      progress = { ...progress, inspectingMonitor: true };
      commit();
      model.shot = 'monitor';
      setMode('still', {
        speaker: 'Camera Two · Confidence monitor',
        line: 'Two worn shoes straddle a taped X. The studio camera sits just to its right.',
        action: { label: 'Back to studio', invoke: () => {
          progress = { ...progress, inspectingMonitor: false };
          commit();
          setMode('room', { speaker: 'Nell Ward', line: 'That X is out over the pit.' });
          updateRoom();
        } },
      });
    } else if (target === 'empty') {
      message('Edit booth · 1986', 'An empty deck. The master reel was filed after the show.');
    } else if (target === 'camera') {
      message('Ruth’s mark', 'Two worn strips of tape. The edit booth is one short jump to the right.');
    } else {
      message('Studio A', 'There’s an entrance monitor to the left and an edit booth to the right.');
    }
  }

  function switchFeedback(result: string) {
    if (result === 'blocked') {
      message('Receiver', 'No picture here. Move clear of the scenery and try again.');
      return;
    }
    if (!model.reduced) show({ wipe: view.wipe + 1 });
    tone(result === 'tape' ? 560 : 315, .09);
    const atDesk = model.room.x >= 224;
    const detail = result === 'tape'
      ? (atDesk ? 'On the old feed, the edit deck is empty.' : 'Camera Two’s platform is in the picture.')
      : (atDesk ? 'The sign-off master is sitting beside the deck.' : 'A wheeled riser reaches over the lip of the pit.');
    message(result === 'tape' ? 'Tape · 1986' : 'House · 2026', detail);
    updateRoom();
  }

  function activate(which: 'a' | 'b') {
    if (view.paused) {
      if (which === 'a') activateChoice();
      else closeMenu();
      return;
    }
    if (view.chapter) {
      playChapter(which === 'a' ? 'inspect' : 'tune');
    } else if (model.mode === 'room') {
      if (which === 'a') jump(model.room, view.assist);
      else switchFeedback(tune(model.room));
    } else if (which === 'a') {
      if (!activateChoice()) view.action?.invoke();
    } else if (model.mode === 'still') {
      view.action?.invoke();
    } else {
      pause();
    }
  }

  function onEvents(events: string[]) {
    for (const event of events) {
      if (event === 'mark' || event === 'booth') {
        progress = { ...progress, checkpoint: event };
        commit();
        show({ checkpoint: event });
        if (event === 'mark') message('Studio A', 'The strip of gaffer tape ends at the lip of the riser.');
        else message('Edit booth', 'The deck is on the far end of the desk.');
      } else if (event === 'camera') {
        progress = { ...progress, story: { ...progress.story, onCamera: true } };
        commit();
        tone(660, .09);
        message('Camera Two', 'Nell lands beside Ruth’s mark. The booth is just to the right.');
      } else if (event === 'tape' || event === 'house') {
        switchFeedback(event);
      } else if (event === 'jump') {
        tone(175, .055);
      } else if (event === 'fall') {
        tone(125, .10);
        const n = model.room.misses;
        if (n === 1) message('Signal reacquired', 'Back on solid ground. Try the stripe on the wheeled riser.');
        else if (n === 2) message('Receiver cue', 'Jump from the stripe in HOUSE. Tune in midair to land on the taped X.');
        else message('Cue assist', 'For a one-button crossing, turn on Cue assist in Menu and press A at the stripe.');
      }
    }
  }

  function pause() {
    if (view.paused) return;
    clear();
    silence();
    show({ paused: true, confirmRestart: false, hint: '' });
  }

  function closeMenu() {
    clear();
    show({ paused: false, confirmRestart: false });
  }

  function hint() {
    if (view.chapter) {
      show({ hint: chapterView(view.chapter).hint });
      return;
    }
    const room = model.room;
    let text: string;
    if (room.checkpoint === 'booth') text = 'Stand by the edit desk, tune to HOUSE, and press Up to load the master.';
    else if (room.grounded && room.feed === 'tape' && room.x > 155) text = 'Jump right onto the shared booth floor. The reel exists in HOUSE.';
    else text = hints[Math.min(hintLevel++, hints.length - 1)];
    show({ hint: text });
  }

  function preferences(patch: Partial<Pick<OpeningView, 'assist' | 'muted'>>) {
    show(patch);
    writeLocal(prefsKey, { assist: view.assist, muted: view.muted });
    if (view.muted) silence();
  }

  function nudgeDirection(direction: Horizontal) {
    nudge = { direction, until: performance.now() + 90 };
  }

  function direction(type: PocketDirection) {
    if (view.chapter && !view.paused) {
      const commands = { left: 'previous', right: 'next', up: 'inspect', down: 'side' } as const;
      playChapter(commands[type]);
    } else if (view.paused || model.mode !== 'room') {
      moveChoice(type);
    } else if (horizontal(type)) {
      nudgeDirection(type);
    } else if (type === 'up') {
      inspect();
    }
  }

  function startHold(type: PocketDirection) {
    if (view.paused || model.mode !== 'room') return;
    if (type === view.held) return;
    if (type === 'up') {
      show({ held: type });
      inspect();
    } else {
      pointerStart = model.room.x;
      show({ held: type });
    }
  }

  function stopHold(released = false) {
    if (view.held === null) return;
    if (released && horizontal(view.held) && Math.abs(model.room.x - pointerStart) < 1.5) nudgeDirection(view.held);
    show({ held: null });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const nativeButton = event.target instanceof HTMLElement && event.target.closest('button, a, input, textarea, select');
    if (event.code === 'Escape' || event.code === 'KeyP') {
      event.preventDefault();
      if (!event.repeat) {
        if (view.paused) closeMenu();
        else pause();
      }
      return;
    }
    if (view.paused && event.code === 'KeyX') {
      event.preventDefault();
      if (!event.repeat) closeMenu();
      return;
    }
    const key = bindings[event.code];
    if (!key || (nativeButton && (event.code === 'Enter' || event.code === 'Space'))) return;
    event.preventDefault();
    if (event.repeat) return;
    if (key === 'a' || key === 'b') activate(key);
    else if (model.mode === 'room' && !view.paused && horizontal(key)) keys.set(event.code, key);
    else direction(key);
  }

  function onKeyUp(event: KeyboardEvent) { keys.delete(event.code); }

  function visibility() {
    if (!document.hidden) return;
    clear();
    silence();
    if (model.mode === 'room') pause();
  }

  function motionPreference(event: MediaQueryListEvent) {
    model.reduced = event.matches;
    show({ reduced: event.matches });
  }

  function frame(now: number) {
    const elapsed = previous ? Math.min((now - previous) / 1000, .07) : 0;
    previous = now;
    if (!document.hidden && !view.paused && model.mode === 'room') {
      if (nudge && now >= nudge.until) nudge = null;
      const held = [...keys.values(), view.held, nudge?.direction];
      const axis = Number(held.includes('right')) - Number(held.includes('left'));
      model.room.walking = axis !== 0 || model.room.guided;
      accumulator += elapsed;
      while (accumulator >= STEP) {
        onEvents(tick(model.room, axis));
        accumulator -= STEP;
      }
      updateRoom();
    } else {
      accumulator = 0;
    }
    if (graphics && !document.hidden) {
      if (view.chapter) {
        if (lastChapterFrame !== view.chapter) {
          drawChapterArt(graphics, view.chapter);
          lastChapterFrame = view.chapter;
        }
      } else {
        if (lastChapterFrame) invalidateFrame(graphics);
        lastChapterFrame = null;
        draw(graphics, model, now / 1000);
      }
    }
    animation = requestAnimationFrame(frame);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', visibility);
  media.addEventListener('change', motionPreference);
  showTitle();
  if (graphics) draw(graphics, model, 0);
  animation = requestAnimationFrame(frame);
  return {
    activate, direction, startHold, stopHold, pause, closeMenu, hint,
    askRestart: () => show({ confirmRestart: true }),
    keepProgress: () => show({ confirmRestart: false }),
    restart: () => { closeMenu(); startOpening(false); },
    toggleAssist: () => preferences({ assist: !view.assist }),
    toggleSound: () => {
      preferences({ muted: !view.muted });
      tone(480, .1);
    },
    backToTitle: () => { closeMenu(); showTitle(); },
    prepareExit: () => { clear(); silence(); },
    dispose: () => {
      cancelAnimationFrame(animation);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', visibility);
      media.removeEventListener('change', motionPreference);
      silence();
    },
  };
}
