// One responsive Home composition for phones, tablets and desktop.
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Clock3,
  MessageSquare,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  SlidersHorizontal,
  Plus,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { format } from "date-fns";
import "@fontsource/instrument-serif/latin-400.css";
import clubhouseArt from "@/assets/home-clubhouse.webp";
import { cn } from "@/lib/utils";
import type { NextAction } from "@/lib/home/nextAction";
import {
  homeActivitySections,
  homeFocusSlugs,
  type HomeSection,
  type HomeUpdate,
} from "@/lib/home/mobileHome";
import type { HomeSignals } from "@/lib/home/signals";
import { homeRelativeTime } from "@/lib/home/signals";
import { keyFor, type UseQuickBarReturn } from "./useQuickBar";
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
import { FlamingoTurn } from "./FlamingoTurn";
import type { HomeTurn } from "@/hooks/useHomeStories";
import { PocketLaunchLink } from "./PocketLaunchLink";
import {
  activeFocus,
  defaultHomeLayout,
  visibleBlocks,
  type HomeBlock,
  type HomeLayout,
} from "@/lib/home/layout";
import type { PersonalHome } from "./useHomeLayout";
import { HomeEditor, type EditorPage } from "./HomeEditor";
import "./mobileHome.css";
import "./homeEditor.css";
import "./homeLayouts.css";

interface Props {
  displayName: string;
  clubName: string;
  clubLogoUrl?: string | null;
  installedSlugs: Set<string>;
  flamingo?: HomeTurn | null;
  actions: NextAction[];
  updates: HomeUpdate[];
  shortcuts: UseQuickBarReturn;
  personalHome?: PersonalHome;
  showCelebrations?: boolean;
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
type HomePanel = "extras" | EditorPage;

export function MobileHome(props: Props) {
  const { installedSlugs, showCelebrations, signals, shortcuts, personalHome, widgets, children } =
    props;
  const [panel, setPanel] = useState<HomePanel | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  function openPanel(page: HomePanel, trigger: HTMLButtonElement) {
    opener.current = trigger;
    setPanel(page);
  }

  // Keep the original opener when switching from extras to the editor.
  useEffect(() => {
    if (!panel && opener.current) {
      opener.current.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [panel]);
  const layout = personalHome?.layout ?? defaultHomeLayout();
  const sections = homeActivitySections(installedSlugs, showCelebrations);
  // A featured live table should never sit above “No games or stories in progress.”
  const onlyFlamingo = props.flamingo && !props.updates.some((row) => row.section === "playing");
  const tabs = SECTIONS.filter((tab) => sections.includes(tab.key) && !(tab.key === "playing" && onlyFlamingo));
  const pinned = distinctHomeShortcuts(shortcuts.pinned);
  const available = distinctHomeShortcuts(shortcuts.available);
  const hasPocket = libraryHasGames("/dh-pocket", (slug) => installedSlugs.has(slug));
  const focusOptions = homeFocusSlugs(installedSlugs, signals);
  const eligible: HomeBlock[] = ["priority", "score"];
  if (installedSlugs.has("narrative-rpg") && props.flamingo) eligible.push("flamingo");
  if (pinned.length || available.length) eligible.push("apps");
  if (tabs.length) eligible.push("activity");
  if (focusOptions.length) eligible.push("focus");
  const common = { data: props, hasPocket, tabs, eligible, focusOptions, openPanel };

  async function save(next: HomeLayout) {
    if (personalHome) await personalHome.save(next);
    else shortcuts.replace?.(next.pins);
  }

  return (
    <>
      <HomeView {...common} layout={layout} pinned={pinned} />
      <Sheet
        open={panel !== null}
        onOpenChange={(open) => {
          if (!open) setPanel(null);
        }}
      >
        {panel === "extras" ? (
          <SheetContent side="bottom" className="home-tools-sheet home-sheet">
            <SheetHeader>
              <SheetTitle>More from your club</SheetTitle>
              <SheetDescription className="sr-only">
                Home layout, club widgets and updates.
              </SheetDescription>
            </SheetHeader>
            <div className="home-sheet-scroll">
              <button
                type="button"
                className="home-layout-entry"
                onClick={() => setPanel("Layout")}
              >
                <SlidersHorizontal size={18} aria-hidden />
                Customize home
                <ChevronRight size={18} aria-hidden />
              </button>
              {widgets}
              {children}
            </div>
          </SheetContent>
        ) : (
          panel && (
            <HomeEditor
              initial={panel}
              preview={(draft, rows) => (
                <HomeView {...common} layout={draft} pinned={distinctHomeShortcuts(rows)} />
              )}
              layout={
                personalHome?.saved
                  ? layout
                  : {
                      ...layout,
                      pins: pinned.map(({ asset }) => keyFor(asset.slug)),
                    }
              }
              shortcuts={shortcuts}
              eligible={eligible}
              focusOptions={focusOptions}
              tabs={tabs}
              hasPocket={hasPocket}
              close={() => setPanel(null)}
              save={save}
            />
          )
        )}
      </Sheet>
    </>
  );
}

// Preview and Home render the same data and responsive composition. Only
// the editor owns unsaved choices. The preview mounts no extra data sources.
interface HomeViewProps {
  data: Props;
  layout: HomeLayout;
  pinned: ReturnType<typeof distinctHomeShortcuts>;
  tabs: typeof SECTIONS;
  eligible: HomeBlock[];
  focusOptions: string[];
  hasPocket: boolean;
  openPanel: (page: HomePanel, trigger: HTMLButtonElement) => void;
}

function HomeView({
  data,
  layout,
  pinned,
  tabs,
  eligible,
  focusOptions,
  hasPocket,
  openPanel,
}: HomeViewProps) {
  const {
    displayName,
    clubName,
    clubLogoUrl,
    installedSlugs,
    actions,
    updates,
    refreshing,
    error,
    onRefresh,
    signals,
    empty,
  } = data;
  const [selected, setSection] = useState<HomeSection>();
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const moreId = useId();
  const panelId = useId();
  const firstName = displayName.trim().split(/\s+/)[0];
  const greeting = firstName ? `Hey, ${firstName}.` : "Welcome home.";
  const section =
    tabs.find((tab) => tab.key === (selected ?? layout.activity))?.key ?? tabs[0]?.key;
  const current = updates.filter((row) => row.section === section);
  useEffect(() => setSection(undefined), [layout.activity]);
  useEffect(() => setShowAll(false), [section, layout.activityLimit]);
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
  const blocks = visibleBlocks(layout, eligible);
  const stacked =
    layout.columns === "auto" &&
    blocks[2] === "score" &&
    blocks.slice(0, 2).every((id) => id === "apps" || id === "priority");
  const content: Record<HomeBlock, ReactNode> = {
    flamingo: data.flamingo && <FlamingoTurn turn={data.flamingo} />,
    priority: (
      <section
        className="home-priority home-panel"
        data-urgent={!!lead && lead.priority >= 90}
        aria-label={lead ? "For you" : "Explore your club"}
      >
        <div className="home-priority-top">
          <span className="home-eyebrow">
            <ActionIcon size={15} aria-hidden="true" />
            {lead ? (lead.priority >= 90 ? "Your move" : "Up next") : "For you"}
          </span>
          {attention.length > 1 ? (
            <button
              className="home-more home-more-top"
              aria-expanded={expanded}
              aria-controls={moreId}
              onClick={() => setExpanded(!expanded)}
            >
              <span>{expanded ? "Show less" : `See ${attention.length - 1} more`}</span>
              <ChevronDown
                size={14}
                className={cn("home-disclosure-arrow", expanded && "rotate-180")}
              />
            </button>
          ) : null}
        </div>
        <Link to={lead?.to || quiet.to} className="home-next-action">
          <h2>{lead?.label || quiet.title}</h2>
          {(lead ? lead.sub : quiet.sub) && <p>{lead ? lead.sub : quiet.sub}</p>}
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
    ),
    apps: (
      <section aria-label="Your shortcuts" className="home-shortcuts-section">
        <div className="home-section-heading">
          <h2>Your apps</h2>
          <button
            aria-label="Customize shortcuts"
            className="home-text-link"
            onClick={(event) => openPanel("Shortcuts", event.currentTarget)}
          >
            <Pencil size={14} />
            Edit
          </button>
        </div>
        {pinned.length ? (
          <div className="home-shortcuts" data-count={pinned.length}>
            {pinned.map(({ asset, nav: meta, library }) => {
              const Icon = meta.icon;
              return (
                <Link to={meta.path} key={meta.path} className="home-shortcut">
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
            onClick={(event) => openPanel("Shortcuts", event.currentTarget)}
          >
            <Plus size={16} />
            Choose your favorite apps
          </button>
        )}
      </section>
    ),
    score: <HomeProgressCard signals={signals} installed={installedSlugs} onRefresh={onRefresh} />,
    activity: (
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
            style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
            aria-label="Activity views"
            role="tablist"
          >
            {tabs.map((tab, index) => (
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
                      ? (index + 1) % tabs.length
                      : event.key === "ArrowLeft"
                        ? (index + tabs.length - 1) % tabs.length
                        : event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? tabs.length - 1
                            : -1;
                  if (next < 0) return;
                  event.preventDefault();
                  setSection(tabs[next].key);
                  setShowAll(false);
                  document.getElementById(panelId + "-" + tabs[next].key)?.focus();
                }}
              >
                {tab.label}
                <span className="home-tab-count" aria-hidden="true">
                  {updates.filter((u) => u.section === tab.key).length}
                </span>
              </button>
            ))}
          </div>
          <div role="tabpanel" id={panelId} aria-labelledby={panelId + "-" + section} tabIndex={0}>
            {current.length === 0 ? (
              <div className="home-activity-empty">
                <Clock3 size={24} />
                <strong>{SECTIONS.find((tab) => tab.key === section)?.empty}</strong>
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
                {(showAll ? current : current.slice(0, layout.activityLimit)).map((row) => (
                  <li key={row.id}>
                    <Link to={row.to} className="home-activity-row">
                      <span className="home-activity-icon" data-kind={row.label}>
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
                                    row.dateOnly ? "EEE, MMM d" : "EEE, MMM d · h:mm a",
                                  )
                                : homeRelativeTime(row.at)}
                            </>
                          )}
                        </span>
                        <strong>{row.title}</strong>
                        {row.detail && <span className="home-activity-detail">{row.detail}</span>}
                      </span>
                      <ChevronRight size={16} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {current.length > layout.activityLimit && (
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
    ),
    focus: (
      <HomeFeatureGrid
        slugs={activeFocus(layout, focusOptions)}
        installed={installedSlugs}
        signals={signals}
        updates={updates}
      />
    ),
  };

  return (
    <div
      className="mobile-home home-experience"
      data-compact={layout.compact}
      data-minimal={layout.minimal}
      data-columns={layout.columns}
      data-shortcuts={layout.shortcutStyle}
      data-activity-limit={layout.activityLimit}
    >
      <header className="home-masthead">
        {layout.minimal ? (
          <h1 className="home-minimal-title">{greeting}</h1>
        ) : (
          <>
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
          </>
        )}
        <div className="home-welcome-actions">
          <MobileIconButton
            aria-label="Refresh home"
            disabled={refreshing}
            onClick={onRefresh}
            className="home-refresh"
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
          </MobileIconButton>
          <MobileIconButton
            aria-label="Club extras"
            aria-haspopup="dialog"
            title="Club extras"
            onClick={(event) => openPanel("extras", event.currentTarget)}
          >
            <MoreHorizontal className="h-5 w-5" aria-hidden />
          </MobileIconButton>
        </div>
        {!layout.minimal && (
          <div className="home-greeting">
            <p className="home-date">{format(new Date(), "EEEE, MMMM d")}</p>
            <h1>{greeting}</h1>
          </div>
        )}
        {hasPocket && layout.pocket && <PocketLaunchLink />}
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
      <div className="home-sections" data-stack={stacked}>
        {blocks.map((id) => (
          <Fragment key={id}>{content[id]}</Fragment>
        ))}
      </div>
      {!hasPocket && empty}
      <Link to="/app-requests" className="home-request-link">
        <span className="home-request-icon">
          <MessageSquarePlus size={21} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <strong className="block text-sm font-bold">Request a change</strong>
          <span className="block text-xs text-muted-foreground">
            Suggest an idea or report a bug
          </span>
        </span>
        <ArrowRight size={18} aria-hidden />
      </Link>
    </div>
  );
}
