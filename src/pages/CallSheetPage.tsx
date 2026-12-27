import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookMarked,
  ChartNoAxesColumn,
  ChevronRight,
  Clapperboard,
  ClipboardList,
  Flag,
  RotateCw,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useClub } from "@/contexts/ClubContext";
import {
  filmCuts,
  recoverFixture,
  leagueAction,
  leagueState,
  loadFilm,
  type FilmReel,
  type LeagueState,
} from "@/lib/callSheet/api";
import CoachDesk, { type CoachPatch, type CoachSection } from "@/components/callSheet/CoachDesk";
import { scoutPlanPatch } from "@/lib/callSheet/scoutPlan";
import { franchiseReadiness, resolveFranchiseDesk } from "@/lib/callSheet/franchiseSetup";
import { FilmArchive, FranchiseBanner } from "@/components/callSheet/Sideline";
import { MatchdaySheet } from "@/components/callSheet/MatchdaySheet";
import { CallSheetWordmark } from "@/components/callSheet/CallSheetTitle";
import { GameMenu } from "@/components/callSheet/GameMenu";
import { CallSheetEntry } from "@/components/callSheet/CallSheetEntry";
import { KickoffOpening } from "@/components/callSheet/KickoffOpening";
import LeagueOffice from "@/components/callSheet/LeagueOffice";
import { FilmRoom } from "@/components/callSheet/FilmRoom";
import type { ScoutAdjustment } from "@/components/callSheet/filmData";
import {
  validatePlay,
  type Play,
  starterBook,
  validatePlan,
} from "../../supabase/functions/_shared/call-sheet/book";
import { SeasonStatistics } from "@/components/callSheet/SeasonStatistics";
import { PlayerProfileContext } from "@/components/callSheet/playerProfileContext";
import { SeasonRecords } from "@/components/callSheet/SeasonRecords";
import { CutShelf } from "@/components/callSheet/CutShelf";
import { PersonnelDesk } from "@/components/callSheet/PersonnelDesk";
import { ScoutingLibrary } from "@/components/callSheet/ScoutingLibrary";
import { StadiumSoundProvider } from "@/components/callSheet/StadiumSound";
import { useSheetSound } from "@/components/callSheet/useFilmSound";
import "./callSheetPage.css";

const desks = [
  { id: "office", title: "League office", compact: "Office", icon: Flag },
  { id: "plan", title: "Coach desk", compact: "Coach", icon: ClipboardList },
  { id: "report", title: "Scouting", compact: "Scout", icon: BookMarked },
  { id: "film", title: "Film room", compact: "Film", icon: Clapperboard },
  { id: "stats", title: "Stats", compact: "Stats", icon: ChartNoAxesColumn },
] as const;
type Desk = (typeof desks)[number]["id"];
const loadingMessages: Record<Desk, string> = {
  office: "Opening league office…",
  plan: "Opening coach desk…",
  report: "Opening scouting…",
  film: "Loading game film…",
  stats: "Opening franchise statistics…",
};
const workspaces: Record<CoachSection, string> = {
  "Locker room": "roster",
  Playbook: "playbook",
  "Call sheet": "sheet",
  Training: "practice",
};
// DH scrolls the body on phones. In standalone views the viewport can
// scroll instead. Reset both so a long roster never hides the next desk.
function scrollDesk(top = 0) {
  document.body.scrollTop = top;
  window.scrollTo(0, top);
}

function pref(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private browsing still supports a session. */
  }
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "The league office could not be reached.";
}
function Retry({ error, again }: { error: unknown; again: () => void }) {
  return (
    <div className="csf-shell-status" role="alert">
      <p>{message(error)}</p>
      <button onClick={again}>
        <RotateCw size={15} /> Try again
      </button>
    </div>
  );
}
export default function CallSheetPage() {
  const { user } = useAuth();
  const { club, isClubAdmin } = useClub();
  const [params] = useSearchParams();
  if (!club || !user || (params.get("club") && club.id !== params.get("club"))) {
    return (
      <main className="csf-shell">
        <div className="csf-shell-inner">
          <p className="csf-shell-status" role="alert">This league belongs to another club.</p>
          <Link className="csf-text-button" to="/dh-games">
            <ArrowLeft /> Return to DH Games
          </Link>
        </div>
      </main>
    );
  }
  return (
    <StadiumSoundProvider key={club.id + user.id}>
      <ClubSession club={club.id} member={user.id} clubName={club.name} admin={isClubAdmin} />
    </StadiumSoundProvider>
  );
}

function ClubSession({
  club,
  member,
  clubName,
  admin,
}: {
  club: string;
  member: string;
  clubName: string;
  admin: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const seasonId = params.get("season") || null;
  const requested = params.get("view");
  const view = desks.find((d) => d.id === requested)?.id ?? "office";
  const confirmSheet = useSheetSound();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const cache = useQueryClient();
  const scope = ["call-sheet", club, member, admin] as const;
  const query = useQuery({
    queryKey: [...scope, "league", seasonId],
    queryFn: ({ signal }) => leagueState(club, seasonId, signal),
    retry: 1,
    refetchInterval: (q) =>
      q.state.data?.season?.status === "active"
        ? q.state.data.fixtures.some((f) => f.status === "queued")
          ? 6000
          : 24000
        : q.state.data?.season?.status === "archived" && seasonId
          ? false
          : 30000,
  });
  const bookmarkKey = "dh:csf:" + club + ":" + member;
  const introKey = bookmarkKey + ":kickoff:v1";
  const directEntry = ["view", "season", "fixture", "snap"].some((key) => params.has(key));
  const [entry, setEntry] = useState<"check" | "office" | "replay">(() =>
    directEntry || pref(introKey) === "seen" ? "office" : "check",
  );
  const [guideOpen, setGuideOpen] = useState(false);
  const shell = useRef<HTMLElement>(null);
  const focusOffice = useRef(false);
  // The mobile dock is fixed. Opening another room must not carry a long
  // roster's scroll position into the middle of the next screen.
  const room = [view, seasonId, params.get("fixture")].join(".");
  const lastRoom = useRef(room);
  useLayoutEffect(() => {
    if (room !== lastRoom.current) {
      lastRoom.current = room;
      // The scouting desk restores its own position after watching film.
      if (view !== "report") scrollDesk();
    }
  }, [room, view]);
  const returning = !!(query.data?.myTeamId || query.data?.returningTeam);
  useLayoutEffect(() => {
    if (entry === "check" && (directEntry || returning)) setEntry("office");
    if (entry === "office" && focusOffice.current) {
      focusOffice.current = false;
      shell.current?.focus({ preventScroll: true });
      scrollDesk();
    }
  }, [entry, directEntry, returning]);
  const [spoilers, setSpoilers] = useState(() => pref(bookmarkKey + ":hide-scores") !== "false");
  const go = (next: Desk, extra: Record<string, string | null> = {}) => {
    const p = new URLSearchParams(params);
    p.set("view", next);
    if (next !== "plan") p.delete("workspace");
    p.delete("week");
    p.delete("team");
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    if (next !== "office") setGuideOpen(false);
    if (p.toString() !== params.toString()) setParams(p);
    setNotice("");
  };
  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: [...scope, "league"] });
  };
  const action = async (name: string, data: Record<string, unknown>) => {
    if (pending.current) throw new Error("A change is still saving.");
    pending.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (name === "recover") {
        const reset = await recoverFixture(club, data.fixtureId);
        setNotice(reset ? "Worker requeued." : "The worker already holds a healthy lease.");
      } else {
        const receipt = await leagueAction(club, name, data);
        if (name === "saveDesk" || name === "lock") confirmSheet();
        if (name === "createSeason" && typeof receipt.seasonId === "string")
          go("office", { season: receipt.seasonId, fixture: null, snap: null });
      }
      await refresh();
    } catch (e) {
      setNotice(message(e));
      if (name === "lock") await refresh();
      throw e;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const state = query.data;
  const setHide = (hide: boolean) => {
    setSpoilers(hide);
    store(bookmarkKey + ":hide-scores", String(hide));
  };
  if (entry === "check" && !directEntry && !state && !query.error) return <CallSheetEntry />;
  if (entry === "replay" || (entry === "check" && !directEntry && state && !returning)) {
    return (
      <main className="csf-opening-screen">
        <KickoffOpening
          clubName={clubName}
          onFinish={() => {
            store(introKey, "seen");
            focusOffice.current = true;
            setEntry("office");
          }}
        />
      </main>
    );
  }
  return (
    <main className="csf-shell" data-room={view} ref={shell} tabIndex={-1} aria-label="Call Sheet Football">
      {view === "office" && (
        <section
          className="csf-pregame"
          data-setup={!!state && (!state.season || state.season.status === "enrollment")}
        >
          <span aria-hidden="true" className="cs-stadium-rain" />
          <div className="csf-hero-copy">
            <span className="csf-eyebrow">{clubName}</span>
            <h1 aria-label="Call Sheet Football"><CallSheetWordmark /></h1>
            {state?.season && <p className="csf-hero-season">{state.season.name}</p>}
          </div>
        </section>
      )}
      <div className="csf-shell-inner">
        <nav
          className="csf-stations"
          aria-label="Football destinations"
          style={{
            "--csf-station": desks.findIndex((desk) => desk.id === view),
            "--csf-station-count": desks.length + 1,
          } as CSSProperties}
        >
          {desks.map(({ id, title, compact, icon: Icon }) => (
            <button
              key={id}
              aria-label={title}
              aria-current={view === id ? "page" : undefined}
              onClick={() => {
                if (id === view && !params.has("fixture")) scrollDesk();
                go(id, { fixture: null, snap: null });
              }}
            >
              <span className="csf-station-equipment" data-equipment={id} aria-hidden="true">
                <Icon size={20} />
              </span>
              <span className="csf-station-label" data-compact={compact}>
                <span>{title}</span>
              </span>
            </button>
          ))}
          <GameMenu
            clubName={clubName}
            hideScores={spoilers}
            onToggleScores={() => setHide(!spoilers)}
            guideAvailable={!!state}
            onGuide={() => {
              go("office", { fixture: null, snap: null });
              setGuideOpen(true);
            }}
            onReplay={() => {
              go("office", { fixture: null, snap: null });
              setGuideOpen(false);
              setEntry("replay");
            }}
          />
        </nav>
        {notice && (
          <div className="csf-shell-status" role="status">
            <span>{notice}</span>
            <button onClick={() => setNotice("")} aria-label="Dismiss message">
              ×
            </button>
          </div>
        )}
        {query.error && state && (
          <div className="csf-shell-status" role="alert">
            <span>Showing the last saved league update.</span>
            <button onClick={() => void query.refetch()}>Reconnect</button>
          </div>
        )}
        {query.error && !state ? (
          <Retry error={query.error} again={() => void query.refetch()} />
        ) : !state ? (
          <p role="status" className="csf-shell-status">
            {loadingMessages[view]}
          </p>
        ) : (
          <SessionDesk
            key={state.season?.id ?? "offseason"}
            {...{ club, member, view, state, go, action, busy, spoilers, bookmarkKey }}
            guideOpen={guideOpen}
            onGuideClose={() => setGuideOpen(false)}
            onReveal={() => setHide(false)}
            onNotice={setNotice}
            fixtureId={params.get("fixture")}
            sequence={Math.max(0, Number(params.get("snap")) || 0)}
            onRefresh={() => void refresh()}
          />
        )}
      </div>
    </main>
  );
}
interface SessionProps {
  guideOpen: boolean;
  onGuideClose: () => void;
  club: string;
  member: string;
  view: Desk;
  state: LeagueState;
  go: (view: Desk, extra?: Record<string, string | null>) => void;
  action: (name: string, data: Record<string, unknown>) => Promise<void>;
  busy: boolean;
  spoilers: boolean;
  bookmarkKey: string;
  fixtureId: string | null;
  sequence: number;
  onReveal: () => void;
  onRefresh: () => void;
  onNotice: (message: string) => void;
}
function SessionDesk({
  guideOpen,
  onGuideClose,
  club,
  member,
  view,
  state,
  go,
  action,
  busy,
  spoilers,
  fixtureId,
  sequence,
  bookmarkKey,
  onReveal,
  onRefresh,
  onNotice,
}: SessionProps) {
  const { season, myTeamId } = state;
  const [params] = useSearchParams();
  const section = (Object.keys(workspaces) as CoachSection[]).find(
    (s) => workspaces[s] === params.get("workspace"),
  );
  const openCoach = (target?: CoachSection) =>
    go("plan", { workspace: target ? workspaces[target] : null, fixture: null, snap: null });
  const [dirty, setDirty] = useState(false);
  const [archiveWeek, setArchiveWeek] = useState<number | null>(
    () => state.fixtures.find((f) => f.id === fixtureId)?.week ?? null,
  );
  const homeTeam = state.teams.find((t) => t.id === myTeamId);
  const mine = state.fixtures.find(
    (f) => f.week === season?.week && (f.homeId === myTeamId || f.awayId === myTeamId),
  );
  const opponent =
    mine && state.teams.find((team) => team.id === (mine.homeId === myTeamId ? mine.awayId : mine.homeId));
  const matchup =
    opponent && mine ? (mine.homeId === myTeamId ? "vs. " : "at ") + opponent.city + " " + opponent.name : "";
  const locked =
    !!mine && (mine.status !== "scheduled" || (mine.homeId === myTeamId ? mine.homeReady : mine.awayReady));
  const { book, plan, roster } = useMemo(() => resolveFranchiseDesk(state), [state]);
  const readiness = useMemo(
    () => (myTeamId ? franchiseReadiness(myTeamId, roster, book) : null),
    [myTeamId, roster, book],
  );
  const lockIssue = readiness?.kickoffIssue || validatePlan(plan, book)[0];
  const rev = [state.book?.revision ?? 0, state.plan?.revision ?? 0, state.roster?.revision ?? 0].join("/");
  const franchiseScope = [club, member, season?.id, myTeamId];
  if (state.franchiseResetAt) franchiseScope.push(state.franchiseResetAt);
  const franchiseDraftKey = franchiseScope.join(":");
  const draftKey = franchiseDraftKey + ":" + season?.week;
  const frozen = locked || season?.status === "archived";
  const save = async (patch: CoachPatch, base?: string | number) => {
    if (base !== undefined && String(base) !== rev)
      throw new Error("This desk changed on another device. Review the current version before saving.");
    await action("saveDesk", {
      seasonId: season?.id,
      fixtureId: mine?.id,
      bookRevision: state.book?.revision ?? 0,
      planRevision: state.plan?.revision ?? 0,
      rosterRevision: state.roster?.revision ?? 0,
      ...patch,
    });
  };
  const films = state.fixtures
    .filter(
      (f) =>
        !f.forfeit &&
        (f.status === "final" || f.status === "queued") &&
        (f.week < (season?.week ?? 0) ||
          season?.status === "archived" ||
          f.homeId === myTeamId ||
          f.awayId === myTeamId),
    )
    .sort((a, b) => b.week - a.week);
  const fixture = films.find((f) => f.id === fixtureId);
  const cache = useQueryClient();
  const filmScope = ["call-sheet", club, member, "film", fixture?.id, myTeamId];
  const filmKey = [...filmScope, fixture?.status];
  const queuedReel =
    fixture?.status === "final" ? cache.getQueryData<FilmReel>([...filmScope, "queued"]) : undefined;
  const film = useQuery({
    queryKey: filmKey,
    enabled: view === "film" && !!fixture,
    queryFn: ({ signal }) =>
      loadFilm(club, fixture!, state.teams, signal, cache.getQueryData<FilmReel>(filmKey) ?? queuedReel, (packet) => {
        if (!signal.aborted) cache.setQueryData(filmKey, packet);
      }),
    placeholderData: queuedReel,
    staleTime: fixture?.status === "final" ? Infinity : 3000,
    refetchInterval: fixture?.status === "queued" ? 8000 : false,
    retry: 1,
  });
  const [scoutOrigin, setScoutOrigin] = useState<Record<"fixture" | "week" | "team", string | null> | null>(null);
  const keepScout = !!scoutOrigin;
  const reportLink = view === "film" && scoutOrigin ? scoutOrigin : {
    fixture: fixtureId,
    week: params.get("week"),
    team: params.get("team"),
  };
  const scoutScroll = useRef(0);
  const locationKey = view + ":" + (view === "film" ? (fixtureId ?? "") : "");
  const previousLocation = useRef(locationKey);
  useLayoutEffect(() => {
    if (previousLocation.current === locationKey) return;
    previousLocation.current = locationKey;
    scrollDesk(view === "report" && keepScout ? scoutScroll.current : 0);
    if (view !== "report" && view !== "film") setScoutOrigin(null);
  }, [view, locationKey, keepScout]);
  const openFilm = (id: string, snap?: number, filmSeason = season?.id) => {
    const opened = state.fixtures.find((f) => f.id === id);
    if (opened) setArchiveWeek(opened.week);
    if (view === "report") {
      setScoutOrigin(reportLink);
      scoutScroll.current = document.body.scrollTop || window.scrollY;
    }
    go("film", { fixture: id, season: filmSeason ?? null, snap: snap ? String(snap) : null });
  };

  const cutsKey = ["call-sheet", club, member, "cuts", season?.id, fixtureId];
  const cuts = useQuery({
    queryKey: cutsKey,
    queryFn: () => filmCuts(club, season!.id, fixtureId),
    enabled: view === "film" && !!season,
    staleTime: 20000,
  });
  const saveCut = async (seq: number, caption?: string) => {
    if (!fixture || !season) return;
    try {
      const result = await filmCuts(club, season.id, fixture.id, seq, caption);
      cache.setQueryData(cutsKey, result);
      await cache.invalidateQueries({ queryKey: ["call-sheet", club, member, "cuts", season.id, null] });
    } catch (e) {
      onNotice(message(e));
      throw e;
    }
  };
  const cloneCall = async (id: string) => {
    const frozenCall = film.data?.game.designs?.[id] as Play | undefined;
    const call =
      frozenCall?.id === id && validatePlay(frozenCall).length === 0
        ? frozenCall
        : film.data?.game.starterVersion === 1
          ? starterBook().plays.find((p) => p.id === id)
          : undefined;
    if (!call) {
      onNotice("The original play could not be loaded from this reel.");
      return;
    }
    try {
      await save({
        book: {
          ...book,
          plays: [
            ...book.plays,
            {
              ...call,
              id: "custom-" + crypto.randomUUID(),
              name: call.name.slice(0, 27) + " II",
              revision: 1,
            },
          ],
        },
      });
      openCoach("Playbook");
      onNotice("Variation added to your playbook.");
    } catch (e) {
      onNotice(message(e));
    }
  };
  const progress = state.bookmarks?.find((b) => b.fixtureId === fixtureId);
  const progressKey = bookmarkKey + ":watch:" + fixtureId;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const nextBookmark = useRef<() => void>();
  const flushBookmark = useCallback(() => {
    clearTimeout(timer.current);
    const write = nextBookmark.current;
    nextBookmark.current = undefined;
    write?.();
  }, []);
  useLayoutEffect(() => flushBookmark, [flushBookmark, club, fixtureId, view]);
  const record = useCallback(
    (seq: number) => {
      if (!fixtureId) return;
      store(progressKey, String(seq));
      clearTimeout(timer.current);
      nextBookmark.current = () => {
        void leagueAction(club, "bookmark", { fixtureId, sequence: seq, spoilerSafe: spoilers }).catch((e) =>
          onNotice("Saved on this device. " + message(e)),
        );
      };
      timer.current = setTimeout(flushBookmark, 500);
    },
    [club, fixtureId, progressKey, spoilers, onNotice, flushBookmark],
  );
  const apply = async (adjustment: ScoutAdjustment) => {
    if (!mine || frozen || !season || dirty) return;
    try {
      if (adjustment.kind === "fourthDown") {
        openCoach("Call sheet");
        return;
      }
      await save(scoutPlanPatch(adjustment.kind, book, plan));
      openCoach("Call sheet");
      onNotice("Scout adjustment saved to your draft.");
    } catch (e) {
      onNotice(message(e));
    }
  };
  const renderDesk = () => {
    if (view === "report") return null;
    if (view === "office" || view === "stats")
      return (
        <>
          {view === "office" && (
            <LeagueOffice
              clubId={club}
              guideOpen={guideOpen}
              onGuideClose={onGuideClose}
              state={state}
              busy={busy}
              action={action}
              onCoach={openCoach}
              onGame={openFilm}
              onSeason={(id) => go("office", { season: id, fixture: null, snap: null })}
              onRefresh={onRefresh}
              hideScores={spoilers}
            />
          )}
          {view === "stats" && !season && (
            <div className="csf-shell-status">
              <p>Franchise statistics open when the league starts its first season.</p>
              <button onClick={() => go("office")}>
                League office <ChevronRight size={16} />
              </button>
            </div>
          )}
          <SeasonStatistics
            fullPage={view === "stats"}
            clubId={club}
            memberId={member}
            state={state}
            hidden={spoilers}
            reveal={onReveal}
            onOpen={(fixture, season, snap) => openFilm(fixture, snap ?? 1, season)}
          />
          {view === "office" && !spoilers && <SeasonRecords {...{ club, member, state }} onOpen={openFilm} />}
        </>
      );
    if (view === "plan")
      return homeTeam && season ? (
        <>
          <FranchiseBanner
            team={homeTeam}
            season={season}
            fixture={mine}
            opponent={spoilers && locked && mine?.stage !== "regular" ? undefined : opponent}
          />
          {season.status === "active" && (
            <MatchdaySheet
              fixture={mine}
              revision={rev}
              issue={lockIssue}
              {...{ locked, dirty, busy, matchup }}
              onWatch={openFilm}
              onReopen={(id) => action("reopen", { fixtureId: id })}
              onLock={(id) =>
                action("lock", {
                  fixtureId: id,
                  revision: state.plan?.revision ?? 0,
                  bookRevision: state.book?.revision ?? 0,
                  rosterRevision: state.roster?.revision ?? 0,
                  data: plan,
                })
              }
            />
          )}
          <PlayerProfileContext.Provider
            value={{
              club,
              member,
              season,
              team: homeTeam,
              rosterRevision: state.roster?.revision,
              hidden: spoilers,
              reveal: onReveal,
            }}
          >
            <CoachDesk
              key={draftKey}
              draftKey={draftKey}
              franchiseDraftKey={franchiseDraftKey}
              canPlan={!!mine && !locked}
              condition={state.condition}
              profileLocks={state.roster?.profileLocks}
              franchise={homeTeam}
              teamId={homeTeam.id}
              {...{ book, plan, roster }}
              section={section}
              onSectionChange={openCoach}
              onSave={save}
              locked={season.status === "archived"}
              revision={rev}
              onDirtyChange={setDirty}
              seasonStarted={season.status !== "enrollment"}
            />
          </PlayerProfileContext.Provider>
          <PersonnelDesk
            {...{ club, member, state, book, roster }}
            locked={season.status === "archived" || dirty || busy}
            onNotice={onNotice}
            onImport={async (play) => save({ book: { ...book, plays: [...book.plays, play] } })}
          />
        </>
      ) : (
        <div className="csf-shell-status">
          <p>Enter a franchise in the league office to open its coaching desk.</p>
          <button onClick={() => go("office")}>
            League office <ChevronRight size={16} />
          </button>
        </div>
      );
    if (fixtureId && fixture) {
      const current = film.data;
      const targetSnap = sequence || Number(pref(progressKey)) || progress?.sequence || 1;
      const waitingForSnap =
        current &&
        current.loadedChunks < current.totalChunks &&
        !current.game.events.some((e) => e.seq === targetSnap);
      return (
        <>
          <button
            className="csf-text-button"
            onClick={() => go(keepScout ? "report" : "film", { fixture: null, snap: null, ...scoutOrigin })}
          >
            <ArrowLeft size={16} /> {keepScout ? "Back to scouting" : "All films"}
          </button>
          {film.error ? (
            <Retry error={film.error} again={() => void film.refetch()} />
          ) : current?.game.events.length && !waitingForSnap ? (
            <FilmRoom
              key={fixture.id + ":" + sequence}
              game={current.game}
              isGrowing={fixture.status === "queued" || film.isPlaceholderData || current.loadedChunks < current.totalChunks}
              ownerTeamId={myTeamId ?? undefined}
              overlay={current.overlays}
              initialSequence={targetSnap}
              spoilerSafe={spoilers}
              onReveal={onReveal}
              onSaveProgress={record}
              savedClips={cuts.data?.filter((c) => c.own).map((c) => c.sequence)}
              onSaveClip={(seq) => void saveCut(seq).catch(() => {})}
              onBuildVariation={myTeamId && season.status !== "archived" && !dirty ? cloneCall : undefined}
            />
          ) : (
            <p role="status" className="csf-shell-status">
              {waitingForSnap
                ? "Finding your snap…"
                : current
                  ? "Kickoff queued. The first drive will appear here."
                  : "Threading the reel…"}
            </p>
          )}
          {current?.game.events.length > 0 && (
            <CutShelf
              clips={cuts.data ?? []}
              onOpen={openFilm}
              onPublish={
                fixture.status === "final" && (season.week > fixture.week || season.status === "archived")
                  ? saveCut
                  : undefined
              }
              fixture={fixture.id}
              season={season.id}
              club={club}
            />
          )}
        </>
      );
    }
    return (
      <>
        <header className="csf-room-title">
          <div>
            <span className="csf-eyebrow">{season?.name ?? "Club archive"}</span>
            <h1>Film room</h1>
          </div>
          <Clapperboard />
        </header>
        {season && <CutShelf clips={cuts.data ?? []} onOpen={openFilm} />}
        <FilmArchive
          key={String(spoilers)}
          hidePlayoffTeams={spoilers}
          films={films}
          teams={state.teams}
          week={archiveWeek}
          onWeek={setArchiveWeek}
          onOpen={openFilm}
        />
      </>
    );
  };
  return (
    <>
      {(view === "report" || (view === "film" && keepScout)) && (
        <div className="csf-station-pane" hidden={view !== "report"}>
          <ScoutingLibrary
            key={JSON.stringify([reportLink.team, reportLink.week, reportLink.fixture])}
            reportFixtureId={reportLink.fixture}
            reportWeek={reportLink.week}
            reportTeamId={reportLink.team}
            {...{ club, member, state, spoilers }}
            onReveal={onReveal}
            onOpenClip={openFilm}
            onApply={myTeamId && mine && !frozen && !dirty ? apply : undefined}
          />
        </div>
      )}
      {view !== "report" && (
        <div className="csf-station-pane" key={view}>
          {renderDesk()}
        </div>
      )}
    </>
  );
}
