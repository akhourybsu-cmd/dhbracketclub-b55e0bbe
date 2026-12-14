// One responsive Home composition for phones, tablets and desktop.
import { Children, useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  LayoutGrid,
  MessageSquare,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trophy,
  X,
} from "lucide-react";
import { format } from "date-fns";
import "@fontsource/instrument-serif/latin-400.css";
import clubhouseArt from "@/assets/home-clubhouse.webp";
import { cn } from "@/lib/utils";
import type { NextAction } from "@/lib/home/nextAction";
import { type HomeSection, type HomeUpdate } from "@/lib/home/mobileHome";
import type { HomeSignals } from "@/lib/home/signals";
import { homeRelativeTime } from "@/lib/home/signals";
import type { UseQuickBarReturn } from "./useQuickBar";
import { MobileIconButton } from "@/components/mobile/MobileIconButton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { HomeProgressCard } from "./HomeProgressCard";
import { HomeFeatureGrid } from "./HomeFeatureGrid";
import { libraryHasGames } from "@/lib/gameLibraries";
import { distinctHomeShortcuts } from "@/lib/home/distinctHomeShortcuts";
import { PocketLaunchLink } from "./PocketLaunchLink";
import "./mobileHome.css";

interface Props {
  displayName: string;
  clubName: string;
  clubLogoUrl?: string | null;
  installedSlugs: Set<string>;
  actions: NextAction[];
  updates: HomeUpdate[];
  shortcuts: UseQuickBarReturn;
  refreshing?: boolean;
  error?: string | null;
  onRefresh: () => void;
  signals?: HomeSignals;
  widgets?: ReactNode;
  children?: ReactNode;
  empty?: ReactNode;
}
const SECTIONS: { key: HomeSection; label: string; empty: string }[] = [
  { key: "latest", label: "Latest", empty: "No recent activity." },
  { key: "upcoming", label: "Upcoming", empty: "No upcoming events." },
  {
    key: "playing",
    label: "In progress",
    empty: "No games or stories in progress.",
  },
];
export function MobileHome({
  displayName,
  clubName,
  clubLogoUrl,
  installedSlugs,
  actions,
  updates,
  shortcuts,
  refreshing,
  error,
  onRefresh,
  signals,
  widgets,
  children,
  empty,
}: Props) {
  const [section, setSection] = useState<HomeSection>("latest"),
    [edit, setEdit] = useState(false),
    [tools, setTools] = useState(false),
    [expanded, setExpanded] = useState(false),
    [showAll, setShowAll] = useState(false);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const moreId = useId();
  const panelId = useId(),
    firstName = displayName.trim().split(/\s+/)[0];
  const pinned = distinctHomeShortcuts(shortcuts.pinned);
  const pinnedPaths = new Set(pinned.map((item) => item.nav.path));
  const available = distinctHomeShortcuts(shortcuts.available).filter(
    (item) => !pinnedPaths.has(item.nav.path),
  );
  const current = updates.filter((row) => row.section === section);
  const attention = actions.filter(
      (action) => !action.assetSlug || installedSlugs.has(action.assetSlug),
    ),
    lead = attention[0];
  const quiet = installedSlugs.has("daily-find")
    ? {
        title: "Share a Drop",
        sub: "Post a link, photo or recommendation.",
        to: "/finds?compose=1",
        icon: Bookmark,
      }
    : installedSlugs.has("chat")
      ? {
          title: "Open club chat",
          sub: undefined,
          to: "/chat",
          icon: MessageSquare,
        }
      : {
          title: "Explore your feats",
          sub: undefined,
          to: "/feats",
          icon: Trophy,
        };
  const ActionIcon = lead?.icon || quiet.icon;
  const extra = !!widgets || Children.toArray(children).length > 0;
  const hasPocket = libraryHasGames("/dh-pocket", (slug) =>
    installedSlugs.has(slug),
  );
  return (
    <div className="mobile-home home-experience">
      <header className="home-masthead">
        <img
          className="home-masthead-art"
          src={clubhouseArt}
          alt=""
          width={1440}
          height={480}
        />
        <div className="home-club-identity">
          {clubLogoUrl && failedLogo !== clubLogoUrl && (
            <img
              src={clubLogoUrl}
              alt=""
              width={28}
              height={28}
              onError={() => setFailedLogo(clubLogoUrl)}
            />
          )}
          <span>{clubName}</span>
        </div>
        <div className="home-welcome-actions">
          <MobileIconButton
            aria-label="Refresh home"
            disabled={refreshing}
            onClick={onRefresh}
            className="home-refresh"
          >
            <RefreshCw
              className={cn("h-4 w-4", refreshing && "animate-spin")}
            />
          </MobileIconButton>
          {extra && (
            <MobileIconButton
              aria-label="Club extras"
              onClick={() => setTools(true)}
            >
              <MoreHorizontal className="h-5 w-5" />
            </MobileIconButton>
          )}
        </div>
        <div className="home-greeting">
          <p className="home-date">{format(new Date(), "EEEE, MMMM d")}</p>
          <h1>{firstName ? `Hey, ${firstName}.` : "Welcome home."}</h1>
        </div>
        {hasPocket && <PocketLaunchLink />}
      </header>
      {error && (
        <div role="alert" className="home-error">
          <p>{error}</p>
          <button onClick={onRefresh}>
            Try again
            <RefreshCw size={14} />
          </button>
        </div>
      )}
      <div className="home-opening-grid">
        <section
          className="home-priority home-panel"
          data-urgent={!!lead && lead.priority >= 90}
          aria-label={lead ? "For you" : "Explore your club"}
        >
          <div className="home-priority-top">
            <span className="home-eyebrow">
              <ActionIcon size={15} aria-hidden="true" />
              {lead
                ? lead.priority >= 90
                  ? "Your move"
                  : "Up next"
                : "For you"}
            </span>
            {attention.length > 1 ? (
              <button
                className="home-more home-more-top"
                aria-expanded={expanded}
                aria-controls={moreId}
                onClick={() => setExpanded(!expanded)}
              >
                <span>
                  {expanded ? "Show less" : `See ${attention.length - 1} more`}
                </span>
                <ChevronDown
                  size={14}
                  className={cn(
                    "home-disclosure-arrow",
                    expanded && "rotate-180",
                  )}
                />
              </button>
            ) : null}
          </div>
          <Link to={lead?.to || quiet.to} className="home-next-action">
            <h2>{lead?.label || quiet.title}</h2>
            {(lead ? lead.sub : quiet.sub) && (
              <p>{lead ? lead.sub : quiet.sub}</p>
            )}
            <span className="home-next-cta" aria-hidden="true">
              <ArrowRight size={20} />
            </span>
          </Link>
          {attention.length > 1 && (
            <div className="home-extra-actions" id={moreId} hidden={!expanded}>
              {expanded &&
                attention.slice(1).map((action) => (
                  <Link key={action.id} to={action.to}>
                    <action.icon size={16} />
                    <span>
                      <strong>{action.label}</strong>
                      {action.sub && <small>{action.sub}</small>}
                    </span>
                    <ChevronRight size={15} />
                  </Link>
                ))}
            </div>
          )}
        </section>
        {(pinned.length > 0 || available.length > 0) && (
          <section
            aria-label="Your shortcuts"
            className="home-shortcuts-section"
          >
            <div className="home-section-heading">
              <h2>Your apps</h2>
              <button
                aria-label="Customize shortcuts"
                className="home-text-link"
                onClick={() => setEdit(true)}
              >
                <Pencil size={14} />
                Customize
              </button>
            </div>
            {pinned.length ? (
              <div className="home-shortcuts" data-count={pinned.length}>
                {pinned.map(({ asset, nav: meta, library }) => {
                  const Icon = meta.icon;
                  return (
                    <Link
                      to={meta.path}
                      key={meta.path}
                      className="home-shortcut"
                    >
                      <span
                        className="home-shortcut-icon"
                        data-slug={library ? meta.path.slice(1) : asset.slug}
                      >
                        <Icon size={20} aria-hidden="true" />
                      </span>
                      <span>{meta.label}</span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <button
                className="home-add-shortcuts"
                onClick={() => setEdit(true)}
              >
                <Plus size={16} />
                Choose your favorite apps
              </button>
            )}
          </section>
        )}

        <HomeProgressCard
          signals={signals}
          installed={installedSlugs}
          onRefresh={onRefresh}
        />
      </div>

      {!hasPocket && empty}
      <div className="home-club-grid">
        <section aria-label="Club activity" className="home-club-section">
          <div className="home-section-heading">
            <h2>Club activity</h2>
            {installedSlugs.has("feed") && (
              <Link to="/feed" className="home-text-link">
                Full feed
                <ArrowRight size={15} />
              </Link>
            )}
          </div>
          <div className="home-activity-surface home-panel">
            <div
              className="home-tabs"
              aria-label="Activity views"
              role="tablist"
            >
              {SECTIONS.map((tab, index) => (
                <button
                  className="home-tab"
                  key={tab.key}
                  id={panelId + "-" + tab.key}
                  role="tab"
                  aria-selected={section === tab.key}
                  aria-controls={panelId}
                  tabIndex={section === tab.key ? 0 : -1}
                  onClick={() => {
                    setSection(tab.key);
                    setShowAll(false);
                  }}
                  onKeyDown={(event) => {
                    const next =
                      event.key === "ArrowRight"
                        ? (index + 1) % 3
                        : event.key === "ArrowLeft"
                          ? (index + 2) % 3
                          : event.key === "Home"
                            ? 0
                            : event.key === "End"
                              ? 2
                              : -1;
                    if (next < 0) return;
                    event.preventDefault();
                    setSection(SECTIONS[next].key);
                    setShowAll(false);
                    document
                      .getElementById(panelId + "-" + SECTIONS[next].key)
                      ?.focus();
                  }}
                >
                  {tab.label}
                  <span className="home-tab-count" aria-hidden="true">
                    {updates.filter((u) => u.section === tab.key).length}
                  </span>
                </button>
              ))}
            </div>
            <div
              role="tabpanel"
              id={panelId}
              aria-labelledby={panelId + "-" + section}
              tabIndex={0}
            >
              {current.length === 0 ? (
                <div className="home-activity-empty">
                  <Clock3 size={24} />
                  <strong>
                    {SECTIONS.find((tab) => tab.key === section)?.empty}
                  </strong>
                  {section === "latest" && installedSlugs.has("chat") && (
                    <Link to="/chat">
                      Open club chat
                      <ArrowRight size={14} />
                    </Link>
                  )}
                  {section === "upcoming" && installedSlugs.has("events") && (
                    <Link to="/events">
                      Open calendar <ArrowRight size={14} />
                    </Link>
                  )}
                </div>
              ) : (
                <ul className="home-activity-list">
                  {(showAll ? current : current.slice(0, 5)).map((row) => (
                    <li key={row.id}>
                      <Link to={row.to} className="home-activity-row">
                        <span
                          className="home-activity-icon"
                          data-kind={row.label}
                        >
                          <row.icon size={18} />
                        </span>
                        <span className="home-activity-copy">
                          <span className="home-activity-meta">
                            {row.label}
                            {row.at && Number.isFinite(Date.parse(row.at)) && (
                              <>
                                {" "}
                                ·{" "}
                                {row.section === "upcoming"
                                  ? format(
                                      new Date(row.at),
                                      row.dateOnly
                                        ? "EEE, MMM d"
                                        : "EEE, MMM d · h:mm a",
                                    )
                                  : homeRelativeTime(row.at)}
                              </>
                            )}
                          </span>
                          <strong>{row.title}</strong>
                          {row.detail && (
                            <span className="home-activity-detail">
                              {row.detail}
                            </span>
                          )}
                        </span>
                        <ChevronRight size={16} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {current.length > 5 && (
              <button
                className="home-feed-more"
                aria-expanded={showAll}
                onClick={() => setShowAll(!showAll)}
              >
                {showAll ? "Show less" : `Show all ${current.length} updates`}
                <ChevronDown size={14} />
              </button>
            )}
          </div>
        </section>
        <HomeFeatureGrid
          installed={installedSlugs}
          signals={signals}
          updates={updates}
        />
      </div>

      <Link to="/app-requests" className="home-request-link">
        <span className="home-request-icon"><MessageSquarePlus size={21} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <strong className="block text-sm font-bold">Request a change</strong>
          <span className="block text-xs text-muted-foreground">Suggest an idea or report a bug</span>
        </span>
        <ArrowRight size={18} aria-hidden />
      </Link>

      <Sheet open={tools} onOpenChange={setTools}>
        <SheetContent side="bottom" className="home-tools-sheet home-sheet">
          <SheetHeader>
            <SheetTitle>More from your club</SheetTitle>
            <SheetDescription className="sr-only">
              Club widgets, updates and settings.
            </SheetDescription>
          </SheetHeader>
          <div className="home-sheet-scroll">
            {tools && (
              <>
                {widgets}
                {children}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
      <Sheet open={edit} onOpenChange={setEdit}>
        <SheetContent side="bottom" className="home-shortcut-sheet home-sheet">
          <SheetHeader>
            <SheetTitle>Your shortcuts</SheetTitle>
            <SheetDescription>
              Pin up to {shortcuts.max} apps. Your order stays saved for this
              club.
            </SheetDescription>
          </SheetHeader>
          <div className="home-shortcut-editor home-sheet-scroll">
            {pinned.map(({ asset, nav, library }, index) => (
              <div key={nav.path} className="home-pin-row">
                <span>{nav.label}</span>
                <MobileIconButton
                  aria-label={`Move ${library ? nav.label : asset.name} up`}
                  disabled={index === 0}
                  onClick={() => shortcuts.move(asset.slug, "up")}
                >
                  <ArrowUp size={16} />
                </MobileIconButton>
                <MobileIconButton
                  aria-label={`Move ${library ? nav.label : asset.name} down`}
                  disabled={index === pinned.length - 1}
                  onClick={() => shortcuts.move(asset.slug, "down")}
                >
                  <ArrowDown size={16} />
                </MobileIconButton>
                <MobileIconButton
                  aria-label={`Unpin ${library ? nav.label : asset.name}`}
                  onClick={() => shortcuts.unpin(asset.slug)}
                >
                  <X size={16} />
                </MobileIconButton>
              </div>
            ))}
            {available.length > 0 && (
              <p className="home-more-apps">More apps</p>
            )}
            {available.map(({ asset, nav }) => (
              <button
                key={nav.path}
                disabled={pinned.length >= shortcuts.max}
                className="home-pin-option"
                onClick={() => shortcuts.pin(asset.slug)}
              >
                <LayoutGrid size={16} />
                <span>{nav.label}</span>
                <Plus size={16} />
              </button>
            ))}
          </div>
          <div className="home-sheet-actions">
            <button onClick={shortcuts.reset}>Reset shortcuts</button>
            <button className="home-done-button" onClick={() => setEdit(false)}>
              <Check size={16} />
              Done
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
