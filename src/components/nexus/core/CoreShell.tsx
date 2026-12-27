import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  Crosshair,
  FlaskConical,
  Hexagon,
  Home,
  Orbit,
  Trophy,
} from "lucide-react";
import { useNexusCore } from "@/hooks/useNexusCore";
import { CoreAtmosphere, CoreCounter } from "./CoreMotion";
import { CoreCareerDialog, CoreRankCrest } from "./CoreCareer";
import { defenderRank } from "@/lib/nexus/core/career";
import "./core.css";
import "./progression.css";
import "./menus.css";
import "./game-feel.css";
import "./career.css";

export function CoreShell({ children }: { children: ReactNode }) {
  const { profile, ruleset } = useNexusCore();
  const reduced = useReducedMotion();
  const [careerOpen, setCareerOpen] = useState(false);
  const rank = defenderRank(profile?.totalWaves || 0);
  const { pathname: route, key: menuKey } = useLocation();
  const pathname = route.toLowerCase().replace(/\/+$/, "");
  const content = useRef<HTMLElement>(null);
  const battle = pathname.startsWith("/nexus/battle/");
  const home = /^\/nexus\/?$/i.test(pathname);
  useEffect(() => {
    content.current?.scrollTo({ top: 0, left: 0 });
  }, [menuKey]);
  useEffect(() => {
    if (battle) return;
    document.documentElement.classList.add("nc-menu-active");
    document.body.classList.add("nc-menu-active");
    return () => {
      document.documentElement.classList.remove("nc-menu-active");
      document.body.classList.remove("nc-menu-active");
    };
  }, [battle]);
  if (battle) return <div className="nx-mode nc-shell">{children}</div>;
  const nav = [
    { to: "/nexus", label: "Home", icon: Home, active: home },
    {
      to: "/nexus/loadout/endless",
      label: "Loadout",
      icon: Crosshair,
      active: pathname.includes("/loadout/"),
    },
    {
      to: "/nexus/research",
      label: "Lab",
      icon: FlaskConical,
      active: pathname === "/nexus/research",
    },
    {
      to: "/nexus/leaderboard",
      label: "Records",
      icon: Trophy,
      active: pathname === "/nexus/leaderboard",
    },
  ];
  return createPortal(
    <div
      className={`nx-mode nc-shell nc-game-shell ${home ? "nc-title-shell" : pathname.includes("/loadout/") ? "nc-loadout-menu nc-deck-menu" : pathname.includes("/results/") ? "nc-result-menu nc-deck-menu" : pathname === "/nexus/research" || pathname === "/nexus/leaderboard" ? "nc-deck-menu" : ""}`}
    >
      <CoreAtmosphere />
      <header className="nc-game-header">
        <Link
          to={home ? "/dh-games" : "/nexus"}
          className="nc-icon-button"
          aria-label={home ? "Exit to DH Games" : "Back to title"}
        >
          <ArrowLeft size={19} />
        </Link>
        <Link to="/nexus" className="nc-game-brand">
          <Hexagon size={19} />
          <span>NEXUS</span>
        </Link>
        <button
          className="nc-icon-button nc-career-button"
          aria-label="Open defender career"
          disabled={!profile}
          onClick={() => setCareerOpen(true)}
        >
          <CoreRankCrest level={rank.level} />
          <small>{rank.level}</small>
        </button>
        <Link
          to="/nexus/codex"
          className="nc-icon-button"
          aria-label="Field guide"
        >
          <BookOpen size={18} />
        </Link>
        <Link
          to="/nexus/research"
          className="nc-game-wallet"
          aria-label={`${profile?.credits ?? 0} credits. Open armory.`}
        >
          <Orbit size={15} />
          {profile ? <CoreCounter value={profile.credits} /> : "—"}
        </Link>
      </header>
      <MotionConfig reducedMotion="user">
        <motion.main
          className="nc-menu-content"
          ref={content}
          key={pathname}
          aria-label={home ? "Nexus title screen" : "Nexus game menu"}
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
        >
          {children}
        </motion.main>
      </MotionConfig>
      {!home && (
        <nav className="nc-game-nav" aria-label="Nexus navigation">
          {nav.map(({ to, label, icon: Icon, active }) => (
            <Link key={to} to={to} aria-current={active ? "page" : undefined}>
              {active && (
                <motion.i
                  className="nc-nav-highlight"
                  layoutId="nexus-active-menu"
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 380, damping: 30 }
                  }
                />
              )}
              <Icon size={20} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      )}
      {profile && (
        <CoreCareerDialog
          profile={profile}
          ruleset={ruleset}
          open={careerOpen}
          onClose={() => setCareerOpen(false)}
        />
      )}
    </div>,
    document.body,
  );
}
