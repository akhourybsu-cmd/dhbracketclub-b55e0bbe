import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useNavigate, useSearchParams } from "react-router-dom";
import { MEDIA_LIST_NAME } from "./brand";
import type { RankAction } from "./forms";
import {
  ArrowLeft,
  Link2,
  Plus,
  Search,
  Users,
  ChevronRight,
  ChevronLeft,
  Compass,
  LibraryBig,
  PenLine,
  Check,
  Copy,
  MessageSquareText,
  Info,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import {
  labels,
  singular,
  type Media,
  type Library,
  type Rating,
  type Person,
  type Filter,
  mean,
  place,
  ranked,
  scoreLabel,
  norm,
} from "./model";
import { curated, features, local } from "./featured";
import {
  Category,
  Filters,
  Icon,
  Score,
  Tile,
  Avatar,
  Modal,
  Cover,
  Metadata,
} from "./ui";
import { RankForm, Browse, Summary } from "./forms";

type SearchState = {
  type: "find";
  adding: boolean;
  query: string;
  kind: Filter;
};
type Popup =
  | SearchState
  | { type: "about" }
  | { type: "details" | "rank"; m: Media; origin?: SearchState };
type Target = "discover" | "lists" | "people" | "club" | `u-${string}`;
const navigation = [
  { id: "discover", name: "Discover", I: Compass },
  { id: "lists", name: "My lists", I: LibraryBig },
  { id: "people", name: "People", I: Users },
  { id: "club", name: "Club", I: MessageSquareText },
] as const;
const filterRows = (
  rows: Rating[],
  kind: Filter,
  library: Map<string, Media>,
) => rows.filter((r) => kind === "all" || library.get(r.pick)?.kind === kind);
function date(n: number) {
  return new Date(n).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function grouped(rows: Rating[]) {
  const values = new Map<string, Rating[]>();
  for (const row of rows) {
    if (!values.has(row.pick)) values.set(row.pick, []);
    values.get(row.pick)!.push(row);
  }
  return values;
}
function Spotlight({
  rank,
  open,
  mine,
}: {
  rank: (m: Media) => void;
  open: (m: Media) => void;
  mine: Map<string, Rating>;
}) {
  const [n, slide] = useState(0),
    start = useRef({x: 0, y: 0});
  function next(dir: number) {
    slide((i) => (i + dir + features.length) % features.length);
  }
  const f = features[n],
    m = local.get(f.id)!,
    r = mine.get(m.id);
  return (
    <section
      aria-label="Spotlight"
      className={"hero frame" + n}
      onTouchStart={(e) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - start.current.x;
        const dy = e.changedTouches[0].clientY - start.current.y;
        if (!e.touches.length && Math.abs(dx) > Math.max(65, Math.abs(dy))) next(dx < 0 ? 1 : -1);
      }}
    >
      <img
        className="backdrop"
        key={n}
        src={"/everlist/feature/" + f.art + ".webp"}
        alt=""
        loading="eager"
      />
      <div className="hero-info" aria-live="polite" key={f.id}>
        <div className="eyebrow">
          <Sparkles size={17} strokeWidth={2.1} />
          Spotlight
        </div>
        <h1>{m.title}</h1>
        <div className="facts">
          <Category kind={m.kind} />
          <i />
          {m.year}
          <i />
          {f.meta}
        </div>
        <div className="hero-actions">
          <button className="primary" onClick={() => rank(m)}>
            {r ? <PenLine size={18} /> : <Plus size={20} />}
            {r
              ? "Edit score · " + scoreLabel(r.score)
              : "Rank this " +
                (m.kind === "tv"
                  ? "TV show"
                  : singular[m.kind].toLowerCase().replace("video ", ""))}
          </button>
          <button className="soft" onClick={() => open(m)}>
            <Info size={18} />
            Details
          </button>
        </div>
      </div>
      <div className="pagination">
        {features.map((it, i) => (
          <button
            key={i}
            aria-label={"Show " + local.get(it.id)!.title}
            aria-current={n === i}
            onClick={() => slide(i)}
          >
            <span />
          </button>
        ))}
      </div>
      <div className="deck">
        <button aria-label="Previous spotlight" onClick={() => next(-1)}>
          <ChevronLeft />
        </button>
        <button aria-label="Next spotlight" onClick={() => next(1)}>
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
function Review({
  p,
  r,
  m,
  visit,
  open,
  showMedia = false,
}: {
  p: Person;
  r: Rating;
  m: Media;
  visit: (p: Person) => void;
  open: (m: Media) => void;
  showMedia?: boolean;
}) {
  const [more, set] = useState(false);
  return (
    <article className="review">
      <div className="between">
        <button className="person-link" aria-label={`Open ${p.name}’s list`} onClick={() => visit(p)}>
          <Avatar p={p} size={35} />
          <span>{p.name}</span>
        </button>
        <Score value={scoreLabel(r.score)} />
      </div>
      {showMedia && (
        <button className="review-title" onClick={() => open(m)}>
          <Cover m={m} styleName="review-art" />
          <span><small><Icon kind={m.kind} size={14} />{singular[m.kind]}</small>{m.title}</span>
        </button>
      )}
      {r.review && (
        <p>
          {r.review.length > 320 && !more
            ? r.review.slice(0, 314) + "…"
            : r.review}
          {r.review.length > 320 && (
            <button className="link" onClick={() => set(!more)}>
              {more ? " Show less" : " Read more"}
            </button>
          )}
        </p>
      )}
      <small>{date(r.updated)}</small>
    </article>
  );
}
type Props = {
  data: Library;
  loadingPeople: boolean;
  commit: (action: RankAction, item: Media) => Promise<void>;
};

export default function MediaLists({data, commit, loadingPeople}: Props) {
  const navigate = useNavigate();
  const compact = useMediaQuery("(max-width: 880px)");
  const [params, update] = useSearchParams();
  const page = params.get("view");
  const route = page && (page.startsWith("u-") || navigation.some(t => t.id === page)) ? page : "discover";
  const k = params.get("category") || "all";
  const kind: Filter = Object.prototype.hasOwnProperty.call(labels, k)
    ? (k as Filter)
    : "all";

  const [comparison, compare] = useState<"all" | "shared" | "new">("all");
  const [limit, setLimit] = useState(30);
  const [popup, show] = useState<Popup | null>(null),
    [expand, extend] = useState<Record<string, boolean>>({}),
    [reviews, onlyReviews] = useState(false),
    [search, query] = useState("");
  const [toast, notify] = useState<{ message: string; kind?: Filter } | null>(
    null,
  );
  useEffect(() => {
    extend({});
    compare("all");
    setLimit(30);
    onlyReviews(false);
    query("");
    show(null);
    document.body.scrollTop = 0;
  }, [route]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => notify(null), 4100);
    return () => clearTimeout(t);
  }, [toast]);
  const find = useCallback(
    (adding = true) => {
      show({
        type: "find",
        adding,
        query: "",
        kind: route === "people" ? "all" : kind,
      });
    },
    [route, kind],
  );
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !popup &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        (e.key === "/" || (e.key === "k" && (e.metaKey || e.ctrlKey)))
      ) {
        e.preventDefault();
        find(false);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [popup, find]);
  function go(page: Target, k: Filter = "all") {
    notify(null);
    show(null);
    extend({});
    compare("all");
    setLimit(30);
    onlyReviews(false);
    query("");
    update({ view: page, category: k });
    document.body.scrollTop = 0;
  }
  function visit(p: Person) {
    go(p.id === data.me.id ? "lists" : `u-${p.id}`, kind);
  }
  function select(k: Filter) {
    extend({});
    compare("all");
    setLimit(30);
    update({ view: route, category: k }, { replace: true });
  }
  function open(m: Media) {
    show({ type: "details", m });
  }
  function rank(m: Media) {
    show({ type: "rank", m, origin: popup?.type === "details" ? popup.origin : undefined });
  }
  function close() {
    show(null);
  }
  function tell(message: string, k?: Filter) {
    notify({ message, kind: k });
  }
  const {media, members, mine, group, byMember} = useMemo(() => {
    const media = new Map([...data.media.map(m => [m.id, m] as const), ...local]);
    const members = new Map([...data.people, data.me].map(p => [p.id, p]));
    const byMember = new Map<string, Rating[]>();
    for (const rating of data.ratings) {
      if (!byMember.has(rating.person)) byMember.set(rating.person, []);
      byMember.get(rating.person)!.push(rating);
    }
    const mine = new Map((byMember.get(data.me.id) ?? []).map(r => [r.pick,r]));
    return {media, members, mine, group: grouped(data.ratings), byMember};
  }, [data]);
  const own = route === "lists";
  const who = own ? data.me : route.startsWith("u-") ? members.get(route.slice(2)) : undefined;
  const friendly = route.startsWith("u-") && who?.id === data.me.id;
  const myPage = own || friendly;
  const list = who ? ranked(byMember.get(who.id) ?? [], media) : [];
  const visible = filterRows(list, kind, media);
  // Ties share a place. Filtering a profile never renumbers what the member ranked.
  const positions = new Map<number, number>();
  visible.forEach((r,i) => { if (!positions.has(r.score)) positions.set(r.score, i + 1); });
  const withReviews = reviews ? visible.filter(r => r.review) : visible;
  const shared = withReviews.filter(r => mine.has(r.pick)).length;
  const inList = comparison === "all" || myPage ? withReviews :
    withReviews.filter(r => mine.has(r.pick) === (comparison === "shared"));
  const pageMore = (length: number) => length > limit && (
    <button className="soft more" onClick={() => setLimit(limit + 30)}>Show more</button>
  );
  const featured = filterRows(data.ratings, kind, media);
  const top = [...grouped(featured)]
    .map(([id, rows]) => ({ m: media.get(id)!, score: mean(rows) }))
    .sort((a, b) => Number(b.score) - Number(a.score));
  const recent = featured.filter((r) => r.review);
  const categoryPicks = curated.filter(
    (m) => kind === "all" || m.kind === kind,
  );
  const onTab = route.startsWith("u-")
    ? friendly
      ? "lists"
      : "people"
    : route;
  const asset = (m: Media, score?: string) => (
    <Tile
      key={m.id}
      score={score}
      m={m}
      r={mine.get(m.id)}
      onOpen={() => open(m)}
      onRate={() => rank(m)}
    />
  );
  async function act(payload: RankAction) {
    if (popup?.type !== "rank") return;
    const m = popup.m;
    await commit(payload, m);
    close();
    if (payload.action === "rate") {
      const idx = place(
        [...mine.values()].filter(r => r.pick !== m.id && media.get(r.pick)?.kind === m.kind),
        payload.score,
      );
      tell("Ranked #" + idx + " in " + labels[m.kind], m.kind);
    } else tell("Pick removed");
  }
  async function copy() {
    if (!who) return;
    const url = new URL("/media-lists", location.origin);
    url.searchParams.set("view", "u-" + who.id);
    if (kind !== "all") url.searchParams.set("category", kind);
    const loc = url.href;
    try {
      await navigator.clipboard.writeText(loc);
      tell("Profile link copied. Access is required.");
    } catch {
      window.prompt("Copy profile link", loc);
    }
  }
  function heading(
    title: string,
    key: string,
    count: number,
    limit: number,
    extra?: ReactNode,
  ) {
    return (
      <div className="section-title">
        <div>
          <h2>{title}</h2>
          {extra}
        </div>
        {count > limit && (
          <button
            className="text-action"
            onClick={(e) => {
              extend({ ...expand, [key]: !expand[key] });
              if (expand[key])
                e.currentTarget
                  .closest("section")
                  ?.scrollIntoView({ block: "start" });
            }}
          >
            {expand[key] ? "Show less" : "Browse all"}
            <ChevronRight
              size={17}
              style={{ transform: expand[key] ? "rotate(-90deg)" : "" }}
            />
          </button>
        )}
      </div>
    );
  }
  function memberCard(p: Person) {
    const rows = ranked(byMember.get(p.id) ?? [], media);
    return (
      <button className="member" key={p.id} onClick={() => visit(p)}>
        <span className="person-link">
          <Avatar p={p} size={47} />
          <span>
            <b>{p.name}</b>
            <small>
              {rows.length} {rows.length === 1 ? "pick" : "picks"} ·{" "}
              {rows.filter((r) => r.review).length}{" "}
              {rows.filter((r) => r.review).length === 1 ? "review" : "reviews"}
            </small>
          </span>
        </span>
        {p.bio && <span className="bio">{p.bio}</span>}
        <span className="preview-covers">
          {rows.slice(0, 4).map((r) => (
            <Cover key={r.pick} m={media.get(r.pick)!} />
          ))}
        </span>
      </button>
    );
  }
  function details(m: Media) {
    const rows = group.get(m.id) || [],
      r = mine.get(m.id);
    const hero = features.find((f) => f.id === m.id);
    return (
      <Modal title="Pick details" close={close}
        back={popup?.type === "details" && popup.origin ? () => show(popup.origin!) : undefined}>
        <Summary m={m} />
        <div className="detail-actions">
          <div>
            {rows.length ? (
              <>
                <Score value={mean(rows)} />
                <small>
                  {rows.length} {rows.length === 1 ? "ranking" : "rankings"}
                </small>
              </>
            ) : (
              <span className="minor">No member scores yet</span>
            )}
          </div>
          <button className="primary" onClick={() => rank(m)}>
            {r ? <PenLine size={17} /> : <Plus size={18} />}
            {r ? "Edit ranking" : "Rank this"}
          </button>
        </div>
        {rows.length > 0 && <h3>Member scores & reviews</h3>}
        {rows.map((row) => (
          <Review
            key={row.person}
            p={members.get(row.person)!}
            r={row}
            m={m}
            visit={visit}
            open={open}
          />
        ))}
        {!rows.length && (
          <p className="empty-text">Be the first to rank {m.title}.</p>
        )}
        {hero && (
          <a
            className="credit"
            href={hero.credit}
            target="_blank"
            rel="noopener noreferrer"
          >
            Spotlight artwork source
          </a>
        )}
      </Modal>
    );
  }
  const directory = data.people.filter(p => norm(p.name).includes(norm(search)));
  return (
    <>
      <header>
        <div className="bar wrap">
          <button className="exit" aria-label="Return to DH Club" title="Return to DH Club"
            onClick={() => navigate("/dashboard", { replace: true })}>
            <ArrowLeft size={20} /><span>DH</span>
          </button>
          <button className="brand" onClick={() => go("discover")}>
            <img alt="" src="/everlist/favicon.svg" />
            {MEDIA_LIST_NAME}
          </button>
          <nav aria-label="Everlist">
            {navigation.map(({ id, name, I }) => (
              <button key={id} aria-current={onTab === id ? "page" : undefined} onClick={() => go(id)}>
                <I size={21} />
                {name}
              </button>
            ))}
            {compact && <button className="quick-add" aria-label="Add pick" onClick={() => find()}>
              <span><Plus size={24} strokeWidth={2.5} /></span>Add
            </button>}
          </nav>
          <div className="tools">
            <button className="searchbox" onClick={() => find(false)}
              aria-label={compact ? "Search Everlist" : "Search titles or people"}>
              <Search size={20} />
              <span>Search or paste a link</span>
              <kbd>/</kbd>
            </button>
            {!compact && <button className="primary add" onClick={() => find()}>
              <Plus size={20} />Add pick
            </button>}
            <button className="avatar-link" aria-label="My profile" onClick={() => go("lists")}>
              <Avatar p={data.me} size={36} />
            </button>
          </div>
        </div>
      </header>
      <div className={"wrap ml-content " + (route === "discover" ? "ml-discover" : "")} key={route}>
        {route === "discover" ? (
          <>
            <Spotlight mine={mine} open={open} rank={rank} />
            <Filters value={kind} onPick={select} />
            {top.length > 0 && (
              <section className="shelf">
                {heading("Club favorites", "top", top.length, 6, null)}
                <div key={kind} className={"grid " + (!expand.top ? "limited" : "")}>
                  {top
                    .slice(0, expand.top ? limit : 6)
                    .map((t) => asset(t.m, t.score))}
                </div>
                {expand.top && pageMore(top.length)}
              </section>
            )}
            {recent.length > 0 && (
              <section className="shelf">
                {heading("Recent reviews", "reviews", recent.length, 3)}
                <div className="review-grid" key={kind}>
                  {recent.slice(0, expand.reviews ? limit : 3).map((r) => (
                    <Review
                      key={r.person + r.pick}
                      r={r}
                      p={members.get(r.person)!}
                      m={media.get(r.pick)!}
                      visit={visit}
                      open={open}
                      showMedia
                    />
                  ))}
                </div>
                {expand.reviews && pageMore(recent.length)}
              </section>
            )}
            {kind === "video" ? (
              <section className="shelf video-intro">
                <span className="link-badge"><Link2 aria-hidden /></span>
                <div><h2>Rank a video</h2><p>Paste a public YouTube or Vimeo link. We’ll find the title and thumbnail.</p></div>
                <button className="primary" onClick={() => find()}><Plus size={18} /> Add video</button>
              </section>
            ) : <section className="shelf">
              {heading(
                kind === "all"
                  ? "Explore the catalog"
                  : "Explore " + labels[kind].toLowerCase(),
                "catalog",
                categoryPicks.length,
                6,
              )}
              <div key={kind} className={"grid " + (!expand.catalog ? "limited" : "")}>
                {(expand.catalog
                  ? categoryPicks.slice(0, limit)
                  : [
                      ...categoryPicks.filter(
                        (m) => !top.slice(0, 6).some((t) => t.m.id === m.id),
                      ),
                      ...categoryPicks.filter((m) =>
                        top.slice(0, 6).some((t) => t.m.id === m.id),
                      ),
                    ].slice(0, 6)
                ).map((m) => asset(m))}
              </div>
              {expand.catalog && pageMore(categoryPicks.length)}
              <button className="soft browse-more" onClick={() => find(false)}>
                <Search size={18} />
                Search the full catalog
              </button>
            </section>}
          </>
        ) : route === "club" ? (
          <>
            <Filters value={kind} onPick={select} />
            <section className="shelf">
              <h1>Latest ratings</h1>
              {featured.length ? (
                <div className="review-grid">
                  {featured.slice(0,limit).map(r => <Review key={r.person + r.pick}
                    p={members.get(r.person)!} m={media.get(r.pick)!} r={r}
                    open={open} visit={visit} showMedia />)}
                </div>
              ) : <p className="empty-text">No ratings here yet. Choose Add pick to share yours.</p>}
              {pageMore(featured.length)}
            </section>
          </>
        ) : route === "people" ? (
          <>
            <div className="title-line">
              <h1>People</h1>
              <label className="query">
                <Search size={18} />
                <input
                  aria-label="Find people"
                  type="search"
                  value={search}
                  placeholder="Find a profile"
                  onChange={(e) => query(e.target.value)}
                />
              </label>
            </div>
            {directory.length ? (
              <section className="shelf">
                <h2>Members</h2>
                <div className="review-grid">{directory.slice(0,limit).map(memberCard)}</div>
                {pageMore(directory.length)}
              </section>
            ) : <p className="empty-text">{loadingPeople ? "Finding members…" : "No matching profiles."}</p>}
          </>
        ) : who ? (
          <>
            {!myPage && <button className="text-action people-back" onClick={() => go("people")}>
              <ChevronLeft size={17} /> People
            </button>}
            <section className="profile-top">
              <Avatar p={who} size={104} />
              <div className="grow">
                <small>{myPage ? "My profile" : "Member profile"}</small>
                <h1>{who.name}</h1>
                {who.bio && <p>{who.bio}</p>}
                <div className="stats">
                  <span>
                    <b>{list.length}</b> {list.length === 1 ? "pick" : "picks"}
                  </span>
                  <span>
                    <b>{list.filter((r) => r.review).length}</b>{" "}
                    {list.filter((r) => r.review).length === 1
                      ? "review"
                      : "reviews"}
                  </span>
                  <span>
                    <b>{mean(list)}</b> average
                  </span>
                </div>
              </div>
              <div className="profile-actions">
                {myPage && (
                  <button className="soft" onClick={() => navigate("/profile")}>
                    <PenLine size={16} />
                    DH profile
                  </button>
                )}
                {(
                  <button className="soft copy" onClick={copy}>
                    <Copy size={16} />
                    Copy link
                  </button>
                )}
              </div>
            </section>
            <Filters value={kind} onPick={select} />
            <section className="shelf ranking">
              <div className="section-title">
                <div>
                  <h2>
                    {kind === "all"
                      ? myPage
                        ? "My lists"
                        : "All rankings"
                      : labels[kind]}
                  </h2>
                  <span className="count">{inList.length}</span>
                </div>
                <button
                  aria-pressed={reviews}
                  className="plain reviews-only"
                  onClick={() => { onlyReviews(!reviews); setLimit(30); }}
                >
                  <MessageSquareText size={17} />
                  Reviews only
                </button>
              </div>
              {!myPage && visible.length > 0 && (
                <div className="compare" role="group" aria-label="Compare picks">
                  {([["all","Full list",withReviews.length],["shared","Both rated",shared],
                    ["new","New to you",withReviews.length-shared]] as const).map(([key,label,n]) =>
                    <button key={key} aria-pressed={comparison===key}
                      onClick={() => { compare(key); setLimit(30); }}>{label} <b>{n}</b></button>)}
                </div>
              )}
              {inList.slice(0,limit).map((r) => {
                const m = media.get(r.pick)!;
                return (
                  <article className="rank-row" key={r.pick}>
                    <button className="rank-main" onClick={() => open(m)}>
                      <span className="position">
                        #{positions.get(r.score)}
                      </span>
                      <Cover m={m} />
                      <span className="grow">
                        <b>{m.title}</b>
                        <Metadata m={m} full />
                        {r.review && (
                          <span className="snippet">{r.review}</span>
                        )}
                      </span>
                    </button>
                    <button
                      className="rank-edit"
                      onClick={() => (myPage ? rank(m) : open(m))}
                      aria-label={
                        (myPage ? "Edit " : "View ") +
                        m.title +
                        " " +
                        scoreLabel(r.score)
                      }
                    >
                      <span className="score-pair">
                        <Score value={scoreLabel(r.score)} />
                        {!myPage && mine.has(r.pick) && <span className="my-score">You {scoreLabel(mine.get(r.pick)!.score)}</span>}
                      </span>
                      {myPage && <PenLine size={16} />}
                    </button>
                  </article>
                );
              })}
              {pageMore(inList.length)}
              {!inList.length && comparison !== "all" && !myPage ? (
                <div className="empty">
                  <p>{comparison === "shared" ? "No shared picks here yet." : "You’ve rated every pick here."}</p>
                  <button className="soft" onClick={() => { compare("all"); onlyReviews(false); }}>Show full list</button>
                </div>
              ) : !inList.length && (
                <div className="empty">
                  <Icon kind={kind} size={36} />
                  <h2>
                    {reviews
                      ? "No reviews yet"
                      : myPage
                        ? "Make your first pick"
                        : "No picks yet"}
                  </h2>
                  {myPage && !reviews && (
                    <>
                      <p>
                        {kind === "video" ? "Paste a YouTube or Vimeo link to start your list." :
                          "Search for a title or paste a link. Your highest scores rise to the top."}
                      </p>
                      <button className="primary" onClick={() => find()}>
                        <Plus size={19} />
                        Rank a title
                      </button>
                    </>
                  )}
                  {reviews && (
                    <button className="soft" onClick={() => onlyReviews(false)}>
                      Show all scores
                    </button>
                  )}
                </div>
              )}
            </section>
          </>
        ) : (
          <div className="empty">
            {loadingPeople ? "Loading profile…" : "This profile couldn’t be found in your current club."}
            <button className="soft" onClick={() => go("people")}>See members</button>
          </div>
        )}
      </div>
      <footer className="wrap">
        <span>{MEDIA_LIST_NAME}</span>
        <button onClick={() => show({ type: "about" })}>
          About rankings & sources
        </button>
      </footer>
      {popup?.type === "find" && (
        <Browse
          category={popup.kind}
          initial={popup.query}
          rankMode={popup.adding}
          close={close}
          results={media}
          people={Array.from(members.values())}
          mine={mine}
          visit={visit}
          pick={(m, q, k) =>
            show({
              type: popup.adding ? "rank" : "details",
              m,
              origin: { ...popup, query: q, kind: k },
            })
          }
        />
      )}
      {popup?.type === "details" && details(popup.m)}
      {popup?.type === "rank" && (
        <RankForm
          key={popup.m.id}
          me={data.me}
          m={popup.m}
          close={close}
          rating={mine.get(popup.m.id)}
          others={Array.from(mine.values()).filter(
            (r) =>
              r.pick !== popup.m.id && media.get(r.pick)?.kind === popup.m.kind,
          )}
          action={act}
          back={popup.origin ? () => show(popup.origin!) : undefined}
        />
      )}
      {popup?.type === "about" && (
        <Modal title={"How " + MEDIA_LIST_NAME + " works"} close={close}>
          <div className="about">
            <h3>One score per title</h3>
            <p>
              Rate a pick from 0 to 10 in tenths. Edit it any time. Your lists
              always run highest to lowest. Equal scores share a rank, with
              titles shown alphabetically.
            </p>
            <h3>Your club</h3>
            <p>
              Only members of your current club can see these lists. Club
              favorites are calculated from each member’s latest score for a
              title. Update your name and picture in your DH profile.
            </p>
            <h3>Catalog sources</h3>
            <p>
              Search by title or paste a direct link to a release on IMDb, Steam,
              Open Library, Apple Music, Apple Podcasts, Deezer or Spotify.
              For videos, paste a public YouTube or Vimeo link. TV data is from{" "}
              <a
                href="https://www.tvmaze.com/"
                target="_blank"
                rel="noreferrer"
              >
                TVmaze
              </a>{" "}
              under{" "}
              <a
                href="https://creativecommons.org/licenses/by-sa/4.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC BY-SA 4.0
              </a>
              . Open any title for its source.
            </p>
            <p>
              Live title searches go to catalog providers. Member searches stay on this device.
              Different releases may have distinct entries. Songs use the
              artwork from their release. If a title or its cover is missing, it
              can’t be added by hand.
            </p>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={19} />
          {toast.message}
          {toast.kind && (
            <button className="link" onClick={() => go("lists", toast.kind)}>
              View list
            </button>
          )}
        </div>
      )}
    </>
  );
}
