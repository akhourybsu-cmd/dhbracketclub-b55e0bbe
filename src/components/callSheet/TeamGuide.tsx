import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { FranchiseMark, type FranchiseAppearance } from "./FranchiseMark";
import { readable, type PublicDepthRow } from "./filmData";
import "./film.css";
import "./scouting.css";

const groups = [
  { label: "Offense", positions: ["QB", "RB", "WR", "TE", "OL"] },
  { label: "Defense", positions: ["DL", "LB", "DB"] },
  { label: "Special teams", positions: ["K", "P", "LS"] },
];

export function TeamGuide({
  name,
  rows,
  week,
  team,
  defaultExpanded = true,
}: {
  name: string;
  rows: PublicDepthRow[];
  week: number;
  team?: FranchiseAppearance;
  defaultExpanded?: boolean;
}) {
  const [unit, setUnit] = useState(0);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const chartId = useId();
  if (!rows.length) {
    return (
      <section className="csf-film csf-depth-guide csf-depth-pending" aria-label="Depth chart pending">
        <h2>{name}</h2>
        <p>Week {week} depth chart pending. Starters appear when the roster is ready.</p>
      </section>
    );
  }

  const group = groups[unit];
  const cards = rows
    .filter((r) => group.positions.includes(r.position))
    .sort(
      (a, b) =>
        group.positions.indexOf(a.position) - group.positions.indexOf(b.position) || a.depth - b.depth,
    );
  const available = rows.filter((p) => p.available).length;
  return (
    <section className="csf-film csf-depth-guide" aria-label="Published depth chart">
      <h2>
        <button
          className="csf-depth-toggle"
          aria-expanded={expanded}
          aria-controls={chartId}
          onClick={() => setExpanded(!expanded)}
        >
          {team && <FranchiseMark team={team} size={42} />}
          <span>
            <span className="csf-film-tag">Week {week} · Depth chart</span>
            <strong>{name}</strong>
            <small>
              {available} of {rows.length} available
            </small>
          </span>
          <ChevronDown aria-hidden="true" />
        </button>
      </h2>
      <div id={chartId} hidden={!expanded}>
        <nav className="csf-film-tabs" aria-label="Depth chart units">
          {groups.map((g, i) => (
            <button key={g.label} aria-pressed={unit === i} onClick={() => setUnit(i)}>
              {g.label}
            </button>
          ))}
        </nav>
        {cards.length ? (
          <table className="csf-film-table csf-depth-table" aria-label={group.label + " depth chart"}>
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Role</th>
                <th scope="col">Strength</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody key={unit}>
              {cards.map((p) => (
                <tr key={p.position + ":" + p.depth}>
                  <th scope="row">
                    <span className="csf-depth-name">
                      <b>#{p.number}</b> {p.name}
                    </span>
                  </th>
                  <td>
                    <strong>
                      {p.position}
                      {p.depth}
                    </strong>
                    <small>{p.role}</small>
                  </td>
                  <td>{readable(p.strength)}</td>
                  <td>
                    <span className="csf-depth-status" data-out={!p.available}>
                      {p.available ? "Ready" : "Out"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="csf-film-note">No published players for this unit.</p>
        )}
      </div>
    </section>
  );
}
