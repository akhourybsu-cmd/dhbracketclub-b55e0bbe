import { Fragment, lazy, Suspense, useId, useMemo, useState } from "react";
import { ArrowUpRight, Play, SlidersHorizontal } from "lucide-react";
import {
  clockLabel,
  downLabel,
  drives,
  fieldPosition,
  highlights,
  isScrimmage,
  opponentName,
  otherSide,
  periodName,
  readable,
  scoutCuts,
  scoutTeam,
  successful,
} from "./filmData";
import type { Clip, FilmGame, PublicSnap, ScoutAdjustment, Side } from "./filmData";
import { measures, projectMeasure, driveMetrics } from "./statistics";
import { playerStatGroups, playerStatLabel as statLabel, v2PlayerStats } from "@/lib/callSheet/playerStats";
import { situationNames, type Situation } from "../../../supabase/functions/_shared/call-sheet/book";
import { scorebook } from "../../../supabase/functions/_shared/call-sheet/scorebook";
import { ArchiveBoard } from "./ArchiveBoard";
import "./film.css";
import "./scouting.css";

const ProbabilityPanel = lazy(() => import("./ProbabilityPanel"));

export type { FilmGame, FilmTeam, ScoutAdjustment } from "./filmData";
const teamStatGroups: Record<string, readonly string[]> = {
  ...playerStatGroups,
  situations: [
    "plays",
    "firstDowns",
    "firstDownsByPenalty",
    "thirdDownConversions",
    "thirdDownAttempts",
    "fourthDownConversions",
    "fourthDownAttempts",
    "redZoneTrips",
    "penalties",
    "penaltyYards",
  ],
};
const sides = ["away", "home"] as const;
const percent = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "—");
function TimeButton({
  snap,
  onClick,
  label,
  description = label ?? "Watch snap",
}: {
  snap: PublicSnap;
  onClick: () => void;
  label?: string;
  description?: string;
}) {
  return (
    <button
      className="csf-time-link"
      onClick={onClick}
      aria-label={`${description} · ${periodName(snap.before.period)} ${clockLabel(snap.before.clock)}`}
    >
      <Play />
      {label && <b>{label}</b>}
      {periodName(snap.before.period)} {clockLabel(snap.before.clock)}
    </button>
  );
}
export function LineScore({ game }: { game: FilmGame }) {
  const totals = useMemo(() => {
    const { quarters } = scorebook(game.events);
    return Array.from(
      { length: Math.max(4, quarters.length) },
      (_, i) => quarters[i] ?? { home: 0, away: 0 },
    );
  }, [game.events]);
  const final = game.events[game.events.length - 1]?.after;
  return (
    <div className="csf-table-wrap">
      <table className="csf-film-table csf-quarter-table" aria-label="Score by quarter">
        <thead>
          <tr>
            <th>Club</th>
            {totals.map((_, i) => (
              <th key={i}>{periodName(i + 1)}</th>
            ))}
            <th>{final?.phase === "final" ? "Final" : "Score"}</th>
          </tr>
        </thead>
        <tbody>
          {(["away", "home"] as const).map((side) => (
            <tr key={side} data-leads={!!final && final.score[side] > final.score[otherSide(side)]}>
              <th scope="row">
                <span
                  className="csf-club-stripe"
                  style={{ backgroundColor: game[side].color }}
                  aria-hidden="true"
                />
                {game[side].abbreviation}
              </th>
              {totals.map((v, i) => (
                <td key={i}>{final && i < final.period ? v[side] : "—"}</td>
              ))}
              <td>
                <b>{final?.score[side] ?? "—"}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Scorebook({
  game,
  onClip,
  includeQuarters = true,
}: {
  game: FilmGame;
  onClip: (s: PublicSnap) => void;
  includeQuarters?: boolean;
}) {
  const [forecast, setForecast] = useState(false);
  const [group, setGroup] = useState("passing"),
    [who, setWho] = useState("team"),
    [selected, setSelected] = useState<{ stat: string; side: Side } | null>(null);
  const evidenceId = useId();
  const [showAll, setShowAll] = useState(false);
  const { players, hasUnitSnaps } = useMemo(() => {
    const players = new Map<string, { side: Side; label: string; played: boolean }>();
    for (const side of sides) {
      for (const [id, name] of Object.entries(game[side].players ?? {}))
        players.set(id, { side, label: name, played: false });
    }
    let hasUnitSnaps = false;
    for (const snap of game.events) {
      for (const actor of snap.actors ?? []) {
        const name = game[actor.side].players?.[actor.id] ?? actor.position;
        players.set(actor.id, {
          side: actor.side,
          label: `#${actor.number} · ${name}`,
          played: players.get(actor.id)?.played ?? false,
        });
      }
      for (const credit of snap.credits) {
        if (!credit.player) continue;
        const player = players.get(credit.player);
        if (player) player.played ||= snap.counted;
        else
          players.set(credit.player, {
            side: credit.side,
            label: game[credit.side].players?.[credit.player] ?? credit.player.split("-").pop()!,
            played: snap.counted,
          });
        hasUnitSnaps ||= credit.stat === "offensiveSnaps" || credit.stat === "specialTeamsSnaps";
      }
    }
    return { players, hasUnitSnaps };
  }, [game]);
  const byCredit = useMemo(() => {
    const entries = new Map<string, { total: number; snaps: PublicSnap[] }>();
    for (const s of game.events) {
      for (const c of s.credits) {
        if (who !== "team" && who !== c.player) continue;
        const key = c.side + "/" + c.stat;
        const bucket = entries.get(key) ?? { total: 0, snaps: [] };
        bucket.total += c.value;
        if (bucket.snaps[bucket.snaps.length - 1] !== s) bucket.snaps.push(s);
        entries.set(key, bucket);
      }
    }
    return entries;
  }, [game.events, who]);
  const player = players.get(who);
  const statSides = player ? [player.side] : sides;
  const groups = player ? playerStatGroups : teamStatGroups;
  const stats =
    group === "all"
      ? [
          ...new Set([...(player ? ["snaps"] : []), ...[...byCredit.keys()].map((k) => k.split("/")[1])]),
        ].sort()
      : (groups[group] ?? []);
  const final = game.events.some((event) => event.after.phase === "final");
  const list = drives(game.events);
  return (
    <div className="csf-scorebook">
      {includeQuarters && <LineScore game={game} />}
      <details className="csf-film-details" onToggle={(e) => setForecast(e.currentTarget.open)}>
        <summary>Win probability & expected points</summary>
        {forecast && (
          <Suspense fallback={<p role="status">Opening the model…</p>}>
            <ProbabilityPanel game={game} onClip={onClip} />
          </Suspense>
        )}
      </details>
      <details className="csf-film-details">
        <summary>Efficiency & matchups</summary>
        {measures.map((metric) => (
          <details key={metric.key} className="csf-film-details">
            <summary>
              {metric.title} ·{" "}
              {sides.map((side) => projectMeasure(game.events, side, metric).formatted).join(" / ")}
            </summary>
            <p>{metric.definition}</p>
            {sides.map((side) => {
              const result = projectMeasure(game.events, side, metric);
              return (
                <div className="csf-report-play" key={side}>
                  <b>
                    {game[side].abbreviation} · {result.formatted}
                  </b>
                  <p>{result.n} qualifying snaps</p>
                  <div className="csf-control-row">
                    {result.clips.slice(0, 3).map((s) => (
                      <TimeButton key={s.id} snap={s} onClick={() => onClip(s)} />
                    ))}
                  </div>
                </div>
              );
            })}
          </details>
        ))}
      </details>
      <details className="csf-film-details">
        <summary>Scoring summary</summary>
        <ul className="csf-clip-list">
          {game.events
            .filter((s) => s.points > 0)
            .map((s) => (
              <li key={s.id}>
                <button onClick={() => onClip(s)}>
                  <Play />
                  <span>
                    {periodName(s.before.period)} {clockLabel(s.before.clock)}
                  </span>
                  <b>{s.commentary}</b>
                </button>
              </li>
            ))}
        </ul>
      </details>
      <details className="csf-film-details">
        <summary>
          Drive chart <span>{list.length}</span>
        </summary>
        <ul className="csf-clip-list">
          {list.map((d) => (
            <li key={d.first.id}>
              <button onClick={() => onClip(d.first)}>
                <span>
                  {game[d.first.before.offense].abbreviation} · D{d.first.driveId}
                  <small>
                    {periodName(d.first.before.period)} {clockLabel(d.first.before.clock)}
                  </small>
                </span>
                <b>
                  {fieldPosition(d.first.before)} → {fieldPosition({ ...d.first.before, yard: d.endYard })}
                  <small>
                    {d.plays} plays · {d.yards} yards · {d.result} · {clockLabel(d.seconds)}
                  </small>
                </b>
              </button>
            </li>
          ))}
        </ul>
      </details>
      <div className="csf-feed-filters">
        <label>
          Unit
          <select
            value={group}
            onChange={(e) => {
              setGroup(e.target.value as typeof group);
              setSelected(null);
            }}
          >
            {[...Object.keys(groups), "all"].map((k) => (
              <option value={k} key={k}>
                {readable(k)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Player
          <select
            value={who}
            onChange={(e) => {
              setWho(e.target.value);
              setGroup(e.target.value === "team" ? "passing" : "all");
              setSelected(null);
            }}
          >
            <option value="team">Team totals</option>
            {sides.map((side) => (
              <optgroup key={side} label={game[side].name}>
                {[...players]
                  .filter(([, p]) => p.side === side)
                  .sort(
                    ([, a], [, b]) =>
                      Number(b.played) - Number(a.played) ||
                      a.label.localeCompare(b.label, undefined, { numeric: true }),
                  )
                  .map(([id, p]) => (
                    <option key={id} value={id}>
                      {p.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      {player && !player.played && (
        <p className="csf-film-note" role="status">
          {player.label} · {final ? "Did not play" : "No counted snaps in this film yet"}
        </p>
      )}
      <table className="csf-film-table csf-credit-table">
        <caption>Official credit totals · select a number for film</caption>
        <thead>
          <tr>
            <th>Statistic</th>
            {statSides.map((side) => (
              <th key={side}>{game[side].abbreviation}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stats.map((stat) => {
            const open = selected?.stat === stat;
            const snaps = open ? (byCredit.get(selected.side + "/" + stat)?.snaps ?? []) : [];
            return (
              <Fragment key={stat}>
                <tr>
                  <th scope="row">{statLabel(stat)}</th>
                  {statSides.map((side) => {
                    const entry = byCredit.get(side + "/" + stat);
                    const active = open && selected.side === side;
                    return (
                      <td key={side}>
                        {entry ? (
                          <button
                            className="csf-stat-cell"
                            aria-expanded={active}
                            aria-controls={active ? evidenceId : undefined}
                            onClick={() => {
                              setSelected(active ? null : { side, stat });
                              setShowAll(false);
                            }}
                            aria-label={`${game[side].name}, ${statLabel(stat)}, ${entry.total}, show snaps`}
                          >
                            {entry.total}
                            <ArrowUpRight />
                          </button>
                        ) : (stat === "firstDownsByPenalty" && (game.rulesVersion ?? 1) < 5) ||
                          (v2PlayerStats.has(stat) &&
                          !hasUnitSnaps &&
                          (player || !["twoPointAttempts", "twoPointMade"].includes(stat))) ? (
                          <span aria-label="Not tracked under these rules">—</span>
                        ) : (
                          0
                        )}
                      </td>
                    );
                  })}
                </tr>
                {open && (
                  <tr className="csf-evidence-row">
                    <td colSpan={statSides.length + 1}>
                      <section id={evidenceId} aria-label="Selected statistic film">
                        <h3>
                          {game[selected.side].abbreviation} · {statLabel(stat)}{" "}
                          <small>
                            {snaps.length} {snaps.length === 1 ? "snap" : "snaps"}
                          </small>
                        </h3>
                        <div className="csf-control-row">
                          {(showAll ? snaps : snaps.slice(0, 12)).map((s) => (
                            <TimeButton key={s.id} snap={s} onClick={() => onClip(s)} />
                          ))}
                          {snaps.length > 12 && (
                            <button onClick={() => setShowAll(!showAll)}>
                              {showAll ? "Show fewer snaps" : `Show ${snaps.length - 12} more`}
                            </button>
                          )}
                        </div>
                      </section>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export interface ReportProps {
  games: FilmGame[];
  teamId: string;
  throughWeek: number;
  mode: "scout" | "review";
  onOpenClip: (gameId: string, sequence: number) => void;
  onApply?: (adjustment: ScoutAdjustment) => void;
  initialFixtureId?: string;
  packets?: ReadonlyMap<string, CoachingPacket>;
}
interface CoachingPacket {
  calls?: {
    callId: string;
    label: string;
    count: number;
    clips?: number[];
  }[];
  rules?: {
    unit: string;
    situation: string;
    playId: string;
    opportunities: number;
    fired: number;
    clips: number[];
  }[];
  adjustments?: string[];
}
export function Reports({
  games,
  teamId,
  throughWeek,
  mode,
  onOpenClip,
  onApply,
  initialFixtureId,
  packets,
}: ReportProps) {
  const [split, setSplit] = useState<"all" | "home" | "away">("all"),
    [post, setPost] = useState(() => !!games.find((g) => g.id === initialFixtureId)?.postseason),
    [fixtureId, setFixtureId] = useState(initialFixtureId);
  const settled = useMemo(
    () =>
      games.filter(
        (g) =>
          !!g.postseason === post && g.week <= throughWeek && g.events.some((s) => s.after.phase === "final"),
      ),
    [games, post, throughWeek],
  );
  const owned = settled
    .filter((g) => g.home.id === teamId || g.away.id === teamId)
    .sort((a, b) => b.week - a.week || a.id.localeCompare(b.id));
  const reference = games.find((g) => g.home.id === teamId || g.away.id === teamId);
  const team = reference && (reference.home.id === teamId ? reference.home : reference.away);
  const game = fixtureId ? owned.find((g) => g.id === fixtureId) : owned[0];
  const open = (c: Clip) => onOpenClip(c.game.id, c.snap.seq);
  const sample = owned.filter((g) => split === "all" || g[split].id === teamId).slice(0, 3);
  const weeks = sample.map((g) => g.week);
  const range = weeks.length > 1 ? `W${Math.min(...weeks)}–W${Math.max(...weeks)}` : `W${weeks[0]}`;
  return (
    <section
      className="csf-film csf-report"
      aria-label={mode === "scout" ? "Scouting packet" : "Weekly review"}
    >
      <header className="csf-film-head">
        <div>
          <span className="csf-film-tag">
            <i />
            {mode === "scout" ? "OPPONENT FILM" : "GAME EVIDENCE"}
          </span>
          <h2>{mode === "scout" ? "Scout packet" : "Weekly review"}</h2>
        </div>
        <div className="csf-film-venue">
          <b>{team?.abbreviation}</b>
          <span>
            {mode === "scout" && sample.length
              ? `${sample.length} ${sample.length === 1 ? "game" : "games"} · ${range}`
              : throughWeek
                ? `Through W${throughWeek}`
                : "Awaiting film"}
          </span>
        </div>
      </header>
      <div className="csf-feed-filters">
        <label>
          Season split
          <select
            value={post ? "post" : "regular"}
            onChange={(e) => {
              setFixtureId(undefined);
              setPost(e.target.value === "post");
            }}
          >
            <option value="regular" aria-label="Regular season">Regular</option>
            <option value="post">Postseason</option>
          </select>
        </label>
        {mode === "scout" ? (
          <label>
            Venue
            <select value={split} onChange={(e) => setSplit(e.target.value as typeof split)}>
              <option value="all">All venues</option>
              <option value="home">At home</option>
              <option value="away">On road</option>
            </select>
          </label>
        ) : (
          owned.length > 0 && (
            <label>
              Report
              <select value={game?.id ?? ""} onChange={(e) => setFixtureId(e.target.value)}>
                {owned.map((g) => (
                  <option key={g.id} value={g.id}>
                    Week {g.week} · {opponentName(g, teamId)}
                  </option>
                ))}
              </select>
            </label>
          )
        )}
      </div>
      {mode === "scout" ? (
        <>
          {sample.length ? (
            <div className="csf-tendencies">
              {scoutCuts.map((cut) => {
                const { hits, observed, misses, delta, baseHits, baseN } = scoutTeam(
                  settled,
                  teamId,
                  throughWeek,
                  cut,
                  split,
                );
                const count = observed.length;
                const rate = percent(hits.length, count);
                return (
                  <article key={cut.title} className="csf-scout-card">
                    <span className="csf-film-tag">
                      {cut.unit} · {cut.label}
                    </span>
                    <h3>{cut.title}</h3>
                    <div className="csf-fraction">
                      <strong>{rate}</strong>
                      <span>
                        {count
                          ? `${hits.length} of ${count} ${count === 1 ? "snap" : "snaps"}`
                          : "No matching snaps"}
                      </span>
                    </div>
                    {count > 0 && (
                      <div className="csf-tendency-bar" aria-hidden="true">
                        <i style={{ width: rate }} />
                        {delta !== null && <span style={{ left: percent(baseHits, baseN) }} />}
                      </div>
                    )}
                    {delta !== null && (
                      <div className="csf-league-mark">
                        <span>
                          League {percent(baseHits, baseN)} · {baseHits}/{baseN}
                        </span>
                        <b
                          title="Difference in percentage points"
                          aria-label={`${delta} percentage points versus league`}
                        >
                          {delta > 0 ? "+" : ""}
                          {delta} pp
                        </b>
                      </div>
                    )}
                    {count > 0 && count < 20 && (
                      <p>
                        {count < 8
                          ? "Too few opportunities to call a tendency."
                          : "Early evidence · fewer than 20 snaps."}
                      </p>
                    )}
                    {count > 0 && (
                      <div className="csf-control-row">
                        {hits[0] && (
                          <TimeButton snap={hits[0].snap} label="Example" onClick={() => open(hits[0])} />
                        )}
                        {misses[0] && (
                          <TimeButton
                            snap={misses[0].snap}
                            label="Counterexample"
                            onClick={() => open(misses[0])}
                          />
                        )}
                      </div>
                    )}
                    {onApply && count > 0 && (
                      <details className="csf-film-details">
                        <summary>Coaching response</summary>
                        {cut.adjustment.kind !== "fourthDown" && (
                          <p>
                            <strong>
                              {cut.adjustment.kind === "protection" ? "Six-man protection" : "Run front"}
                            </strong>{" "}
                            · {cut.label}
                          </p>
                        )}
                        <p>{cut.tradeoff}</p>
                        <button className="csf-action" onClick={() => onApply(cut.adjustment)}>
                          <SlidersHorizontal />
                          {cut.adjustment.label}
                        </button>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="csf-film-note">
              {!throughWeek
                ? "Scout film opens after the first week is published."
                : split !== "all" && owned.length
                  ? "No film for this venue. Try All venues."
                  : "No published games in this window and season split."}
            </p>
          )}
          <PersonnelScout games={sample} owner={teamId} onOpen={onOpenClip} />
        </>
      ) : game ? (
        <Review
          game={game}
          past={owned.filter((g) => g.week < game.week)}
          owner={teamId}
          packet={packets?.get(game.id)}
          onOpen={onOpenClip}
        />
      ) : (
        <p className="csf-film-note">
          No completed fixture in this split. Reports open after an official final.
        </p>
      )}
      {settled.length > 0 && <ArchiveBoard games={settled} onOpen={onOpenClip} />}
    </section>
  );
}
function Review({
  game,
  past,
  owner,
  packet,
  onOpen,
}: {
  game: FilmGame;
  past: FilmGame[];
  owner: string;
  packet?: CoachingPacket;
  onOpen: ReportProps["onOpenClip"];
}) {
  const side = game.home.id === owner ? "home" : "away",
    turn = highlights(game.events, 3);
  const unit = (unitSide: Side) => game.events.filter((s) => isScrimmage(s) && s.before.offense === unitSide);
  const attack = unit(side),
    defend = unit(otherSide(side));
  const successes = (list: PublicSnap[]) => list.filter((s) => successful(s)).length;
  const offensiveSuccesses = successes(attack);
  const allowedSuccesses = successes(defend);
  const drive = driveMetrics(game.events, side);
  const prev = past.flatMap((g) =>
    g.events.filter((s) => isScrimmage(s) && g[s.before.offense].id === owner),
  );
  return (
    <>
      <h3>
        Week {game.week} · {opponentName(game, owner)}
      </h3>
      <LineScore game={game} />
      <section className="csf-unit-review">
        <h3>Unit review</h3>
        <dl>
          <div>
            <dt>Offensive success</dt>
            <dd>{percent(offensiveSuccesses, attack.length)}</dd>
            <dd>
              {offensiveSuccesses} of {attack.length} plays
            </dd>
            {!!prev.length && (
              <dd>
                Prior {prev.length} plays · {percent(successes(prev), prev.length)}
              </dd>
            )}
          </div>
          <div>
            <dt>Success allowed</dt>
            <dd>{percent(allowedSuccesses, defend.length)}</dd>
            <dd>
              {allowedSuccesses} of {defend.length} defensive plays
            </dd>
          </div>
          <div>
            <dt>Red-zone touchdowns</dt>
            <dd>
              {drive.redTDs} / {drive.redTrips}
            </dd>
            <dd>{(game.rulesVersion ?? 1) >= 5 ? "First counted snap at their 20 or closer" : "Official trips in this game"}</dd>
          </div>
          <div>
            <dt>Three-and-outs</dt>
            <dd>
              {drive.threeAndOut} / {drive.total}
            </dd>
            <dd>Offensive series ending in a punt</dd>
          </div>
        </dl>
        <details className="csf-film-details">
          <summary>Success definition</summary>
          <p>
            A gain of 40% of the distance on first down, 60% on second or a conversion on third and fourth.
            Offensive touchdowns succeed and turnovers fail. Kneels, spikes, tries and nullified snaps are
            excluded.
          </p>
        </details>
      </section>
      <section className="csf-turning-points">
        <h3>Turning points</h3>
        {turn.map((s) => (
          <div className="csf-report-play" key={s.id}>
            <TimeButton snap={s} onClick={() => onOpen(game.id, s.seq)} />
            <b>{s.commentary}</b>
            {s.evidence?.[0] && <p>{s.evidence[0]}</p>}
          </div>
        ))}
      </section>
      {packet?.rules?.length > 0 && (
        <section>
          <h3>Did our plan show up?</h3>
          {packet.rules.map((r, i) => (
            <div className="csf-report-play" key={i}>
              <b>
                {situationNames[r.situation as Situation] ?? readable(r.situation)} · {readable(r.unit)}
              </b>
              <p>
                {r.opportunities === 0
                  ? "The situation never arose."
                  : r.fired === 0
                    ? `The call did not fire across ${r.opportunities} eligible opportunities.`
                    : `${r.fired} calls in ${r.opportunities} eligible opportunities.`}
              </p>
              {r.clips.slice(0, 2).map((seq) => {
                const s = game.events.find((e) => e.seq === seq);
                return s ? <TimeButton key={seq} snap={s} onClick={() => onOpen(game.id, seq)} /> : null;
              })}
            </div>
          ))}
        </section>
      )}
      {packet?.calls?.length > 0 && (
        <section>
          <h3>Your calls</h3>
          {packet.calls.map((c) => (
            <div className="csf-report-line" key={c.callId}>
              <b>{c.label}</b>
              <span>
                {c.count} {c.count === 1 ? "call" : "calls"}
              </span>
              {c.clips?.map((seq) => {
                const snap = game.events.find((event) => event.seq === seq);
                return snap ? (
                  <TimeButton
                    key={seq}
                    snap={snap}
                    description={c.label}
                    onClick={() => onOpen(game.id, seq)}
                  />
                ) : null;
              })}
            </div>
          ))}
          {packet.adjustments?.map((a) => (
            <p key={a}>{a}</p>
          ))}
        </section>
      )}
      <details className="csf-film-details">
        <summary>Full scorebook & drive film</summary>
        <Scorebook game={game} includeQuarters={false} onClip={(s) => onOpen(game.id, s.seq)} />
      </details>
    </>
  );
}
export default Reports;

function PersonnelScout({
  games,
  owner,
  onOpen,
}: {
  games: FilmGame[];
  owner: string;
  onOpen: ReportProps["onOpenClip"];
}) {
  if (!games.length) return null;
  const offensive: Clip[] = [],
    targets = new Map<string, { name: string; clips: Clip[] }>();
  for (const game of games)
    for (const snap of game.events) {
      if (game[snap.before.offense].id !== owner || !snap.counted) continue;
      const clip = { game, snap };
      offensive.push(clip);
      const receiver = snap.participants.target;
      if (!receiver || !snap.credits.some((c) => c.stat === "targets" && c.player === receiver)) continue;
      const individual = targets.get(receiver) ?? {
        name: game[snap.before.offense].players?.[receiver] ?? "Lead target",
        clips: [],
      };
      individual.clips.push(clip);
      targets.set(receiver, individual);
    }
  const leader = [...targets.values()].sort((a, b) => b.clips.length - a.clips.length)[0];
  const looks = [...targets.values()].reduce((sum, p) => sum + p.clips.length, 0);
  const late = offensive.filter(
    (c) =>
      [2, 4].includes(c.snap.before.period) &&
      c.snap.before.clock <= 120 &&
      isScrimmage(c.snap) &&
      Math.abs(c.snap.before.score.home - c.snap.before.score.away) <= 8,
  );
  const kicks = offensive.filter((c) =>
    c.snap.credits.some((x) => x.stat === "fieldGoalsAttempted" && x.value > 0),
  );
  const makes = kicks
    .filter((c) => c.snap.outcome === "fieldGoal")
    .sort((a, b) => a.snap.before.yard - b.snap.before.yard);
  const sample = games.length === 1 ? "1 game" : games.length + " games";
  return (
    <details className="csf-film-details">
      <summary>Personnel, kicking & the two-minute drill</summary>
      <div className="csf-report-play">
        <b>Primary target</b>
        {leader ? (
          <>
            <p>
              {leader.name} drew {leader.clips.length} of {looks} credited targets in {sample}.
            </p>
            <TimeButton
              snap={leader.clips[0].snap}
              onClick={() => onOpen(leader.clips[0].game.id, leader.clips[0].snap.seq)}
            />
          </>
        ) : (
          <p>No eligible targeted passes.</p>
        )}
      </div>
      <div className="csf-report-play">
        <b>Field-goal range</b>
        <p>
          {makes.length} makes in {kicks.length} attempts.
          {makes[0] && ` Longest make · ${117 - makes[0].snap.before.yard} yards.`}
        </p>
        {makes[0] && (
          <TimeButton snap={makes[0].snap} onClick={() => onOpen(makes[0].game.id, makes[0].snap.seq)} />
        )}
      </div>
      <div className="csf-report-play">
        <b>Final two minutes</b>
        <p>
          {late.filter((c) => successful(c.snap)).length} successful plays in {late.length} one-score snaps
          before halftime or the end of regulation.
        </p>
        {late[0] && (
          <TimeButton snap={late[0].snap} onClick={() => onOpen(late[0].game.id, late[0].snap.seq)} />
        )}
      </div>
    </details>
  );
}
