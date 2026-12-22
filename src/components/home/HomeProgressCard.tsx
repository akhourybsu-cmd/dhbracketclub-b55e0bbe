import { useId } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronRight,
  ChevronsUp,
  Flag,
  RefreshCw,
  Shield,
} from "lucide-react";
import {
  dhRank,
  FEAT_CATEGORIES,
  FEAT_TIERS,
  formatFeatValue,
} from "@/lib/feats/progression";
import type { HomeSignals } from "@/lib/home/signals";
import "./homeProgressCard.css";

export function HomeProgressCard({
  signals,
  installed,
  onRefresh,
}: {
  signals?: HomeSignals;
  installed: Set<string>;
  onRefresh: () => void;
}) {
  const progress = signals?.progress;
  const data = progress?.data;
  const rank = data ? dhRank(data.score) : null;
  const summaryId = useId();
  const goal = data?.goals.find((candidate) => {
    // Scores are lifetime totals. Only suggest a goal when its source is
    // known and available in this club, even for previously tracked goals.
    const category = FEAT_CATEGORIES[candidate.category];
    return category?.asset ? installed.has(category.asset) : candidate.category === "club";
  });

  return (
    <section className="home-progress home-panel member-scorecard" aria-label="Your DH progress">
      <Link className="member-scorecard-summary" to="/feats" aria-label="Open your DH Score" aria-describedby={summaryId}>
        <div className="member-scorecard-heading">
          <h2>DH Score</h2>
          <ArrowUpRight size={16} aria-hidden="true" />
        </div>
        {data && rank ? (
          <div id={summaryId} className="member-scorecard-stats">
            <div>
              <strong className="member-scorecard-value">{data.score.toLocaleString()}</strong>
              <span className="member-scorecard-facts">
                <span>{data.unlocked} {data.unlocked === 1 ? "feat" : "feats"} unlocked</span>
                {data.score > 0 && data.club_rank != null && <span>#{data.club_rank} in club</span>}
              </span>
            </div>
            <span className="member-scorecard-rank">
              <span className="member-scorecard-badge" aria-hidden="true">
                <Shield size={36} strokeWidth={1.35} />
                <ChevronsUp size={16} strokeWidth={1.8} />
              </span>
              <span className="member-scorecard-level">Level {rank.level}</span>
              <strong className="home-score-rank">{rank.name}</strong>
            </span>
          </div>
        ) : (
          <p id={summaryId} className="member-scorecard-status" role="status">
            {progress?.loading ? "Loading your score…" : "Score unavailable"}
          </p>
        )}
      </Link>
      {rank && (
        <div className="member-scorecard-track">
          <progress value={rank.progress} max={1} aria-label="DH rank progress" />
          <small>{rank.next ? <><b>{rank.remaining.toLocaleString()} DH</b> to {rank.next.name}</> : "Maximum rank reached"}</small>
        </div>
      )}
      {progress?.error ? (
        <button type="button" className="member-scorecard-action" onClick={onRefresh} aria-label="Refresh your progress">
          <RefreshCw size={16} aria-hidden="true" />
          <span>{data ? "Couldn’t refresh your score. Retry" : "Refresh your progress"}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      ) : (
        <Link className="member-scorecard-action" to={goal ? `/feats?goal=${encodeURIComponent(goal.key)}` : "/feats"}
          aria-label={goal ? `View goal: ${goal.title}` : "Find your next feat"}>
          <Flag size={16} aria-hidden="true" />
          {goal ? (
            <>
              <span className="member-scorecard-goal"><small>{goal.tracked ? "Tracked goal" : "Next feat"}</small><strong>{goal.title}</strong></span>
              <span className="member-scorecard-target">
                <b>{formatFeatValue(Math.min(goal.value, goal.target), goal.unit, true)} / {formatFeatValue(goal.target, goal.unit, true)}</b>
                <small>{FEAT_TIERS[goal.tier - 1]} · +{goal.points} DH</small>
              </span>
            </>
          ) : (
            <><span>Find your next feat</span><ChevronRight size={16} aria-hidden="true" /></>
          )}
        </Link>
      )}
    </section>
  );
}
