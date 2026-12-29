import { useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { ArrowLeft, MoveLeft, MoveRight, ChevronDown, CircleHelp, Crosshair,
  Pause, Play, RotateCcw, Settings2, Volume2, VolumeX, Trophy, X } from "lucide-react";
import { ArcadeLeaderboard, RankChangeResult } from "@/components/arcade/ArcadeStandings";
import type { ClubRun } from "./clubRun";
import { cabinet, createGame, rules } from "@/lib/tiltworks/game";
import type { Drill, Mode } from "@/lib/tiltworks/types";
import { attachTable, debugMode, readPanel, type Session } from "./session";
import { bestKey, bestOnDevice, initialPreferences, loadPreferences, savePreferences, type Preferences } from "./records";
import "@fontsource/sora/latin-800.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-700.css";
import "./tiltworks.css";

type Menu = "rules" | "practice" | "settings" | "standings" | null;
const fmt = (n: number) => n.toLocaleString("en-US");
const drills: { mode: Drill; name: string; goal: string }[] = [
  { mode: "right", name: "Right feed", goal: "Aim up the left ramp" },
  { mode: "left", name: "Left feed", goal: "Loop the right orbit" },
  { mode: "plunge", name: "Plunge", goal: "Find the lit lane" },
  { mode: "multi", name: "Multiball", goal: "Hunt the jackpots" },
];

function Ticket({ title, onClose, children }: { title: string; onClose?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const current = ref.current!;
    current.showModal();
    return () => current.close();
  }, []);
  return <dialog className="tw-ticket" ref={ref} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose?.(); }}>
    <header><h2>{title}</h2>{onClose && <button aria-label="Close" onClick={onClose}><X /></button>}</header>
    <div className="tw-ticket-body">{children}</div>
  </dialog>;
}

const toggleMute = (prefs: Preferences) => prefs.muted
  ? { muted: false, volume: prefs.volume || initialPreferences.volume }
  : { muted: true };

function ControlsPanel({ prefs, update }: { prefs: Preferences; update: (changes: Partial<Preferences>) => void }) {
  function toggle(key: "haptics" | "contrast" | "reduced" | "subdued" | "guides" | "muted", name: string) {
    return <button role="switch" aria-checked={prefs[key]} className="tw-toggle" onClick={() => key === "muted"
      ? update(toggleMute(prefs))
      : update({ [key]: !prefs[key] })}>
      {name}<i aria-hidden="true" /></button>;
  }
  return <>
    {toggle("muted", "Mute sounds")}
    <label>Volume <input type="range" min={0} max={100} value={Math.round(prefs.volume * 100)} onChange={e =>
      update({ volume: Number(e.target.value) / 100, muted: Number(e.target.value) === 0 })} /></label>
    {"vibrate" in navigator && toggle("haptics", "Vibration")}
    {toggle("contrast", "Strong contrast")}
    {toggle("reduced", "Reduce motion")}
    {toggle("subdued", "Soften flashes")}
    <h3>Touch controls</h3>
    {toggle("guides", "Always outline flip zones")}
    <label>Zone height · {prefs.height}% <input type="range" min={45} max={70} step={5} value={prefs.height}
      onChange={e => update({ height: Number(e.target.value) })} /></label>
    <label>Left zone · {50 + prefs.reach}% <input type="range" min={-12} max={12} step={2} value={prefs.reach}
      onChange={e => update({ reach: Number(e.target.value) })} /></label>
    <fieldset className="tw-nudges"><legend>Nudge pads</legend>
      {(["above", "lower", "off"] as const).map(mode =>
        <button key={mode} aria-pressed={prefs.nudge === mode} onClick={() => update({ nudge: mode })}>
          {{ above: "Above", lower: "Lower", off: "Off" }[mode]}
        </button>)}
    </fieldset>
  </>;
}

function Guide() {
  return <>
    <p>Pull down on the spring or hold to build power. Release to launch. Aim for the lit lane.</p>
    <p>Press either lower side to flip. Hold to catch a gentle return, then release and flip as the ball rolls toward the tip.</p>
    <div className="tw-map">{rules.map(rule => <section key={rule.title}>
      <h3>{rule.title}</h3><p>{rule.text}</p>
    </section>)}</div>
    <h3>Keyboard</h3>
    <p>Left and right Shift flip. Z and / work too. Hold Space to plunge. Nudge with A or D. Pause with P or Escape.</p>
  </>;
}

function Diagnostics({ session }: { session: Session }) {
  const readout = useRef<HTMLOutputElement>(null);
  const debug = session.debug!;
  useLayoutEffect(() => {
    const refresh = window.setInterval(() => {
      const { game } = session;
      if (!readout.current) return;
      readout.current.textContent = [
        "#" + game.tick + "  " + (debug.slow ? "¼× " : "") + (debug.replaying ? "Replay" : "Live") + "  " +
          (debug.metrics.frames.slice(-1)[0] ?? 0).toFixed(1) + "ms",
        game.bats.map(b => b.angle.toFixed(2) + "rad " + b.omega.toFixed(1) + "/s").join(" • "),
        ...game.balls.filter(b => b.where !== "trough").map(b =>
          b.where + " " + Math.round(b.vx) + "," + Math.round(b.vy) + " spin " + Math.round(b.spin)),
        [...debug.inputs.owners].map(([id, action]) => id + " " + action).join(", "),
        game.events.slice(-3).map(e => e.id || e.type).join(", "),
      ].filter(Boolean).join("\n");
    }, 100);
    return () => window.clearInterval(refresh);
  }, [debug, session]);
  return <aside className="tw-diagnostics">
    <output ref={readout} />
    <button onClick={() => { debug.lines = !debug.lines; }}>Lines</button>
    <button onClick={session.slow}>¼×</button>
    <button onClick={session.single}>Step</button>
    <button onClick={session.replay}>Replay</button>
    <button onClick={() => session.start("left")}>L</button>
    <button onClick={() => session.start("right")}>R</button>
  </aside>;
}

// Use the original print's viewBox for every lamp, including on a short
// landscape screen. The train's headlight and the signal lenses stay aligned.
const backglass = <svg className="tw-backglass" viewBox="0 0 1000 400" role="img" aria-label="Switchyard 13">
  <image href="/tiltworks/backglass.svg" width="1000" height="400" />
  <defs>
    <radialGradient id="tw-headlight">
      <stop stopColor="#ffffdf" />
      <stop offset=".28" stopColor="#ffcd68" stopOpacity=".7" />
      <stop offset="1" stopColor="#ffab2b" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="tw-beam">
      <stop stopColor="#fff9ce" stopOpacity=".95" />
      <stop offset="1" stopColor="#ffdb75" stopOpacity="0" />
    </linearGradient>
  </defs>
  <g className="tw-headlight">
    <path fill="url(#tw-beam)" d="M643 131L978 34V204L643 151Z" />
    <circle cx="643" cy="141" r="121" fill="url(#tw-headlight)" />
    <path fill="#ffffee" d="M643 76L650 133L728 141L650 148L643 205L636 148L561 141L636 134Z" />
  </g>
  <g fill="none" strokeLinecap="round">
    <path className="tw-cinders" stroke="#ffe4a1" strokeWidth="5" d="M494 62l-21-6M440 72l-16-1M386 44l-11 1M336 66l-12 2M259 80l-22 7" />
    <circle className="tw-signal" cx="73" cy="105" r="14" stroke="#ffcb63" strokeWidth="10" />
    <circle className="tw-signal tw-clear" cx="913" cy="146" r="14" stroke="#65ffdc" strokeWidth="10" />
    <rect className="tw-bulbs" x="13" y="13" width="974" height="374" rx="16" stroke="#fff1ae" strokeDasharray="1 26" strokeWidth="7" />
    <circle className="tw-dial" cx="850" cy="305" r="63" stroke="#fffbcd" strokeDasharray="2 20" strokeWidth="8" />
  </g>
</svg>;

// Seven-segment gas display. Keep each place mounted across hits so only
// digits that actually change ignite. A full text score remains available.
const bars = [
  "M1 1L2 0H9L10 1L9 2H2Z", "M10 1.5L11 2.5V8L10 9L9 8V2.5Z",
  "M10 10L11 11V16.5L10 17.5L9 16.5V11Z", "M1 18L2 17H9L10 18L9 19H2Z",
  "M1 10L2 11V16.5L1 17.5L0 16.5V11Z", "M1 1.5L2 2.5V8L1 9L0 8V2.5Z",
  "M1 9.5L2 8.5H9L10 9.5L9 10.5H2Z",
];
const numerals = ["012345", "12", "01643", "01623", "5612", "05623", "056423", "012", "0123456", "012356"]
  .map(pattern => [...pattern].map(i => bars[Number(i)]).join(""));
function Score({ value }: { value: number }) {
  const digits = String(value).padStart(7);
  const width = digits.length * 14 + Math.floor((digits.length - 1) / 3) * 4;
  return <div className="tw-points" aria-label={"Score " + fmt(value)}>
    <span>{fmt(value)}</span>
    <svg viewBox={`0 0 ${width} 21`} aria-hidden="true">
      {[...digits].map((digit, i) => {
        const place = digits.length - i - 1;
        const x = width - (place + 1) * 14 - Math.floor(place / 3) * 4;
        return <g key={place} transform={`translate(${x + 1} 1)`}>
          <path d={numerals[8]} fill="currentColor" opacity=".115" />
          {digit !== " " && <path key={digit} className="tw-digit" fill="currentColor" d={numerals[Number(digit)]} />}
          {place > 0 && place % 3 === 0 &&
            <path fill="currentColor" opacity={digit === " " ? .115 : undefined} d="M13 16h3v2l-2 2h-1l1-2h-1Z" />}
        </g>;
      })}
    </svg>
  </div>;
}

function StationGuide({ panel }: { panel: ReturnType<typeof readPanel> }) {
  const lit = panel.multiball ? panel.jackpots : panel.digits;
  const tip = panel.tilt >= 3 ? "Bonus lost · next ball resets tilt"
    : panel.fork ? (panel.fork === "left" ? "Left return · set up Express" : "Right return · repeat Trestle")
    : panel.starting ? "Two balls · both routes pay"
    : panel.multiball ? (lit === 3 ? "Center tunnel · 250,000" : "One jackpot per route · 75,000")
    : panel.phase === "ready" ? "Press either side to flip"
    : lit === 3 ? "Center tunnel · Midnight Multiball"
    : lit === 1 ? "Shoot from the left flipper"
    : lit === 2 ? "Shoot from the right flipper"
    : "Hold to catch · release and flip";
  return <footer className="tw-apron" data-midnight={panel.multiball}>
    <div className="tw-route-strip" aria-label={panel.multiball ? "Jackpots" : "Routes"}>
      <span data-on={!!(lit & 1) && panel.tilt < 3}>1 · Ramp</span>
      <i aria-hidden="true" data-on={lit === 3 && panel.tilt < 3}>13</i>
      <span data-on={!!(lit & 2) && panel.tilt < 3}>3 · Orbit</span>
    </div>
    <strong key={tip}>{tip}</strong>
  </footer>;
}

function ClubReceipt({ ranking }: { ranking: ClubRun }) {
  const status = ranking.status;
  if (status.kind === "verified") return <RankChangeResult result={status.result} />;
  if (status.kind === "pending") return <button className="tw-again" onClick={status.retry}>Retry club score</button>;
  if (status.kind === "local") return <p>{status.reason}</p>;
  if (status.kind !== "idle") return <p role="status">Checking your score…</p>;
  return null;
}

export function TiltworksGame({ member, club, onExit, ranking }: {
  member: string; club: string; onExit: () => void; ranking?: ClubRun;
}) {
  const finish = ranking?.finish;
  const storage = bestKey(member, club, cabinet.id, cabinet.version);
  const [panel, setPanel] = useState(() => readPanel(createGame("attract")));
  const [menu, setMenu] = useState<Menu>(null);
  const [prefs, setPrefs] = useState(loadPreferences);
  const [record, setRecord] = useState(() => ({ best: bestOnDevice(storage), error: false, saved: false }));
  const [deving, setDeving] = useState<Session | null>(null);
  const host = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const machine = useRef<Session | null>(null);
  const initial = useRef(prefs);
  const [diagnostics, setDiagnostics] = useState(debugMode);
  useLayoutEffect(() => {
    const table = attachTable(host.current!, canvas.current!, storage, initial.current, (snapshot, result) => {
      setPanel(snapshot);
      if (result) setRecord(result);
    }, finish);
    machine.current = table;
    if (import.meta.env.DEV && table.debug) {
      setDeving(table);
      Object.assign(window, { tiltworks: table });
    }
    return () => {
      table.dispose();
      machine.current = null;
      if (import.meta.env.DEV && table.debug) Reflect.deleteProperty(window, "tiltworks");
    };
  }, [storage, finish]);

  const attract = panel.phase === "attract";
  const lit = panel.multiball ? panel.jackpots : panel.digits;
  const practice = !attract && panel.mode !== "standard";
  const live = !attract && panel.phase !== "results";
  const available = live && !panel.paused && panel.phase !== "bonus";
  // Native dialog dismissal restores focus to its trigger. On resume, that
  // may be Pause, and Space should control the spring instead.
  useLayoutEffect(() => {
    if (available && !menu) host.current?.focus({ preventScroll: true });
  }, [available, menu]);
  const set = (changes: Partial<Preferences>) => {
    const next = { ...prefs, ...changes };
    machine.current?.configure(next);
    if (changes.muted === false || changes.volume !== undefined) machine.current?.unlock();
    setPrefs(next);
    savePreferences(next);
  };
  const begin = (mode: Mode) => {
    setMenu(null);
    ranking?.begin(mode === "standard" && !machine.current?.debug);
    machine.current?.start(mode);
  };
  const leave = <button className="tw-exit" aria-label="Back to DH Games" onClick={onExit}>
    <ArrowLeft size={19} aria-hidden /> DH Games
  </button>;
  const options = <div className="tw-options">
    <button onClick={() => setMenu("rules")}><CircleHelp aria-hidden />How to Play</button>
    <button onClick={() => setMenu("practice")}><Crosshair aria-hidden />Practice</button>
    <button className="tw-gear" aria-label="Settings" onClick={() => setMenu("settings")}><Settings2 aria-hidden /></button>
  </div>;
  const board = ranking && <button className="tw-leaders" aria-label="Club leaderboard" onClick={() => setMenu("standings")}>
    <Trophy aria-hidden size={16} />Club scores
  </button>;
  const drill = drills.find(d => d.mode === panel.mode);
  const lab = import.meta.env.DEV && deving && diagnostics;
  return <section className="tw-root" aria-label="Tiltworks" ref={host} tabIndex={-1}
    data-view={attract ? "attract" : "live"} data-phase={panel.phase}
    data-midnight={(panel.starting || panel.multiball) && panel.tilt < 3}
    data-frozen={panel.paused || !!menu || panel.phase === "results"}
    data-reduced={prefs.reduced} data-contrast={prefs.contrast} data-subdued={prefs.subdued}
    style={{ "--height": prefs.height + "%", "--split": (50 + prefs.reach) + "%" } as CSSProperties}>
    <div className="tw-stage">
      <div className="tw-glass">
        <canvas ref={canvas} aria-label="Switchyard 13 pinball playfield" />
      </div>
      {attract && <>
        <div className="tw-nameplate">
          <div className="tw-brand">{leave}
            <h1>Tiltworks</h1>
            <button className="tw-sound" aria-label={prefs.muted ? "Enable sound" : "Mute sound"}
              onClick={() => set(toggleMute(prefs))}>
              {prefs.muted ? <VolumeX /> : <Volume2 />}
            </button>
          </div>
          {backglass}
        </div>
        <div className="tw-start">
          <div className="tw-records">
            <div className="tw-best"><span>Best on this device</span><strong>{fmt(record.best)}</strong></div>
            {board}
          </div>
          <button className="tw-play" onClick={() => begin("standard")}><Play fill="currentColor" aria-hidden />Play</button>
          {options}
        </div>
      </>}
      {live && <>
        <div className="tw-hud">
          <div className="tw-meters">
            <Score value={panel.score} />
            <div className="tw-counters">
              <b>{practice ? "Practice" : "Ball " + panel.turn + " / 3"}</b>
              {panel.save > 0 && <span className="tw-save">{panel.multiball ? "Rescue" : "Save"} {panel.save}s</span>}
              {panel.tilt > 0 && <span className="tw-warn">{panel.tilt >= 3 ? "Tilt" : "Tilt " + panel.tilt + "/3"}</span>}
            </div>
            {practice && <button className="tw-round" onClick={() => begin(panel.mode)} aria-label="Repeat drill"><RotateCcw /></button>}
            <button className="tw-round" aria-label="Pause" onClick={() => machine.current?.pause()}><Pause fill="currentColor" /></button>
          </div>
          <div className="tw-message" role="status" aria-live="polite">
            <span key={panel.resuming ? "resume" : panel.objective}>
              {panel.resuming ? "Ready · Hold your flippers" : panel.objective}
            </span>
          </div>
        </div>
        <StationGuide panel={panel} />
      </>}
    </div>
    {live && [1,2].map(bit => <div key={bit} className="tw-pennant" data-route={bit} data-lit={!!(lit & bit) && panel.tilt !== 3} aria-hidden>
      <i>{bit === 1 ? "1" : "3"}</i>
      <strong>{bit === 1 ? "Trestle" : "Express"}</strong>
      <span>{panel.tilt >= 3 ? "Tilt" : panel.multiball
        ? lit & bit ? "Jackpot paid" : "Jackpot"
        : lit & bit ? "Lit" : bit === 1 ? "Left ramp" : "Right orbit"}</span>
    </div>)}
    <div className="tw-grips" data-live={available} data-outlines={prefs.guides} data-nudge={prefs.nudge} aria-hidden>
      <div className="tw-zone" data-tw-control="left"><span>Left flip</span></div>
      <div className="tw-zone" data-tw-control="right"><span>Right flip</span></div>
      <div className="tw-nudge" data-tw-control="nudgeLeft"><MoveLeft /><small>Nudge</small></div>
      <div className="tw-nudge" data-tw-control="nudgeRight"><MoveRight /><small>Nudge</small></div>
      <div className="tw-pull" data-tw-control="plunger" data-ready={panel.phase === "ready" && !panel.resuming}>
        <div className="tw-gauge"><i /></div>
        <span><Chevrons />Pull</span>
      </div>
    </div>
    {menu === "standings" && ranking && <Ticket title="Club leaderboard" onClose={() => setMenu(null)}>
      <div className="tw-board">
        <div className="tw-station-heading"><Trophy aria-hidden size={19} />{cabinet.title}</div>
        <ArcadeLeaderboard scope={ranking.scope} showWave={false} />
        <p>Best verified three-ball game per member. Days and weeks reset at midnight Eastern, weeks on Monday.</p>
        {ranking.waiting > 0 && <button className="tw-again" onClick={ranking.retry}>Retry unsent scores ({ranking.waiting})</button>}
      </div>
    </Ticket>}
    {menu === "rules" && <Ticket title="How to Play" onClose={() => setMenu(null)}><Guide />{ranking && <>
      <h3>Club scores</h3>
      <p>Play a full game online to enter the club board. The arcade replays your shots before posting. Practice, restarts and forced ball recoveries stay off the board.</p>
      <p>Ranked games allow up to 30 minutes of play and 6,000 control changes. Finish within two hours, including pauses.</p>
    </>}</Ticket>}
    {menu === "settings" && <Ticket title="Settings" onClose={() => setMenu(null)}><ControlsPanel prefs={prefs} update={set} /></Ticket>}
    {menu === "practice" && <Ticket title="Practice" onClose={() => setMenu(null)}>
      <p>{panel.paused && !practice ? "Starting a drill ends this game without saving its score." : "Repeat any shot. Practice scores stay off the record."}</p>
      <div className="tw-drills">{drills.map(d => <button key={d.mode} onClick={() => begin(d.mode)}>
        <strong>{d.name}</strong><small>{d.goal}</small></button>)}</div>
    </Ticket>}
    {!menu && panel.paused && !lab && <Ticket title="Paused" onClose={() => machine.current?.resume()}>
      <div className="tw-remark">{drill ? "Practice · " + drill.name : "Ball " + panel.turn} · {fmt(panel.score)}</div>
      <button className="tw-play" onClick={() => machine.current?.resume()}><Play fill="currentColor" />Resume</button>
      {practice && <button className="tw-again" onClick={() => begin(panel.mode)}>Repeat drill</button>}
      {options}
      {!practice && !deving && ranking?.status.kind === "local" && <p>{ranking.status.reason}</p>}
      {board}
      <button className="tw-end" onClick={() => begin("attract")}>End game</button>
      {leave}
    </Ticket>}
    {!menu && panel.phase === "bonus" && !panel.paused && <div className="tw-bonus">
      <button onClick={() => machine.current?.settle()}>
        <strong>{panel.tilt >= 3 ? "Tilt" : "Ball " + panel.turn + " bonus"}</strong>
        <span>{panel.tilt >= 3 ? "Bonus forfeited" : panel.routes + (panel.routes === 1 ? " route" : " routes") + " × " + panel.multiplier + " · +" + fmt(panel.bonus)}</span>
        <small>Skip</small>
      </button>
    </div>}
    {!menu && panel.phase === "results" && <Ticket title={practice ? "Practice" : "Last stop"} onClose={() => begin("attract")}>
      <div className="tw-final">
        <b>{fmt(panel.score)}</b>
        <p>Best on this device · {fmt(record.best)}</p>
        {deving ? <p>Diagnostics · Score excluded</p> : panel.recovered ? <p>Ball recovered · Score excluded</p>
          : record.error ? <p>Storage unavailable · Score unsaved</p> : record.saved && <p>New personal best</p>}
      </div>
      {ranking && !practice && !deving && !panel.recovered && <ClubReceipt ranking={ranking} />}
      <dl className="tw-stats">{[["Trestle", panel.ramps], ["Express", panel.orbits], ["Combos", panel.combos], ["Top jackpot", fmt(panel.highestJackpot)]].map(([k,v]) =>
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p className="tw-remark">{["Light 1 and 3 to open the station.", "One Express loop away from 13.", "One Trestle away from 13.", "13 lit. Next shot was the station."][panel.digits]}</p>
      <button className="tw-play" onClick={() => begin(panel.mode)}>{practice ? "Repeat drill" : "Play Again"}</button>
      {practice && <button className="tw-again" onClick={() => begin("standard")}>Play standard game</button>}
      {board}
      {options}
      {leave}
    </Ticket>}
    {import.meta.env.DEV && deving && <>
      <button className="tw-dev-toggle" onClick={() => {
        if (deving.debug) deving.debug.lines = !diagnostics;
        setDiagnostics(!diagnostics);
      }}>Lab</button>
      {diagnostics && <><Diagnostics session={deving} />
        {panel.paused && <button className="tw-dev-resume" onClick={deving.resume}>Resume</button>}</>}
    </>}
  </section>;
}

function Chevrons() {
  return <span aria-hidden="true"><ChevronDown /><ChevronDown /></span>;
}
