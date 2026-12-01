import { useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Check, ClipboardList, Search, Shirt, UserPlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { positionNames, rosterPositions, scoutVacancies } from "@/lib/callSheet/recruitment";
import {
  archetypeRatings,
  archetypes,
  positionCounts,
  positionMinimums,
  ratingCost,
  ratingKeys,
  rolesFor,
  validateRoster,
  type Archetype,
  type Player,
  type Position,
  type Ratings,
} from "../../../supabase/functions/_shared/call-sheet/book";
import "./recruitment.css";

type Props = {
  teamId: string;
  roster: Player[];
  locked: boolean;
  seasonStarted: boolean;
  onChange: (updated: Player[]) => void;
};
type Mode = "create" | "scout" | "review";

function AttributeCard({ ratings }: { ratings: Ratings }) {
  return (
    <dl className="cs-recruit-ratings">
      {ratingKeys.map((key) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{ratings[key]}</dd>
        </div>
      ))}
    </dl>
  );
}

function PlayerForm({
  prospect,
  name,
  setName,
  roster,
  seasonStarted,
  locked,
  sign,
}: {
  prospect: Player;
  name: string;
  setName: (name: string) => void;
  roster: Player[];
  seasonStarted: boolean;
  locked: boolean;
  sign: (p: Player) => void;
}) {
  const [jersey, setJersey] = useState(String(prospect.number));
  const [role, setRole] = useState(prospect.role);
  const [build, setBuild] = useState<Archetype>("Balanced");
  const ratings = archetypeRatings(prospect, build);
  const legalNumber = /^\d{1,2}$/.test(jersey) && !roster.some((p) => p.number === Number(jersey));
  const legal = !!name.trim() && legalNumber && !locked;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (legal)
      sign({ ...prospect, name: name.trim(), number: Number(jersey), role, archetype: build, ratings });
  }
  return (
    <form className="csf-office-form cs-recruit-form" onSubmit={submit}>
      <div className="cs-recruit-fields">
        <label>
          New player name
          <input
            required
            maxLength={48}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Jersey number
          <input
            required
            inputMode="numeric"
            maxLength={2}
            value={jersey}
            aria-invalid={!legalNumber}
            onChange={(e) => setJersey(e.target.value)}
          />
        </label>
      </div>
      {!legalNumber && <p role="status">Choose an unused jersey number from 0 to 99.</p>}
      <label>
        Assignment
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          {rolesFor(prospect.position).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <fieldset className="csf-choice-row">
        <legend>Player build</legend>
        <div>
          {archetypes.map((v) => (
            <button
              className="csf-chip"
              type="button"
              key={v}
              aria-pressed={v === build}
              onClick={() => setBuild(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </fieldset>
      <AttributeCard ratings={ratings} />
      <small>
        Talent budget {ratingCost(ratings)} / {ratingCost(prospect.ratings)}
        {seasonStarted ? " · Ratings lock when signed." : ""}
      </small>
      <button className="csf-primary" type="submit" disabled={!legal}>
        <UserPlus size={16} /> Sign player
      </button>
    </form>
  );
}

function ProspectLine({ player, sign }: { player: Player; sign?: () => void }) {
  return (
    <li className="cs-recruit-prospect">
      <b className="cs-recruit-number" aria-hidden="true">
        {player.number}
      </b>
      <details className="cs-recruit-report">
        <summary>
          <strong>{player.name}</strong>
          <small>
            {player.role} · {player.active ? "Game day" : "Reserve"}
          </small>
        </summary>
        <AttributeCard ratings={player.ratings} />
      </details>
      {sign && (
        <button
          type="button"
          className="csf-chip"
          onClick={sign}
          aria-label={`Sign ${player.name} as ${player.position} ${player.depth}`}
        >
          Sign
        </button>
      )}
    </li>
  );
}

export function RosterRecruitment({ teamId, roster, seasonStarted, locked, onChange }: Props) {
  const prospects = useMemo(() => scoutVacancies(teamId, roster), [teamId, roster]);
  const [mode, setMode] = useState<Mode | null>(null);
  const [pos, setPos] = useState<Position>("QB");
  const [name, setName] = useState("");
  const [lastAdded, setLastAdded] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const previewTitle = useRef<HTMLHeadingElement>(null);
  const position = prospects.some((p) => p.position === pos) ? pos : prospects[0]?.position;
  const room = prospects.filter((p) => p.position === position);
  const active = roster.filter((p) => p.active);
  const projected = mode === "review" ? validateRoster([...roster, ...prospects], teamId) : [];
  function open(which: Mode, button: HTMLButtonElement) {
    trigger.current = button;
    if (which === "create") setName("");
    setMode(which);
  }
  function sign(players: Player[]) {
    if (locked || !players.length) return;
    onChange([...roster, ...players]);
    setLastAdded(players.length === 1 ? players[0].id : "");
    setMode(null);
  }
  function view(which: Mode) {
    setMode(which);
    requestAnimationFrame(() => previewTitle.current?.focus());
  }
  if (!prospects.length) return null;
  const latest = roster.find((p) => p.id === lastAdded);
  return (
    <section className="cs-recruit" aria-label="Roster recruitment">
      <div className="cs-recruit-header">
        <Shirt size={23} aria-hidden="true" />
        <div>
          <h3>Build your roster</h3>
          <p>
            <strong>{roster.length} / 53</strong> signed <span>·</span> <strong>{active.length} / 48</strong>{" "}
            dressed
          </p>
        </div>
      </div>
      <progress max={53} value={roster.length} aria-label="Signed players" />
      {latest && (
        <p role="status">
          {latest.name} joined the {latest.position} room.
        </p>
      )}
      <div className="cs-recruit-actions">
        <button className="cs-primary" disabled={locked} onClick={(e) => open("create", e.currentTarget)}>
          <UserPlus size={16} /> Create player
        </button>
        <button disabled={locked} onClick={(e) => open("scout", e.currentTarget)}>
          <Search size={16} /> Scout players
        </button>
      </div>
      <details className="cs-recruit-quotas">
        <summary>Position quotas</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Position</th>
              <th scope="col">Signed / places</th>
              <th scope="col">Dressed / minimum</th>
            </tr>
          </thead>
          <tbody>
            {rosterPositions.map((v) => (
              <tr key={v}>
                <th scope="row">
                  {v} <span>{positionNames[v]}</span>
                </th>
                <td>
                  {roster.filter((p) => p.position === v).length} / {positionCounts[v]}
                </td>
                <td>
                  {active.filter((p) => p.position === v).length} / {positionMinimums[v]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <Dialog
        open={mode !== null}
        onOpenChange={(v) => {
          if (!v) setMode(null);
        }}
      >
        <DialogContent
          className="csf-office-dialog cs-recruit-dialog"
          onCloseAutoFocus={(e) => {
            if (trigger.current?.isConnected) {
              e.preventDefault();
              trigger.current.focus();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle ref={previewTitle} tabIndex={-1}>
              {mode === "review"
                ? "Review remaining players"
                : mode === "scout"
                  ? "Scouting board"
                  : "Create a player"}
            </DialogTitle>
            <DialogDescription>
              {mode === "review"
                ? `Sign these ${prospects.length} players into your open places. Your current players keep their assignments.`
                : mode === "scout"
                  ? "Choose a prospect to sign, or review the full class."
                  : "Choose a position, name your player, and set their strengths."}
            </DialogDescription>
          </DialogHeader>
          {mode === "review" ? (
            <>
              <div className="cs-recruit-class">
                {rosterPositions.map((v) => {
                  const players = prospects.filter((p) => p.position === v);
                  return (
                    players.length > 0 && (
                      <details key={v}>
                        <summary>
                          {positionNames[v]} <b>{players.length}</b>
                        </summary>
                        <ul>
                          {players.map((p) => (
                            <ProspectLine key={p.id} player={p} />
                          ))}
                        </ul>
                      </details>
                    )
                  );
                })}
              </div>
              {projected.length > 0 && (
                <p>After signing, adjust the game-day lineup. {projected.join(" ")}</p>
              )}
              <div className="cs-recruit-actions">
                <button className="csf-secondary" onClick={() => view("scout")}>
                  <ArrowLeft size={16} /> Back
                </button>
                <button className="csf-primary" disabled={locked} onClick={() => sign(prospects)}>
                  <Check size={16} /> Sign {prospects.length} {prospects.length === 1 ? "player" : "players"}
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="cs-recruit-position">
                Position
                <select value={position} onChange={(e) => setPos(e.target.value as Position)}>
                  {rosterPositions.map((v) => (
                    <option key={v} value={v} disabled={!prospects.some((p) => p.position === v)}>
                      {positionNames[v]} ({v}) · {roster.filter((p) => p.position === v).length}/
                      {positionCounts[v]}
                    </option>
                  ))}
                </select>
              </label>
              {mode === "create" && room[0] && (
                <PlayerForm
                  key={room[0].id}
                  prospect={room[0]}
                  name={name}
                  setName={setName}
                  roster={roster}
                  seasonStarted={seasonStarted}
                  locked={locked}
                  sign={(p) => sign([p])}
                />
              )}
              {mode === "scout" && (
                <>
                  <ul className="cs-recruit-board">
                    {room.map((p) => (
                      <ProspectLine key={p.id} player={p} sign={locked ? undefined : () => sign([p])} />
                    ))}
                  </ul>
                  <button className="csf-secondary" disabled={locked} onClick={() => view("review")}>
                    <ClipboardList size={16} /> Review remaining players
                  </button>
                </>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
