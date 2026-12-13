import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Eye,
  Flag,
  History,
  Landmark,
  Radio,
  LockKeyhole,
  Trophy,
  Users,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Fixture, LeagueState, Team } from "@/lib/callSheet/api";
import { franchiseReadiness, resolveFranchiseDesk } from "@/lib/callSheet/franchiseSetup";
import { FranchiseMark, FranchiseHelmet } from "./FranchiseMark";
import { FirstSeasonRoute, type SeasonStop } from "./FirstSeasonRoute";
import { FranchiseEditor } from "./FranchiseEditor";
import { CrestUpload } from "./CrestArtwork";
import "./league-office.css";

interface Props {
  state: LeagueState;
  action: (name: string, data: Record<string, unknown>) => Promise<void>;
  busy: boolean;
  onCoach: (section?: "Locker room" | "Playbook" | "Call sheet" | "Practice") => void;
  onGame: (id: string) => void;
  onSeason?: (id: string) => void;
  onRefresh?: () => void;
  hideScores?: boolean;
  clubId?: string;
  guideOpen?: boolean;
  onGuideClose?: () => void;
}
type Destination = "schedule" | "standings" | "office";
type Operation = "caretaker" | "delegate" | "forfeit" | "resolveDoubleAbsence";
type Modal =
  | { kind: "new" | "join" | "cpu" | "start" | "invite" | "withdraw" | "removeCpu" }
  | { kind: "exception"; op: Operation; team: Team; game?: Fixture };

function name(team?: Team) {
  return team ? team.city + " " + team.name : "Unassigned franchise";
}
function kickoffStatus(team: Team) {
  if (team.departed) return "Coach replacement needed";
  const readiness = team.readiness;
  if (!readiness) return "Readiness unavailable";
  if (readiness.ready) return "Ready for kickoff";
  if (!readiness.rosterReady && !readiness.bookReady) return "Roster and playbook incomplete";
  return readiness.rosterReady ? "Playbook incomplete" : "Roster incomplete";
}

function fullDate(utc: string | null | undefined) {
  const value = utc ? new Date(utc) : null;
  return value && Number.isFinite(value.getTime())
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(value)
    : "";
}
function formatLabel(count: number) {
  if (count < 2) return "Awaiting franchises";
  if (count === 2) return "Six-game series";
  return count <= 8 ? "Double round robin" : "Single round robin";
}
function playoffLabel(count: number) {
  if (count < 2) return "Field pending";
  if (count === 2) return "Record wins · tied record goes to a decider";
  return count <= 5 ? "Top two advance to the final" : "Top four advance to the semifinals";
}
function weekTitle(games: Fixture[], week: number) {
  const stage = games[0]?.stage;
  return stage === "final"
    ? "Championship"
    : stage === "semifinal"
      ? "Semifinals"
      : stage === "decider"
        ? "Title decider"
        : "Week " + week;
}
function readiness(f: Fixture, t: Team, home: boolean) {
  if (f.status === "final" || f.status === "queued") return "";
  if (f.status === "preview") return "";
  return (home ? f.homeReady : f.awayReady) ? "Plan locked" : t.cpu ? "CPU seat" : "Preparing";
}

function OfficeDialog({
  title,
  description,
  children,
  close,
  afterClose,
}: {
  title: string;
  description: string;
  children: ReactNode;
  close: () => void;
  afterClose?: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="csf-office-dialog"
        onCloseAutoFocus={
          afterClose &&
          ((event) => {
            event.preventDefault();
            afterClose();
          })
        }
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function SeasonForm({
  number,
  busy,
  save,
}: {
  number: number;
  busy: boolean;
  save: (v: Record<string, unknown>) => Promise<void>;
}) {
  const [title, setTitle] = useState("Season " + number);
  const [hours, setHours] = useState(0);
  return (
    <form
      className="csf-office-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim() && !busy) void save({ name: title.trim(), deadlineHours: hours });
      }}
    >
      <label>
        Season name
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={64} required />
      </label>
      <fieldset className="csf-choice-row">
        <legend>Weekly plan window</legend>
        <div>
          {[0, 24, 72, 168].map((n) => (
            <button
              type="button"
              key={n}
              className="csf-chip"
              aria-pressed={hours === n}
              onClick={() => setHours(n)}
            >
              {n ? n / 24 + " day" + (n === 24 ? "" : "s") : "Coach-paced"}
            </button>
          ))}
        </div>
      </fieldset>
      <p>
        {hours
          ? "Once the window ends, an available fallback plan can be locked for an absent coach. The commissioner can settle an unplayed matchup under the absence rules."
          : "Each matchup kicks off as soon as both coaches lock their plans."}
      </p>
      <button className="csf-primary" disabled={!title.trim() || busy}>
        Open enrollment
        <ArrowRight size={16} />
      </button>
    </form>
  );
}

function ExceptionForm({
  op,
  team,
  opponent,
  coaches,
  busy,
  save,
}: {
  op: Operation;
  team: Team;
  opponent?: Team;
  coaches: { id: string; name: string }[];
  busy: boolean;
  save: (data: Record<string, unknown>) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [replacement, setReplacement] = useState("");
  const valid = reason.trim().length >= 4 && (op !== "delegate" || !!replacement);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid && !busy)
      void save({ reason: reason.trim(), ...(op === "delegate" ? { userId: replacement } : {}) });
  }
  return (
    <form className="csf-office-form" onSubmit={submit}>
      <div className="csf-team-line">
        <FranchiseMark team={team} size={36} />
        <strong>
          {name(team)}
          {opponent && " vs. " + name(opponent)}
        </strong>
      </div>
      {op === "delegate" && (
        <label>
          New coach
          <select value={replacement} onChange={(e) => setReplacement(e.target.value)} required>
            <option value="">Choose an eligible member</option>
            {coaches.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Reason for the league record
        <textarea
          required
          minLength={4}
          maxLength={240}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <button
        className={op === "forfeit" || op === "resolveDoubleAbsence" ? "csf-warning" : "csf-primary"}
        disabled={!valid || busy}
      >
        {op === "resolveDoubleAbsence"
          ? "Confirm double absence"
          : op === "forfeit"
            ? "Confirm forfeit"
            : op === "caretaker"
              ? "Lock fallback plan"
              : "Confirm coaching handoff"}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}

function FormatSheet({ state }: { state: LeagueState }) {
  const { season, teams, fixtures } = state;
  const weeks = new Set(fixtures.filter((f) => f.stage === "regular").map((f) => f.week)).size;
  const homeCounts = teams.map(
    (t) => fixtures.filter((f) => f.stage === "regular" && f.homeId === t.id).length,
  );
  const homeRange =
    homeCounts.length && weeks
      ? Math.min(...homeCounts) +
        (Math.min(...homeCounts) === Math.max(...homeCounts) ? "" : "–" + Math.max(...homeCounts))
      : "—";
  return (
    <div className="csf-format">
      <h4>{formatLabel(teams.length)}</h4>
      <dl>
        <div>
          <dt>Teams</dt>
          <dd>{teams.length}</dd>
        </div>
        <div>
          <dt>Season</dt>
          <dd>
            {weeks || "—"} <small>wk</small>
          </dd>
        </div>
        <div>
          <dt>Home dates</dt>
          <dd>{homeRange}</dd>
        </div>
      </dl>
      <p>
        {playoffLabel(teams.length)}
        {teams.length > 2 && teams.length % 2 === 1 ? " · Rotating byes" : ""}
      </p>
      <p>
        {season?.deadlineHours
          ? "Plans due every " + season.deadlineHours + " hours. Absent teams may receive a fallback plan."
          : "Coach-paced. The next week opens after every matchup finishes."}
      </p>
    </div>
  );
}

function ProgramArt({ home, visitor, team }: { home?: Team; visitor?: Team; team?: Team }) {
  if (home && visitor)
    return (
      <div
        className="csf-program-art csf-program-duel"
        role="img"
        aria-label={visitor.city + " " + visitor.name + " at " + home.city + " " + home.name}
      >
        <span className="csf-program-kit csf-road-kit">
          <FranchiseHelmet team={visitor} away />
          <b>{visitor.abbr}</b>
        </span>
        <span className="csf-program-divider" aria-hidden="true">
          @
        </span>
        <span className="csf-program-kit csf-home-kit">
          <FranchiseHelmet team={home} faceLeft />
          <b>{home.abbr}</b>
        </span>
      </div>
    );
  if (team)
    return (
      <div className="csf-program-art csf-program-solo" aria-hidden="true">
        <FranchiseHelmet team={team} />
      </div>
    );
  return (
    <div className="csf-program-art csf-program-clipboard" aria-hidden="true">
      <svg viewBox="0 0 122 108" focusable="false">
        <g transform="rotate(-9 62 53)">
          <rect x="23" y="12" width="81" height="85" rx="6" fill="#193329" stroke="#8d9b7f" strokeWidth="2" />
          <path d="M29 18h68v72H29z" fill="#d6d4b5" />
          <path d="M33 27h60m-60 15h60m-60 15h60m-60 15h60" stroke="#a7af96" strokeWidth="1" />
          <path d="M49 10h28v7H49z" fill="#8d9879" stroke="#324337" strokeWidth="2" />
          <g fill="none" stroke="#345743" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="40" cy="71" r="3" />
            <circle cx="59" cy="72" r="3" />
            <circle cx="82" cy="72" r="3" />
            <path d="M40 64V48l13-10m-6 0 6-1-1 6m7 20V32m-4 6 4-7 4 7m19 25V51l-8-6" />
          </g>
        </g>
      </svg>
    </div>
  );
}

function SeasonRail({
  state,
  weeks,
  week,
  onWeek,
}: {
  state: LeagueState;
  weeks: number[];
  week: number;
  onWeek: (value: number) => void;
}) {
  const current = state.season?.week || 0;
  const index = weeks.indexOf(week);
  const start = Math.max(0, Math.min(index - 2, weeks.length - 5));
  const shown = weeks.slice(start, start + 5);
  const enrollment = state.season?.status === "enrollment",
    archived = state.season?.status === "archived";
  const settled = archived ? weeks.length : weeks.filter((w) => w < current).length;
  return (
    <div className="csf-season-rail">
      <div className="csf-season-ledger">
        <span>{enrollment ? "Proposed schedule" : "Season progress"}</span>
        <strong>
          {enrollment ? weeks.length + " weeks" : settled + " / " + weeks.length + " weeks settled"}
        </strong>
      </div>
      <div
        className="csf-yard-meter"
        role="meter"
        aria-label="Settled weeks"
        aria-valuenow={settled}
        aria-valuemin={0}
        aria-valuemax={weeks.length}
      >
        {weeks.map((w) => (
          <i
            key={w}
            data-settled={archived || w < current}
            data-live={!enrollment && !archived && w === current}
          />
        ))}
      </div>
      <div className="csf-week-keys" role="group" aria-label="Jump to week">
        {shown.map((w) => {
          const fixtures = state.fixtures.filter((f) => f.week === w);
          const own = state.myTeamId,
            game = own ? fixtures.find((f) => f.homeId === own || f.awayId === own) : undefined;
          const rival = game
            ? state.teams.find((t) => t.id === (game.homeId === own ? game.awayId : game.homeId))
            : null;
          const stage = fixtures[0]?.stage;
          // Advance only from public schedule state. The rail never includes a result, seed or score.
          const sub =
            stage === "final" || stage === "decider"
              ? "Title"
              : stage === "semifinal"
                ? "Semi"
                : rival
                  ? (game?.homeId === own ? "vs " : "@ ") + rival.abbr
                  : own
                    ? "Bye"
                    : fixtures.length + " game" + (fixtures.length === 1 ? "" : "s");
          return (
            <button
              key={w}
              type="button"
              aria-pressed={week === w}
              aria-label={"Show week " + w}
              onClick={() => onWeek(w)}
            >
              <span>WK {String(w).padStart(2, "0")}</span>
              <b>{sub}</b>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Schedule({
  state,
  hideScores,
  onGame,
}: {
  state: LeagueState;
  hideScores: boolean;
  onGame: Props["onGame"];
}) {
  const current = state.season?.week || 1;
  const scheduledWeeks = Array.from(new Set(state.fixtures.map((f) => f.week))).sort((a, b) => a - b);
  const [selection, setSelection] = useState<number | null>(null);
  const [revealedPlayoffs, setRevealedPlayoffs] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    // Ending this hidden-score session also ends each matchup's one-off reveal.
    if (!hideScores) setRevealedPlayoffs((previous) => (previous.size ? new Set<string>() : previous));
  }, [hideScores]);
  const week = scheduledWeeks.includes(selection ?? current)
    ? (selection ?? current)
    : (scheduledWeeks[0] ?? 1);
  const rows = state.fixtures.filter((f) => f.week === week);
  const teams = new Map(state.teams.map((t) => [t.id, t]));
  const byes = state.teams.filter(
    (t) =>
      rows.length && rows[0].stage === "regular" && !rows.some((f) => f.homeId === t.id || f.awayId === t.id),
  );
  const index = scheduledWeeks.indexOf(week);
  if (!scheduledWeeks.length)
    return <p className="csf-empty">The schedule preview opens when two teams enter.</p>;
  return (
    <section className="csf-paper" aria-label="Fixture schedule">
      <div className="csf-section-title">
        <div>
          <small>{state.season?.status === "enrollment" ? "Schedule preview" : "Fixture book"}</small>
          <h3>{weekTitle(rows, week)}</h3>
        </div>
        <div className="csf-stepper">
          <button
            aria-label="Previous week"
            disabled={index <= 0}
            onClick={() => setSelection(scheduledWeeks[index - 1])}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            aria-label="Next week"
            disabled={index >= scheduledWeeks.length - 1}
            onClick={() => setSelection(scheduledWeeks[index + 1])}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <SeasonRail state={state} weeks={scheduledWeeks} week={week} onWeek={setSelection} />
      <div className="csf-fixture-grid" key={week}>
        {rows.map((f) => {
          const participant =
            !!state.myTeamId && (f.homeId === state.myTeamId || f.awayId === state.myTeamId);
          if (hideScores && f.stage !== "regular" && !participant && !revealedPlayoffs.has(f.id))
            return (
              <article className="csf-fixture csf-playoff-cover" key={f.id}>
                <LockKeyhole size={17} />
                <div>
                  <b>Playoff pairing covered</b>
                  <small>Team names reveal who advanced.</small>
                </div>
                <button
                  className="csf-secondary"
                  onClick={() => setRevealedPlayoffs((old) => new Set([...old, f.id]))}
                >
                  Reveal matchup
                </button>
              </article>
            );
          const home = teams.get(f.homeId),
            away = teams.get(f.awayId);
          if (!home || !away) return null;
          const showScore = f.status === "final" && !hideScores && !f.forfeit;
          const live =
            f.status === "queued" &&
            !!f.progress &&
            (f.homeId === state.myTeamId || f.awayId === state.myTeamId);
          const film =
            live || (f.status === "final" && !f.forfeit && f.homeScore != null && f.awayScore != null);
          const bookmark = state.bookmarks?.find((b) => b.fixtureId === f.id);
          const stage =
            f.status === "preview"
              ? "Preview"
              : f.status === "final"
                ? f.forfeit
                  ? f.doubleAbsence
                    ? f.winnerId
                      ? `${teams.get(f.winnerId)?.abbr ?? "Higher seed"} advances by seed`
                      : "Administrative tie"
                    : "Forfeit"
                  : "Final"
                : f.status === "queued"
                  ? live
                    ? "Live · Q" + f.progress?.quarter
                    : "In the booth"
                  : week === current
                    ? "Plan window"
                    : "Scheduled";
          return (
            <article
              data-mine={!!state.myTeamId && (f.homeId === state.myTeamId || f.awayId === state.myTeamId)}
              className="csf-fixture"
              key={f.id || [week, home.id, away.id].join("-")}
            >
              <div className="csf-fixture-title">
                <span>
                  {home.stadium}
                  {typeof f.wind === "number"
                    ? " · " +
                      (f.wind === 0
                        ? "Calm"
                        : Math.abs(f.wind) + " mph toward " + (f.wind > 0 ? "home" : "away") + " end")
                    : ""}
                </span>
                <b data-live={live}>{stage}</b>
              </div>
              {([away, home] as const).map((t, i) => (
                <div className="csf-side" key={t.id}>
                  <FranchiseMark team={t} size={33} />
                  <div>
                    <small>
                      {i ? "Home" : "Away"}
                      {t.cpu ? " · CPU" : ""}
                    </small>
                    <strong>{name(t)}</strong>
                  </div>
                  <span>
                    {showScore
                      ? i
                        ? f.homeScore
                        : f.awayScore
                      : week === current
                        ? readiness(f, t, !!i)
                        : ""}
                  </span>
                </div>
              ))}
              {f.status === "final" && !f.forfeit && hideScores && (
                <span className="csf-score-cover">
                  <LockKeyhole size={12} />
                  Scores hidden
                </span>
              )}
              {film && (
                <button className="csf-text-button" onClick={() => onGame(f.id)}>
                  <Radio size={15} />
                  {bookmark?.sequence ? "Resume broadcast" : live ? "Watch live film" : "Watch broadcast"}
                  <ChevronRight size={14} />
                </button>
              )}
            </article>
          );
        })}
      </div>
      {byes.map((t) => (
        <div className="csf-bye" key={t.id}>
          <Flag size={15} />
          <span>
            {name(t)} <b>· Bye</b>
          </span>
        </div>
      ))}
    </section>
  );
}

function TableView({ state, hideScores }: { state: LeagueState; hideScores: boolean }) {
  const [revealed, setRevealed] = useState(false);
  if (hideScores && !revealed)
    return (
      <div className="csf-paper csf-masked">
        <Eye size={22} />
        <h3>Standings are covered</h3>
        <p>The table includes results from every finished game.</p>
        <button className="csf-secondary" onClick={() => setRevealed(true)}>
          Reveal standings
        </button>
      </div>
    );
  const teams = new Map(state.teams.map((t) => [t.id, t]));
  return (
    <section className="csf-paper">
      <div className="csf-section-title">
        <h3>League table</h3>
        <Trophy size={18} />
      </div>
      <table className="csf-table">
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Franchise</th>
            <th scope="col">W</th>
            <th scope="col">L</th>
            <th scope="col">T</th>
            <th scope="col">Pct.</th>
          </tr>
        </thead>
        <tbody>
          {state.standings.map((row) => {
            const t = teams.get(row.teamId);
            if (!t) return null;
            const total = row.wins + row.losses + row.ties;
            return (
              <tr key={t.id}>
                <td>{row.rank}</td>
                <th scope="row">
                  <div>
                    <FranchiseMark team={t} size={25} />
                    <span>{t.name}</span>
                  </div>
                </th>
                <td>{row.wins}</td>
                <td>{row.losses}</td>
                <td>{row.ties}</td>
                <td>{total ? ((row.wins + row.ties / 2) / total).toFixed(3) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <details className="csf-explainer">
        <summary>How teams are ranked</summary>
        <p>
          Ties count as half a win. Matching percentages go to comparable head-to-head records, point
          difference capped at 14 per game, opponents’ win percentage, then the preseason draw.
        </p>
        {state.standings.some((row) => row.seedReason) && (
          <ul className="csf-seed-reasons">
            {state.standings
              .filter((row) => row.seedReason)
              .map((row) => (
                <li key={row.teamId}>
                  <b>
                    #{row.rank} {teams.get(row.teamId)?.abbr}
                  </b>{" "}
                  · {row.seedReason}
                </li>
              ))}
          </ul>
        )}
      </details>
    </section>
  );
}

function QueueStatus({
  game,
  blocked,
  onRecover,
}: {
  game: Fixture;
  blocked: boolean;
  onRecover: () => void;
}) {
  if (game.status !== "queued") return null;
  const job = game.job;
  if (!job) return <small className="csf-note">Waiting for the booth.</small>;
  const now = Date.now();
  const recoverable = job.leaseUntil
    ? Date.parse(job.leaseUntil) <= now
    : job.failures > 0 && !!job.retryAt && Date.parse(job.retryAt) > now;
  return (
    <div className="csf-queue-status">
      <Radio size={14} />
      <span>
        {job.quarter ? "Simulating Q" + job.quarter : "Kickoff queued"}
        {job.chunks ? " · " + job.chunks + " drives committed" : ""}
      </span>
      {recoverable && (
        <button className="csf-secondary" onClick={onRecover} disabled={blocked}>
          Resume from last drive
        </button>
      )}
    </div>
  );
}

function InviteLink({ clubId, seasonId }: { clubId?: string; seasonId: string }) {
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState(false);
  const url = new URL("/call-sheet", window.location.origin);
  if (clubId) url.searchParams.set("club", clubId);
  url.searchParams.set("season", seasonId);
  const link = url.href;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("League link copied.");
    } catch {
      setManual(true);
      setStatus("Select and copy the league link.");
    }
  }
  return (
    <div>
      <button className="csf-secondary" onClick={() => void copy()}>
        <Copy size={15} />
        Copy league link
      </button>
      {manual && (
        <input aria-label="League invitation link" readOnly value={link} onFocus={(e) => e.target.select()} />
      )}
      <span className="csf-note" role="status">
        {status}
      </span>
    </div>
  );
}

export function LeagueOffice({
  state,
  action,
  busy,
  onCoach,
  onGame,
  onSeason,
  onRefresh,
  hideScores = true,
  clubId,
  guideOpen = false,
  onGuideClose,
}: Props) {
  const [tab, setTab] = useState<Destination>("schedule");
  const [modal, setModal] = useState<Modal | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const guideAction = useRef<(() => void) | undefined>(undefined);
  const blocked = busy || sending;
  const { season, teams, myTeamId, manager } = state;
  const enrollment = season?.status === "enrollment";
  const archived = season?.status === "archived";
  const own = teams.find((t) => t.id === myTeamId);
  const full = teams.length >= 32;
  const departed = teams.some((t) => t.departed);
  const hasField = teams.length >= 2 && teams.some((t) => !t.cpu);
  const readyCount = teams.filter((t) => t.readiness?.ready && !t.departed).length;
  const canStart = hasField && readyCount === teams.length;
  const current = state.fixtures.filter((f) => f.week === season?.week && f.status !== "preview");
  const game = current.find((f) => f.homeId === myTeamId || f.awayId === myTeamId);
  const opponent = game
    ? teams.find((t) => t.id === (game.homeId === myTeamId ? game.awayId : game.homeId))
    : undefined;
  const locked = game && (game.homeId === myTeamId ? game.homeReady : game.awayReady);
  const live = game?.status === "queued" && !!game.progress;
  const film = (game?.status === "final" && !game.forfeit) || live ? game : undefined;
  const currentFinal = current.find(
    (f) => f.status === "final" && !f.forfeit && f.homeScore != null && f.awayScore != null,
  );
  const champion = teams.find((t) => t.id === season?.championId);
  const coaches = state.eligibleCoaches ?? [];
  const openSeason = state.seasons.find((s) => s.status !== "archived");
  const open = (m: Modal) => {
    setError("");
    setModal(m);
  };
  async function run(op: string, data: Record<string, unknown>) {
    if (blocked) return;
    setSending(true);
    setError("");
    try {
      await action(op, data);
      setModal(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
    } finally {
      setSending(false);
    }
  }
  const firstWeek = season?.status === "active" && season.week === 1;
  const readiness = useMemo(() => {
    if (!state.myTeamId || !own || own.cpu || own.departed || archived) return;
    const { roster, book } = resolveFranchiseDesk(state);
    return franchiseReadiness(state.myTeamId, roster, book);
  }, [state, own, archived]);
  const unfinished = readiness && !readiness.ready;
  const setup =
    !season ||
    (enrollment && (!full || !!own)) ||
    ((firstWeek || unfinished) && !!own && !archived && !game?.forfeit);
  const sheetLocked = Boolean(locked || film || game?.status === "queued");
  const visits: Partial<Record<SeasonStop, () => void>> = readiness
    ? {
        roster: () => onCoach("Locker room"),
        book: () => onCoach("Playbook"),
        ...(game && { sheet: () => onCoach("Call sheet") }),
        ...(film && { film: () => onGame(film.id) }),
      }
    : {};
  function followGuide(visit?: () => void) {
    guideAction.current = visit;
    onGuideClose?.();
  }
  const build =
    readiness && !readiness.rosterReady
      ? { label: "Build your roster", click: () => onCoach("Locker room") }
      : readiness && !readiness.bookReady
        ? { label: "Build your playbook", click: () => onCoach("Playbook") }
        : undefined;
  function ticket(): { title: string; description: string; next?: { label: string; click: () => void } } {
    const coachDesk = { label: "Open coaching desk", click: () => onCoach(game ? "Call sheet" : "Playbook") };
    if (!season)
      return {
        title: manager ? "Start your club’s first season" : "The season hasn’t opened yet",
        description: manager
          ? "You coach against other club members. Open enrollment, then build your own team."
          : "Your commissioner opens enrollment. Then you can create a franchise and coach it through the season.",
        next: manager ? { label: "Open a season", click: () => open({ kind: "new" }) } : undefined,
      };
    if (enrollment) {
      if (full && !own)
        return {
          title: "The field is full",
          description:
            "All 32 franchises are entered. You can follow the schedule and watch published games.",
          next: manager
            ? hasField
              ? { label: "Review kickoff", click: () => open({ kind: "start" }) }
              : { label: "Review franchises", click: () => setTab("office") }
            : undefined,
        };
      if (!own)
        return {
          title: state.returningTeam ? "Bring your franchise back" : "Build your franchise",
          description: state.returningTeam
            ? "Enter this season as head coach of " + name(state.returningTeam) + "."
            : "Name your team and choose its colors. Then sign your players and draw your first calls.",
          next: {
            label: state.returningTeam ? "Return with " + state.returningTeam.name : "Create your franchise",
            click: () => open({ kind: "join" }),
          },
        };
      return {
        title: "Your franchise is in",
        description: manager
          ? canStart
            ? "The field is ready. Review the schedule and publish it to open the first week."
            : departed
              ? "A coach has left the club. Open Manage league to replace them before kickoff."
              : hasField
                ? `${readyCount} of ${teams.length} teams ready. Each team needs a game-day roster and playbook.`
                : "Bring in another club coach or add a CPU opponent before kickoff."
          : build
            ? "You can build your roster and playbook while the commissioner sets the schedule."
            : "Your players and calls are ready. Visit the practice field while the commissioner sets the schedule.",
        next:
          manager && hasField && !departed
            ? { label: "Review kickoff", click: () => open({ kind: "start" }) }
            : manager && departed
              ? { label: "Review franchises", click: () => setTab("office") }
              : manager
                ? { label: "Invite a coach", click: () => open({ kind: "invite" }) }
                : (build ?? coachDesk),
      };
    }
    if (archived) {
      const title = champion && !hideScores ? champion.name + " win the title" : "Season complete";
      if (onSeason && openSeason)
        return {
          title,
          description: season.name,
          next: { label: "Go to current season", click: () => onSeason(openSeason.id) },
        };
      return {
        title,
        description: season.name,
        next: manager ? { label: "Open the next season", click: () => open({ kind: "new" }) } : undefined,
      };
    }
    if (!own)
      return {
        title: "Around the league",
        description: "Follow this week’s matchups. Coaching seats reopen next season.",
        next: currentFinal ? { label: "Watch a game", click: () => onGame(currentFinal.id) } : undefined,
      };
    if (!game) {
      if (current.some((f) => f.stage !== "regular"))
        return {
          title: "Around the postseason",
          description: "Follow the remaining teams in the fixture book.",
        };
      return {
        title: "Bye week",
        description: firstWeek
          ? "Your first week is a bye. Try the playbook now. Your call sheet opens for your first matchup."
          : "Your team has the week off. Review your roster and work on your book.",
        next: build ?? coachDesk,
      };
    }
    if (film)
      return {
        title: live ? "Live in quarter " + game.progress?.quarter : "Your game is on film",
        description: live
          ? "The latest drives are ready to watch."
          : "Watch from the first snap or pick up where you left off.",
        next: { label: live ? "Watch live film" : "Watch your game", click: () => onGame(film.id) },
      };
    if (game.forfeit)
      return {
        title: game.doubleAbsence ? "Double absence" : "Fixture settled",
        description: game.doubleAbsence
          ? game.winnerId
            ? `${name(teams.find((t) => t.id === game.winnerId))} advances as the higher seed.`
            : "Both teams receive a tie in the standings."
          : "The commissioner’s decision is in the league record.",
        next: { label: "View league record", click: () => setTab("office") },
      };
    if (game.status === "queued")
      return {
        title: "In the broadcast booth",
        description: "Both plans are locked. The broadcast opens when the first drive lands.",
      };
    if (locked)
      return {
        title: "Your plan is locked",
        description: "The game can start once both call sheets are locked.",
        next: coachDesk,
      };
    return {
      title: "Prepare for " + (opponent?.name ?? "kickoff"),
      description: build
        ? "Finish your roster and playbook before you lock the weekly sheet."
        : firstWeek
          ? "Set your opening calls and practice focus, then lock your sheet for kickoff."
          : "Week " + game.week + " · " + (game.homeId === myTeamId ? "Hosting " : "At ") + name(opponent),
      next: build ?? coachDesk,
    };
  }
  const { title, description, next } = ticket();
  const clubHighlight =
    currentFinal?.stage === "regular" ? currentFinal : current.find((f) => f.stage === "regular");
  const featured = season?.status === "active" ? (own ? game : clubHighlight) : undefined;
  const home = teams.find((t) => t.id === featured?.homeId),
    visitor = teams.find((t) => t.id === featured?.awayId);
  const emblem = archived && !hideScores ? champion : own;
  const modalError = error && (
    <p className="csf-form-error" role="alert">
      {error}
    </p>
  );
  return (
    <div className="csf-league-office">
      <section
        className={"csf-match-ticket" + (setup ? " csf-setup-ticket" : "")}
        aria-label={setup ? "First season setup" : undefined}
      >
        <div className="csf-ticket-text">
          <small>
            <i /> {season ? season.name : "League office"} ·{" "}
            {enrollment ? "Enrollment" : archived ? "Archive" : season ? "Week " + season.week : "Preseason"}
          </small>
          <h2>{title}</h2>
          <p>{description}</p>
          <div className="csf-ticket-actions">
            {next && (
              <button className="csf-primary" onClick={next.click} disabled={blocked}>
                {next.label}
                <ArrowRight size={16} />
              </button>
            )}
            {enrollment && own && manager && !hasField && !teams.some((t) => t.cpu || t.departed) && (
              <button className="csf-setup-alt" disabled={blocked} onClick={() => open({ kind: "cpu" })}>
                Add CPU opponent
              </button>
            )}
          </div>
        </div>
        <ProgramArt home={home} visitor={visitor} team={emblem} />
        {setup && (
          <FirstSeasonRoute
            readiness={readiness}
            sheetLocked={sheetLocked}
            filmReady={!!film}
            onVisit={visits}
          />
        )}
      </section>
      {guideOpen && onGuideClose && (
        <OfficeDialog
          title="First-season guide"
          description="You coach the team. Your players run the game."
          close={onGuideClose}
          afterClose={() => {
            const follow = guideAction.current;
            guideAction.current = undefined;
            if (!follow) {
              document.getElementById("csf-game-menu")?.focus();
              return;
            }
            follow();
            requestAnimationFrame(() => {
              if (!document.querySelector('[role="dialog"]')) {
                document
                  .querySelector<HTMLElement>('.csf-shell nav [aria-current="page"]')
                  ?.focus({ preventScroll: true });
              }
            });
          }}
        >
          <FirstSeasonRoute
            expanded
            readiness={readiness}
            sheetLocked={sheetLocked}
            filmReady={!!film}
            onVisit={visits}
            follow={followGuide}
          />
          <div className="csf-guide-next">
            <strong>{title}</strong>
            <p>{description}</p>
            <button className="csf-primary" disabled={blocked} onClick={() => followGuide(next?.click)}>
              {next?.label ?? "Back to league office"} <ArrowRight size={16} />
            </button>
          </div>
        </OfficeDialog>
      )}
      {season && (
        <>
          <div className="csf-office-tabs" aria-label="League office pages">
            {(
              [
                { key: "schedule", text: "Schedule", icon: CalendarDays },
                { key: "standings", text: "Standings", icon: Trophy },
                { key: "office", text: manager ? "Manage league" : "Franchises", icon: Landmark },
              ] as const
            ).map(({ key, text, icon: Icon }) => (
              <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
                <Icon size={16} />
                {text}
              </button>
            ))}
          </div>
          {tab === "schedule" && (
            <>
              <Schedule key={season.id} state={state} hideScores={hideScores} onGame={onGame} />
              {enrollment && <FormatSheet state={state} />}
            </>
          )}
          {tab === "standings" && (
            <TableView key={season.id + hideScores} state={state} hideScores={hideScores} />
          )}
          {tab === "office" && (
            <div className="csf-office-grid">
              <section className="csf-paper">
                <div className="csf-section-title">
                  <div>
                    <small>{manager ? "Commissioner desk" : "League office"}</small>
                    <h3>{season.name}</h3>
                  </div>
                  <Landmark size={20} />
                </div>
                <FormatSheet state={state} />
                {season.dueAt && <p className="csf-note">Current window closes {fullDate(season.dueAt)}.</p>}
                {enrollment && (
                  <div className="csf-actions">
                    {!full && <InviteLink clubId={clubId} seasonId={season.id} />}
                    {manager && (
                      <>
                        <button
                          className="csf-secondary"
                          disabled={blocked || full || teams.some((t) => t.cpu)}
                          onClick={() => open({ kind: "cpu" })}
                        >
                          Add CPU seat
                        </button>
                        <button
                          className="csf-primary"
                          disabled={blocked || !hasField}
                          onClick={() => open({ kind: "start" })}
                        >
                          {canStart ? "Publish season" : "Review readiness"}
                          <ArrowRight size={16} />
                        </button>
                        {!canStart && (
                          <small>
                            {departed
                              ? "Replace departed coaches before kickoff."
                              : hasField
                                ? `${readyCount} of ${teams.length} teams ready for kickoff.`
                                : "Enroll two teams, including at least one member coach."}
                          </small>
                        )}
                      </>
                    )}
                  </div>
                )}
                {!!onSeason && state.seasons.length > 1 && (
                  <label className="csf-season-select">
                    Season archive
                    <select value={season.id} onChange={(e) => onSeason(e.target.value)}>
                      {state.seasons.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} · {s.status}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </section>
              <section className="csf-paper">
                <div className="csf-section-title">
                  <h3>Franchises</h3>
                  <Users size={19} />
                </div>
                {teams.length === 0 && <p className="csf-empty">The first sideline is open.</p>}
                {teams.map((t) => (
                  <div key={t.id} className="csf-roster-team">
                    <div className="csf-team-line">
                      <FranchiseMark team={t} size={38} />
                      <div>
                        <strong>{name(t)}</strong>
                        <small>
                          {t.cpu
                            ? "CPU coach"
                            : t.departed
                              ? "Coach left the club"
                              : t.caretaker
                                ? "Caretaker"
                                : t.id === myTeamId
                                  ? "Your franchise"
                                  : t.stadium}
                        </small>
                      </div>
                    </div>
                    {enrollment && manager && <small className="csf-note">{kickoffStatus(t)}</small>}
                    {enrollment && (t.id === myTeamId || (t.cpu && manager)) && (
                      <details className="csf-explainer">
                        <summary>Team artwork</summary>
                        <CrestUpload seasonId={season.id} teamId={t.id} onRefresh={onRefresh} />
                      </details>
                    )}
                    {enrollment && t.id === myTeamId && (
                      <button
                        className="csf-text-button"
                        disabled={blocked}
                        onClick={() => open({ kind: "withdraw" })}
                      >
                        Withdraw this season
                        <ChevronRight size={14} />
                      </button>
                    )}
                    {enrollment && t.cpu && manager && (
                      <button
                        className="csf-text-button"
                        disabled={blocked}
                        onClick={() => open({ kind: "removeCpu" })}
                      >
                        Remove CPU seat
                        <ChevronRight size={14} />
                      </button>
                    )}
                    {!archived && manager && t.departed && coaches.length > 0 && (
                      <button
                        className="csf-text-button"
                        onClick={() => open({ kind: "exception", op: "delegate", team: t })}
                      >
                        Replace absent coach
                        <ChevronRight size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </section>
              {manager && season.status === "active" && (
                <section className="csf-paper">
                  <div className="csf-section-title">
                    <h3>Week management</h3>
                    <ClipboardList size={19} />
                  </div>
                  {current.map((f) => (
                    <div className="csf-game-control" key={f.id}>
                      {([true, false] as const).map((home) => {
                        const t = teams.find((team) => team.id === (home ? f.homeId : f.awayId));
                        if (!t) return null;
                        const canCare = home ? f.canCaretakeHome : f.canCaretakeAway;
                        const canForfeit = home ? f.canForfeitHome : f.canForfeitAway;
                        return (
                          <div key={t.id}>
                            <span>
                              <b>{t.abbr}</b> ·{" "}
                              {f.status === "final"
                                ? "Final"
                                : f.status === "queued"
                                  ? "Queued"
                                  : (home ? f.homeReady : f.awayReady)
                                    ? "Locked"
                                    : "Preparing"}
                            </span>
                            {canCare && (
                              <button
                                className="csf-text-button"
                                onClick={() => open({ kind: "exception", op: "caretaker", team: t, game: f })}
                              >
                                Apply fallback
                              </button>
                            )}
                            {canForfeit && (
                              <button
                                className="csf-text-button"
                                onClick={() => open({ kind: "exception", op: "forfeit", team: t, game: f })}
                              >
                                Record forfeit
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {f.canResolveDoubleAbsence && (
                        <button
                          className="csf-text-button"
                          disabled={blocked}
                          onClick={() => {
                            const home = teams.find((t) => t.id === f.homeId);
                            if (home)
                              open({ kind: "exception", op: "resolveDoubleAbsence", team: home, game: f });
                          }}
                        >
                          Resolve double absence
                        </button>
                      )}
                      <QueueStatus
                        game={f}
                        blocked={blocked}
                        onRecover={() => void run("recover", { fixtureId: f.id })}
                      />
                    </div>
                  ))}
                  <small className="csf-note">
                    Absence actions unlock for a departed coach or a missed league deadline.
                  </small>
                </section>
              )}
              <section className="csf-paper">
                <div className="csf-section-title">
                  <h3>League record</h3>
                  <History size={18} />
                </div>
                {(state.audit ?? []).length ? (
                  <ol className="csf-audit">
                    {state.audit?.map((a, i) => (
                      <li key={i}>
                        <BadgeCheck size={16} />
                        <div>
                          <strong>
                            {a.action === "resolveDoubleAbsence" || a.action === "double_absence"
                              ? "Double absence"
                              : a.action.replace(/_/g, " ")}
                          </strong>
                          <span>{a.reason}</span>
                          <small>{fullDate(a.at)}</small>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="csf-empty">No commissioner decisions recorded.</p>
                )}
              </section>
            </div>
          )}
        </>
      )}
      {!modal && modalError}
      {modal?.kind === "invite" && enrollment && (
        <OfficeDialog
          title="Invite a coach"
          description="Share this link with a club member. They can enter a franchise while enrollment is open."
          close={() => setModal(null)}
        >
          <InviteLink clubId={clubId} seasonId={season.id} />
        </OfficeDialog>
      )}
      {modal?.kind === "new" && (
        <OfficeDialog
          close={() => setModal(null)}
          title="Open enrollment"
          description="Club members can enter their franchise before you publish the fixtures."
        >
          <SeasonForm
            number={Math.max(0, ...state.seasons.map((s) => s.number)) + 1}
            busy={blocked}
            save={(data) => run("createSeason", data)}
          />
          {modalError}
        </OfficeDialog>
      )}
      {(modal?.kind === "join" || modal?.kind === "cpu") && season && (
        <OfficeDialog
          close={() => setModal(null)}
          title={
            modal.kind === "cpu"
              ? "CPU franchise"
              : state.returningTeam
                ? "Return to the sideline"
                : "Create your franchise"
          }
          description={
            modal.kind === "cpu"
              ? "An automated coach plays with the same founding budget."
              : "Your team appears on the schedule once you enter."
          }
        >
          {modal.kind === "join" && state.returningTeam ? (
            <>
              <div className="csf-team-line">
                <FranchiseMark team={state.returningTeam} />
                <strong>{name(state.returningTeam)}</strong>
              </div>
              <button
                className="csf-primary"
                disabled={blocked}
                onClick={() => void run("join", { seasonId: season.id })}
              >
                Enter this season
                <ArrowRight size={16} />
              </button>
            </>
          ) : (
            <FranchiseEditor
              opponents={teams}
              cpu={modal.kind === "cpu"}
              busy={blocked}
              onSave={(data) => run(modal.kind === "cpu" ? "cpu" : "join", { seasonId: season.id, ...data })}
            />
          )}
          {modalError}
        </OfficeDialog>
      )}
      {(modal?.kind === "withdraw" || modal?.kind === "removeCpu") && season && (
        <OfficeDialog
          title={modal.kind === "withdraw" ? "Leave this season?" : "Remove the CPU seat?"}
          description={
            modal.kind === "withdraw"
              ? "Your franchise stays in the club. You can re-enter before kickoff."
              : "This removes the CPU team from this season and updates the fixture preview."
          }
          close={() => setModal(null)}
        >
          <button
            className="csf-warning"
            disabled={blocked}
            onClick={() =>
              void run(modal.kind === "withdraw" ? "leaveEnrollment" : "removeCpu", { seasonId: season.id })
            }
          >
            {modal.kind === "withdraw" ? "Confirm withdrawal" : "Confirm removal"}
          </button>
          {modalError}
        </OfficeDialog>
      )}
      {modal?.kind === "start" && season && (
        <OfficeDialog
          title="Publish the season?"
          description="This closes enrollment and fixes the opponents and home dates for every franchise."
          close={() => setModal(null)}
        >
          <FormatSheet state={state} />
          <section className="csf-field-readiness" aria-label="Franchise readiness">
            <h3>
              Kickoff readiness{" "}
              <small>
                {readyCount}/{teams.length} ready
              </small>
            </h3>
            <ul>
              {teams.map((t) => (
                <li key={t.id}>
                  <FranchiseMark team={t} size={30} />
                  <div>
                    <strong>{name(t)}</strong>
                    <small>{kickoffStatus(t)}</small>
                  </div>
                  {t.readiness?.ready && !t.departed && <Check size={18} aria-hidden="true" />}
                </li>
              ))}
            </ul>
          </section>
          <button
            className="csf-primary"
            disabled={blocked || !canStart}
            onClick={() => void run("start", { seasonId: season.id })}
          >
            <Check size={16} />
            Publish and open week one
          </button>
          {modalError}
        </OfficeDialog>
      )}
      {modal?.kind === "exception" && season && (
        <OfficeDialog
          close={() => setModal(null)}
          title={
            modal.op === "resolveDoubleAbsence"
              ? "Resolve a double absence?"
              : modal.op === "delegate"
                ? "Replace the absent coach?"
                : modal.op === "forfeit"
                  ? "Record a forfeit?"
                  : "Use a fallback plan?"
          }
          description={
            modal.op === "resolveDoubleAbsence"
              ? modal.game?.stage === "regular"
                ? "Both teams receive a tie in the standings. No points or player statistics are awarded."
                : "The higher regular-season seed advances without a game. No points or player statistics are awarded."
              : modal.op === "delegate"
                ? "The new coach takes charge of this team for the season. The handoff is recorded."
                : modal.op === "forfeit"
                  ? "This team receives a loss. The league records the reason and creates no game film."
                  : "The absent coach’s legal fallback plan will lock for this matchup. The game is still played."
          }
        >
          <ExceptionForm
            op={modal.op}
            team={modal.team}
            opponent={
              modal.op === "resolveDoubleAbsence" ? teams.find((t) => t.id === modal.game?.awayId) : undefined
            }
            coaches={coaches.filter((c) => !teams.some((t) => t.ownerId === c.id))}
            busy={blocked}
            save={(data) =>
              run(modal.op, {
                seasonId: season.id,
                ...(modal.op !== "resolveDoubleAbsence" && { teamId: modal.team.id }),
                ...(modal.game ? { fixtureId: modal.game.id } : {}),
                ...data,
              })
            }
          />
          {modalError}
        </OfficeDialog>
      )}
    </div>
  );
}
export default LeagueOffice;
