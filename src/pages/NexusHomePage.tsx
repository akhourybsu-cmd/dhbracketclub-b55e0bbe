import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Crosshair, FlaskConical, Play, Trophy } from "lucide-react";
import { useNexusCore } from "@/hooks/useNexusCore";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import { isFinished } from "@/lib/nexus/core/engine";
import { readCoreRun, saveCoreRun } from "@/lib/nexus/core/persistence";
import { CoreObjectiveStrip } from "@/components/nexus/core/CoreCareer";
import { CoreWeaponGoal } from "@/components/nexus/core/CoreWeaponGoal";
import { nextWeaponGoal } from "@/lib/nexus/core/weaponGoal";
import { WEAPON_NAMES } from "@/lib/nexus/core/systems";
import { CoreProfileGate } from "@/components/nexus/core/CoreUI";
import { CoreSigil } from "@/components/nexus/core/CoreArtwork";
import { useNexusThreat } from "@/hooks/useNexusThreat";
export default function NexusHomePage() {
  return (
    <CoreProfileGate>
      <TitleScreen />
    </CoreProfileGate>
  );
}
function TitleScreen() {
  const { profile, userId, clubId, begin, ruleset } = useNexusCore();
  const { threat } = useNexusThreat(userId, clubId, profile?.totalWaves || 0);
  const navigate = useNavigate();
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const deploymentId = useRef(crypto.randomUUID()),
    busy = useRef(false);
  const saved = readCoreRun(userId, clubId),
    active = saved && !isFinished(saved),
    unclaimed = saved && isFinished(saved) && !saved.rewardClaimed;
  if (!profile) return null;
  const goal = nextWeaponGoal(profile, ruleset);
  const currentThreat = active || unclaimed ? saved.difficulty || 1 : threat.id;
  const nextWeapons = ["Pulse cannon", ...profile.loadout.weapons.map(id => WEAPON_NAMES[id])];
  const isFirstLaunch = profile.totalRuns === 0 && !active && !unclaimed;
  const play = async () => {
    if (busy.current) return;
    const checkpoint = readCoreRun(userId, clubId);
    if (checkpoint) {
      if (!isFinished(checkpoint)) {
        navigate(`/nexus/battle/${checkpoint.scenarioId}`);
        return;
      }
      if (!checkpoint.rewardClaimed) {
        navigate(`/nexus/results/${checkpoint.scenarioId}`);
        return;
      }
    }
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const run = await begin(
        ENDLESS,
        deploymentId.current,
        profile.loadout,
        threat.id,
      );
      saveCoreRun(run, userId, clubId);
      navigate("/nexus/battle/endless", {
        state: { userId, clubId, freshRun: run, autoStart: true },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection lost. Try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  return (
    <section className="nc-title-screen">
      <div className="nc-title-wordmark">
        <span className="nc-title-kicker" data-tutorial={isFirstLaunch || undefined}>
          {isFirstLaunch ? "Protect the core. Your cannon fires automatically." : `ENDLESS SURVIVAL · THREAT ${currentThreat}`}
        </span>
        <h1>
          NEXUS<span>DEFENSE</span>
        </h1>
      </div>
      <div className="nc-title-visual">
        <CoreSigil loadout={active || unclaimed ? saved.loadout : profile.loadout} />
        <div className="nc-title-record">
          <Trophy size={13} />
          <span>BEST WAVE</span>
          <strong>{String(profile.bestWave).padStart(2, "0")}</strong>
        </div>
      </div>
      <div className="nc-title-actions">
        <div className="nc-title-kit">
          <Crosshair size={16} />
          <span>{active || unclaimed ? "NEXT LOADOUT" : "LOADOUT"}</span>
          <strong title={nextWeapons.join(" + ")}>{nextWeapons.join(" + ")}</strong>
        </div>
        <button
          className="nc-button nc-play-button"
          onClick={play}
          disabled={pending}
        >
          <Play size={22} fill="currentColor" />
          {pending
            ? "CONNECTING…"
            : unclaimed
              ? "COLLECT REWARDS"
              : active
                ? "RESUME"
                : "PLAY"}
          {active && <small>WAVE {saved.wave || 1}</small>}
        </button>
        {error && (
          <p role="alert" className="nc-title-error">
            {error}
          </p>
        )}
        <div className="nc-title-links">
          <Link to="/nexus/loadout/endless">
            <Crosshair size={20} />
            <span>ARSENAL</span>
          </Link>
          <Link to="/nexus/research?tab=research">
            <FlaskConical size={20} />
            <span>RESEARCH</span>
          </Link>
          <Link to="/nexus/leaderboard">
            <Trophy size={20} />
            <span>RECORDS</span>
          </Link>
        </div>
        {goal ? <CoreWeaponGoal goal={goal} /> : <CoreObjectiveStrip profile={profile} ruleset={ruleset} />}
      </div>
    </section>
  );
}
