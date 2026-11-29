import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { BarChart3, ChevronRight, Orbit, Play, RefreshCw, Shield } from "lucide-react";
import { useNexusCore } from "@/hooks/useNexusCore";
import { ENDLESS, getScenario } from "@/lib/nexus/core/catalog";
import { isFinished, runStars } from "@/lib/nexus/core/engine";
import { clearCoreRun, readCoreRun, saveCoreRun } from "@/lib/nexus/core/persistence";
import type { CoreRun } from "@/lib/nexus/core/types";
import { nextWeaponGoal } from "@/lib/nexus/core/weaponGoal";
import { CoreWeaponGoal } from "@/components/nexus/core/CoreWeaponGoal";
import { CoreMenuActions } from "@/components/nexus/core/CoreMenuActions";
import { CoreCounter } from "@/components/nexus/core/CoreMotion";
import { CoreSigil } from "@/components/nexus/core/CoreArtwork";
import {
  CoreCareerDialog,
  CoreCareerSummary,
} from "@/components/nexus/core/CoreCareer";
import { careerSnapshot, careerOutcome } from "@/lib/nexus/core/career";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { WEAPON_IDS, WEAPON_NAMES } from "@/lib/nexus/core/systems";
import {
  CoreLink,
  CoreProfileGate,
  CoreSaved,
  CoreStars,
} from "@/components/nexus/core/CoreUI";

export default function NexusResultsPage() {
  const core = useNexusCore();
  const { key } = useLocation();
  return (
    <CoreProfileGate>
      <Debrief key={`${core.userId}:${core.clubId}:${key}`} core={core} />
    </CoreProfileGate>
  );
}
function Debrief({ core }: { core: ReturnType<typeof useNexusCore> }) {
  const { missionId } = useParams();
  const { userId, clubId, finish, profile, begin, ruleset } = core;
  const replayId = useRef(crypto.randomUUID());
  const replayBusy = useRef(false);
  const previousBest = useRef(profile?.bestWave || 0);
  const previousCareer = useRef(profile ? careerSnapshot(profile) : null);
  const [careerOpen, setCareerOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playError, setPlayError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const [run] = useState(() => {
    const handoff = location.state as { userId?: string; clubId?: string; completedRun?: CoreRun } | null;
    if (userId && clubId && handoff?.userId === userId && handoff.clubId === clubId && handoff.completedRun) return handoff.completedRun;
    return readCoreRun(userId, clubId);
  });
  const [sync, setSync] = useState<"saving" | "saved" | "error">("saving");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [award, setAward] = useState<{
    reward: number;
    stars: number;
    waves: number;
    bonus: number;
  } | null>(null);
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const valid =
    run && run.scenarioId === getScenario(missionId)?.id && isFinished(run);
  useEffect(() => {
    if (!valid) return;
    let active = true;
    setSync("saving");
    finishRef
      .current(run)
      .then((result) => {
        if (readCoreRun(userId, clubId)?.id === run.id)
          saveCoreRun({ ...run, rewardClaimed: true }, userId, clubId);
        if (active) {
          setAward(result);
          setSync("saved");
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Connection interrupted");
          setSync("error");
        }
      });
    return () => {
      active = false;
    };
  }, [valid, run, attempt, userId, clubId]);
  if (!valid)
    return (
      <>
        <div className="nc-empty">
          <Shield size={32} />
          <h2>No completed run on this device.</h2>
          <p>Start a defense to build your next record.</p>
          <CoreLink to="/nexus">Command center</CoreLink>
        </div>
      </>
    );
  const scenario = getScenario(run.scenarioId)!;
  const won = run.phase === "victory";
  const stars = award?.stars ?? runStars(run, scenario);
  const reward = award?.reward;
  const career =
    sync === "saved" &&
    (run.balanceVersion || 0) >= 4 &&
    profile &&
    previousCareer.current
      ? careerOutcome(previousCareer.current, profile)
      : null;
  const headline = career?.promoted
    ? "RANK UP"
    : career?.medals.length
      ? `${career.medals.length === 1 ? "MEDAL" : `${career.medals.length} MEDALS`} EARNED`
      : run.retired || won
        ? "RUN COMPLETE"
        : "CORE LOST";
  const weaponGoal = sync === "saved" && profile ? nextWeaponGoal(profile, ruleset) : null;
  const canDiscard = sync === "error" &&
    /Deploy your nexus before|Deployment already closed|no legacy checkpoint/.test(error);
  const replay = async () => {
    if (replayBusy.current || sync !== "saved") return;
    const saved = readCoreRun(userId, clubId);
    if (saved && saved.id !== run.id && (!isFinished(saved) || !saved.rewardClaimed)) {
      navigate(`/nexus/${isFinished(saved) ? "results" : "battle"}/${saved.scenarioId}`, { replace: true });
      return;
    }
    replayBusy.current = true;
    setPlaying(true);
    setPlayError("");
    try {
      const next = await begin(
        ENDLESS,
        replayId.current,
        profile!.loadout,
        run.difficulty || 1,
      );
      saveCoreRun(next, userId, clubId);
      navigate("/nexus/battle/endless", {
        replace: true,
        state: { userId, clubId, freshRun: next, autoStart: true },
      });
    } catch (e) {
      setPlayError(
        e instanceof Error ? e.message : "Connection lost. Try again.",
      );
    } finally {
      replayBusy.current = false;
      setPlaying(false);
    }
  };
  return (
    <section className="nc-deck-screen nc-result-screen">
      <div
        className="nc-result-hero"
        data-promotion={career?.promoted}
        data-medal={!!career?.medals.length}
      >
        <CoreSigil loadout={run.loadout} />
        <div className="nc-result-heading">
          <h1>{headline}</h1>
          <div className="nc-result-wave">
            <CoreCounter value={run.cleared} digits={2} fromZero />
          </div>
          <p className="nc-wave-caption">
            WAVES CLEARED · THREAT {run.difficulty || 1}
            {run.cleared > previousBest.current ? " · NEW BEST" : ""}
          </p>
          {won && <CoreStars count={stars} />}
        </div>
      </div>
      <div className="nc-result-grid">
        <div className="nc-panel">
          <strong>
            <CoreCounter value={run.kills} fromZero />
          </strong>
          <span>Kills</span>
        </div>
        <div className="nc-panel">
          <strong>
            <CoreCounter value={run.score} fromZero />
          </strong>
          <span>Score</span>
        </div>
        <div className="nc-panel">
          <strong>
            {Math.floor(run.time / 60)}:
            {String(Math.floor(run.time % 60)).padStart(2, "0")}
          </strong>
          <span>Survived</span>
        </div>
      </div>
      {sync === "saved" && reward !== undefined && reward > 0 && (
        <div className="nc-result-celebration" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} style={{ "--nc-i": i } as React.CSSProperties} />
          ))}
        </div>
      )}
      <div className="nc-reward" data-error={sync === "error" || undefined}>
        {sync === "error" ? (
          <p role="alert" className="nc-receipt-error">
            {error} <span>Run saved on this device.</span>
          </p>
        ) : (
          <div className="nc-reward-total">
            <div className="nc-reward-currency">
              <Orbit size={21} aria-hidden="true" />
              <strong>
                {reward !== undefined ? <>+<CoreCounter value={reward} fromZero /></> : "—"}
              </strong>
              <span>CREDITS</span>
            </div>
            <div className="nc-credit-receipt" role="status">
              {sync === "saved" ? <CoreSaved text="Rewards saved" /> : "Saving rewards…"}
              {award && award.bonus > 0 && (
                <span>Includes {award.bonus} {scenario.mode === "endless" ? "milestone" : "first-clear"} credits</span>
              )}
            </div>
          </div>
        )}
        {sync !== "error" && profile && (
          <CoreCareerSummary
            profile={profile}
            bankedWaves={career ? Math.min(run.cleared, career.bankedWaves) : 0}
            onClick={() => setCareerOpen(true)}
          />
        )}
      </div>
      <div className="nc-result-inspect">
        {weaponGoal && <CoreWeaponGoal goal={weaponGoal} />}
        {run.metrics && (
          <button className="nc-next-system nc-run-details" onClick={() => setDetailsOpen(true)}>
            <BarChart3 size={20} aria-hidden="true" />
            <span>Run details</span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      {profile && (
        <CoreCareerDialog
          profile={profile}
          ruleset={ruleset}
          open={careerOpen}
          onClose={() => setCareerOpen(false)}
        />
      )}
      <CoreMenuActions
        label="Result actions"
        notice={playError ? <span role="alert">{playError}</span> : undefined}
      >
        {sync === "error" ? (
          <button className="nc-button" onClick={() => setAttempt((n) => n + 1)}>
            <RefreshCw size={17} aria-hidden="true" /> Retry sync
          </button>
        ) : <button
          className="nc-button"
          disabled={sync !== "saved" || playing}
          onClick={replay}
        >
          <Play size={17} />
          {playing ? "CONNECTING…" : "PLAY AGAIN"}
        </button>}
        {canDiscard ? (
          <button
            className="nc-button nc-button-secondary"
            onClick={() => {
              if (readCoreRun(userId, clubId)?.id === run.id) clearCoreRun(userId, clubId);
              navigate("/nexus", { replace: true });
            }}
          >
            Discard record
          </button>
        ) : <CoreLink to="/nexus/loadout/endless" secondary>
          Loadout
        </CoreLink>}
      </CoreMenuActions>
      {run.metrics && (
        <Dialog
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
        >
          <DialogContent className="nx-mode nc-shell nc-menu-dialog">
            <DialogTitle>Run details</DialogTitle>
            <DialogDescription>Weapon output & energy</DialogDescription>
            <section className="nc-dialog-scroll nc-run-metrics">
              <div className="nc-damage-list">
                {WEAPON_IDS.filter((id) => run.metrics!.damage[id] > 0).map(
                  (id) => (
                    <div key={id}>
                      <div>
                        <strong>{WEAPON_NAMES[id]}</strong>
                        <span>
                          {Math.round(run.metrics!.damage[id]).toLocaleString()}{" "}
                          damage · {run.metrics!.kills[id]} kills
                        </span>
                      </div>
                      <i
                        style={{
                          width: `${(run.metrics!.damage[id] / Math.max(1, ...Object.values(run.metrics!.damage))) * 100}%`,
                        }}
                      />
                    </div>
                  ),
                )}
              </div>
              <p className="nc-menu-note">
                Energy {run.metrics.energyEarned} · Spent{" "}
                {run.metrics.energySpent} · Remaining {run.energy}
              </p>
            </section>
            <button className="nc-button" onClick={() => setDetailsOpen(false)}>
              Done
            </button>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
