import { useState, type CSSProperties, type FormEvent } from "react";
import { ClipboardList, LockKeyhole, Pencil } from "lucide-react";
import { RosterStats } from "./PlayerProfile";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { LeagueState, RosterProfileLocks } from "@/lib/callSheet/api";
import { cleanPlayerName, hasPlayerName, playerNameKey, positionNames } from "@/lib/callSheet/recruitment";
import {
  archetypeRatings,
  archetypes,
  playerBio,
  ratingCost,
  ratingKeys,
  rolesFor,
  skill,
  skinColors,
  type Archetype,
  type Player,
  type PlayerBio,
  type Position,
  type SkillName,
} from "../../../supabase/functions/_shared/call-sheet/book";

const featuredSkills: Record<Position, SkillName[]> = {
  QB: ["shortAccuracy", "deepAccuracy", "composure", "release", "movement"],
  RB: ["movement", "runAfterCatch", "passBlock", "recognition"],
  WR: ["release", "routeBreak", "hands", "contestedCatch", "runAfterCatch"],
  TE: ["hands", "runBlock", "passBlock", "release"],
  OL: ["passBlock", "runBlock", "recognition"],
  DL: ["rush", "tackle", "movement"],
  LB: ["recognition", "zoneCoverage", "tackle", "rush"],
  DB: ["manCoverage", "zoneCoverage", "recognition", "tackle"],
  K: ["kickPower", "kickAccuracy"],
  P: ["hangTime", "placement"],
  LS: ["placement", "recognition"],
};
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();

function PlayerPortrait({ player }: { player: Player }) {
  const bio = playerBio(player);
  return (
    <svg viewBox="0 0 86 100" width="72" height="84" aria-hidden="true">
      <path
        d="M13 62 8 89l15 4 10-30m40-2 5 28-16 4-9-30"
        fill={bio.gear === "sleeves" ? "#263c38" : skinColors[bio.skin]}
        stroke="#243b33"
        strokeWidth="1.5"
      />
      <path
        d="M21 43 34 39Q42 46 52 39L65 43 78 58 67 67 60 59 62 96H23L25 59 19 66 7 57Z"
        fill="var(--cs-roster-kit, #2c5348)"
        stroke="#b2c3aa"
        strokeWidth="2"
      />
      <path d="m11 55 9 6m47 1 8-7M32 42q11 14 22-1" stroke="#ebc987" strokeWidth="3" fill="none" />
      <path
        d="M29 19q13-14 28 1l-2 15-9 8h-7l-9-8Z"
        fill={skinColors[bio.skin]}
        stroke="#27332d"
        strokeWidth="1.5"
      />
      <path
        d="M26 24C23 0 59-2 61 22l-3 6-5-5-21-1-3 6Z"
        fill="var(--cs-roster-kit, #335c49)"
        stroke="#c4bd95"
        strokeWidth="2"
      />
      <path d="M38 6q7-2 12 0l1 13-11-1Z" fill="#ebc987" />
      {bio.gear === "visor" && <path d="m31 22 25 1-4 7-18-1Z" fill="#263e4c" stroke="#a6bec1" />}
      <path d="M29 24 34 37l17 2 6-13m-26 6 23 2" stroke="#d5d3ba" strokeWidth="2" fill="none" />
      <text
        x="43"
        y="82"
        textAnchor="middle"
        fill="var(--cs-roster-number, #f4f0de)"
        fontSize="24"
        fontFamily="system-ui"
        fontWeight="800"
      >
        {player.number}
      </text>
    </svg>
  );
}

type CardProps = {
  player: Player;
  roster: Player[];
  budget?: Player;
  kitStyle?: CSSProperties;
  locked: boolean;
  saving: boolean;
  seasonStarted: boolean;
  profileLock?: RosterProfileLocks[string];
  health?: NonNullable<LeagueState["condition"]>[string];
  close: () => void;
  restoreFocus: () => void;
  edit: (roster: Player[]) => void;
};

type ProfileFormProps = Pick<CardProps, "player" | "roster" | "budget" | "seasonStarted"> & {
  apply: (patch: Partial<Player>) => void;
  cancel: () => void;
};
function ProfileForm({ player, roster, budget, seasonStarted, apply, cancel }: ProfileFormProps) {
  const [name, setName] = useState(player.name);
  const [number, setNumber] = useState(String(player.number));
  const [bio, setBio] = useState(playerBio(player));
  const [ratings, setRatings] = useState(player.ratings);
  const [archetype, setArchetype] = useState(player.archetype);
  const duplicate =
    playerNameKey(name) !== playerNameKey(player.name) && hasPlayerName(roster, name, player.id);
  const jerseyTaken = roster.some((p) => p.id !== player.id && p.number === Number(number));
  const validNumber = /^\d{1,2}$/.test(number) && !jerseyTaken;
  const points = budget ? ratingCost(budget.ratings) - ratingCost(ratings) : 0;
  const validRatings = ratingKeys.every(
    (k) => Number.isInteger(ratings[k]) && ratings[k] >= 45 && ratings[k] <= 95,
  );
  const validBio =
    Number.isInteger(bio.heightIn) &&
    bio.heightIn >= 62 &&
    bio.heightIn <= 84 &&
    Number.isInteger(bio.weightLb) &&
    bio.weightLb >= 145 &&
    bio.weightLb <= 390;
  const legal =
    !!name.trim() &&
    name.trim().length <= 48 &&
    !duplicate &&
    validNumber &&
    validBio &&
    validRatings &&
    points >= 0;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!legal) return;
    const initialBio = playerBio(player);
    const changedBio = (Object.keys(bio) as (keyof PlayerBio)[]).some((k) => bio[k] !== initialBio[k]);
    apply({
      name: cleanPlayerName(name),
      number: Number(number),
      ...(changedBio ? { bio } : {}),
      ...(seasonStarted ? {} : { ratings, archetype }),
    });
  }
  return (
    <form className="csf-office-form cs-player-form" onSubmit={submit}>
      <div className="cs-profile-basics">
        <label>
          Player name
          <input
            required
            maxLength={48}
            autoComplete="off"
            value={name}
            aria-invalid={duplicate}
            aria-describedby={duplicate ? "cs-duplicate-name" : undefined}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Jersey
          <input
            required
            inputMode="numeric"
            maxLength={2}
            value={number}
            aria-invalid={!validNumber}
            onChange={(e) => setNumber(e.target.value)}
          />
        </label>
      </div>
      {duplicate && (
        <p className="cs-player-error" role="status" id="cs-duplicate-name">
          A teammate already has this name.
        </p>
      )}
      {!validNumber && (
        <p className="cs-player-error" role="status">
          Choose an unused jersey number from 0 to 99.
        </p>
      )}
      <details className="cs-profile-fold">
        <summary>Appearance</summary>
        <div className="cs-profile-fields">
          <label>
            Height (inches)
            <input
              required
              type="number"
              min={62}
              max={84}
              value={bio.heightIn || ""}
              onChange={(e) => setBio({ ...bio, heightIn: Number(e.target.value) })}
            />
          </label>
          <label>
            Weight (lb)
            <input
              required
              type="number"
              min={145}
              max={390}
              value={bio.weightLb || ""}
              onChange={(e) => setBio({ ...bio, weightLb: Number(e.target.value) })}
            />
          </label>
          <label>
            Portrait skin tone
            <select
              value={bio.skin}
              onChange={(e) => setBio({ ...bio, skin: e.target.value as PlayerBio["skin"] })}
            >
              {Object.keys(skinColors).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Uniform detail
            <select
              value={bio.gear}
              onChange={(e) => setBio({ ...bio, gear: e.target.value as PlayerBio["gear"] })}
            >
              {["standard", "sleeves", "visor"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
      </details>
      {!seasonStarted && budget && (
        <details className="cs-profile-fold">
          <summary>Build and ratings</summary>
          <label>
            Founding archetype
            <select
              value={archetype}
              onChange={(e) => {
                const next = e.target.value as Archetype;
                if (archetypes.includes(next)) {
                  setArchetype(next);
                  setRatings(archetypeRatings(budget, next));
                }
              }}
            >
              {[...new Set([...archetypes, archetype])].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <div className="cs-profile-fields">
            {ratingKeys.map((k) => (
              <label key={k}>
                {k}
                <input
                  type="number"
                  min={45}
                  max={95}
                  value={ratings[k] || ""}
                  onChange={(e) => {
                    setRatings({ ...ratings, [k]: Number(e.target.value) });
                    setArchetype("Custom");
                  }}
                />
              </label>
            ))}
          </div>
          <p className={points < 0 ? "cs-player-error" : undefined}>
            {points < 0 ? `${-points} over talent budget` : `${points} talent points available`}
          </p>
        </details>
      )}
      <div className="cs-profile-actions">
        <button type="button" className="csf-secondary" onClick={cancel}>
          Cancel
        </button>
        <button className="csf-primary" type="submit" disabled={!legal}>
          Apply changes
        </button>
      </div>
    </form>
  );
}

function LineupForm({
  player,
  roster,
  apply,
  cancel,
}: Pick<CardProps, "player" | "roster"> & { apply: (updated: Player[]) => void; cancel: () => void }) {
  const [depth, setDepth] = useState(player.depth);
  const [active, setActive] = useState(player.active);
  const [role, setRole] = useState(player.role);
  const room = roster.filter((p) => p.position === player.position).sort((a, b) => a.depth - b.depth);
  const displaced = room.find((p) => p.id !== player.id && p.depth === depth);
  function submit(e: FormEvent) {
    e.preventDefault();
    apply(
      roster.map((p) =>
        p.id === player.id
          ? { ...p, active, role, depth }
          : p.id === displaced?.id
            ? { ...p, depth: player.depth }
            : p,
      ),
    );
  }
  return (
    <form onSubmit={submit} className="csf-office-form cs-player-form">
      <div className="cs-profile-fields">
        <label>
          Assignment
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {[...new Set([...rolesFor(player.position), player.role])].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Depth rank
          <select value={depth} onChange={(e) => setDepth(Number(e.target.value))}>
            {room.map((p) => (
              <option key={p.id} value={p.depth}>
                {p.depth}
              </option>
            ))}
          </select>
        </label>
      </div>
      {displaced && (
        <p>
          {displaced.name} moves to depth {player.depth}.
        </p>
      )}
      <label className="cs-lineup-dress">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Dress for game day
      </label>
      <div className="cs-profile-actions">
        <button type="button" className="csf-secondary" onClick={cancel}>
          Cancel
        </button>
        <button type="submit" className="csf-primary">
          Apply lineup
        </button>
      </div>
    </form>
  );
}

export function RosterPlayerCard({
  player,
  roster,
  budget,
  locked,
  saving,
  seasonStarted,
  kitStyle,
  profileLock,
  health,
  edit,
  close,
  restoreFocus,
}: CardProps) {
  const [mode, setMode] = useState<"view" | "profile" | "lineup">("view");
  const bio = playerBio(player);
  const view = locked || (mode === "profile" && profileLock) ? "view" : mode;
  const done = (updated: Player[]) => {
    if (locked || saving || (mode === "profile" && profileLock)) return;
    edit(updated);
    close();
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="csf-office-dialog cs-player-dialog"
        style={kitStyle}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          restoreFocus();
        }}
      >
        <div className="cs-card-banner">
          <PlayerPortrait player={player} />
          <div>
            <span>
              {positionNames[player.position]} · #{player.number}
            </span>
            <DialogTitle>{player.name}</DialogTitle>
            <DialogDescription>
              {player.role} · Depth {player.depth}
            </DialogDescription>
          </div>
        </div>
        {profileLock && (
          <p className="cs-profile-lock">
            <LockKeyhole size={14} />
            {profileLock === "played"
              ? "Profile locked · Official appearance"
              : "Profile locked · Game sheet submitted"}
          </p>
        )}
        {view === "view" && (
          <>
            <dl className="cs-profile-facts">
              <div>
                <dt>Height</dt>
                <dd>
                  {Math.floor(bio.heightIn / 12)}′ {bio.heightIn % 12}″
                </dd>
              </div>
              <div>
                <dt>Weight</dt>
                <dd>{bio.weightLb} lb</dd>
              </div>
              <div>
                <dt>Game day</dt>
                <dd>{health?.unavailable ? "Unavailable" : player.active ? "Dressed" : "Reserve"}</dd>
              </div>
            </dl>
            <div className="cs-profile-skills">
              <h3>{player.archetype}</h3>
              <dl>
                {featuredSkills[player.position].map((k) => (
                  <div key={k}>
                    <dt>{words(k)}</dt>
                    <dd>
                      <meter min={0} max={100} value={skill(player, k)} aria-label={words(k)} />
                      {skill(player, k)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            {health && (
              <p className="cs-player-condition">
                {health.stamina}% stamina · {health.workload} snaps in Week {health.week} · Development{" "}
                {health.development}/3
              </p>
            )}
            <RosterStats player={player}/>
            {!locked && (
              <div className="cs-profile-actions">
                {!profileLock && (
                  <button
                    type="button"
                    className="csf-secondary"
                    disabled={saving}
                    onClick={() => setMode("profile")}
                  >
                    <Pencil size={15} />
                    Edit player
                  </button>
                )}
                <button
                  type="button"
                  className="csf-primary"
                  disabled={saving}
                  onClick={() => setMode("lineup")}
                >
                  <ClipboardList size={16} />
                  Set lineup
                </button>
              </div>
            )}
          </>
        )}
        {view !== "view" && (
          <fieldset disabled={saving}>
            {view === "profile" ? (
              <ProfileForm
                key={JSON.stringify(player)}
                player={player}
                roster={roster}
                budget={budget}
                seasonStarted={seasonStarted}
                cancel={() => setMode("view")}
                apply={(patch) => done(roster.map((p) => (p.id === player.id ? { ...p, ...patch } : p)))}
              />
            ) : (
              <LineupForm
                key={JSON.stringify(player)}
                player={player}
                roster={roster}
                cancel={() => setMode("view")}
                apply={done}
              />
            )}
          </fieldset>
        )}
      </DialogContent>
    </Dialog>
  );
}
