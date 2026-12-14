import { Fragment, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronRight, Search, Users } from "lucide-react";
import type { LeagueState, RosterProfileLocks } from "@/lib/callSheet/api";
import { positionNames, rosterCoverage } from "@/lib/callSheet/recruitment";
import {
  generateRoster,
  type Player,
  type Position,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { jerseyInk } from "@/lib/callSheet/crest";
import { FranchiseMark, type FranchiseAppearance } from "./FranchiseMark";
import { RosterPlayerCard } from "./RosterPlayerCard";
import "./roster-directory.css";

const units = {
  All: null,
  Offense: ["QB", "RB", "WR", "TE", "OL"],
  Defense: ["DL", "LB", "DB"],
  "Special teams": ["K", "P", "LS"],
} satisfies Record<string, Position[] | null>;
type RosterUnit = keyof typeof units;

export function LockerRoom({
  roster,
  teamId,
  locked,
  saving,
  seasonStarted,
  condition,
  profileLocks,
  franchise,
  edit,
  children,
}: {
  roster: Player[];
  teamId: string;
  locked: boolean;
  saving: boolean;
  seasonStarted: boolean;
  condition?: LeagueState["condition"];
  profileLocks?: RosterProfileLocks;
  franchise?: FranchiseAppearance;
  edit: (updated: Player[]) => void;
  children: ReactNode;
}) {
  const [unit, setUnit] = useState<RosterUnit>("All");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const search = useRef<HTMLInputElement | null>(null);
  const base = useMemo(() => generateRoster(teamId), [teamId]);
  const selected = roster.find((player) => player.id === selectedId);
  const selectedUnit: readonly Position[] | null = units[unit];
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = rosterCoverage(roster)
    .filter(({ position }) => !selectedUnit || selectedUnit.includes(position))
    .map((group) => ({
      ...group,
      players: roster
        .filter((p) => {
          if (p.position !== group.position) return false;
          const searchable =
            `${p.name} ${p.position} ${positionNames[p.position]} #${p.number} ${p.role}`.toLowerCase();
          return terms.every((term) => searchable.includes(term));
        })
        .sort((a, b) => a.depth - b.depth),
    }))
    .filter(({ players }) => players.length > 0);
  const count = groups.reduce((total, group) => total + group.players.length, 0);
  const full = roster.length === 53;
  const activeCount = roster.filter((p) => p.active).length;
  const kitStyle = franchise
    ? ({
        "--cs-roster-kit": franchise.color,
        "--cs-roster-number": jerseyInk(franchise.color),
      } as CSSProperties)
    : undefined;
  const directory = roster.length > 0 && (
    <section key="directory" className="cs-directory" aria-label="Team roster" style={kitStyle}>
      <div className="cs-directory-heading">
        <div>
          {franchise ? <FranchiseMark team={franchise} size={36} /> : <Users size={20} aria-hidden="true" />}
          <h3>Team roster</h3>
        </div>
        <dl className="cs-directory-counts">
          <div>
            <dt>Signed</dt>
            <dd>{roster.length}<small>/53</small></dd>
          </div>
          <div>
            <dt>Dressed</dt>
            <dd>{activeCount}<small>/48</small></dd>
          </div>
        </dl>
      </div>
      <div className="cs-directory-tools">
        <div className="cs-directory-units" role="group" aria-label="Roster units">
          {(Object.keys(units) as RosterUnit[]).map((name) => (
            <button key={name} type="button" aria-pressed={name === unit} onClick={() => setUnit(name)}>
              {name}
            </button>
          ))}
        </div>
        <label className="cs-directory-search">
          <Search size={15} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            aria-label="Search roster"
            placeholder="Name, number or position"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {(query.trim() || unit !== "All") && <b aria-hidden="true">{count}</b>}
        </label>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {count} players shown
      </p>
      {groups.map(({ position, signed, capacity, dressed, minimum, players }) => (
        <div className="cs-directory-group" key={position}>
          <div className="cs-directory-group-head">
            <h4>
              <b>{position}</b>
              {positionNames[position]}
            </h4>
            <small>
              {signed}/{capacity} signed
              {dressed < minimum && <strong> · Need {minimum - dressed} dressed</strong>}
            </small>
          </div>
          <ul aria-label={`${positionNames[position]} players`}>
            {players.map((p) => {
              const health = condition?.[p.id];
              const status = health?.unavailable ? "Unavailable" : p.active ? "Dressed" : "Reserve";
              return (
                <li key={p.id}>
                  <button
                    className="cs-directory-row"
                    type="button"
                    aria-label={`Open ${p.name}, ${p.position}, number ${p.number}`}
                    aria-description={`${p.role}, depth ${p.depth}, ${status}${health ? `, ${health.stamina}% stamina` : ""}`}
                    onClick={(event) => {
                      trigger.current = event.currentTarget;
                      setSelectedId(p.id);
                    }}
                  >
                    <b className="cs-uniform-number" aria-hidden="true">
                      {p.number}
                    </b>
                    <span className="cs-directory-name">
                      <strong>{p.name}</strong>
                      <small>
                        {p.role} · Depth {p.depth}
                      </small>
                    </span>
                    <span className="cs-directory-condition">
                      <span className="cs-dress-tag" data-status={status}>{status}</span>
                      {health && <small>Stamina <b>{health.stamina}%</b></small>}
                    </span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {count === 0 && (
        <p className="cs-roster-empty">
          {query.trim() ? "No players match your search." : "No players signed to this unit."}
        </p>
      )}
    </section>
  );
  const recruiting = <Fragment key="recruitment">{children}</Fragment>;
  return (
    <div className="cs-roster-station">
      {full ? [directory, recruiting] : [recruiting, directory]}
      {selected && (
        <RosterPlayerCard
          key={selected.athleteId ?? selected.id}
          player={selected}
          roster={roster}
          budget={base.find((p) => p.id === selected.id)}
          kitStyle={kitStyle}
          locked={locked}
          saving={saving}
          seasonStarted={seasonStarted}
          profileLock={profileLocks?.[selected.id]}
          health={condition?.[selected.id]}
          edit={edit}
          close={() => setSelectedId(null)}
          restoreFocus={() => (trigger.current?.isConnected ? trigger.current : search.current)?.focus()}
        />
      )}
    </div>
  );
}
