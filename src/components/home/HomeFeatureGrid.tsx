import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Bookmark, Flame, Gamepad2, Plus, Shield, TrendingUp, type LucideIcon } from "lucide-react";
import { format } from "date-fns";
import type { HomeSignals } from "@/lib/home/signals";
import { portfolioHistory, portfolioReturn, homeRelativeTime } from "@/lib/home/signals";
import { homeShortcut, type HomeUpdate } from "@/lib/home/mobileHome";
import { visibleLibraryGames } from "@/lib/gameLibraries";
import { kindMeta } from "@/lib/dailyFind";
import draftEmblem from "@/assets/draft-emblem.webp";
import nexusEmblem from "@/assets/nexus-emblem.png";
import nflEmblem from "@/assets/pickem-emblem-small.webp";
import "./homeFeatureGrid.css";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

interface FeatureTileProps {
  kind: string;
  name: string;
  to: string;
  icon: LucideIcon;
  art?: string;
  title: string;
  detail?: string;
  footer?: string;
  children?: ReactNode;
  secondary?: ReactNode;
}

function FeatureTile({ kind, name, to, icon: Icon, art, title, detail, footer, children, secondary }: FeatureTileProps) {
  return (
    <article className="home-feature-card home-panel" data-feature={kind}>
      <Link to={to} className="home-brief-link">
        <div className="home-brief-header">
          <span className="home-brief-mark" aria-hidden="true">
            {art ? <img src={art} alt="" width={28} height={28} loading="lazy" /> : <Icon size={18} />}
          </span>
          <h3>{name}</h3>
          {!secondary && <ArrowUpRight className="home-brief-arrow" size={15} aria-hidden="true" />}
        </div>
        <div className="home-brief-body">
          <strong className="home-brief-title">{title}</strong>
          {detail && <span className="home-feature-detail">{detail}</span>}
          {children}
        </div>
        {footer && <span className="home-feature-footer">{footer}</span>}
      </Link>
      {secondary}
    </article>
  );
}

export function HomeFeatureGrid({ installed, signals, updates }: {
  installed: Set<string>;
  signals?: HomeSignals;
  updates: HomeUpdate[];
}) {
  const games = visibleLibraryGames("/dh-games", slug => installed.has(slug));
  const drop = signals?.drop.data?.[0];
  const portfolio = signals?.portfolio.data;
  const session = signals?.forge.data;
  const checkpoint = signals?.checkpoint;
  const ordered = [
    "daily-find", "portfolio-wars",
    ...(checkpoint ? ["nexus-defense"] : []),
    ...(session ? ["workout-competition"] : []),
    ...(games.length ? ["dh-games"] : []),
    "workout-competition", "draft-arena", "nfl-pickem",
  ];
  const slugs = [...new Set(ordered)].filter(slug => slug === "dh-games" || installed.has(slug)).slice(0, 4);
  if (!slugs.length) return null;

  return (
    <section className="home-focus-section" aria-label="In focus">
      <div className="home-section-heading">
        <h2>In focus</h2>
        {slugs.some(slug => slug !== "daily-find") &&
          <Link to="/compete" className="home-text-link">Compete <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
      <div className="home-focus-grid">
        {slugs.map(slug => {
          if (slug === "daily-find") {
            const byline = drop && [kindMeta(drop.kind).label, drop.profiles?.display_name].filter(Boolean).join(" · ");
            return <FeatureTile key={slug} kind="drop" name="The Drop" icon={Bookmark}
              to={drop ? `/finds/${encodeURIComponent(drop.id)}` : "/finds"}
              title={drop?.title || "Browse Drops"} detail={byline}
              footer={drop ? homeRelativeTime(drop.created_at) : signals?.drop.error ? "Latest post unavailable" : undefined}
              secondary={<Link to="/finds?compose=1" aria-label="Add a Drop" className="home-brief-add"><Plus size={18} /></Link>} />;
          }
          if (slug === "portfolio-wars") {
            const change = portfolioReturn(portfolio);
            const chart = portfolio && portfolioHistory(portfolio.history);
            const date = portfolio?.valued_at && Number.isFinite(Date.parse(portfolio.valued_at))
              ? format(new Date(portfolio.valued_at), "MMM d, h:mm a") : null;
            return <FeatureTile key={slug} kind="portfolio" name="Portfolio Wars" icon={TrendingUp} to="/portfolio-wars"
              title={portfolio && change !== null ? dollars.format(portfolio.total_value) : "Open portfolio"}
              detail={portfolio && change !== null ? "Game dollars" : undefined}
              footer={date ? `As of ${date}` : signals?.portfolio.error ? "Valuation unavailable" : undefined}>
              {change !== null && <span className="home-brief-return" data-down={change < 0}>
                {`${change >= 0 ? "+" : ""}${change.toFixed(1)}% this season`}
              </span>}
              {chart && portfolio && <svg className="home-brief-trend" viewBox="0 0 132 32" preserveAspectRatio="none"
                role="img" aria-label={`Last ${chart.split(" ").length} recorded portfolio values`}>
                <polyline points={chart} />
              </svg>}
            </FeatureTile>;
          }
          if (slug === "nexus-defense" && checkpoint) {
            return <FeatureTile key={slug} kind="nexus" name="Nexus Defense" icon={Shield} art={nexusEmblem}
              to="/nexus/battle/endless" title={checkpoint.waveLabel} detail={checkpoint.missionName} footer="Resume defense" />;
          }
          if (slug === "workout-competition") {
            return <FeatureTile key={slug} kind="forge" name="FORGE" icon={Flame} to="/workouts/log"
              title={session?.title || (session ? "Workout in progress" : "Workout log")}
              footer={session ? "Resume workout" : signals?.forge.error ? "Saved session unavailable" : undefined} />;
          }
          if (slug === "dh-games") {
            return <FeatureTile key={slug} kind="games" name="DH Games" icon={Gamepad2} to="/dh-games"
              title={`${games.length} ${games.length === 1 ? "game" : "games"} installed`}
              detail={games.map(game => game.title).join(" · ")} />;
          }

          const meta = homeShortcut(slug);
          if (!meta) return null;
          const active = updates.find(row => row.section === "playing" && row.to.startsWith(meta.path + "/"));
          return <FeatureTile key={slug} kind={slug} name={meta.label} icon={meta.icon}
            art={slug === "draft-arena" ? draftEmblem : nflEmblem} to={active?.to || meta.path}
            title={active?.title || (slug === "draft-arena" ? "Browse draft rooms" : "Week’s matchups")}
            detail={active?.label} />;
        })}
      </div>
    </section>
  );
}
