import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Check, ClipboardList, Dices, Search, Shirt, UserPlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  cleanPlayerName,
  generatePlayerPreview,
  hasPlayerName,
  positionNames,
  rosterCoverage,
  rosterNameConflicts,
  rosterPositions,
  scoutVacancies,
} from "@/lib/callSheet/recruitment";
import {
  archetypeRatings,
  archetypes,
  positionCounts,
  ratingCost,
  ratingKeys,
  rolesFor,
  validateRoster,
  type Player,
  type Position,
  type Ratings,
} from "../../../supabase/functions/_shared/call-sheet/book";
import "./recruitment.css";

type Props = {
  teamId: string;
  roster: Player[];
  savedRoster: Player[];
  locked: boolean;
  seasonStarted: boolean;
  onChange: (updated: Player[]) => void;
};
type Mode = "create" | "generate" | "scout" | "review";

function AttributeCard({ ratings }: { ratings: Ratings }) {
  return (
    <dl className="cs-recruit-ratings">
      {ratingKeys.map((key) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>
            {ratings[key]}
            <span className="cs-recruit-rating-track" aria-hidden="true">
              <i style={{ transform: `scaleX(${ratings[key] / 100})` }} />
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function PlayerForm({
  prospect,
  initial,
  name,
  setName,
  roster,
  seasonStarted,
  locked,
  sign,
}: {
  prospect: Player;
  initial: Player;
  name: string;
  setName: (name: string) => void;
  roster: Player[];
  seasonStarted: boolean;
  locked: boolean;
  sign: (p: Player) => void;
}) {
  const [jersey, setJersey] = useState(String(initial.number));
  const [role, setRole] = useState(initial.role);
  const [build, setBuild] = useState(initial.archetype);
  const [ratings, setRatings] = useState(initial.ratings);
  const budget = ratingCost(prospect.ratings);
  const cost = ratingCost(ratings);
  const inRange = ratingKeys.every(
    (key) => Number.isInteger(ratings[key]) && ratings[key] >= 45 && ratings[key] <= 95,
  );
  const legalNumber = /^\d{1,2}$/.test(jersey) && !roster.some((p) => p.number === Number(jersey));
  const cleanName = cleanPlayerName(name);
  const duplicateName = !!cleanName && hasPlayerName(roster, cleanName);
  const nameMessage = useId();
  const validName = cleanName.length > 0 && cleanName.length <= 48 && !duplicateName;
  const legal = validName && legalNumber && inRange && cost <= budget && !locked;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (legal)
      sign({
        ...prospect,
        bio: initial.bio,
        name: cleanName,
        number: Number(jersey),
        role,
        archetype: build,
        ratings,
      });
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
            aria-invalid={duplicateName}
            aria-describedby={duplicateName ? nameMessage : undefined}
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
      {duplicateName && <p id={nameMessage} role="status">{cleanName} is already on your roster.</p>}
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
              onClick={() => {
                setBuild(v);
                setRatings(archetypeRatings(prospect, v));
              }}
            >
              {v}
            </button>
          ))}
        </div>
      </fieldset>
      <AttributeCard ratings={ratings} />
      <details className="cs-recruit-edit">
        <summary>Edit ratings</summary>
        <div>
          {ratingKeys.map((key) => (
            <label key={key}>
              {key}
              <input
                type="number"
                inputMode="numeric"
                min={45}
                max={95}
                step={1}
                value={ratings[key] || ""}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  setRatings((previous) => ({ ...previous, [key]: value }));
                  setBuild("Custom");
                }}
              />
            </label>
          ))}
        </div>
      </details>
      <small>
        Talent budget {cost} / {budget}
        {seasonStarted ? " · Ratings lock when signed." : ""}
      </small>
      {!inRange ? (
        <p role="status">Ratings must be whole numbers from 45 to 95.</p>
      ) : (
        cost > budget && <p role="status">Free up {cost - budget} talent points to sign this player.</p>
      )}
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

export function RosterRecruitment({ teamId, roster, savedRoster, seasonStarted, locked, onChange }: Props) {
  const [mode, setMode] = useState<Mode>("create");
  const [isOpen, setOpen] = useState(false);
  const [departingRoster, setDepartingRoster] = useState<Player[] | null>(null);
  // Keep the scouting board readable during its exit while the live roster updates behind it.
  const boardRoster = isOpen ? roster : (departingRoster ?? roster);
  const prospects = useMemo(
    () => (boardRoster.length < 53 ? scoutVacancies(teamId, boardRoster) : []),
    [teamId, boardRoster],
  );
  const [pos, setPos] = useState<Position>("QB");
  const [name, setName] = useState("");
  const [generated, setGenerated] = useState<Player | null>(null);
  const [signing, setSigning] = useState<Player[]>([]);
  const [signingError, setSigningError] = useState("");
  const submitted = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const receipt = useRef<HTMLParagraphElement>(null);
  const previewTitle = useRef<HTMLHeadingElement>(null);
  const position = prospects.some((p) => p.position === pos) ? pos : prospects[0]?.position;
  const room = prospects.filter((p) => p.position === position);
  const active = roster.filter((p) => p.active);
  const projected = useMemo(
    () => (mode === "review" ? validateRoster([...boardRoster, ...prospects], teamId) : []),
    [mode, boardRoster, prospects, teamId],
  );
  function generate(slot: Player) {
    const next = generatePlayerPreview(slot, roster, generated?.name);
    setGenerated(next);
    setName(next.name);
  }
  function open(which: Mode, button: HTMLButtonElement) {
    trigger.current = button;
    submitted.current = false;
    setSigningError("");
    setDepartingRoster(null);
    if (which === "create") setName("");
    if (which === "generate") {
      const vacancies = scoutVacancies(teamId, roster);
      const slot = vacancies.find((p) => p.position === pos) ?? vacancies[0];
      if (!slot) return;
      generate(slot);
    }
    setMode(which);
    setOpen(true);
  }
  function sign(players: Player[]) {
    if (locked || submitted.current || !players.length) return;
    const next = [...roster, ...players];
    const [conflict] = rosterNameConflicts(next, roster);
    if (conflict) {
      setSigningError(conflict);
      return;
    }
    submitted.current = true;
    setDepartingRoster(roster);
    onChange(next);
    setSigning(players);
    setOpen(false);
  }
  function view(which: Mode) {
    setMode(which);
    requestAnimationFrame(() => {
      if (previewTitle.current?.closest('[data-state="open"]')) previewTitle.current.focus();
    });
  }
  const includesSigning = (list: Player[]) =>
    signing.length > 0 &&
    signing.every((player) =>
      list.some((p) => p.id === player.id && p.name === player.name && p.number === player.number),
    );
  const added = includesSigning(roster);
  if (roster.length >= 53 && !added) return null;
  const saved = added && includesSigning(savedRoster);
  const single = signing.length === 1 ? signing[0] : undefined;
  const subject = single ? single.name : `${signing.length} players`;
  return (
    <section className="cs-recruit" aria-label="Roster recruitment">
      <div className="cs-recruit-header">
        <span className="cs-recruit-badge" aria-hidden="true">
          <Shirt size={36} strokeWidth={1.4} />
          {added && <b key={signing[0].id}>{single ? single.number : <Check size={15} />}</b>}
        </span>
        <div>
          <h3 className={added ? "sr-only" : undefined}>
            {roster.length === 53 ? "Game-day roster" : "Build your roster"}
          </h3>
          <p
            ref={receipt}
            tabIndex={-1}
            className="cs-recruit-receipt"
            role="status"
            aria-label="Signing update"
            aria-atomic="true"
            data-state={added ? (saved ? "signed" : "draft") : undefined}
          >
            {added &&
              (saved
                ? `${subject} signed${single ? " · " + single.position : ""}`
                : `${subject} in roster draft`)}
          </p>
          <p>
            <strong>{roster.length} / 53</strong> signed <span>·</span> <strong>{active.length} / 48</strong>{" "}
            dressed
          </p>
        </div>
      </div>
      <div className="cs-recruit-meter">
        <progress className="sr-only" max={53} value={roster.length} aria-label="Signed players" />
        <i aria-hidden="true" style={{ transform: `scaleX(${roster.length / 53})` }} />
      </div>
      {roster.length < 53 && (
        <div className="cs-recruit-actions">
          <button className="cs-primary" disabled={locked} onClick={(e) => open("create", e.currentTarget)}>
            <UserPlus size={16} /> Create player
          </button>
          <button disabled={locked} onClick={(e) => open("generate", e.currentTarget)}>
            <Dices size={16} /> Generate player
          </button>
          <button disabled={locked} onClick={(e) => open("scout", e.currentTarget)}>
            <Search size={16} /> Scout players
          </button>
        </div>
      )}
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
            {rosterCoverage(roster).map((room) => (
              <tr key={room.position}>
                <th scope="row">
                  {room.position} <span>{positionNames[room.position]}</span>
                </th>
                <td>{room.signed} / {room.capacity}</td>
                <td>{room.dressed} / {room.minimum}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent
          className="csf-office-dialog cs-recruit-dialog"
          onCloseAutoFocus={(e) => {
            const target =
              !submitted.current && trigger.current?.isConnected && !trigger.current.disabled
                ? trigger.current
                : receipt.current;
            if (target) {
              e.preventDefault();
              target.focus();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle ref={previewTitle} tabIndex={-1}>
              {mode === "review"
                ? "Review remaining players"
                : mode === "scout"
                  ? "Scouting board"
                  : mode === "generate"
                    ? "Generate a player"
                    : "Create a player"}
            </DialogTitle>
            <DialogDescription>
              {mode === "review"
                ? `Sign these ${prospects.length} players into your open places. Your current players keep their assignments.`
                : mode === "scout"
                  ? "Choose a prospect to sign, or review the full class."
                  : mode === "generate"
                    ? "Edit this prospect or roll another before signing."
                    : "Choose a position, name your player, and set their strengths."}
            </DialogDescription>
          </DialogHeader>
          {signingError && <p role="alert">{signingError}</p>}
          {mode === "review" ? (
            <>
              <div className="cs-recruit-class cs-recruit-page">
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
              <div className="cs-recruit-picker">
                <label className="cs-recruit-position">
                  Position
                  <select
                    value={position}
                    onChange={(e) => {
                      const next = e.target.value as Position;
                      setPos(next);
                      if (mode === "generate") {
                        const slot = prospects.find((p) => p.position === next);
                        if (slot) generate(slot);
                      }
                    }}
                  >
                    {rosterPositions.map((v) => (
                      <option key={v} value={v} disabled={!prospects.some((p) => p.position === v)}>
                        {positionNames[v]} ({v}) · {boardRoster.filter((p) => p.position === v).length}/
                        {positionCounts[v]}
                      </option>
                    ))}
                  </select>
                </label>
                {mode === "generate" && room[0] && (
                  <>
                    <span className="sr-only" aria-live="polite">
                      Generated {generated?.name}
                    </span>
                    <button
                      className="csf-chip"
                      type="button"
                      disabled={locked}
                      onClick={() => generate(room[0])}
                    >
                      <Dices size={16} /> Generate again
                    </button>
                  </>
                )}
              </div>
              {mode === "generate" && room[0] && generated?.id !== room[0].id && (
                <p role="status">This roster place changed. Generate again for the next open place.</p>
              )}
              {(mode === "create" || (mode === "generate" && generated?.id === room[0]?.id)) && room[0] && (
                <PlayerForm
                  key={mode === "generate" ? room[0].id + generated?.name : room[0].id}
                  prospect={room[0]}
                  initial={mode === "generate" && generated ? generated : room[0]}
                  name={name}
                  setName={setName}
                  roster={boardRoster}
                  seasonStarted={seasonStarted}
                  locked={locked}
                  sign={(p) => sign([p])}
                />
              )}
              {mode === "scout" && (
                <>
                  <ul key={position} className="cs-recruit-board cs-recruit-page">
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
