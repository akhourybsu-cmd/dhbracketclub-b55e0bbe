import type { PlayerRecord } from "@/lib/callSheet/api";
import { playerPerformance } from "@/lib/callSheet/playerPerformance";

const percentage = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
const yards = new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function PlayerPerformance({ record, postseason }: { record: PlayerRecord; postseason: boolean }) {
  const line = postseason ? record.postseason : record.regular;
  if (!line.gamesPlayed) return null;
  return (
    <details className="csf-performance">
      <summary>Rates &amp; opportunities</summary>
      <dl>
        {playerPerformance(record.position, line).map((metric) => (
          <div key={metric.label}>
            <dt>{metric.label}</dt>
            <dd>{metric.rate === null ? "—" : (metric.unit === "percent" ? percentage : yards).format(metric.rate)}</dd>
            <dd className="csf-performance-sample">
              {metric.opportunities === null
                ? "Historical coverage unavailable"
                : `${metric.opportunities} ${metric.sample}`}
              {metric.opportunities !== null && metric.coveredGames < line.gamesOnRoster &&
                ` · ${metric.coveredGames} of ${line.gamesOnRoster} rostered games`}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
