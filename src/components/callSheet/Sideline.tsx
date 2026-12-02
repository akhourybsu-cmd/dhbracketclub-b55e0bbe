import { useState, type CSSProperties } from "react";
import { Eye, ChevronRight, Film, MapPin, Play, Radio } from "lucide-react";
import type { Fixture, Season, Team } from "@/lib/callSheet/api";
import { FranchiseHelmet, FranchiseMark } from "./FranchiseMark";
import "./matchday.css";

export function FootballMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 28" width="34" height="24" fill="none">
      <path d="M2 21C5 8 22 2 38 6c-4 15-20 20-36 15Z" fill="currentColor" />
      <g stroke="#17281d" strokeWidth="1.7" strokeLinecap="round">
        <path d="m13 16 14-6m-11 2 1.4 4m3-6 1.5 4m3-6 1.5 4" />
        <path d="m7 14 3 8m20-17 3 9" strokeWidth="2.8" />
      </g>
    </svg>
  );
}

function weekLabel(week: number, fixture?: Fixture) {
  if (fixture?.stage === "semifinal") return "Semifinals";
  if (fixture?.stage === "decider") return "Title decider";
  if (fixture?.stage === "final") return "Championship";
  return "Week " + week;
}

export function FranchiseBanner({
  team,
  season,
  fixture,
  opponent,
}: {
  team: Team;
  season: Season;
  fixture?: Fixture;
  opponent?: Team;
}) {
  const period =
    season.status === "archived"
      ? "Season complete"
      : season.status === "enrollment"
        ? "Preseason"
        : weekLabel(season.week, fixture);
  const playing = season.status === "active" && !!fixture && !!opponent;
  const isHome = fixture?.homeId === team.id;
  const venue = playing && !isHome ? opponent.stadium : team.stadium;
  return (
    <header className="csf-match-marquee" data-matchup={playing}>
      <div className="csf-match-skyline" aria-hidden="true" />
      <div className="csf-match-locator">
        <span className="csf-match-period">{period}</span>
        {venue && <span className="csf-match-venue"><MapPin size={12} aria-hidden="true" />{venue}</span>}
      </div>
      <div className="csf-match-line">
        <div className="csf-match-club">
          <FranchiseMark team={team} size={60} />
          <div>
            <span>{team.city}</span>
            <h1>{team.name}</h1>
          </div>
        </div>
        {playing ? (
          <>
            <span className="csf-match-at">{isHome ? "vs." : "at"}</span>
            <div className="csf-match-club csf-match-rival">
              <FranchiseMark team={opponent} size={60} />
              <div>
                <span>{opponent.city}</span>
                <strong>{opponent.name}</strong>
              </div>
            </div>
          </>
        ) : <div className="csf-match-helmet"><FranchiseHelmet team={team} faceLeft /></div>}
      </div>
    </header>
  );
}

export function FilmArchive({
  films,
  teams,
  week,
  hidePlayoffTeams = false,
  onWeek,
  onOpen,
}: {
  films: Fixture[];
  teams: Team[];
  week: number | null;
  hidePlayoffTeams?: boolean;
  onWeek: (week: number) => void;
  onOpen: (id: string) => void;
}) {
  const [revealedWeek, setRevealedWeek] = useState<number | null>(null);
  if (!films.length)
    return (
      <p className="csf-shell-status">
        <Film aria-hidden="true" size={20} />
        Your first reel arrives after kickoff. For a practice game, open Private exhibition in the coach desk.
      </p>
    );
  const weeks = [...new Set(films.map((fixture) => fixture.week))].sort((a, b) => b - a);
  const shown = week !== null && weeks.includes(week) ? week : weeks[0];
  const games = films.filter((game) => game.week === shown);
  const concealed = hidePlayoffTeams && games.some((f) => f.stage !== "regular") && revealedWeek !== shown;
  const teamById = new Map(teams.map((team) => [team.id, team]));
  return (
    <section className="csf-archive" aria-label="Game film by week">
      {weeks.length > 1 && (
        <div className="csf-reel-weeks" role="group" aria-label="Film week">
          {weeks.map((w) => (
            <button key={w} type="button" aria-pressed={w === shown} onClick={() => onWeek(w)}>
              {weekLabel(
                w,
                films.find((f) => f.week === w),
              )}
            </button>
          ))}
        </div>
      )}
      {concealed ? (
        <div className="csf-shell-status">
          <span>Playoff pairings reveal who advanced.</span>
          <button onClick={() => setRevealedWeek(shown)}>
            <Eye size={16} /> Show playoff teams
          </button>
        </div>
      ) : (
        <div key={shown} className="csf-reel-wall">
          {games.map((f) => {
            const away = teamById.get(f.awayId),
              home = teamById.get(f.homeId);
            const live = f.status === "queued";
            return (
              <button key={f.id} type="button" className="csf-reel-ticket csf-game-reel" data-live={live} onClick={() => onOpen(f.id)}>
                <span
                  className="csf-reel-art"
                  aria-hidden="true"
                  style={{ "--away-kit": away?.color ?? "#325441", "--home-kit": home?.color ?? "#1b3028" } as CSSProperties}
                >
                  {away && <FranchiseMark team={away} size={42} />}
                  {home && <FranchiseMark team={home} size={42} />}
                </span>
                <span className="csf-reel-caption">
                  <small>
                    WK {f.week}
                    {f.stage !== "regular" && " · " + weekLabel(f.week, f)}
                  </small>
                  <strong>
                    {away?.abbr ?? "Away"} <i>at</i> {home?.abbr ?? "Home"}
                  </strong>
                  <span>
                    {live ? <Radio size={13} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
                    {live ? "On air" : "Watch film"}
                  </span>
                </span>
                <ChevronRight className="csf-ticket-arrow" size={18} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
