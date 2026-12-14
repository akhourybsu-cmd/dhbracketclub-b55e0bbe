import { useContext, useId, useState } from "react";
import { ChartNoAxesCombined, ChevronDown } from "lucide-react";
import type { PlayerRecord, Team } from "@/lib/callSheet/api";
import { aggregateGames, splitYears, type PlayerHistory } from "@/lib/callSheet/playerHistory";
import { profileMetrics } from "@/lib/callSheet/profileMetrics";
import { positionNames } from "@/lib/callSheet/recruitment";
import type { Player } from "../../../supabase/functions/_shared/call-sheet/book";
import { PlayerPerformance } from "./PlayerPerformance";
import { Advanced, Coverage, Scorebook } from "./ProfileScorebook";
import { ProfileHistory, type HistoryTab } from "./ProfileHistory";
import { PlayerProfileContext, usePlayerHistory, type ProfileScope } from "./playerProfileContext";
import "./player-profile.css";

function Jersey({ team, number }: { team: Team; number: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 110" className="csf-player-kit" aria-hidden>
      <defs>
        <linearGradient id={id} x2="0.2" y2="1">
          <stop stopColor="#fff" stopOpacity=".35" />
          <stop offset=".25" stopColor="#fff" stopOpacity=".03" />
          <stop offset=".8" stopColor="#001226" stopOpacity=".18" />
          <stop offset="1" stopColor="#001226" stopOpacity=".45" />
        </linearGradient>
      </defs>
      <path
        fill={team.color}
        stroke="#faf3db"
        strokeWidth="1.6"
        d="M4 41 13 15 42 4Q60 12 78 4L107 15 116 41 94 49 91 42 92 102Q60 110 28 102L29 42 26 49Z"
      />
      <path fill={team.awayColor} d="M7 33 9 27 29 34 27 40ZM113 33 111 27 91 34 93 40Z" />
      <path fill="none" stroke="#ffffff" strokeWidth="2" d="M6 38 26 45M114 38 94 45" />
      <path
        fill="#091b2a"
        opacity=".38"
        d="M29 43 34 23 37 92 51 102 30 100ZM91 43 86 23 83 92 69 102 90 100Z"
      />
      <path
        fill={"url(#" + id + ")"}
        d="M5 41 14 16 42 5H78L106 16 115 41 94 47 90 40 91 101Q60 109 29 101L30 40 26 47Z"
      />
      <path fill="#0d2029" stroke={team.awayColor} strokeWidth="4" d="M43 5Q60 10 77 5L71 14 60 22 49 14Z" />
      <text
        x="60"
        y="75"
        textAnchor="middle"
        fontWeight="1000"
        fontFamily="Impact,Arial,sans-serif"
        fontSize="45"
        fill="#fff8e4"
        stroke="#172a33"
        strokeWidth="3"
        paintOrder="stroke"
      >
        {number}
      </text>
      <path stroke="#fff" opacity=".32" strokeDasharray="2 2" d="M30 97Q60 103 90 97" />
    </svg>
  );
}

function HistoryFeedback({ failed, retry }: { failed: boolean; retry: () => void }) {
  return failed ? (
    <p role="alert">
      Game history couldn’t load.{" "}
      <button type="button" onClick={retry}>
        Retry
      </button>
    </p>
  ) : (
    <p role="status">Opening game history…</p>
  );
}

type Tab = "Overview" | HistoryTab | "Advanced";
const tabs: Tab[] = ["Overview", "Game log", "Career", "Splits", "Advanced"];

export function PlayerProfile({
  scope,
  record,
  postseason,
  career,
  history,
}: {
  scope: ProfileScope;
  record: PlayerRecord;
  postseason: boolean;
  career: boolean;
  history?: PlayerHistory;
}) {
  const [tab, setTab] = useState<Tab>("Overview");
  const [year, setYear] = useState("");
  const needHistory = tab !== "Overview" && tab !== "Advanced";
  const query = usePlayerHistory(scope, { athlete: record.id }, !history && needHistory);
  const data = history ?? query.data;
  const { team, season } = scope;
  const line = postseason ? record.postseason : record.regular;
  const metrics = profileMetrics(record.position, line);
  const credited = line.creditedGames ?? line.gamesOnRoster;
  const context =
    tab === "Game log"
      ? "Game log"
      : career || tab === "Career"
        ? "Career through S" + season.number
        : season.name;
  return (
    <article className="csf-athlete-card csf-profile" aria-label={record.name + " statistics"}>
      <header>
        <Jersey team={team} number={record.number} />
        <div>
          <span>
            {team.abbr} · {positionNames[record.position]} · #{record.number}
          </span>
          <h3>{record.name}</h3>
          <small>
            {context} · {postseason ? "Postseason" : "Regular season"}
          </small>
        </div>
      </header>
      <div className="csf-profile-toggle csf-profile-tabs" role="group" aria-label="Profile view">
        {tabs.map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="csf-profile-body" key={tab}>
        {needHistory ? (
          data ? (
            <ProfileHistory
              history={data}
              yearId={year}
              tab={tab}
              scope={scope}
              postseason={postseason}
              career={career}
              position={record.position}
              openYear={(id) => {
                setYear(id);
                setTab("Game log");
              }}
            />
          ) : (
            <HistoryFeedback failed={query.isError} retry={() => void query.refetch()} />
          )
        ) : line.gamesOnRoster ? (
          <>
            <p>
              {credited ? line.gamesPlayed : "—"} played · {line.gamesDressed} dressed · {line.gamesOnRoster}{" "}
              on roster
            </p>
            <Coverage line={line} />
            {tab === "Overview" ? (
              <>
                {!!line.gamesPlayed && (
                  <div className="csf-signature">
                    {metrics.slice(0, 3).map((metric) => (
                      <div key={metric.key} title={metric.label}>
                        <small>{metric.short}</small>
                        <b>{metric.display}</b>
                      </div>
                    ))}
                  </div>
                )}
                <Scorebook position={record.position} line={line} />
                <PlayerPerformance record={record} postseason={postseason} />
              </>
            ) : (
              <Advanced position={record.position} line={line} />
            )}
          </>
        ) : (
          <p>No published {postseason ? "postseason" : "regular season"} games for this player.</p>
        )}
      </div>
    </article>
  );
}

function SavedPlayer({ scope, player }: { scope: ProfileScope; player: Player }) {
  const [career, setCareer] = useState(false);
  const [postseason, setPostseason] = useState(false);
  const query = usePlayerHistory(scope, { slot: player.id });
  const history = query.data;
  if (!history) return <HistoryFeedback failed={query.isError} retry={() => void query.refetch()} />;
  if (!history.athleteId) return <p>No published games or saved registration for this player yet.</p>;
  const totals = (playoffs: boolean) =>
    aggregateGames(
      splitYears(history, playoffs)
        .filter((y) => career || y.id === scope.season.id)
        .flatMap((y) => y.games),
    );
  const record = {
    id: history.athleteId,
    name: player.name,
    position: player.position,
    number: player.number,
    regular: totals(false),
    postseason: totals(true),
  };
  return (
    <>
      <div className="csf-ledger-controls">
        <label>
          Record
          <select
            value={career ? "career" : "season"}
            onChange={(e) => setCareer(e.target.value === "career")}
          >
            <option value="season">{scope.season.name}</option>
            <option value="career">Career</option>
          </select>
        </label>
        <label>
          Game stage
          <select
            value={postseason ? "post" : "regular"}
            onChange={(e) => setPostseason(e.target.value === "post")}
          >
            <option value="regular">Regular season</option>
            <option value="post">Postseason</option>
          </select>
        </label>
      </div>
      <PlayerProfile
        scope={scope}
        record={record}
        history={history}
        postseason={postseason}
        career={career}
      />
    </>
  );
}

export function RosterStats({ player }: { player: Player }) {
  const scope = useContext(PlayerProfileContext);
  const [open, setOpen] = useState(false);
  if (!scope) return null;
  return (
    <details className="csf-player-records csf-locker-stats" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <ChartNoAxesCombined size={18} aria-hidden /> Player stats <ChevronDown size={15} aria-hidden />
      </summary>
      {open &&
        (scope.hidden ? (
          <button type="button" onClick={scope.reveal}>
            Show season results
          </button>
        ) : (
          <SavedPlayer scope={scope} player={player} key={player.id} />
        ))}
    </details>
  );
}
