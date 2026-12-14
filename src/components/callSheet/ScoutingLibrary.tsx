import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { Eye, Newspaper } from "lucide-react";
import { scoutWeek, type LeagueState } from "@/lib/callSheet/api";
import { Reports } from "./Reports";
import { TeamGuide } from "./TeamGuide";
import type { ScoutAdjustment } from "./filmData";

interface Props {
  club: string;
  member: string;
  state: LeagueState;
  spoilers: boolean;
  reportFixtureId?: string | null;
  reportTeamId?: string | null;
  reportWeek?: string | null;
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
  reportTeamId,
  reportWeek,
  onReveal,
  onOpenClip,
  onApply,
}: Props) {
  const s = state.season;
  const linked = state.fixtures.find((f) => f.id === reportFixtureId);
  const last = s ? Math.max(0, s.week - (s.status === "archived" ? 0 : 1)) : 0;
  const targetWeek = reportWeek == null ? linked?.week : Number(reportWeek);
  const targetTeam =
    reportTeamId ??
    (linked && linked.homeId !== state.myTeamId && linked.awayId !== state.myTeamId
      ? linked.homeId
      : state.myTeamId);
  const [followingLink, setFollowingLink] = useState(!!(reportFixtureId || reportWeek || reportTeamId));
  const [mode, setMode] = useState<"scout" | "review">(followingLink ? "review" : "scout");
  const [selected, setSelected] = useState(followingLink ? (targetTeam ?? "") : "");
  const [endWeek, setEndWeek] = useState<number | null>(
    targetWeek && Number.isInteger(targetWeek) && targetWeek > 0 ? targetWeek : null,
  );
  const through = Math.min(endWeek ?? last, last);
  const current = state.fixtures.find(
    (f) => f.week === s?.week && (f.homeId === state.myTeamId || f.awayId === state.myTeamId),
  );
  const opponent = current && (current.homeId === state.myTeamId ? current.awayId : current.homeId);
  const team = selected || (mode === "review" ? state.myTeamId : opponent) || state.teams[0]?.id || "";
  const franchise = state.teams.find((t) => t.id === team);
  const invalidLink =
    followingLink &&
    (!targetTeam ||
      !franchise ||
      (targetWeek != null && (!Number.isInteger(targetWeek) || targetWeek < 1 || targetWeek > last)) ||
      (reportFixtureId &&
        (!linked || linked.week !== targetWeek || (linked.homeId !== team && linked.awayId !== team))));
  const weeklyFixture =
    (followingLink && linked) ||
    state.fixtures.find((f) => f.week === through && (f.homeId === team || f.awayId === team));
  const privateReports =
    team === state.myTeamId ? (state.reports?.filter((r) => r.teamId === team) ?? []) : [];
  const weeklyReceipt = privateReports.find(
    (r) => r.week === through && r.fixtureId === (weeklyFixture?.id ?? null),
  );
  const bye = mode === "review" && !weeklyFixture && weeklyReceipt?.data.kind === "bye";
  const administrative = mode === "review" && weeklyFixture?.forfeit;
  const noReport =
    invalidLink || (mode === "review" && !weeklyFixture && !bye && (followingLink || endWeek !== null));
  const weeks = Array.from(
    { length: noReport || bye || administrative ? 0 : Math.min(3, through) },
    (_, i) => through - i,
  );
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
  const packets = new Map(
    privateReports.flatMap((r) => (r.fixtureId ? [[r.fixtureId, r.data] as const] : [])),
  );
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
          <div className="csf-scout-toolbar csf-scout-controls">
            <div className="csf-selector" role="group" aria-label="Report type">
              {(["scout", "review"] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={v === mode}
                  onClick={() => {
                    setFollowingLink(false);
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
              <select
                value={team}
                onChange={(e) => {
                  setFollowingLink(false);
                  setSelected(e.target.value);
                }}
              >
                {state.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.city} {t.name}
                  </option>
                ))}
              </select>
            </label>
            {last > 0 && (
              <label>
                {mode === "scout" ? "Through week" : "Review week"}
                <select
                  aria-label={mode === "scout" ? "Three-week window ending" : "Review window ending"}
                  value={through}
                  onChange={(e) => {
                    setFollowingLink(false);
                    setEndWeek(Number(e.target.value));
                  }}
                >
                  {Array.from({ length: last }, (_, i) => (
                    <option value={last - i} key={i}>
                      Week {last - i}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {mode === "scout" &&
            franchise &&
            (s?.status === "active" || !!franchise.publicDepth?.length) &&
            through === last && (
              <TeamGuide
                key={franchise.id + ":" + (through === 0)}
                team={franchise}
                defaultExpanded={through === 0}
                name={franchise.city + " " + franchise.name}
                week={s?.week ?? 1}
                rows={franchise.publicDepth ?? []}
              />
            )}
          {spoilers && through > 0 ? (
            <div className="csf-shell-status csf-scout-covered">
              <p>Scouting includes results from settled weeks.</p>
              <button onClick={onReveal}>
                <Eye size={16} /> Reveal results
              </button>
            </div>
          ) : noReport ? (
            <p className="csf-shell-status" role="status">
              This week has no published report for the selected franchise.
            </p>
          ) : bye ? (
            <section className="csf-shell-status" aria-label="Bye-week report">
              <h2>Week {through} · Bye week</h2>
              {typeof weeklyReceipt.data.recoveryPeriods === "number" && (
                <p>
                  {franchise?.name} · {weeklyReceipt.data.recoveryPeriods} recovery periods recorded.
                </p>
              )}
            </section>
          ) : administrative ? (
            <section className="csf-shell-status" aria-label="Administrative game report">
              <h2>Week {through} · Administrative result</h2>
              <p>
                {weeklyFixture.doubleAbsence
                  ? weeklyFixture.stage === "regular"
                    ? "Both teams were absent. The league recorded a tie."
                    : "Both teams were absent. The higher seed advanced."
                  : "The league recorded a forfeit."}
              </p>
            </section>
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
              key={team + ":" + mode + ":" + through}
              games={queries.flatMap((q) => q.data ?? [])}
              teamId={team}
              throughWeek={through}
              mode={mode}
              onOpenClip={onOpenClip}
              onApply={onApply}
              initialFixtureId={mode === "review" ? weeklyFixture?.id : undefined}
              packets={packets}
            />
          )}
        </>
      )}
    </>
  );
}
