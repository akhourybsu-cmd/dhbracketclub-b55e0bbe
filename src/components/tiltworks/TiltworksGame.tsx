import { useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { ArrowLeft, MoveLeft, MoveRight, ChevronDown, CircleHelp, Crosshair,
  Pause, Play, RotateCcw, Settings2, Volume2, VolumeX, X } from "lucide-react";
import { cabinet, createGame, rules } from "@/lib/tiltworks/game";
import type { Drill, Mode } from "@/lib/tiltworks/types";
import { attachTable, debugMode, readPanel, type Session } from "./session";
import { bestKey, bestOnDevice, initialPreferences, loadPreferences, savePreferences, type Preferences } from "./records";
import "@fontsource/sora/latin-800.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-700.css";
import "./tiltworks.css";

type Menu = "rules" | "practice" | "settings" | null;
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

const backglass = <img className="tw-backglass" src="/tiltworks/backglass.svg" alt="Switchyard 13" draggable={false} />;

export function TiltworksGame({ member, club, onExit }: { member: string; club: string; onExit: () => void }) {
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
    });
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
  }, [storage]);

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
  const drill = drills.find(d => d.mode === panel.mode);
  const lab = import.meta.env.DEV && deving && diagnostics;
  return <section className="tw-root" aria-label="Tiltworks" ref={host} tabIndex={-1}
    data-view={attract ? "attract" : "live"} data-phase={panel.phase}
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
          <div className="tw-best"><span>Best on this device</span><strong>{fmt(record.best)}</strong></div>
          <button className="tw-play" onClick={() => begin("standard")}><Play fill="currentColor" aria-hidden />Play</button>
          {options}
        </div>
      </>}
      {live && <>
        <div className="tw-hud">
          <div className="tw-meters">
            <div className="tw-points" aria-label={"Score " + fmt(panel.score)}>{fmt(panel.score)}</div>
            <div className="tw-counters">
              <b>{practice ? "Practice" : "Ball " + panel.turn + " / 3"}</b>
              {panel.save > 0 && <span className="tw-save">{panel.multiball ? "Rescue" : "Save"} {panel.save}s</span>}
              {panel.tilt > 0 && <span className="tw-warn">{panel.tilt >= 3 ? "Tilt" : "Tilt " + panel.tilt + "/3"}</span>}
            </div>
            {practice && <button className="tw-round" onClick={() => begin(panel.mode)} aria-label="Repeat drill"><RotateCcw /></button>}
            <button className="tw-round" aria-label="Pause" onClick={() => machine.current?.pause()}><Pause fill="currentColor" /></button>
          </div>
          <div className="tw-message" role="status" aria-live="polite">
            {panel.resuming ? "Ready · Hold your flippers" : panel.objective}
          </div>
        </div>
        <footer className="tw-apron">
          <i aria-hidden="true">13</i>
          <strong>Light 1 on the ramp. Light 3 on the orbit. <span>Shoot 13 for multiball.</span></strong>
        </footer>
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
    {menu === "rules" && <Ticket title="How to Play" onClose={() => setMenu(null)}><Guide /></Ticket>}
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
      <dl className="tw-stats">{[["Trestle", panel.ramps], ["Express", panel.orbits], ["Combos", panel.combos], ["Top jackpot", fmt(panel.highestJackpot)]].map(([k,v]) =>
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p className="tw-remark">{["Light 1 and 3 to open the station.", "One Express loop away from 13.", "One Trestle away from 13.", "13 lit. Next shot was the station."][panel.digits]}</p>
      <button className="tw-play" onClick={() => begin(panel.mode)}>{practice ? "Repeat drill" : "Play Again"}</button>
      {practice && <button className="tw-again" onClick={() => begin("standard")}>Play standard game</button>}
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
