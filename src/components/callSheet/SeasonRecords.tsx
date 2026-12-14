import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Film, History, Trophy } from "lucide-react";
import { recordBook, type LeagueState } from "@/lib/callSheet/api";
import { FranchiseMark } from "./FranchiseMark";
const labels: Record<string, string> = {
  passYards: "Passing yards",
  rushYards: "Rushing yards",
  receivingYards: "Receiving yards",
  sacks: "Sacks",
  interceptions: "Interceptions",
};

export function SeasonRecords({
  club,
  member,
  state,
  onOpen,
  expanded = false,
}: {
  club: string;
  member: string;
  state: LeagueState;
  onOpen?: (id: string, snap: number) => void;
  expanded?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState<number | null>(null);
  const [rivalTeam, setRivalTeam] = useState<string | null>(null);
  const s = state.season;
  const data = useQuery({
    queryKey: ["call-sheet", club, member, "records", s?.id, s?.week, s?.status],
    queryFn: ({ signal }) => recordBook(club, s!.id, signal),
    enabled: (expanded || open) && !!s,
    staleTime: Infinity,
    retry: 1,
  });
  if (!s) return null;
  const title = s.status === "archived" ? "Season awards & rivalries" : "Season leaders & rivalries";
  const teams = new Map(state.teams.map((t) => [t.id, t]));
  const name = (id: string) => teams.get(id)?.abbr || "Alumni";
  const digest = state.digests?.find((d) => d.week === week) ?? state.digests?.[0];
  const awards = data.data?.awards ?? [];
  const rivals = data.data?.rivalries ?? [];
  const participants = new Set(rivals.flatMap((r) => [r.home, r.away]));
  const focus = [rivalTeam, state.myTeamId, rivals[0]?.home].find((id) => id && participants.has(id));
  const pairings =
    rivals.length <= 5
      ? [...rivals]
      : rivals
          .filter((r) => r.home === focus || r.away === focus)
          .map((r) =>
            r.home === focus
              ? r
              : { ...r, home: r.away, away: r.home, homeWins: r.awayWins, awayWins: r.homeWins },
          );
  const book = data.error ? (
    <p role="alert">
      Couldn’t open the record book. <button onClick={() => void data.refetch()}>Retry</button>
    </p>
  ) : !data.data ? (
    <p role="status">Opening the record book…</p>
  ) : (
    <div className="csf-honors">
      <section aria-label="Regular season leaders">
        <h3>
          <Trophy size={18} aria-hidden />
          Regular season leaders
        </h3>
        {!awards.length ? (
          <p>No individual records published yet.</p>
        ) : (
          <dl>
            {awards.map((a, index) => {
              const team = teams.get(a.teamId);
              return (
                <div key={[a.stat, a.teamId, a.name, index].join(":")}>
                  <dt>{labels[a.stat] ?? a.stat}</dt>
                  <dd>
                    <strong>{a.total.toLocaleString()}</strong>
                    <span>
                      {team && <FranchiseMark team={team} size={30} />}
                      <span>
                        {a.name}
                        <small>{name(a.teamId)}</small>
                      </span>
                    </span>
                    {onOpen && a.sequence != null && a.fixtureId && (
                      <button
                        type="button"
                        aria-label={"Best game for " + a.name + " · " + a.best + " " + labels[a.stat]}
                        onClick={() => onOpen(a.fixtureId, a.sequence!)}
                      >
                        <Film size={14} aria-hidden />
                        Best game · {a.best.toLocaleString()}
                      </button>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </section>
      {digest && (
        <section className="csf-week-lines">
          <label>
            Weekly digest
            <select
              aria-label="Digest week"
              value={digest.week}
              onChange={(e) => setWeek(Number(e.target.value))}
            >
              {state.digests?.map((d) => (
                <option key={d.week} value={d.week}>
                  Week {d.week}
                </option>
              ))}
            </select>
          </label>
          {digest.data.games?.map((g) => {
            const result = g.doubleAbsence
              ? g.winnerId
                ? name(g.winnerId) + " advances by seed"
                : "Administrative tie"
              : g.forfeit
                ? g.winnerId
                  ? name(g.winnerId) + " wins by forfeit"
                  : "Forfeit"
                : g.awayScore == null || g.homeScore == null
                  ? "—"
                  : g.awayScore + " – " + g.homeScore;
            return (
              <div key={g.fixtureId}>
                <span>
                  {name(g.awayId)} at {name(g.homeId)}
                </span>
                {onOpen && !g.forfeit && !g.doubleAbsence && g.awayScore != null && g.homeScore != null ? (
                  <button type="button" onClick={() => onOpen(g.fixtureId, 1)}>
                    {result} · Film
                    <Film aria-hidden size={14} />
                  </button>
                ) : (
                  <b>{result}</b>
                )}
              </div>
            );
          })}
        </section>
      )}
      {!!rivals.length && (
        <section className="csf-rival-lines">
          <h3>Head to head</h3>
          <p>All meetings through season {s.number}</p>
          {rivals.length > 5 && (
            <label>
              Franchise
              <select
                aria-label="Head to head franchise"
                value={focus}
                onChange={(e) => setRivalTeam(e.target.value)}
              >
                {state.teams
                  .filter((t) => participants.has(t.id))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.city} {t.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {pairings
            .sort(
              (a, b) => name(a.home).localeCompare(name(b.home)) || name(a.away).localeCompare(name(b.away)),
            )
            .map((r) => (
              <div key={r.home + "-" + r.away}>
                <strong>{name(r.home)}</strong>
                <span>
                  {r.homeWins}–{r.awayWins}
                  {r.ties > 0 && <small> · {r.ties} tied</small>}
                </span>
                <strong>{name(r.away)}</strong>
              </div>
            ))}
        </section>
      )}
    </div>
  );
  return expanded ? (
    book
  ) : (
    <details
      className="csf-archive-panel csf-record-book"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <span>{title}</span>
        <History size={16} aria-hidden />
      </summary>
      {open && book}
    </details>
  );
}
