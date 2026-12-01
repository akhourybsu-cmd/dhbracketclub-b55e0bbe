import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookMarked,
  Check,
  ChevronRight,
  Clapperboard,
  ClipboardList,
  Eye,
  EyeOff,
  Flag,
  Headphones,
  LockKeyhole,
  Radio,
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
  type LeagueState,
} from "@/lib/callSheet/api";
import CoachDesk, { type CoachPatch } from "@/components/callSheet/CoachDesk";
import LeagueOffice from "@/components/callSheet/LeagueOffice";
import { FilmRoom } from "@/components/callSheet/FilmRoom";
import { type FilmGame, type ScoutAdjustment } from "@/components/callSheet/filmData";
import {
  validatePlay,
  type Play,
  defaultPlan,
  generateRoster,
  setProtection,
  starterBook,
} from "../../supabase/functions/_shared/call-sheet/book";
import { SeasonRecords } from "@/components/callSheet/SeasonRecords";
import { CutShelf } from "@/components/callSheet/CutShelf";
import { PersonnelDesk } from "@/components/callSheet/PersonnelDesk";
import { ScoutingLibrary } from "@/components/callSheet/ScoutingLibrary";
import { Exhibition } from "@/components/callSheet/Exhibition";
import "./callSheetPage.css";

const desks = [
  { id: "office", title: "League office", icon: Flag },
  { id: "plan", title: "Coach desk", icon: ClipboardList },
  { id: "report", title: "Scouting", icon: BookMarked },
  { id: "film", title: "Film room", icon: Clapperboard },
] as const;
type Desk = (typeof desks)[number]["id"];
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
        <Link to="/dh-games">
          <ArrowLeft /> DH Games
        </Link>
        <p>This league belongs to another club.</p>
      </main>
    );
  }
  return (
    <ClubSession
      key={club.id + user.id}
      club={club.id}
      member={user.id}
      clubName={club.name}
      admin={isClubAdmin}
    />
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
        : false,
  });
  const bookmarkKey = "dh:csf:" + club + ":" + member;
  const [spoilers, setSpoilers] = useState(() => pref(bookmarkKey + ":hide-scores") !== "false");
  const go = (next: Desk, extra: Record<string, string | null> = {}) => {
    const p = new URLSearchParams(params);
    p.set("view", next);
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    setParams(p);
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
        if (name === "createSeason" && typeof receipt.seasonId === "string")
          go("office", { season: receipt.seasonId, fixture: null, snap: null });
      }
      await refresh();
    } catch (e) {
      setNotice(message(e));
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
  return (
    <main className="csf-shell">
      <header className="csf-mast">
        <Link to="/dh-games" aria-label="Return to DH Games">
          <ArrowLeft size={17} />
          <span>DH Games</span>
        </Link>
        <span className="csf-wordmark">
          <Radio size={15} /> CALL SHEET <b>FOOTBALL</b>
        </span>
        <button
          aria-label={spoilers ? "Show results" : "Hide results"}
          aria-pressed={spoilers}
          onClick={() => setHide(!spoilers)}
        >
          {spoilers ? <EyeOff size={17} /> : <Eye size={17} />}
          <span>{spoilers ? "Scores hidden" : "Scores shown"}</span>
        </button>
      </header>
      {view === "office" && (
        <section className="csf-pregame">
          <div className="csf-hero-copy">
            <span className="csf-eyebrow">{clubName}</span>
            <h1>
              Call Sheet
              <br />
              <em>Football</em>
            </h1>
          </div>
          <div className="csf-hero-stamp">
            <Headphones size={18} />
            {state?.season?.name ?? "League office"}
          </div>
        </section>
      )}
      <div className="csf-shell-inner">
        <nav className="csf-stations" aria-label="Football destinations">
          {desks.map(({ id, title, icon: Icon }) => (
            <button
              key={id}
              aria-current={view === id ? "page" : undefined}
              onClick={() => go(id, { fixture: null, snap: null })}
            >
              <Icon size={18} />
              <span>{title}</span>
            </button>
          ))}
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
            Opening league office…
          </p>
        ) : (
          <SessionDesk
            key={state.season?.id ?? "offseason"}
            {...{ club, member, view, state, go, action, busy, spoilers, bookmarkKey }}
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
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [exhibition, setExhibition] = useState<FilmGame | null>(null);
  const homeTeam = state.teams.find((t) => t.id === myTeamId);
  const mine = state.fixtures.find(
    (f) => f.week === season?.week && (f.homeId === myTeamId || f.awayId === myTeamId),
  );
  const locked =
    !!mine && (mine.status !== "scheduled" || (mine.homeId === myTeamId ? mine.homeReady : mine.awayReady));
  const book = useMemo(
    () => (state.book?.data?.version === 1 ? state.book.data : starterBook()),
    [state.book?.data],
  );
  const plan = useMemo(
    () => (state.plan?.data?.version === 1 ? state.plan.data : defaultPlan()),
    [state.plan?.data],
  );
  const roster = useMemo(
    () => (state.roster?.data?.length ? state.roster.data : myTeamId ? generateRoster(myTeamId) : []),
    [state.roster?.data, myTeamId],
  );
  const rev = [state.book?.revision ?? 0, state.plan?.revision ?? 0, state.roster?.revision ?? 0].join("/");
  const draftKey = [club, member, season?.id, myTeamId, season?.week].join(":");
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
  const filmKey = ["call-sheet", club, member, "film", fixture?.id, fixture?.status];
  const film = useQuery({
    queryKey: filmKey,
    enabled: view === "film" && !!fixture,
    queryFn: ({ signal }) =>
      loadFilm(club, fixture!, state.teams, signal, cache.getQueryData(filmKey), (packet) => {
        if (!signal.aborted) cache.setQueryData(filmKey, packet);
      }),
    staleTime: fixture?.status === "final" ? Infinity : 3000,
    refetchInterval: fixture?.status === "queued" ? 8000 : false,
    retry: 1,
  });
  const [keepScout, setKeepScout] = useState(false);
  const scoutScroll = useRef(0);
  useLayoutEffect(() => {
    if (view === "report" && keepScout) window.scrollTo(0, scoutScroll.current);
    if (view !== "report" && view !== "film") setKeepScout(false);
  }, [view, keepScout]);
  const openFilm = (id: string, snap?: number) => {
    if (view === "report") {
      setKeepScout(true);
      scoutScroll.current = window.scrollY;
    }
    setExhibition(null);
    go("film", { fixture: id, snap: snap ? String(snap) : null });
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
      go("plan");
      onNotice("Variation added to your playbook.");
    } catch (e) {
      onNotice(message(e));
    }
  };
  const progress = state.bookmarks?.find((b) => b.fixtureId === fixtureId);
  const progressKey = bookmarkKey + ":watch:" + fixtureId;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const record = useCallback(
    (seq: number) => {
      if (!fixtureId) return;
      store(progressKey, String(seq));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void leagueAction(club, "bookmark", { fixtureId, sequence: seq, spoilerSafe: spoilers }).catch((e) =>
          onNotice("Saved on this device. " + message(e)),
        );
      }, 500);
    },
    [club, fixtureId, progressKey, spoilers, onNotice],
  );
  const currentTeam = state.teams.find((t) => t.id === myTeamId);
  const apply = async (adjustment: ScoutAdjustment) => {
    if (!mine || frozen || !season || dirty) return;
    try {
      if (adjustment.kind === "protection") {
        const base = book.plays.find((p) => p.id === "quick-outs");
        if (!base) throw new Error("Add Quick outs to the playbook first.");
        const id = "scout-protection",
          p = {
            ...setProtection(base, 6),
            id,
            name: "Quick outs · six protect",
            revision: (book.plays.find((p) => p.id === id)?.revision ?? 0) + 1,
          };
        const rules = plan.rules.filter((r) => !(r.unit === "offense" && r.situation === "thirdMedium"));
        await save({
          book: { ...book, plays: [...book.plays.filter((play) => play.id !== id), p] },
          plan: { ...plan, rules: [{ unit: "offense", situation: "thirdMedium", playId: id }, ...rules] },
        });
      } else if (adjustment.kind === "coverage") {
        await save({
          plan: {
            ...plan,
            rules: [
              { unit: "defense", situation: "short", playId: "bear" },
              ...plan.rules.filter((r) => !(r.unit === "defense" && r.situation === "short")),
            ],
          },
        });
      } else await save({ plan: { ...plan, aggression: Math.min(100, plan.aggression + 10) } });
      go("plan");
      onNotice("Scout adjustment saved to your draft.");
    } catch (e) {
      onNotice(message(e));
    }
  };
  const renderDesk = () => {
    if (view === "report") return null;
    if (view === "office")
      return (
        <>
          <LeagueOffice
            state={state}
            busy={busy}
            action={action}
            onCoach={() => go("plan")}
            onGame={openFilm}
            onSeason={(id) => go("office", { season: id, fixture: null, snap: null })}
            onRefresh={onRefresh}
            hideScores={spoilers}
          />
          {!spoilers && <SeasonRecords {...{ club, member, state }} onOpen={openFilm} />}
        </>
      );
    if (view === "plan")
      return (
        <>
          {currentTeam && season ? (
            <>
              <header className="csf-room-title">
                <div>
                  <span className="csf-eyebrow">{currentTeam.city}</span>
                  <h1>{currentTeam.name}</h1>
                </div>
                <span>{season.status === "enrollment" ? "Preseason" : "Week " + season.week}</span>
              </header>
              {season.status === "active" && (
                <section className="csf-lock-strip">
                  <div>
                    <b>
                      {!mine
                        ? "Bye week"
                        : locked
                          ? mine.status === "queued"
                            ? "Kickoff queued"
                            : "Sheet locked"
                          : "Matchday sheet"}
                    </b>
                    <small>
                      {!mine
                        ? "Your franchise has no fixture this week."
                        : locked
                          ? "Your saved calls are on file."
                          : dirty
                            ? "Save your changes before locking."
                            : "Lock your roster, playbook and calls for this game."}
                    </small>
                  </div>
                  {mine?.status === "scheduled" &&
                    (locked ? (
                      <button
                        disabled={busy}
                        onClick={() => void action("reopen", { fixtureId: mine.id }).catch(() => {})}
                      >
                        Reopen
                      </button>
                    ) : (
                      <button disabled={busy || dirty} onClick={() => setConfirm(true)}>
                        <LockKeyhole size={15} /> Lock sheet
                      </button>
                    ))}
                </section>
              )}
              {confirm && mine && !locked && (
                <div className="csf-lock-confirm" role="group" aria-label="Confirm lock">
                  <b>Send this sheet to kickoff?</b>
                  <p>Once the worker claims the game, both rosters and call sheets are final.</p>
                  <button
                    disabled={busy || dirty}
                    onClick={() => {
                      void action("lock", {
                        fixtureId: mine.id,
                        revision: state.plan?.revision ?? 0,
                        data: plan,
                      })
                        .then(() => setConfirm(false))
                        .catch(() => {});
                    }}
                  >
                    <Check size={16} /> Confirm lock
                  </button>
                  <button onClick={() => setConfirm(false)}>Keep editing</button>
                </div>
              )}
              <CoachDesk
                key={draftKey}
                draftKey={draftKey}
                canPlan={!!mine && !locked}
                condition={state.condition}
                teamId={myTeamId!}
                {...{ book, plan, roster }}
                onSave={save}
                locked={season.status === "archived"}
                revision={rev}
                onDirtyChange={setDirty}
                seasonStarted={season.status !== "enrollment"}
              />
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
          )}
          <Exhibition
            {...{ book, plan, roster }}
            team={homeTeam}
            onWatch={(g) => {
              setExhibition(g);
              go("film", { fixture: null, snap: null });
            }}
          />
        </>
      );
    if (exhibition && !fixtureId)
      return (
        <>
          <button className="csf-text-button" onClick={() => setExhibition(null)}>
            <ArrowLeft size={16} /> {keepScout ? "Back to scouting" : "All films"}
          </button>
          <p className="csf-eyebrow">Private exhibition</p>
          <FilmRoom game={exhibition} />
        </>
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
            onClick={() => go(keepScout ? "report" : "film", { fixture: null, snap: null })}
          >
            <ArrowLeft size={16} /> {keepScout ? "Back to scouting" : "All films"}
          </button>
          {film.error ? (
            <Retry error={film.error} again={() => void film.refetch()} />
          ) : current?.game.events.length && !waitingForSnap ? (
            <FilmRoom
              key={fixture.id + ":" + sequence}
              game={current.game}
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
        {!films.length ? (
          <p className="csf-shell-status">
            The first reel arrives after kickoff. Run a private exhibition from the coach desk to watch one
            now.
          </p>
        ) : (
          <div className="csf-reel-list">
            {films.map((f) => (
              <button key={f.id} onClick={() => openFilm(f.id)}>
                <span>WK {f.week}</span>
                <b>
                  {state.teams.find((t) => t.id === f.awayId)?.abbr} at{" "}
                  {state.teams.find((t) => t.id === f.homeId)?.abbr}
                </b>
                <small>{f.status === "queued" ? "On air" : "Watch film"}</small>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        )}
      </>
    );
  };
  return (
    <>
      {(view === "report" || (view === "film" && keepScout)) && (
        <div hidden={view !== "report"}>
          <ScoutingLibrary
            reportFixtureId={fixtureId}
            {...{ club, member, state, spoilers }}
            onReveal={onReveal}
            onOpenClip={openFilm}
            onApply={myTeamId && mine && !frozen && !dirty ? apply : undefined}
          />
        </div>
      )}
      {renderDesk()}
    </>
  );
}
