import { useCoreFeedback } from "@/hooks/useCoreFeedback";
import { useMemo, useRef, useState } from "react";
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { ArrowRight, Check, Heart, RotateCcw, Shield, Zap } from "lucide-react";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import { createRun, isFinished, stats } from "@/lib/nexus/core/engine";
import { readCoreRun, saveCoreRun } from "@/lib/nexus/core/persistence";
import { useNexusCore } from "@/hooks/useNexusCore";
import { CoreLoadoutEditor } from "@/components/nexus/core/CoreLoadoutEditor";
import { CoreMenuActions } from "@/components/nexus/core/CoreMenuActions";
import {
  CoreHeading,
  CoreLink,
  CoreProfileGate,
} from "@/components/nexus/core/CoreUI";
import { loadoutError } from "@/lib/nexus/core/progression";
import type { CoreLoadout, UnlockId } from "@/lib/nexus/core/types";
import { useNexusThreat } from "@/hooks/useNexusThreat";
import { CoreThreatControl } from "@/components/nexus/core/CoreThreatControl";

export default function NexusLoadoutPage() {
  const { missionId } = useParams();
  const { userId, clubId } = useNexusCore();
  if (missionId !== "endless")
    return <Navigate to="/nexus/loadout/endless" replace />;
  return (
    <CoreProfileGate>
      <Deployment key={`${userId}-${clubId}`} />
    </CoreProfileGate>
  );
}
function Deployment() {
  const { profile, userId, clubId, begin, saveLoadout, unlock, ruleset } =
    useNexusCore();
  const { threat, choose } = useNexusThreat(
    userId,
    clubId,
    profile?.totalWaves || 0,
  );
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [loadout, setLoadout] = useState<CoreLoadout>(() => profile!.loadout);
  const [replace, setReplace] = useState(false);
  const [pending, setPending] = useState<"save" | "deploy" | UnlockId | null>(
    null,
  );
  const [error, setError] = useState("");
  const deploymentId = useRef(crypto.randomUUID());
  const busy = useRef(false);
  const { feedback, trigger } = useCoreFeedback();
  const preview = useMemo(
    () => createRun(ENDLESS, profile?.research, "preview", 1, loadout),
    [profile?.research, loadout],
  );
  if (!profile) return null;
  const saved = readCoreRun(userId, clubId),
    active = saved && !isFinished(saved),
    unclaimed = saved && isFinished(saved) && !saved.rewardClaimed;
  const v = stats(preview, ENDLESS);
  const changed =
    loadout.module !== profile.loadout.module ||
    loadout.weapons.length !== profile.loadout.weapons.length ||
    loadout.weapons.some((id, i) => id !== profile.loadout.weapons[i]);
  const purchase = async (id: UnlockId) => {
    if (busy.current) return false;
    busy.current = true;
    setPending(id);
    setError("");
    try {
      await unlock(id);
      return true;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Couldn't unlock this item. Try again.",
      );
      return false;
    } finally {
      busy.current = false;
      setPending(null);
    }
  };
  const act = async (action: "save" | "deploy") => {
    if (busy.current) return;
    busy.current = true;
    setPending(action);
    setError("");
    try {
      if (action === "save") {
        await saveLoadout(loadout);
        trigger("LOADOUT SAVED");
      } else {
        const checkpoint = readCoreRun(userId, clubId);
        if (
          checkpoint &&
          (isFinished(checkpoint)
            ? !checkpoint.rewardClaimed
            : !replace || checkpoint.id !== saved?.id)
        ) {
          setReplace(false);
          throw new Error(
            "This device has a saved run. Resume it or collect its rewards first.",
          );
        }
        const run = await begin(
          ENDLESS,
          deploymentId.current,
          loadout,
          threat.id,
        );
        saveCoreRun(run, userId, clubId);
        navigate("/nexus/battle/endless", {
          state: { freshRun: run, autoStart: true, userId, clubId },
        });
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Connection interrupted. Try again.",
      );
    } finally {
      busy.current = false;
      setPending(null);
    }
  };
  return (
    <section className="nc-deck-screen nc-deployment-screen">
      <div className="nc-threat-heading">
        <CoreHeading eyebrow="NEXT DEPLOYMENT" title="Loadout" />
        <CoreThreatControl
          value={threat.id}
          waves={profile.totalWaves}
          disabled={!!pending}
          onChange={(id) => {
            choose(id);
            deploymentId.current = crypto.randomUUID();
          }}
        />
      </div>
      <CoreLoadoutEditor
        profile={profile}
        ruleset={ruleset}
        value={loadout}
        onChange={(next) => {
          setLoadout(next);
          setError("");
          deploymentId.current = crypto.randomUUID();
        }}
        onUnlock={purchase}
        purchasing={pending === "save" || pending === "deploy" ? null : pending}
        disabled={!!pending}
        key={params.get("item") || "armory"}
        focusId={params.get("item")}
        feedback={feedback}
        onFeedback={trigger}
      />
      <div className="nc-mini-stats">
        <span>
          <Heart size={13} aria-hidden="true" /> {v.maxHp} hull
        </span>
        <span>
          <Shield size={13} aria-hidden="true" /> {v.maxShield} shield
        </span>
        <span>
          <Zap size={13} aria-hidden="true" /> {preview.energy} energy
        </span>
      </div>
      <CoreMenuActions
        notice={
          error ? (
            <span role="alert">{error}</span>
          ) : unclaimed ? (
            "Rewards waiting"
          ) : active ? (
            replace ? (
              `New run replaces saved wave ${saved.wave || 1}`
            ) : (
              `Wave ${saved.wave || 1} saved · Gear applies next run`
            )
          ) : undefined
        }
      >
        <button
          className="nc-button nc-button-secondary"
          aria-label="Save loadout"
          disabled={
            !!pending ||
            !changed ||
            !!loadoutError(loadout, profile.unlocks, ruleset)
          }
          onClick={() => act("save")}
        >
          {pending === "save" ? (
            "Saving…"
          ) : changed ? (
            "Save"
          ) : (
            <>
              <Check size={15} aria-hidden="true" />
              Saved
            </>
          )}
        </button>
        {replace && active && (
          <button
            type="button"
            className="nc-button nc-button-secondary"
            disabled={!!pending}
            onClick={() => setReplace(false)}
          >
            Cancel
          </button>
        )}
        {unclaimed ? (
          <CoreLink to={`/nexus/results/${saved.scenarioId}`}>
            Collect rewards
          </CoreLink>
        ) : active && !replace ? (
          <>
            <CoreLink to={`/nexus/battle/${saved.scenarioId}`}>Resume</CoreLink>
            <button
              className="nc-icon-button"
              aria-label="New run"
              onClick={() => setReplace(true)}
            >
              <RotateCcw size={17} />
            </button>
          </>
        ) : null}
        {!unclaimed && (!active || replace) && (
          <button
            className="nc-button"
            disabled={
              !!pending || !!loadoutError(loadout, profile.unlocks, ruleset)
            }
            onClick={() => act("deploy")}
          >
            {pending === "deploy" ? "Deploying…" : "Deploy"}
            <ArrowRight size={17} />
          </button>
        )}
      </CoreMenuActions>
    </section>
  );
}
