import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Flag, Trophy, Wind } from 'lucide-react';
import {
  PocketActionKeys,
  PocketDpad,
  type PocketDirection,
} from '@/components/pocket/PocketHandheld';
import { PocketDeviceContext } from '@/components/pocket/deviceContext';
import type { PocketGameProps } from '@/components/pocket/cartridges';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { ArcadeError } from '@/lib/arcade/client';
import { getChainDisc, useChainCollection, type ChainDisc } from '@/lib/arcade/chainDiscs';
import { ChainRattleBoard, ChainReceiptSummary } from '@/components/arcade/ChainRattleBoard';
import {
  appendChainShot,
  clearChainSave,
  easternDay,
  getLastPracticeTee,
  getPracticeBest,
  loadLeaderShot,
  readChainSave,
  recordPracticeBest,
  rememberLastPracticeTee,
  retryPendingChainSaves,
  savedFlightProfile,
  settleDaily,
  startDaily,
  startPractice,
  syncDaily,
  type ChainOwner,
  type ChainSave,
} from '@/lib/arcade/chainRattleClient';
import {
  aimAtBasket,
  getChainHole,
  initialChainRun,
  ORCHARD_SEED,
  playChainShot,
  replayChainShots,
  simulateChainShot,
  type ChainRun,
  type ChainShot,
} from '../../supabase/functions/_shared/arcade/chainRattle';
import { ChainCourseView } from '@/components/pocket/chain-rattle/ChainCourseView';
import { ChainDiscArt, ChainDiscBag } from '@/components/pocket/chain-rattle/ChainDiscBag';
import {
  ChainFlightView,
  type ChainPlayback,
} from '@/components/pocket/chain-rattle/ChainFlightView';
import { useChainFeedback } from '@/components/pocket/chain-rattle/useChainFeedback';
import { useChainThrowControls } from '@/components/pocket/chain-rattle/useChainThrowControls';
import '@/components/pocket/chain-rattle/chain-rattle.css';

type Screen =
  | 'title'
  | 'practice'
  | 'aiming'
  | 'flying'
  | 'landing'
  | 'paused'
  | 'result'
  | 'replay'
  | 'board'
  | 'bag'
  | 'settings'
  | 'controls'
  | 'abandon';
type Panel = 'board' | 'bag' | 'settings' | 'controls';
const fieldScreens = new Set<Screen>(['aiming', 'flying', 'landing', 'replay']);
const outcomeLabel = {
  basket: 'In the chains!',
  tree: 'Trunk hit',
  metal: 'Off the metal',
  water: 'Splash · rethrow from your lie',
  bounds: 'Out of bounds · rethrow',
  grass: 'On the fairway',
  rough: 'Rough · short roll',
  hard: 'On the hardpan',
};
const tapKey = 'dh:chain-rattle:tap-to-throw:v1';
function message(error: unknown) {
  return error instanceof Error ? error.message : 'Couldn’t load the course. Try again.';
}
function restoreRound(save: ChainSave): { state: ChainRun; last: ChainPlayback | null } {
  const shot = save.shots.at(-1);
  if (!shot) return { state: initialChainRun(save.seed, save.startHole), last: null };
  const profile = savedFlightProfile(save);
  const before = replayChainShots(save.seed, save.shots.slice(0, -1), save.startHole, profile);
  const hole = getChainHole(save.seed, before.holeIndex);
  const { state, flight } = playChainShot(before, shot, true, profile);
  return {
    state,
    last: {
      hole,
      lie: before.lie,
      shot,
      flight,
      before,
      ace: before.shotsOnHole === 0 && flight.outcome === 'basket',
    },
  };
}
function windLabel(x: number, y: number) {
  if (x === 0 && y === 0) return 'Calm';
  const compass = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  const direction = compass[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8];
  return `${Math.hypot(x, y) < 0.11 ? 'Light' : 'Brisk'} ${direction}`;
}

export default function ChainRattlePage({ onExitPocketGame }: PocketGameProps) {
  const { user } = useAuth();
  const { club } = useClub();
  if (!user || !club)
    return (
      <div className="mesomon pocket-menu-frame">
        <main className="pocket-lcd cr-glass">
          <p>Open Chain Rattle from your club.</p>
          <button onClick={onExitPocketGame}>Cartridge shelf</button>
        </main>
      </div>
    );
  return (
    <Park
      key={user.id + ':' + club.id}
      owner={{ userId: user.id, clubId: club.id }}
      eject={onExitPocketGame}
    />
  );
}

function Park({ owner, eject }: { owner: ChainOwner; eject: () => void }) {
  const device = useContext(PocketDeviceContext);
  const { prefs, setPreference, cue } = useChainFeedback();
  const collection = useChainCollection(owner);
  const [awards, setAwards] = useState<ChainDisc[]>([]);
  const [screen, setScreen] = useState<Screen>('title');
  const [daily, setDaily] = useState(() => readChainSave(owner, 'daily'));
  const [practice, setPractice] = useState(() => readChainSave(owner, 'practice'));
  const [best, setBest] = useState(() => getPracticeBest(owner));
  const [lastTee, setLastTee] = useState(() => getLastPracticeTee(owner));
  const [save, setSave] = useState<ChainSave | null>(null);
  const [run, setRun] = useState<ChainRun | null>(null);
  const [playback, setPlayback] = useState<ChainPlayback | null>(null);
  const [replayFinished, setReplayFinished] = useState(false);
  const [tapMode, setTapMode] = useState(() => {
    try {
      return localStorage.getItem(tapKey) === '1';
    } catch {
      return false;
    }
  });
  const [notice, setNotice] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [verify, setVerify] = useState<'idle' | 'pending' | 'expired' | 'unranked' | 'working'>(
    'idle',
  );
  const [online, setOnline] = useState(() => navigator.onLine);
  const [today, setToday] = useState(easternDay);
  const origin = useRef<Screen>('title');
  const pausedFrom = useRef<Screen>('aiming');
  const glass = useRef<HTMLElement>(null);
  const actionLock = useRef(false);
  const live = useRef(true);
  const verifiedId = useRef<string | null>(null);
  const activeId = useRef<string | null>(null);
  const lastFlight = useRef<ChainPlayback | null>(null);
  const focusedChoice = useRef<HTMLElement | null>(null);
  const outcomeTimer = useRef<ReturnType<typeof setTimeout>>();
  const controls = useChainThrowControls(screen === 'aiming' && !waiting, tapMode, throwShot);
  const guide = useRef(false);
  const pinnedDay = save?.ticket?.challengeDate;
  const oldDay = !!pinnedDay && pinnedDay !== today;
  const seed = run?.seed,
    holeIndex = run?.holeIndex;
  const activeHole = useMemo(
    () => (seed !== undefined && holeIndex !== undefined ? getChainHole(seed, holeIndex) : null),
    [seed, holeIndex],
  );
  const displayedHole =
    fieldScreens.has(screen) && screen !== 'aiming' && playback ? playback.hole : activeHole;

  function store(next: ChainSave) {
    activeId.current = next.id;
    setSave(next);
    if (next.mode === 'daily') setDaily(next);
    else setPractice(next);
  }
  function aimRun(state: ChainRun) {
    const hole = getChainHole(state.seed, state.holeIndex);
    controls.orient(aimAtBasket(state.lie, hole.basket));
    setScreen('aiming');
  }
  function enter(next: ChainSave) {
    const { state, last } = restoreRound(next);
    store(next);
    setRun(state);
    setVerify('idle');
    setNotice('');
    setAwards([]);
    if (next.mode === 'practice' && state.baskets > 0) {
      collection.recordPractice(state.baskets, state.aces);
    }
    lastFlight.current = last;
    setPlayback(last);
    guide.current = next.mode === 'practice' && next.seed === ORCHARD_SEED && next.startHole === 0;
    if (state.terminal) finish(state, next);
    else aimRun(state);
  }
  async function openDaily(fresh = false) {
    if (actionLock.current) return;
    actionLock.current = true;
    setWaiting(true);
    setNotice('');
    try {
      if (!fresh && daily) {
        enter(daily);
        return;
      }
      if (fresh && daily) {
        clearChainSave(owner, daily);
        setDaily(null);
      }
      const next = await startDaily(owner);
      if (live.current) {
        if (latest.current.screen === screen) enter(next);
        else setDaily(next);
      }
    } catch (error) {
      if (live.current) setNotice(message(error));
    } finally {
      actionLock.current = false;
      if (live.current) setWaiting(false);
    }
  }
  function practiceTee(seed: string, index = 0) {
    try {
      enter(startPractice(owner, seed, index, collection.equipped));
    } catch (error) {
      setNotice(message(error));
    }
  }
  async function verifyRun(record: ChainSave) {
    if (record.receipt || verifiedId.current === record.id) return;
    verifiedId.current = record.id;
    setVerify(navigator.onLine ? 'working' : 'pending');
    if (!navigator.onLine) setNotice('Offline · your score is saved for verification.');
    try {
      const next = await settleDaily(owner, record);
      if (live.current && activeId.current === record.id) {
        store(next);
        setVerify('idle');
        setNotice('');
      }
      if (live.current) {
        const known =
          !collection.loading && !collection.syncError
            ? new Set(collection.items.filter((item) => item.earned).map((item) => item.disc.id))
            : null;
        void collection
          .refresh()
          .then((items) => {
            if (known && live.current && activeId.current === record.id) {
              const earned = items.filter((item) => item.earned && !known.has(item.disc.id));
              if (earned.length) setAwards(earned.map((item) => item.disc));
            }
          })
          .catch(() => {
            /* The verified round is saved. The bag offers a sync retry. */
          });
      }
    } catch (error) {
      if (live.current && activeId.current === record.id) {
        const expired =
          (error instanceof ArcadeError && /expir/i.test(error.code)) ||
          Date.parse(record.ticket!.expiresAt) <= Date.now();
        setVerify(
          expired
            ? 'expired'
            : error instanceof ArcadeError && !error.retryable
              ? 'unranked'
              : 'pending',
        );
        setNotice(expired ? 'Ticket expired. This score stays on your device.' : message(error));
      }
    } finally {
      if (verifiedId.current === record.id) verifiedId.current = null;
    }
  }
  function finish(state: ChainRun, record: ChainSave) {
    setScreen('result');
    if (record.mode === 'practice') {
      try {
        setBest(recordPracticeBest(owner, state.baskets, state.aces));
      } catch (error) {
        setNotice(message(error));
      }
    } else if (!record.receipt) void verifyRun(record);
  }
  function throwShot(shot: ChainShot) {
    if (actionLock.current || !save || !run || screen !== 'aiming' || run.terminal) return;
    actionLock.current = true;
    try {
      const resolved = playChainShot(run, shot, true, savedFlightProfile(save));
      const record = appendChainShot(owner, save, shot);
      const flight = {
        hole: getChainHole(run.seed, run.holeIndex),
        lie: run.lie,
        shot,
        flight: resolved.flight,
        before: run,
        ace: resolved.flight.outcome === 'basket' && run.shotsOnHole === 0,
      };
      lastFlight.current = flight;
      store(record);
      setRun(resolved.state);
      setPlayback(flight);
      setNotice('');
      setScreen('flying');
      setAwards(
        record.mode === 'practice' && resolved.flight.outcome === 'basket'
          ? collection.recordPractice(resolved.state.baskets, resolved.state.aces)
          : [],
      );
      if (resolved.state.terminal) {
        const tee = { seed: run.seed, holeIndex: run.holeIndex };
        setLastTee(tee);
        try {
          rememberLastPracticeTee(owner, tee.seed, tee.holeIndex);
        } catch {
          setNotice('Your round is saved. The practice shortcut is available for this session.');
        }
      }
      cue('release');
      if (record.mode === 'daily' && record.shots.length % 32 === 0 && !resolved.state.terminal)
        void syncDaily(owner, record).catch(() => {
          /* The recording remains durable for the next batch or finish. */
        });
    } catch (error) {
      if (error instanceof ArcadeError && error.code === 'stale_save') {
        const current = readChainSave(owner, save.mode);
        if (current?.id === save.id) {
          enter(current);
          setNotice('Caught up to the throw from your other window.');
        } else {
          if (save.mode === 'daily') setDaily(current);
          else setPractice(current);
          activeId.current = null;
          setSave(null);
          setRun(null);
          setScreen('title');
          setNotice('This round was closed in another window.');
        }
      } else setNotice(message(error));
    } finally {
      actionLock.current = false;
    }
  }
  function onLanding() {
    if (!playback) return;
    if (screen === 'replay') {
      setReplayFinished(true);
      return;
    }
    const outcome = playback.flight.outcome;
    cue(
      outcome === 'basket'
        ? playback.ace
          ? 'victory'
          : 'catch'
        : outcome === 'water'
          ? 'water'
          : 'land',
    );
    setScreen('landing');
  }
  function advance() {
    if (!run || !save) return;
    if (outcomeTimer.current) clearTimeout(outcomeTimer.current);
    if (run.terminal) finish(run, save);
    else aimRun(run);
  }
  const latest = useRef({
    advance,
    menu,
    back,
    screen,
    controls,
    openDaily,
    save,
    verifyRun,
    verify,
  });
  latest.current = { advance, menu, back, screen, controls, openDaily, save, verifyRun, verify };
  useEffect(() => {
    if (screen !== 'landing') return;
    const ms = playback?.flight.outcome === 'basket' ? 1150 : 720;
    outcomeTimer.current = setTimeout(() => latest.current.advance(), ms);
    return () => clearTimeout(outcomeTimer.current);
  }, [screen, playback]);

  function pause() {
    controls.cancelAll();
    if (screen === 'replay') {
      setScreen('result');
      return;
    }
    if (fieldScreens.has(screen)) {
      pausedFrom.current = screen;
      setScreen('paused');
    }
  }
  function panel(which: Panel) {
    controls.cancelAll();
    origin.current = screen;
    setNotice('');
    setScreen(which);
  }
  function menu() {
    if (fieldScreens.has(screen)) pause();
    else if (screen === 'paused') setScreen(pausedFrom.current);
    else if (screen === 'title') panel('settings');
    else back();
  }
  function back() {
    if (screen === 'aiming') {
      controls.flip();
      return;
    }
    if (screen === 'landing') {
      advance();
      return;
    }
    if (screen === 'flying') return;
    if (screen === 'replay') {
      setScreen('result');
      return;
    }
    if (screen === 'paused') {
      setScreen(pausedFrom.current);
      return;
    }
    if (screen === 'controls' || screen === 'board' || screen === 'settings' || screen === 'bag') {
      setScreen(origin.current);
      return;
    }
    if (screen === 'abandon') {
      setScreen('paused');
      return;
    }
    if (screen === 'title') eject();
    else {
      setNotice('');
      setScreen('title');
    }
  }
  async function watch() {
    if (!save || !run || actionLock.current) return;
    actionLock.current = true;
    setWaiting(true);
    setNotice('');
    let recording = lastFlight.current ?? restoreRound(save).last;
    let leaderError = false;
    if (save.mode === 'daily') {
      try {
        const leader = await loadLeaderShot(owner, save, run.holeIndex);
        if (leader) {
          const hole = getChainHole(leader.seed, leader.holeIndex);
          recording = {
            hole,
            lie: hole.tee,
            shot: leader.command,
            flight: simulateChainShot(hole, hole.tee, leader.command),
            owner: leader.owner,
            leader: true,
          };
        }
      } catch {
        leaderError = true;
      }
    }
    actionLock.current = false;
    if (!live.current) return;
    setWaiting(false);
    if (activeId.current !== save.id || latest.current.screen !== 'result') return;
    if (recording) {
      setPlayback({ ...recording, owner: recording.owner ?? 'Your last throw' });
      setReplayFinished(false);
      setScreen('replay');
      if (leaderError) setNotice('Leader unavailable · your last throw');
    } else setNotice('There’s no recorded throw on this course yet.');
  }
  function select() {
    if (screen === 'aiming') controls.toggleCharge();
    else if (screen === 'landing') advance();
    else if (screen === 'replay' && replayFinished) setScreen('result');
    else if (!fieldScreens.has(screen)) {
      const buttons = choices();
      (buttons.includes(focusedChoice.current as HTMLButtonElement)
        ? focusedChoice.current
        : buttons[0]
      )?.click();
    }
  }
  function choices() {
    const buttons = Array.from(
      glass.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [],
    ).filter((button) => button.getClientRects().length > 0);
    return [
      ...buttons.filter((button) => !button.classList.contains('cr-back')),
      ...buttons.filter((button) => button.classList.contains('cr-back')),
    ];
  }
  function navigate(dir: PocketDirection) {
    if (screen === 'aiming') {
      controls.nudge(dir);
      return;
    }
    if (fieldScreens.has(screen)) return;
    const rankings = glass.current?.querySelector<HTMLElement>('[data-arcade-scroll]');
    if (screen === 'board' && rankings && (dir === 'up' || dir === 'down')) {
      rankings.scrollTop += dir === 'up' ? -44 : 44;
      return;
    }
    const buttons = choices();
    if (!buttons.length) return;
    const index = buttons.indexOf(focusedChoice.current as HTMLButtonElement);
    const delta = dir === 'up' || dir === 'left' ? -1 : 1;
    const next =
      buttons[
        index < 0
          ? delta > 0
            ? 0
            : buttons.length - 1
          : (index + delta + buttons.length) % buttons.length
      ];
    focusedChoice.current = next;
    next.focus();
    cue('navigate');
  }
  const commands = useRef({ navigate, select, pause });
  commands.current = { navigate, select, pause };
  useEffect(() => {
    const buttons = fieldScreens.has(screen) ? [] : choices();
    const first =
      buttons.find((button) => button.hasAttribute('data-chain-default-choice')) ??
      buttons[0] ??
      null;
    focusedChoice.current = first;
    first?.focus({ preventScroll: true });
  }, [screen]);
  const { clubId, userId } = owner;
  const refreshBag = useRef(collection.refresh);
  refreshBag.current = collection.refresh;
  useEffect(() => {
    if (!online) return;
    let mounted = true;
    void retryPendingChainSaves({ clubId, userId })
      .then((count) => {
        if (count && mounted) return refreshBag.current();
      })
      .catch(() => {
        /* Outstanding runs and the bag can each be retried. */
      });
    return () => {
      mounted = false;
    };
  }, [online, clubId, userId]);
  useEffect(() => {
    if (screen !== 'result' && screen !== 'title') return;
    const update = () => setToday(easternDay());
    update();
    const timer = window.setInterval(update, 30000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [screen]);
  useEffect(() => {
    live.current = true;
    const onlineChanged = () => {
      setOnline(navigator.onLine);
      const state = latest.current;
      if (navigator.onLine && state.verify === 'pending' && state.save && state.screen === 'result')
        void state.verifyRun(state.save);
    };
    const inactive = () => {
      latest.current.controls.cancelAll();
      if (fieldScreens.has(latest.current.screen)) commands.current.pause();
    };
    const hidden = () => {
      if (document.hidden) inactive();
    };
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        (e.target instanceof Element && e.target.closest('input,select,textarea'))
      )
        return;
      const { screen, controls, menu, back } = latest.current;
      const key = e.key.toLowerCase();
      if (
        (key === 'enter' || key === ' ') &&
        e.target instanceof Element &&
        e.target.closest('button')
      )
        return;
      if (key.startsWith('arrow') && ['left', 'right', 'up', 'down'].includes(key.slice(5))) {
        const dir = key.slice(5) as PocketDirection;
        if (screen === 'aiming') controls.startAim(dir);
        else commands.current.navigate(dir);
      } else if (key === 'escape') menu();
      else if (['z', 'a', 'enter', ' '].includes(key)) {
        if (screen === 'aiming') controls.pressA();
        else commands.current.select();
      } else if (key === 'x' || key === 'b' || key === 'backspace') back();
      else return;
      e.preventDefault();
    };
    const onRelease = (e: KeyboardEvent) => {
      if (latest.current.screen !== 'aiming') return;
      const key = e.key.toLowerCase();
      if (
        (key === 'enter' || key === ' ') &&
        e.target instanceof Element &&
        e.target.closest('button')
      )
        return;
      if (key === 'arrowleft' || key === 'arrowright') {
        latest.current.controls.stopAim(key === 'arrowleft' ? 'left' : 'right');
      } else if (['a', 'z', 'enter', ' '].includes(key)) latest.current.controls.liftA();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onRelease);
    window.addEventListener('online', onlineChanged);
    window.addEventListener('offline', onlineChanged);
    window.addEventListener('blur', inactive);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      live.current = false;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onRelease);
      window.removeEventListener('online', onlineChanged);
      window.removeEventListener('offline', onlineChanged);
      window.removeEventListener('blur', inactive);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);
  useEffect(() => {
    if (!device) return;
    const guard = () => {
      latest.current.controls.cancelAll();
      return true;
    };
    device.beforePowerOff.current = guard;
    return () => {
      if (device.beforePowerOff.current === guard) device.beforePowerOff.current = null;
    };
  }, [device]);

  const action = (label: string, fn: () => void, primary = false, disabled = false) => (
    <button
      type="button"
      className={primary ? 'cr-action cr-primary' : 'cr-action'}
      disabled={disabled}
      onClick={() => {
        cue('confirm');
        fn();
      }}
    >
      {label}
      <ArrowRight size={14} aria-hidden="true" />
    </button>
  );
  const head = (label: string, icon: ReactNode = <Flag size={16} />) => (
    <header className="cr-heading">
      <span aria-hidden="true">{icon}</span>
      <h2>{label}</h2>
      <button className="cr-back" aria-label="Back" onClick={back}>
        <ArrowLeft size={17} />
      </button>
    </header>
  );
  function openBag() {
    setAwards([]);
    panel('bag');
  }
  const awardNames = awards.map((disc) => disc.name).join(' + ');
  const awardCard = awards.length > 0 && (
    <button
      type="button"
      className="cr-earned-disc"
      onClick={openBag}
      aria-label={`Open disc bag: ${awardNames} earned`}
    >
      <ChainDiscArt disc={awards[0]} />
      <span role="status">
        <small>{awards.length === 1 ? 'Disc earned' : 'Discs earned'}</small>
        <strong>{awardNames}</strong>
      </span>
      <ArrowRight size={14} aria-hidden="true" />
    </button>
  );
  const field = fieldScreens.has(screen);
  const aiming = screen === 'aiming';
  const bend = aiming ? controls.bend : (playback?.shot[2] ?? controls.bend);
  const leaderReplay = screen === 'replay' && playback?.leader;
  const activeDisc = leaderReplay
    ? getChainDisc()
    : save?.mode === 'practice'
      ? getChainDisc(save.practiceDisc?.id)
      : collection.equipped;
  const profile = save && !leaderReplay ? savedFlightProfile(save) : 'standard';
  const describedThrow = aiming ? lastFlight.current : playback;
  const finishedShot = describedThrow?.flight;
  const landingLabel =
    finishedShot &&
    (finishedShot.outcome === 'basket' && describedThrow?.ace
      ? 'Ace! +2 throws'
      : finishedShot.outcome === 'basket'
        ? 'Basket! +2 throws'
        : finishedShot.outcome === 'grass' &&
            finishedShot.events.some((event) => event.kind === 'flyover')
          ? 'Over the basket · grass'
          : outcomeLabel[finishedShot.outcome]);
  const localOnly =
    save?.mode === 'daily' &&
    !save.receipt &&
    !!save.ticket &&
    Date.parse(save.ticket.expiresAt) <= Date.now();
  const dailyAction = daily?.receipt
    ? daily.ticket?.challengeDate === today
      ? 'Retry Daily'
      : 'Daily Course'
    : daily
      ? 'Resume Daily'
      : 'Daily Course';
  const throwCount =
    screen === 'flying' && playback?.before ? playback.before.throwsLeft - 1 : run?.throwsLeft;
  const basketCount =
    screen === 'flying' && playback?.before ? playback.before.baskets : run?.baskets;

  return (
    <div
      className="mesomon pocket-menu-frame cr-pocket"
      data-chain-screen={screen}
      data-chain-aim={controls.aim}
      data-chain-bend={bend}
      data-chain-disc={field ? activeDisc.id : undefined}
      data-chain-profile={field ? profile : undefined}
      data-chain-power={controls.power ?? 0}
      data-chain-throws={throwCount}
      data-chain-baskets={basketCount}
      data-chain-aces={run?.aces}
      data-chain-hole={displayedHole?.index}
      data-chain-outcome={
        screen === 'landing' || aiming || (replayFinished && screen === 'replay')
          ? finishedShot?.outcome
          : undefined
      }
      data-reduced-motion={prefs.reducedMotion || undefined}
    >
      <main
        ref={glass}
        aria-label="Chain Rattle"
        className="pocket-lcd cr-glass"
        onFocus={(e) => {
          if (e.target instanceof HTMLButtonElement) focusedChoice.current = e.target;
        }}
      >
        {screen === 'title' && (
          <section className="cr-title">
            <div className="cr-cover">
              <img src="/games/chain-rattle/cartridge.png" alt="" />
              <h1 className="sr-only">Chain Rattle</h1>
            </div>
            <div className="cr-title-menu">
              {action(
                dailyAction,
                () => void openDaily(!!daily?.receipt),
                true,
                waiting || (!online && (!daily || !!daily.receipt)),
              )}
              {action(
                'Practice',
                () => {
                  setNotice('');
                  setScreen('practice');
                },
                false,
                waiting,
              )}
              <div className="cr-club-links">
                {action('Disc bag', openBag, false, waiting)}
                {action('Standings', () => panel('board'), false, waiting)}
              </div>
              <div className="cr-links">
                {daily?.receipt && <button onClick={() => enter(daily)}>Last result</button>}
                <button onClick={() => panel('controls')}>Controls</button>
                <button onClick={() => panel('settings')}>Settings</button>
                <button onClick={eject}>Eject</button>
              </div>
              {(waiting || !online || notice) && (
                <p className="cr-notice" role="status">
                  {notice || (waiting ? 'Opening the Daily…' : 'Offline · Practice available')}
                </p>
              )}
            </div>
          </section>
        )}
        {screen === 'bag' && <ChainDiscBag collection={collection} onBack={back} />}
        {screen === 'practice' && (
          <section className="cr-panel">
            {head('Practice')}
            <div className="cr-menu">
              {practice && action('Resume Practice', () => enter(practice), true)}
              {action('The Orchard', () => practiceTee(ORCHARD_SEED), !practice)}
              {action('Shuffle course', () => practiceTee(crypto.randomUUID()))}
              {lastTee &&
                (lastTee.seed !== ORCHARD_SEED || lastTee.holeIndex > 0) &&
                action(`Last tee · ${getChainHole(lastTee.seed, lastTee.holeIndex).name}`, () =>
                  practiceTee(lastTee.seed, lastTee.holeIndex),
                )}
              <button className="cr-kit-link" onClick={openBag}>
                <span>Next round</span>
                <strong>{collection.equipped.name}</strong>
                <ArrowRight size={14} />
              </button>
              {best && (
                <p className="cr-statline">
                  Local best{' '}
                  <b>
                    {best.baskets} baskets · {best.aces} aces
                  </b>
                </p>
              )}
              {notice && <p role="status">{notice}</p>}
            </div>
          </section>
        )}
        {field && displayedHole && run && (
          <section className="cr-field" aria-label="Disc golf course">
            <header className="cr-scoreboard">
              <span className="cr-hole-number">
                <Flag size={13} />
                {displayedHole.index + 1}
              </span>
              <h2>{displayedHole.name}</h2>
              {screen !== 'replay' && (
                <>
                  <span className="cr-counter" aria-label={`${basketCount} baskets`}>
                    <Trophy size={13} />
                    {basketCount}
                  </span>
                  <span className="cr-reserve" data-last={throwCount === 1 || undefined}>
                    {throwCount} {throwCount === 1 ? 'throw' : 'throws'}
                  </span>
                </>
              )}
            </header>
            <div className="cr-course">
              <div className="cr-map-window">
                {aiming ? (
                  <ChainCourseView
                    hole={displayedHole}
                    lie={run.lie}
                    aimDegrees={controls.aim}
                    bend={controls.bend}
                    power={controls.power ?? undefined}
                    disc={activeDisc}
                    profile={profile}
                    reducedMotion={prefs.reducedMotion}
                    showAim
                  />
                ) : (
                  playback && (
                    <ChainFlightView
                      key={`${save?.id}-${run.shots}-${screen === 'replay' ? 'watch' : 'play'}`}
                      playback={playback}
                      disc={activeDisc}
                      profile={profile}
                      settled={screen === 'landing' || (screen === 'replay' && replayFinished)}
                      reducedMotion={prefs.reducedMotion}
                      onLand={onLanding}
                      onEvent={(kind) => {
                        if (kind === 'skip') cue('toss');
                        else if (kind === 'tree') cue('scrape');
                        else if (kind === 'metal') cue('rim');
                      }}
                    />
                  )
                )}
                {controls.power !== null && aiming && (
                  <div
                    className="cr-power"
                    role="meter"
                    aria-label="Throw power"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={controls.power}
                  >
                    <span>POWER</span>
                    <i>
                      <b style={{ width: controls.power + '%' }} />
                    </i>
                    <strong>{controls.power}%</strong>
                  </div>
                )}
              </div>
              {(screen === 'landing' || (aiming && controls.power === null)) && awardCard}
            </div>
            <div className="cr-field-footer">
              <div className="cr-weather">
                <span>
                  <Wind size={13} /> {windLabel(displayedHole.wind.x, displayedHole.wind.y)}
                </span>
                {aiming ? (
                  <button
                    type="button"
                    className="cr-bend-switch"
                    disabled={controls.power !== null}
                    aria-label={`${bend === -1 ? 'Left' : 'Right'} bend. Switch to ${bend === -1 ? 'right' : 'left'} bend`}
                    onClick={controls.flip}
                  >
                    {bend === -1 ? '↶ Left bend' : '↷ Right bend'}
                  </button>
                ) : (
                  <span>{bend === -1 ? '↶ Left bend' : '↷ Right bend'}</span>
                )}
                {aiming && (
                  <span className="sr-only">Aim {controls.aim} degrees clockwise from east.</span>
                )}
                {screen === 'replay' ? (
                  <b>REPLAY</b>
                ) : (
                  <small>
                    {localOnly ? 'LOCAL ONLY' : save?.mode === 'daily' ? 'DAILY' : 'PRACTICE'}
                  </small>
                )}
              </div>
              <div className="cr-caption" role="status">
                {screen === 'replay' ? (
                  <>
                    <span>
                      {playback?.owner} ·{' '}
                      {replayFinished
                        ? landingLabel
                        : playback?.leader
                          ? playback.hole.index < run.holeIndex
                            ? 'earlier tee'
                            : 'tee shot'
                          : 'last lie'}
                    </span>
                    <button onClick={back}>Done</button>
                  </>
                ) : screen === 'landing' ? (
                  <>
                    <span>{landingLabel}</span>
                    <button onClick={advance}>Continue</button>
                  </>
                ) : screen === 'flying' ? (
                  <span>In flight</span>
                ) : (
                  <span>
                    {notice ||
                      (controls.power !== null
                        ? tapMode
                          ? 'Tap A to throw · B cancels'
                          : 'Release A to throw · B cancels'
                        : guide.current && run.shots === 0
                          ? tapMode
                            ? '← → aim · tap A twice to throw'
                            : '← → aim · hold A, release to throw'
                          : landingLabel
                            ? guide.current && run.shots === 1
                              ? `${landingLabel} · B changes bend`
                              : landingLabel
                            : run.throwsLeft === 1
                              ? 'Last throw · a catch earns two'
                              : '← → aim · A power · B bend')}
                  </span>
                )}
              </div>
            </div>
          </section>
        )}
        {screen === 'paused' && (
          <section className="cr-panel">
            {head('Paused')}
            <div className="cr-menu">
              {action('Resume', () => setScreen(pausedFrom.current), true)}
              {action('Disc bag', openBag)}
              {action('Settings', () => panel('settings'))}
              {action('Controls', () => panel('controls'))}
              {action('Save & eject', eject)}
              {!run?.terminal && action('Abandon run', () => setScreen('abandon'))}
            </div>
          </section>
        )}
        {screen === 'abandon' && (
          <section className="cr-panel">
            {head('Abandon run?')}
            <div className="cr-menu">
              <p>
                {save?.mode === 'daily'
                  ? 'This unfinished round won’t earn a ranked entry.'
                  : 'Your current practice round will end.'}
              </p>
              {action('Keep playing', () => setScreen(pausedFrom.current), true)}
              {action('Abandon run', () => {
                if (!save) return;
                try {
                  clearChainSave(owner, save);
                  if (save.mode === 'daily') setDaily(null);
                  else setPractice(null);
                  activeId.current = null;
                  setSave(null);
                  setRun(null);
                  setPlayback(null);
                  setNotice('');
                  setScreen('title');
                } catch (error) {
                  setNotice(message(error));
                }
              })}
              {notice && <p role="status">{notice}</p>}
            </div>
          </section>
        )}
        {screen === 'settings' && (
          <section className="cr-panel">
            {head('Settings')}
            <div className="cr-menu">
              <button
                className="cr-action"
                aria-pressed={tapMode}
                onClick={() => {
                  const next = !tapMode;
                  try {
                    localStorage.setItem(tapKey, next ? '1' : '0');
                  } catch {
                    /* The setting remains available for the session. */
                  }
                  setTapMode(next);
                }}
              >
                Tap to throw <b>{tapMode ? 'On' : 'Off'}</b>
              </button>
              <p>
                {tapMode
                  ? 'Tap A to charge. Tap again to release.'
                  : 'Hold A to charge. Release to throw.'}
              </p>
              {(
                [
                  ['sound', 'Sound'],
                  ['haptics', 'Haptics'],
                  ['reducedMotion', 'Reduced motion'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  className="cr-action"
                  aria-pressed={prefs[key]}
                  onClick={() => setPreference(key, !prefs[key])}
                >
                  {label}
                  <b>{prefs[key] ? 'On' : 'Off'}</b>
                </button>
              ))}
            </div>
          </section>
        )}
        {screen === 'controls' && (
          <section className="cr-panel">
            {head('Controls')}
            <div className="cr-menu">
              <dl className="cr-rules">
                <dt>← →</dt>
                <dd>Aim. Hold to turn faster.</dd>
                <dt>A / Z</dt>
                <dd>
                  {tapMode
                    ? 'Tap to charge, then tap to release.'
                    : 'Hold for power. Release to throw.'}
                </dd>
                <dt>B / X</dt>
                <dd>Choose a left or right finish. While charging, cancel the throw.</dd>
                <dt>MENU</dt>
                <dd>Pause. Escape works too.</dd>
              </dl>
              <p>
                Putts fly nearly straight. A hard drive bends late. Every basket earns two throws.
              </p>
              {action('Got it', back, true)}
            </div>
          </section>
        )}
        {screen === 'board' && (
          <section className="cr-panel">
            {head('Standings', <Trophy size={16} />)}
            <div className="cr-board-wrap">
              <ChainRattleBoard
                owner={owner}
                challengeId={origin.current === 'result' ? save?.ticket?.challengeId : undefined}
              />
            </div>
          </section>
        )}
        {screen === 'result' && run && save && (
          <section className="cr-panel cr-result">
            {head('Round complete', <Trophy size={17} />)}
            <div className="cr-menu">
              <div className="cr-result-numbers">
                <div>
                  <strong>{run.baskets}</strong>
                  <small>Baskets</small>
                </div>
                <div>
                  <strong>{run.aces}</strong>
                  <small>Aces</small>
                </div>
              </div>
              <p className="cr-result-hole">
                Ended on {activeHole?.name} · Hole {run.holeIndex + 1}
              </p>
              {save.mode === 'daily' ? (
                <div className="cr-receipt" role="status">
                  <small>DAILY · {pinnedDay}</small>
                  {save.receipt ? (
                    <ChainReceiptSummary receipt={save.receipt} />
                  ) : (
                    <b>
                      {verify === 'working'
                        ? 'Verifying…'
                        : verify === 'expired'
                          ? 'Ticket expired'
                          : verify === 'unranked'
                            ? 'Local result'
                            : 'Verification pending'}
                    </b>
                  )}
                </div>
              ) : (
                <p className="cr-statline">
                  Practice best{' '}
                  <b>
                    {best?.baskets ?? run.baskets} baskets · {best?.aces ?? run.aces} aces
                  </b>
                </p>
              )}
              {notice && (
                <p className="cr-notice" role="status">
                  {notice}
                </p>
              )}
              {verify === 'pending' &&
                action('Retry verification', () => void verifyRun(save), false, waiting || !online)}
              {save.mode === 'daily'
                ? action(
                    oldDay ? 'Play today’s Daily' : 'Retry Daily',
                    () => void openDaily(true),
                    true,
                    !online || waiting || verify === 'working',
                  )
                : action('Play again', () => practiceTee(save.seed, save.startHole), true, waiting)}
              {action(
                save.mode === 'daily' ? 'Watch the leader’s shot' : 'Watch my last shot',
                () => void watch(),
                false,
                waiting,
              )}
              {action(
                'Practice this tee',
                () => practiceTee(save.seed, run.holeIndex),
                false,
                waiting,
              )}
              {awardCard || action('Disc bag', openBag)}
              {save.mode === 'daily' && (
                <button className="cr-text-link" onClick={() => panel('board')}>
                  Daily standings
                </button>
              )}
            </div>
          </section>
        )}
      </main>
      <div className="mm-control-deck cr-deck">
        <PocketDpad
          browseLabel={aiming ? 'Aim disc' : 'Navigate Chain Rattle'}
          onDirection={navigate}
          hold={
            aiming
              ? {
                  direction: controls.held,
                  start: controls.startAim,
                  stop: () => controls.stopAim(),
                }
              : undefined
          }
          directionLabels={
            aiming ? { left: 'Aim left', right: 'Aim right', up: 'Up', down: 'Down' } : undefined
          }
        />
        <div className="mm-quick-actions">
          <button type="button" className="mm-start-key" aria-label="Game menu" onClick={menu}>
            Menu
          </button>
        </div>
        <PocketActionKeys
          onConfirm={select}
          onBack={back}
          confirmHold={
            aiming
              ? { start: controls.pressA, release: controls.liftA, cancel: controls.cancelCharge }
              : undefined
          }
          confirmLabel={aiming ? 'Throw disc' : 'Select'}
          backLabel={aiming ? 'Bend or cancel' : 'Back'}
          confirmCaption={aiming ? 'THROW' : 'SELECT'}
          backCaption={aiming ? 'BEND' : 'BACK'}
        />
      </div>
    </div>
  );
}
