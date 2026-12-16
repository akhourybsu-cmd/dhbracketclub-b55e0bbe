import { useMemo } from "react";
import rules1 from "./dhProCalibration.json";
import rules2 from "./dhProCalibrationV2.json";
import rules3 from "./dhProCalibrationV3.json";
import rules4 from "./dhProCalibrationV4.json";
import rules5 from "./dhProCalibrationV5.json";
import type { RulesVersion } from "../../../supabase/functions/_shared/call-sheet/state";
import { clockLabel, periodName } from "./filmData";
import type { FilmGame, PublicSnap } from "./filmData";
import { playValue, type Calibration } from "./calibration";

const references = { 1: rules1, 2: rules2, 3: rules3, 4: rules4, 5: rules5 } satisfies Record<RulesVersion, unknown>;

export function ProbabilityPanel({
  game,
  model = references[game.rulesVersion ?? 1] as Calibration,
  onClip,
}: {
  game: FilmGame;
  model?: Calibration;
  onClip: (s: PublicSnap) => void;
}) {
  const rows = useMemo(() => game.events.map((s) => ({ s, ...playValue(s, model) })), [game, model]);
  const counted = rows.filter((r) => r.wp && r.s.before.phase !== "final");
  const swings = rows
    .filter((r) => r.wpa !== null && r.s.counted)
    .sort((a, b) => Math.abs(b.wpa!) - Math.abs(a.wpa!))
    .slice(0, 4);
  const chart: string[] = [];
  const markers: { x: number; q: number }[] = [];
  const scores: { x: number; y: number; title: string }[] = [];
  let continuing = false;
  rows.forEach((r, i) => {
    const x = 8 + (i / Math.max(rows.length - 1, 1)) * 284;
    if (i === 0 || rows[i - 1].s.before.period !== r.s.before.period)
      markers.push({ x, q: r.s.before.period });
    if (!r.wp) {
      continuing = false;
      return;
    }
    const probability = r.s.before.offense === "home" ? r.wp.mean : 1 - r.wp.mean;
    const y = 8 + (1 - probability) * 83;
    chart.push(`${continuing ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`);
    continuing = true;
    if (r.s.points > 0) scores.push({ x, y, title: r.s.commentary });
  });
  return (
    <section>
      <p>
        {game.home.abbreviation} win probability · {counted.length} supported pre-snap states. Gaps mark
        uncalibrated situations.
      </p>
      {counted.length > 0 && (
        <svg
          className="csf-probability-plot"
          viewBox="0 0 304 107"
          role="img"
          aria-label={`Estimated win probability for ${game.home.name} by snap. Turning points follow in the table.`}
        >
          <path d="M8 49.5H292" stroke="#81948a" strokeDasharray="2 2" />
          {markers.map((m) => (
            <g key={m.q}>
              <path d={`M${m.x} 7v85`} stroke="#43564b" />
              <text x={Math.min(m.x + 2, 285)} y="102" fill="#bfd0bf" fontSize="6">
                {periodName(m.q)}
              </text>
            </g>
          ))}
          <path d={chart.join(" ")} stroke="#f0cc71" strokeWidth="1.3" fill="none" />
          {scores.map((s) => (
            <circle key={s.x} cx={s.x} cy={s.y} r="1.6" fill="#f6e9c2">
              <title>{s.title}</title>
            </circle>
          ))}
        </svg>
      )}
      {swings.map((row) => {
        const wp = row.wp!;
        const margin = 1.96 * Math.sqrt(wp.variance / wp.n);
        return (
          <div key={row.s.id} className="csf-report-play">
            <button className="csf-time-link" onClick={() => onClip(row.s)}>
              {periodName(row.s.before.period)} {clockLabel(row.s.before.clock)} · Watch
            </button>
            <b>{row.s.commentary}</b>
            <p>
              {game[row.s.before.offense].abbreviation} · WPA {row.wpa! >= 0 ? "+" : ""}
              {(100 * row.wpa!).toFixed(1)} pts
              {row.epa !== null && ` · EPA ${row.epa >= 0 ? "+" : ""}${row.epa.toFixed(1)}`}
            </p>
            <small>
              Pre-snap estimate {Math.round(100 * wp.mean)}% · group mean ±{Math.ceil(100 * margin)} pts ·{" "}
              {wp.n} training games
            </small>
          </div>
        );
      })}
      <p>
        DH Pro v{model.rulesVersion ?? 1} uses {model.trainingGames} reference games. Each estimate needs{" "}
        {model.minGames} independent games in the same situation. Expected points measure the remaining half’s
        score differential from the offense’s perspective. Possession changes reverse the sign. Ties count as
        half a win.
      </p>
    </section>
  );
}

export default ProbabilityPanel;
