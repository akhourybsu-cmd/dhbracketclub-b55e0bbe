import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { recordBook, type LeagueState } from "@/lib/callSheet/api";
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
}: {
  club: string;
  member: string;
  state: LeagueState;
  onOpen: (id: string, snap: number) => void;
}) {
  const [open, setOpen] = useState(false),
    s = state.season;
  const data = useQuery({
    queryKey: ["call-sheet", club, member, "records", s?.id, s?.week, s?.status],
    queryFn: ({ signal }) => recordBook(club, s!.id, signal),
    enabled: open && !!s,
    staleTime: Infinity,
    retry: 1,
  });

  const name = (id: string) => state.teams.find((t) => t.id === id)?.abbr || "Alumni";
  const [week, setWeek] = useState<number | null>(null);
  const digest = state.digests?.find((d) => d.week === week) ?? state.digests?.[0];
  if (!s) return null;
  return (
    <details className="csf-archive-panel" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>{s.status === "archived" ? "Season awards & rivalries" : "Season leaders & rivalries"}</span>
        <History size={16} />
      </summary>
      {open &&
        (data.error ? (
          <p role="alert">
            Couldn’t open the record book. <button onClick={() => void data.refetch()}>Retry</button>
          </p>
        ) : !data.data ? (
          <p role="status">Opening the record book…</p>
        ) : (
          <>
            {digest && (
              <div>
                <label>
                  Weekly digest
                  <select
                    aria-label="Digest week"
                    value={digest.week}
                    onChange={(e) => setWeek(Number(e.target.value))}
                  >
                    {state.digests.map((d) => (
                      <option key={d.week} value={d.week}>
                        Week {d.week}
                      </option>
                    ))}
                  </select>
                </label>
                {digest.data.games?.map((g) => (
                  <p key={g.fixtureId}>
                    {name(g.awayId)} at {name(g.homeId)} ·{" "}
                    {g.doubleAbsence ? (
                      g.winnerId ? name(g.winnerId) + " advances by seed" : "Administrative tie"
                    ) : g.forfeit ? (
                      "Forfeit"
                    ) : (
                      <button onClick={() => onOpen(g.fixtureId, 1)}>
                        {g.awayScore} – {g.homeScore} · Film
                      </button>
                    )}
                  </p>
                ))}
              </div>
            )}
            <p>Regular season totals through the last settled week.</p>
            {!data.data.awards.length ? (
              <p>The first settled game opens the record book.</p>
            ) : (
              <dl className="csf-records">
                {data.data.awards.map((a) => (
                  <div key={a.stat + a.teamId + a.name}>
                    <dt>{labels[a.stat]}</dt>
                    <dd>
                      <b>{a.total}</b> {a.name} · {name(a.teamId)}{" "}
                      {a.sequence && (
                        <button onClick={() => onOpen(a.fixtureId, a.sequence!)}>Best game · {a.best}</button>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {!!data.data.rivalries.length && (
              <>
                <h3>Head to head</h3>
                {data.data.rivalries.map((r) => (
                  <p key={r.home + r.away}>
                    {name(r.home)} {r.homeWins}–{r.awayWins} {name(r.away)}
                    {r.ties ? " · " + r.ties + " tied" : ""}
                  </p>
                ))}
              </>
            )}
          </>
        ))}
    </details>
  );
}
