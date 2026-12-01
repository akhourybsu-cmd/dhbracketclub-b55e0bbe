import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { Eye, Newspaper } from "lucide-react";
import { scoutWeek, type LeagueState } from "@/lib/callSheet/api";
import { Reports, type ReportProps } from "./Reports";
import { TeamGuide } from "./TeamGuide";
import type { ScoutAdjustment } from "./filmData";

interface Props {
  club: string;
  member: string;
  state: LeagueState;
  spoilers: boolean;
  reportFixtureId?: string | null;
  onReveal: () => void;
  onOpenClip: (fixture: string, seq: number) => void;
  onApply?: (adjustment: ScoutAdjustment) => void;
}
export function ScoutingLibrary({
  club,
  member,
  state,
  spoilers,
  reportFixtureId,
  onReveal,
  onOpenClip,
  onApply,
}: Props) {
  const s = state.season;
  const linked = state.fixtures.find((f) => f.id === reportFixtureId);
  const [mode, setMode] = useState<"scout" | "review">(linked ? "review" : "scout");
  const [selected, setSelected] = useState("");
  const [endWeek, setEndWeek] = useState<number | null>(linked?.week ?? null);
  const last = s ? Math.max(0, s.week - (s.status === "archived" ? 0 : 1)) : 0;
  const through = Math.min(endWeek ?? last, last);
  const current = state.fixtures.find(
    (f) => f.week === s?.week && (f.homeId === state.myTeamId || f.awayId === state.myTeamId),
  );
  const opponent = current && (current.homeId === state.myTeamId ? current.awayId : current.homeId);
  const team = selected || (mode === "review" ? state.myTeamId : opponent) || state.teams[0]?.id || "";
  const franchise = state.teams.find((t) => t.id === team);
  const weeks = Array.from({ length: Math.min(3, through) }, (_, i) => through - i);
  const queries = useQueries({
    queries: weeks.map((w) => ({
      queryKey: ["call-sheet", club, member, "scout", s?.id, w],
      queryFn: ({ signal }: { signal: AbortSignal }) => scoutWeek(club, s!.id, w, state.teams, signal),
      staleTime: Infinity,
      enabled: !!s && !spoilers,
      retry: 1,
    })),
  });
  const failed = queries.find((q) => q.isError);
  const reports =
    team === state.myTeamId
      ? state.reports?.filter((r) => r.teamId === team && r.week <= through).sort((a, b) => b.week - a.week)
      : [];
  const latest = reports?.find((r) => r.fixtureId);
  const packet = latest
    ? ({ ...latest.data, fixtureId: latest.fixtureId } as ReportProps["packet"])
    : undefined;
  return (
    <>
      <header className="csf-room-title">
        <div>
          <span className="csf-eyebrow">{s?.name ?? "League office"}</span>
          <h1>Scouting desk</h1>
        </div>
        <Newspaper />
      </header>
      {!team ? (
        <p className="csf-shell-status">Scout packets open when franchises enter the league.</p>
      ) : (
        <>
          <div className="csf-scout-toolbar">
            <div className="csf-selector">
              {(["scout", "review"] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={v === mode}
                  onClick={() => {
                    setMode(v);
                    setSelected("");
                  }}
                >
                  {v === "scout" ? "Opponent scout" : "Weekly review"}
                </button>
              ))}
            </div>
            <label>
              Franchise
              <select value={team} onChange={(e) => setSelected(e.target.value)}>
                {state.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.city} {t.name}
                  </option>
                ))}
              </select>
            </label>
            {last > 0 && (
              <label>
                Three-week window ending
                <select value={through} onChange={(e) => setEndWeek(Number(e.target.value))}>
                  {Array.from({ length: last }, (_, i) => (
                    <option value={last - i} key={i}>
                      Week {last - i}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {mode === "scout" && franchise?.publicDepth?.length > 0 && through === last && (
            <TeamGuide
              key={franchise.id}
              name={franchise.city + " " + franchise.name}
              week={s?.week ?? 1}
              rows={franchise.publicDepth}
            />
          )}
          {spoilers && through > 0 ? (
            <div className="csf-shell-status">
              <p>Scouting includes results from settled weeks.</p>
              <button onClick={onReveal}>
                <Eye size={16} /> Reveal results
              </button>
            </div>
          ) : failed ? (
            <div className="csf-shell-status" role="alert">
              Couldn’t load the week’s film. <button onClick={() => void failed.refetch()}>Retry</button>
            </div>
          ) : queries.some((q) => q.isPending) ? (
            <p role="status" className="csf-shell-status">
              Opening scout packets…
            </p>
          ) : (
            <Reports
              key={team + mode}
              games={queries.flatMap((q) => q.data ?? [])}
              teamId={team}
              throughWeek={through}
              mode={mode}
              onOpenClip={onOpenClip}
              onApply={onApply}
              packet={packet}
            />
          )}
          {mode === "review" && reports?.some((r) => !r.fixtureId && r.week === through) && (
            <p className="csf-shell-status">Week {through} · Bye. Practice and recovery recorded.</p>
          )}
        </>
      )}
    </>
  );
}
