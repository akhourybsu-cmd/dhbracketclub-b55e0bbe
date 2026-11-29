import { useCoreFeedback } from "@/hooks/useCoreFeedback";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Hexagon,
  Maximize,
  SlidersHorizontal,
  ChevronRight,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import "@/components/nexus/core/battle.css";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Crosshair,
  Heart,
  HeartCrack,
  Orbit,
  Pause,
  Play,
  Shield,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { UPGRADES, getScenario } from "@/lib/nexus/core/catalog";
import { upgradePreview, upgradeCap } from "@/lib/nexus/core/systems";
import { rewardBreakdown } from "@/lib/nexus/core/economy";
import { ARMORY, upgradeAvailable } from "@/lib/nexus/core/progression";
import { battleUpgrade, firstWeaponTarget, quickBattleChoices } from "@/components/nexus/core/battleChoices";
import { CoreWeaponPanel } from "@/components/nexus/core/CoreWeaponPanel";
import { toast } from "sonner";
import {
  activateAbility,
  buyUpgrade,
  isFinished,
  startWave,
  stats,
  stepRun,
  STEP,
  upgradeBlocked,
  upgradeCost,
} from "@/lib/nexus/core/engine";
import { readCoreRun, saveCoreRun } from "@/lib/nexus/core/persistence";
import type {
  CoreRun,
  CoreScenario,
  Targeting,
  UpgradeId,
} from "@/lib/nexus/core/types";
import { useNexusCore } from "@/hooks/useNexusCore";
import { useNexusSfx } from "@/hooks/useNexusSfx";
import { CoreArena } from "@/components/nexus/core/CoreArena";
import { CoreBattleCues } from "@/components/nexus/core/CoreBattleCues";
import {
  CoreBack,
  CoreHeading,
  CoreIcon,
  CoreLink,
  CoreProfileGate,
} from "@/components/nexus/core/CoreUI";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const manualCategories = ["attack", "weapons", "defense", "utility"] as const;
const guidedCategories = ["quick", ...manualCategories] as const;
type UpgradeTab = typeof guidedCategories[number];

export default function NexusBattlePage() {
  const { missionId } = useParams();
  const { userId, clubId } = useNexusCore();
  const scenario = getScenario(missionId);
  if (!scenario)
    return (
      <div className="nc-main">
        <CoreBack />
        <CoreHeading eyebrow="No signal" title="Choose your deployment." />
        <CoreLink to="/nexus/loadout/endless">Build your loadout</CoreLink>
      </div>
    );
  return (
    <CoreProfileGate>
      <Combat key={`${userId}:${clubId}:${scenario.id}`} scenario={scenario} />
    </CoreProfileGate>
  );
}

function Combat({ scenario }: { scenario: CoreScenario }) {
  const { userId, clubId, profile, registerLegacy } = useNexusCore();
  const navigate = useNavigate();
  const location = useLocation();
  const [launch] = useState(() => {
    const saved = readCoreRun(userId, clubId);
    const intent = location.state as {
      freshRun?: CoreRun;
      userId?: string;
      clubId?: string;
      autoStart?: boolean;
    } | null;
    const fresh = intent?.freshRun;
    const ownTicket = !!userId && !!clubId && intent?.userId === userId && intent?.clubId === clubId;
    const checkpoint =
      saved?.scenarioId === scenario.id
        ? saved
        : !saved && ownTicket && fresh?.scenarioId === scenario.id
          ? fresh
          : null;
    const autoStarted =
      !!checkpoint &&
      checkpoint.phase === "ready" &&
      checkpoint.id === fresh?.id &&
      intent?.autoStart === true;
    return {
      run: autoStarted ? startWave(checkpoint, scenario) : checkpoint,
      autoStarted,
    };
  });
  const [run, setRun] = useState<CoreRun | null>(launch.run);
  const runRef = useRef(run);
  const [paused, setPaused] = useState(
    !!run && run.phase !== "ready" && !launch.autoStarted,
  );
  const [speed, setSpeed] = useState(1);
  const { feedback, trigger } = useCoreFeedback();
  const hasQuickDeck = (launch.run?.balanceVersion ?? 0) >= 7 && scenario.mode === "endless";
  const categories: readonly UpgradeTab[] = hasQuickDeck ? guidedCategories : manualCategories;
  const [category, setCategory] = useState<UpgradeTab>(hasQuickDeck ? "quick" : "attack");
  const [muted, setMuted] = useState(true);
  const [systemsOpen, setSystemsOpen] = useState(false);
  const [entering, setEntering] = useState(
    launch.autoStarted &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [nativeFullScreen, setNativeFullScreen] = useState(
    !!document.fullscreenElement,
  );
  useEffect(() => {
    const sync = () => setNativeFullScreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const pauseButton = useRef<HTMLButtonElement>(null);
  const systemsButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!entering) return;
    const timer = window.setTimeout(() => setEntering(false), 1100);
    return () => window.clearTimeout(timer);
  }, [entering]);

  const [restoring, setRestoring] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const lastSave = useRef(0);
  const warned = useRef(false);
  const sfx = useNexusSfx();
  const sound = useRef({ muted, play: sfx.play });
  sound.current = { muted, play: sfx.play };
  const locked =
    scenario.mode === "campaign" &&
    Number(scenario.id) > 1 &&
    !profile?.campaign[String(Number(scenario.id) - 1)];
  useEffect(() => {
    if (!run || locked) return;
    document.documentElement.classList.add("nc-battle-active");
    document.body.classList.add("nc-battle-active");
    return () => {
      document.documentElement.classList.remove("nc-battle-active");
      document.body.classList.remove("nc-battle-active");
    };
    // The run identity determines ownership of the fullscreen surface.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.id, locked]);
  const persist = (s: CoreRun) => {
    const ok = saveCoreRun(s, userId, clubId);
    if (!ok && !warned.current) {
      warned.current = true;
      setStorageError(true);
    }
  };
  const commit = (s: CoreRun) => {
    runRef.current = s;
    setRun(s);
    persist(s);
  };

  useEffect(() => {
    if (locked || paused || systemsOpen) return;
    const timer = window.setInterval(() => {
      const prev = runRef.current;
      if (!prev || prev.phase === "ready" || isFinished(prev)) return;
      let next = prev;
      for (let i = 0; i < speed && !isFinished(next); i++)
        next = stepRun(next, scenario);
      runRef.current = next;
      setRun(next);
      if (!sound.current.muted) {
        for (const kind of ["pulse", "arc", "rail"] as const)
          if (
            (next.metrics?.shots[kind] || 0) > (prev.metrics?.shots[kind] || 0)
          )
            sound.current.play(`shot.${kind}`);
        if (next.kills > prev.kills) sound.current.play("enemy.die");
        else if (next.damageTaken > prev.damageTaken)
          sound.current.play("leak");
        if (next.cleared > prev.cleared) sound.current.play("wave.clear");
      }
      if (Date.now() - lastSave.current > 1500 || isFinished(next)) {
        lastSave.current = Date.now();
        if (!saveCoreRun(next, userId, clubId) && !warned.current) {
          warned.current = true;
          setStorageError(true);
        }
      }
    }, STEP * 1000);
    return () => window.clearInterval(timer);
  }, [scenario, paused, systemsOpen, speed, userId, clubId, locked]);

  useEffect(() => {
    const flush = () => {
      if (runRef.current) saveCoreRun(runRef.current, userId, clubId);
    };
    const hide = () => {
      if (document.hidden) {
        setPaused(true);
        flush();
      }
    };
    const blur = () => {
      setPaused(true);
      flush();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", blur);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", blur);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [userId, clubId]);

  useEffect(() => {
    if (run && isFinished(run)) {
      saveCoreRun(run, userId, clubId);
      navigate(`/nexus/results/${scenario.id}`, {
        replace: true,
        state: { completedRun: run, userId, clubId },
      });
    }
  }, [run, userId, clubId, scenario.id, navigate]);

  if (!run || locked)
    return (
      <div className="nc-main">
        <CoreBack />
        <CoreHeading
          eyebrow="Deployment required"
          title={locked ? "Sector locked." : "Your core is waiting."}
        >
          Prepare a new run, or resume your saved defense from the command
          center.
        </CoreHeading>
        <CoreLink
          to={locked ? "/nexus/missions" : `/nexus/loadout/${scenario.id}`}
        >
          {locked ? "Choose an open sector" : "Prepare core"}
        </CoreLink>
      </div>
    );
  const v = stats(run, scenario);
  const creditsToBank = rewardBreakdown(run, scenario, profile ?? undefined).total;
  const firstWeapon = firstWeaponTarget(profile, run, creditsToBank);
  const quick = category === "quick";
  const choices = quick ? quickBattleChoices(run, scenario, v.maxHp) : [];
  const upgrades = quick
    ? choices.map(choice => battleUpgrade.get(choice.id)!)
    : UPGRADES.filter(upgrade => upgrade.category === category && upgradeAvailable(run, upgrade.id));
  const buy = (id: UpgradeId, shownLevel: number) => {
    const prev = runRef.current!;
    if ((prev.upgrades[id] ?? 0) !== shownLevel) return;
    const next = buyUpgrade(prev, scenario, id);
    if (next !== prev) {
      commit(next);
      trigger(`${battleUpgrade.get(id)!.name} · Lv ${next.upgrades[id]}`, "upgrade");
      if (!muted) sfx.play("upgrade");
    }
  };
  const cast = (ability: "nova" | "overdrive") => {
    const next = activateAbility(runRef.current!, scenario, ability);
    if (next !== runRef.current) {
      commit(next);
      trigger(ability === "nova" ? "Nova released" : "Overdrive online", ability);
      if (!muted)
        sfx.play(ability === "nova" ? "ability.cast.emp" : "ability.ready");
    }
  };
  const begin = async () => {
    if (restoring) return;
    if (!runRef.current!.balanceVersion && !runRef.current!.registered) {
      setRestoring(true);
      try {
        commit(await registerLegacy(runRef.current!));
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "Could not restore this run",
        );
        return;
      } finally {
        setRestoring(false);
      }
    }
    const starting = runRef.current?.phase === "ready";
    if (starting) commit(startWave(runRef.current, scenario));
    if (
      starting &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      setEntering(true);
    setPaused(false);
  };
  const pause = () => {
    setPaused(true);
    persist(runRef.current!);
  };
  const inspect = () => {
    persist(runRef.current!);
    setSystemsOpen(true);
  };
  const requestFullScreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };
  return createPortal(
    <main
      className={`nx-mode nc-shell nc-battle nc-play-screen ${entering ? "nc-entering" : ""}`}
      aria-label="Nexus Defense battle"
    >
      <header className="nc-battle-top">
        <div>
          <h1>{scenario.title}</h1>
          <p>
            {scenario.subtitle}
            {run.balanceVersion && run.balanceVersion >= 6
              ? ` · THREAT ${run.difficulty || 1}`
              : ""}
          </p>
        </div>
        <div className="nc-session-state">
          <i className="nc-live-dot" />
          AUTO DEFENSE
          <span>
            {Math.floor(run.time / 60)}:
            {String(Math.floor(run.time % 60)).padStart(2, "0")}
          </span>
        </div>
      </header>
      <div className="nc-battle-grid">
        <section className="nc-live-stage" aria-label="Battle arena">
          <div className="nc-field" data-overdrive={run.overdriveTime > 0}>
            <div className="nc-wave-badge">
              <strong key={run.wave}>
                {String(run.wave || 1).padStart(2, "0")}
                <small>
                  {scenario.waves
                    ? ` / ${String(scenario.waves).padStart(2, "0")}`
                    : " / ∞"}
                </small>
              </strong>
              <p>Current wave</p>
            </div>
            <div className="nc-threat-count">
              <i />
              {run.enemies.length} incoming
            </div>
            {run.phase === "intermission" && (
              <div className="nc-wave-message" role="status">
                <span>Wave secured · Next in {Math.ceil(run.breakTime)}s</span>
                <button
                  onClick={() => commit(startWave(runRef.current!, scenario))}
                >
                  Send next wave now <ChevronRight size={13} />
                </button>
              </div>
            )}
            <CoreArena run={run} scenario={scenario} />
            <CoreBattleCues run={run} bestWave={profile?.bestWave || 0}
              feedback={feedback} firstWeapon={firstWeapon} onReviewRewards={pause} />
            {entering && (
              <div className="nc-entry-reveal" aria-hidden="true">
                <Hexagon size={28} />
                <span>NEXUS ONLINE</span>
              </div>
            )}
          </div>
          <div className="nc-vitals">
            <Meter
              label="Hull integrity"
              value={run.hp}
              max={v.maxHp}
              color={
                run.hp / v.maxHp < 0.3 ? "hsl(0 92% 68%)" : "hsl(173 88% 70%)"
              }
              icon={<Heart size={11} />}
              critical={run.hp / v.maxHp < 0.3}
            />
            <Meter
              label="Barrier"
              value={run.shield}
              max={v.maxShield}
              color="hsl(200 90% 70%)"
              icon={<Shield size={11} />}
            />
          </div>
        </section>
        <section className="nc-command-deck" aria-label="Battle controls">
          <div className="nc-ability-row">
            <button
              className="nc-ability"
              data-ready={run.novaCd <= 0 && run.phase === "wave"}
              disabled={run.novaCd > 0 || run.phase !== "wave"}
              onClick={() => cast("nova")}
              aria-label={`Nova burst${run.novaCd > 0 ? ` ready in ${Math.ceil(run.novaCd)} seconds` : " ready"}`}
              style={
                {
                  "--nc-charge": `${Math.max(0, 1 - run.novaCd / v.novaCooldown) * 100}%`,
                } as React.CSSProperties
              }
            >
              <Orbit size={22} />
              <span>
                <strong>Nova burst</strong>
                <small>Damage + knockback</small>
              </span>
              <span>
                {run.novaCd > 0 ? `${Math.ceil(run.novaCd)}s` : "READY"}
              </span>
            </button>
            <button
              className="nc-ability"
              data-ready={run.overdriveCd <= 0 && run.phase === "wave"}
              disabled={run.overdriveCd > 0 || run.phase !== "wave"}
              onClick={() => cast("overdrive")}
              aria-label={`Overdrive${run.overdriveCd > 0 ? ` ready in ${Math.ceil(run.overdriveCd)} seconds` : " ready"}`}
              style={
                {
                  "--nc-charge": `${Math.max(0, 1 - run.overdriveCd / v.overdriveCooldown) * 100}%`,
                } as React.CSSProperties
              }
            >
              <Zap size={22} />
              <span>
                <strong>Overdrive</strong>
                <small>Rapid fire · 6s</small>
              </span>
              <span>
                {run.overdriveTime > 0
                  ? "ACTIVE"
                  : run.overdriveCd > 0
                    ? `${Math.ceil(run.overdriveCd)}s`
                    : "READY"}
              </span>
            </button>
          </div>
          <div className="nc-command-toolbar">
            <button
              className="nc-deck-control"
              ref={pauseButton}
              aria-label="Pause defense"
              onClick={pause}
            >
              <Pause size={18} />
            </button>
            <div
              className="nc-energy"
              aria-label={`${Math.floor(run.energy)} energy`}
            >
              <Zap size={16} />
              <strong>{Math.floor(run.energy)}</strong>
              <small>ENERGY</small>
            </div>
            <button
              className="nc-deck-control"
              aria-label={`Battle speed ${speed} times. Change speed.`}
              onClick={() => setSpeed(speed === 1 ? 2 : 1)}
            >
              {speed}×
            </button>
            <button
              className="nc-deck-control"
              ref={systemsButton}
              aria-label="Open weapon systems"
              onClick={inspect}
            >
              <SlidersHorizontal size={18} />
            </button>
          </div>
          <div
            className={`nc-upgrade-list${quick ? " nc-quick-choices" : ""}`}
            id="core-upgrades"
            role="tabpanel"
            aria-labelledby={`tab-${category}`}
          >
            {upgrades.map((u) => {
              const choice = choices.find(item => item.id === u.id);
              const level = run.upgrades[u.id] || 0,
                price = upgradeCost(u.id, level),
                cap = upgradeCap(u.id, run.balanceVersion || 3),
                max = level >= cap,
                blocked = upgradeBlocked(u.id, scenario);
              const preview = max || blocked ? "" : upgradePreview(run, scenario, u.id);
              return (
                <button
                  key={u.id}
                  className="nc-upgrade"
                  data-upgrade={u.id}
                  data-recommended={choice?.recommended || undefined}
                  disabled={max || blocked || run.energy < price}
                  onClick={event => { if (!quick || event.detail <= 1) buy(u.id, level); }}
                  title={
                    blocked
                      ? "Offline for this challenge"
                      : max
                        ? u.description
                        : preview
                  }
                  aria-label={`${choice?.recommended ? "Suggested: " : ""}${u.name}, level ${level}, ${blocked ? "disabled in this challenge" : max ? "maximum level" : `${price} energy. ${preview}`}`}
                >
                  <CoreIcon name={u.icon} />
                  <span className="nc-upgrade-copy">
                    {choice && <span className="nc-choice-role">{choice.recommended ? "Suggested" : choice.role}</span>}
                    <strong>{compactUpgradeName(u.id, u.name)}</strong>
                    <small>
                      {blocked
                        ? "Offline"
                        : max
                          ? "Fully upgraded"
                          : compactUpgradePreview(preview)}
                    </small>
                  </span>
                  <span className="nc-upgrade-price">
                    {blocked ? (
                      "OFF"
                    ) : max ? (
                      "MAX"
                    ) : (
                      <>
                        <Zap size={11} />
                        {price}
                      </>
                    )}
                    <em>
                      L{level}
                      {max ? "" : `/${cap}`}
                    </em>
                  </span>
                </button>
              );
            })}
            {upgrades.length === 0 && (
              <p className="nc-upgrade-empty">
                {quick ? "Quick upgrades complete. Choose a tab for more."
                  : category === "weapons" ? "Pulse cannon online · Equip auxiliaries in Loadout"
                  : "No support equipped"}
              </p>
            )}
          </div>
          <div className="nc-tabs" role="tablist" aria-label="Upgrade category"
            onKeyDown={event => {
              const index = categories.indexOf(category);
              let nextIndex: number;
              switch (event.key) {
                case "ArrowRight": nextIndex = (index + 1) % categories.length; break;
                case "ArrowLeft": nextIndex = (index + categories.length - 1) % categories.length; break;
                case "Home": nextIndex = 0; break;
                case "End": nextIndex = categories.length - 1; break;
                default: return;
              }
              event.preventDefault();
              const next = categories[nextIndex];
              setCategory(next);
              document.getElementById(`tab-${next}`)?.focus();
            }}>
            {categories.map((c) => (
              <button
                key={c}
                id={`tab-${c}`}
                role="tab"
                tabIndex={category === c ? 0 : -1}
                aria-selected={category === c}
                aria-controls="core-upgrades"
                onClick={() => setCategory(c)}
              >
                {c[0].toUpperCase() + c.slice(1)}
              </button>
            ))}
          </div>
        </section>
      </div>
      {storageError && (
        <p className="nc-storage-notice" role="alert">
          Device storage unavailable. Keep this tab open to finish.
        </p>
      )}
      <AlertDialog
        open={
          !systemsOpen && !isFinished(run) && (paused || run.phase === "ready")
        }
        onOpenChange={(open) => {
          if (!open && run.phase !== "ready") setPaused(false);
        }}
      >
        <AlertDialogContent
          className={`nx-mode nc-shell nc-dialog nc-game-dialog ${run.phase === "ready" ? "nc-deployment-dialog" : "nc-pause-dialog"}`}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            pauseButton.current?.focus();
          }}
        >
          {run.phase === "ready" ? (
            <>
              <div className="nc-deployment-label">
                <span className="nc-live-dot" />
                {scenario.subtitle} / DEPLOYMENT
              </div>
              <div className="nc-deployment-seal" aria-hidden="true">
                <i />
                <i />
                <Hexagon size={62} />
                <span>N</span>
              </div>
              <div className="nc-deployment-copy">
                <div className="nc-eyebrow">DEFEND THE CENTER</div>
                <AlertDialogTitle>{scenario.title}</AlertDialogTitle>
                <AlertDialogDescription>
                  {scenario.waves
                    ? `${scenario.waves} waves. One core. Hold the perimeter.`
                    : "One core. Endless waves. Set your next record."}
                </AlertDialogDescription>
              </div>
              <div className="nc-deployment-systems">
                <span>
                  <Crosshair size={17} />
                  AUTO TARGET
                </span>
                <span>
                  <Shield size={17} />
                  CORE SHIELD
                </span>
                <span>
                  <Orbit size={17} />
                  NOVA BURST
                </span>
              </div>
              <div className="nc-deployment-actions">
                <p>Auto-aim online · Upgrade with energy</p>
                <button
                  className="nc-button"
                  onClick={begin}
                  disabled={restoring}
                >
                  <Play size={17} />
                  {restoring ? "Restoring…" : "Start defense"}
                </button>
                <button
                  className="nc-back"
                  onClick={() => {
                    persist(runRef.current!);
                    navigate("/nexus");
                  }}
                >
                  Back to title
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="nc-sheet-grip" />
              <div className="nc-eyebrow">CORE ON STANDBY</div>
              <AlertDialogTitle>PAUSED</AlertDialogTitle>
              <AlertDialogDescription>
                {firstWeapon?.ready ? `${firstWeapon.name} is within reach. Collect your credits to buy it.`
                  : `Wave ${run.wave} · ${storageError ? "Device storage unavailable" : "Checkpoint saved"}`}
              </AlertDialogDescription>
              <div className="nc-pause-stats">
                <span>
                  <strong>{run.kills}</strong>Neutralized
                </span>
                <span>
                  <strong>{run.score.toLocaleString()}</strong>Score
                </span>
                <span>
                  {hasQuickDeck ? <><strong>{creditsToBank}</strong>Credits to collect</>
                    : <><strong>{Math.round(v.damage)}</strong>Pulse damage</>}
                </span>
              </div>
              <div className="nc-menu-actions">
                <button
                  onClick={() => setMuted(!muted)}
                  aria-label={
                    muted ? "Enable battle sound" : "Mute battle sound"
                  }
                >
                  {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}Sound{" "}
                  {muted ? "off" : "on"}
                </button>
                {document.fullscreenEnabled && (
                  <button onClick={requestFullScreen}>
                    <Maximize size={18} />
                    {nativeFullScreen ? "Exit full screen" : "Full screen"}
                  </button>
                )}
              </div>
              <button
                className="nc-button"
                onClick={begin}
                disabled={restoring}
              >
                <Play size={17} />
                {restoring ? "Restoring…" : "Resume defense"}
              </button>
              <button
                className="nc-button nc-button-secondary"
                onClick={() => {
                  persist(runRef.current!);
                  navigate("/nexus");
                }}
              >
                <ArrowLeft size={16} />
                Save & exit
              </button>
              {(run.balanceVersion || 0) >= 4 && (
                <button
                  className="nc-button nc-button-secondary nc-end-run"
                  onClick={() => {
                    const completed = {
                      ...runRef.current!,
                      phase: "defeat" as const,
                      hp: 0,
                      retired: true,
                    };
                    commit(completed);
                    navigate("/nexus/results/endless", {
                      replace: true,
                      state: { completedRun: completed, userId, clubId },
                    });
                  }}
                >
                  End run & collect
                </button>
              )}
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={systemsOpen} onOpenChange={setSystemsOpen}>
        <DialogContent
          className="nx-mode nc-shell nc-game-dialog nc-systems-dialog"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            systemsButton.current?.focus();
          }}
        >
          <div className="nc-sheet-grip" />
          <DialogTitle>Weapon systems</DialogTitle>
          <DialogDescription>Loadout locked · Defense paused</DialogDescription>
          <div className="nc-systems-scroll">
            <CoreWeaponPanel
              run={run}
              scenario={scenario}
              expanded
              onInstall={() => {
                setCategory("weapons");
                setSystemsOpen(false);
              }}
            />
            {run.loadout && (
              <p className="nc-note">
                Support:{" "}
                {ARMORY.find((a) => a.id === run.loadout?.module)?.name ||
                  "None equipped"}
              </p>
            )}
            <div className="nc-targeting">
              <Crosshair size={16} />
              <label htmlFor="core-priority">Prioritize</label>
              <select
                id="core-priority"
                value={run.targeting}
                onChange={(e) =>
                  commit({
                    ...runRef.current!,
                    targeting: e.target.value as Targeting,
                  })
                }
              >
                <option value="nearest">Nearest to core</option>
                <option value="strongest">Strongest enemy</option>
                <option value="fastest">Fastest enemy</option>
              </select>
            </div>
          </div>
          <button className="nc-button" onClick={() => setSystemsOpen(false)}>
            Return to defense
            <ChevronRight size={17} />
          </button>
        </DialogContent>
      </Dialog>
    </main>,
    document.body,
  );
}

function compactUpgradeName(id: UpgradeId, fallback: string) {
  const names: Partial<Record<UpgradeId, string>> = {
    range: "Range",
    critical: "Critical strike",
    hull: "Hull plating",
    regen: "Nanite repair",
    armor: "Reactive armor",
    income: "Energy siphon",
    frost: "Stasis field",
  };
  return names[id] || fallback;
}

// Keep the numeric effect on the button; the full mechanical explanation remains
// in its accessible name, tooltip and the paused Systems panel.
function compactUpgradePreview(preview: string) {
  return preview
    .replace(" pulse damage · all weapons scale", " dmg")
    .replace(" pulse shots/s", " shots/s")
    .replace(" detection radius", " range")
    .replace(" pulse targets", " targets")
    .replace("% · 2.5× pulse hits", "% crit")
    .replace(/ max hull ·.*$/, " hull")
    .replace(/ max barrier ·.*$/, " shield")
    .replace(" hull repaired/s", " hp/s")
    .replace("% damage reduction", "% resist")
    .replace("× energy earned", "× energy")
    .replace(/% slow within \d+/, "% slow")
    .replace(/ blades ·.*$/, " blades")
    .replace(" piercing damage", " pierce")
    .replace(" splash damage", " blast")
    .replace(" damage", " dmg")
    .replace(" blast radius", " radius")
    .replace(" recharge", "")
    .replace(" cycle", "")
    .split(" · ")
    .slice(0, 2)
    .join(" · ");
}

function Meter({
  label,
  value,
  max,
  color,
  icon,
  critical = false,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  icon: React.ReactNode;
  critical?: boolean;
}) {
  return (
    <div data-critical={critical || undefined}>
      <div className="nc-meter-label">
        <span>
          {critical ? <HeartCrack size={12} aria-hidden /> : icon}
          {critical ? <b role="status">Hull critical</b> : label}
        </span>
        <strong>
          {Math.ceil(value)} / {max}
        </strong>
      </div>
      <div
        className="nc-meter"
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.ceil(value)}
        aria-valuemin={0}
        aria-valuemax={max}
      >
        <i
          style={{
            width: `${max ? Math.max(0, (value / max) * 100) : 0}%`,
            backgroundColor: color,
          }}
        />
      </div>
    </div>
  );
}
