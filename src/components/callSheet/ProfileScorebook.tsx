import type { PlayerRecord, PlayerStatLine } from "@/lib/callSheet/api";
import { statValue } from "@/lib/callSheet/playerHistory";
import { playerStatGroups, playerStatLabel } from "@/lib/callSheet/playerStats";
import { positionStats } from "@/lib/callSheet/profileColumns";
import { profileMetrics } from "@/lib/callSheet/profileMetrics";

export function Coverage({ line }: { line: PlayerStatLine }) {
  const credited = line.creditedGames ?? line.gamesOnRoster;
  if (!line.gamesOnRoster || line.detailedGames === line.gamesOnRoster) return null;
  return (
    <small className="csf-coverage">
      {credited < line.gamesOnRoster && (
        <>
          Participation and statistics cover {credited} of {line.gamesOnRoster} rostered games with an
          official scorebook.{" "}
        </>
      )}
      Role and return splits cover {line.detailedGames} of {line.gamesOnRoster} rostered games. A dash marks
      an untracked stat.
    </small>
  );
}

type ScorebookProps = { position: PlayerRecord["position"]; line: PlayerStatLine };

export function Scorebook({ position, line }: ScorebookProps) {
  const primary = ["snaps", ...positionStats[position]];
  const remaining = new Set(Object.keys(line.stats).filter((k) => !primary.includes(k)));
  const groups = Object.entries(playerStatGroups)
    .map(([label, keys]) => ({
      label,
      keys: keys.filter((k) => remaining.delete(k)),
    }))
    .filter((g) => g.keys.length);
  if (remaining.size) groups.push({ label: "other", keys: [...remaining].sort() });
  function cell(key: string) {
    const value = statValue(line, key);
    return (
      <div key={key}>
        <dt>{playerStatLabel(key)}</dt>
        <dd>{value === null ? <span aria-label="Untracked">—</span> : value.toLocaleString()}</dd>
      </div>
    );
  }
  return (
    <>
      <dl>{primary.map(cell)}</dl>
      {groups.length > 0 && (
        <details>
          <summary>Other recorded stats</summary>
          {groups.map((group) => (
            <section key={group.label}>
              <h4>{group.label}</h4>
              <dl>{group.keys.map(cell)}</dl>
            </section>
          ))}
        </details>
      )}
    </>
  );
}

export function Advanced({ position, line }: ScorebookProps) {
  const rates = profileMetrics(position, line);
  return (
    <div className="csf-profile-metrics">
      {rates.map((m) => (
        <details key={m.key}>
          <summary>
            <span>{m.label}</span>
            <b>{m.display}</b>
            <small>{m.sample}</small>
          </summary>
          <p>{m.explanation}</p>
        </details>
      ))}
    </div>
  );
}
