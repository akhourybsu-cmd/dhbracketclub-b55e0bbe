import { useState } from "react";
import { readable, type PublicDepthRow } from "./filmData";
import "./film.css";
const groups = [
  { label: "Offense", positions: ["QB", "RB", "WR", "TE", "OL"] },
  { label: "Defense", positions: ["DL", "LB", "DB"] },
  { label: "Special teams", positions: ["K", "P", "LS"] },
];
export function TeamGuide({
  name,
  rows,
  week,
}: {
  name: string;
  rows: PublicDepthRow[];
  week: number;
}) {
  const [unit, setUnit] = useState(0);
  if (!rows.length) {
    return (
      <section className="csf-film csf-depth-guide" aria-label="Depth chart pending">
        <h2>{name}</h2>
        <p>Week {week} depth chart pending. Starters appear when the roster is ready.</p>
      </section>
    );
  }
  const cards = rows
    .filter((r) => groups[unit].positions.includes(r.position))
    .sort(
      (a, b) =>
        groups[unit].positions.indexOf(a.position) -
          groups[unit].positions.indexOf(b.position) || a.depth - b.depth,
    );
  return (
    <section className="csf-film csf-depth-guide" aria-label="Published depth chart">
      <header className="csf-film-head">
        <div>
          <span className="csf-film-tag">WEEK {week} · PUBLISHED DEPTH</span>
          <h2>{name}</h2>
        </div>
      </header>
      <nav className="csf-film-tabs" aria-label="Depth chart units">
        {groups.map((g, i) => (
          <button
            key={g.label}
            aria-pressed={unit === i}
            onClick={() => setUnit(i)}
          >
            {g.label}
          </button>
        ))}
      </nav>
      <table className="csf-film-table">
        <thead>
          <tr>
            <th>Player</th>
            <th>Role</th>
            <th>Strength</th>
            <th>Available</th>
          </tr>
        </thead>
        <tbody>
          {cards.map((p) => (
            <tr key={p.position + ":" + p.depth}>
              <th scope="row">
                #{p.number} {p.name}
              </th>
              <td>
                {p.position}
                {p.depth} <small>{p.role}</small>
              </td>
              <td>{readable(p.strength)}</td>
              <td>{p.available ? "Yes" : "Out"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
