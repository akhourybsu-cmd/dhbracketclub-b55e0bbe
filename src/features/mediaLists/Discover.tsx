import { useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Info, Link2, PenLine, Plus, Star } from "lucide-react";
import { features, spotlightPicks } from "./featured";
import {
  kinds, labels, ranked, scoreLabel, singular,
  type Filter, type Media, type Person, type Rating,
} from "./model";
import { Avatar, Category, Cover, Filters, Icon } from "./ui";
import { WelcomeArt } from "./WelcomeArt";

type Actions = {
  add: (kind: Filter) => void;
  open: (item: Media) => void;
  rank: (item: Media) => void;
  visit: (person: Person) => void;
  viewList: () => void;
  about: () => void;
};

function Welcome({ add, about, kind }: Pick<Actions, "add" | "about"> & { kind: Filter }) {
  return (
    <section className="ml-stage ml-welcome" aria-labelledby="ml-welcome-title">
      <WelcomeArt />
      <div className="ml-stage-copy">
        <h1 id="ml-welcome-title">What’s your <em>first pick?</em></h1>
        <p>Find a title or paste a link. Give it a score out of 10 and see how your club rates it.</p>
        <div className="ml-stage-actions">
          <button className="primary" onClick={() => add(kind)}><Plus size={19} /> Add your first pick</button>
          <button className="ml-help" onClick={about}><Info size={17} /> How it works</button>
        </div>
      </div>
    </section>
  );
}

function Categories({ add, started }: Pick<Actions, "add"> & { started: boolean }) {
  return (
    <section className="shelf ml-shortcuts">
      <h2>{started ? "Add another pick" : "Start with a category"}</h2>
      <div>
        {kinds.map(k => (
          <button key={k} data-media={k} aria-label={"Start with " + labels[k]} onClick={() => add(k)}>
            <span><Icon kind={k} size={27} /></span>{labels[k]}
          </button>
        ))}
      </div>
    </section>
  );
}

type SpotlightProps = Actions & {
  rows: Rating[];
  media: Map<string, Media>;
  members: Map<string, Person>;
  mine: Map<string, Rating>;
  personal: boolean;
};

function Spotlight({ rows, media, members, mine, personal, rank, open, visit, viewList }: SpotlightProps) {
  // Keep a deliberate selection through background refresh. If that title has
  // been removed, immediately fall back to a remaining, authorized entry.
  const [selected, choose] = useState<string>();
  const start = useRef<{ x: number; y: number } | null>(null);
  const index = Math.max(0, rows.findIndex(r => r.pick === selected));
  const rating = rows[index];
  const pick = media.get(rating.pick)!;
  const person = members.get(rating.person)!;
  const own = mine.get(pick.id);
  const scene = features.find(feature => feature.id === pick.id);
  const next = (offset: number) => choose(rows[(index + offset + rows.length) % rows.length].pick);
  return (
    <section className="ml-stage ml-spot" aria-label={personal ? "Your top pick" : "Club spotlight"}
      onTouchStart={e => {
        const t = e.touches[0];
        start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={e => {
        if (!start.current || e.touches.length || rows.length === 1) return;
        const dx = e.changedTouches[0].clientX - start.current.x;
        const dy = e.changedTouches[0].clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > Math.max(60, Math.abs(dy))) next(dx < 0 ? 1 : -1);
      }}>
      {scene && <img className="ml-scene" alt="" key={scene.art} src={"/everlist/feature/" + scene.art + ".webp"} />}
      <div className="ml-feature" aria-live="polite" aria-atomic="true">
        <div className="ml-feature-main" key={pick.id}>
          <div className="ml-kicker">{personal ? "Your top pick" : "Club spotlight"}</div>
          <h1>{pick.title}</h1>
          <div className="ml-byline">
            <Category kind={pick.kind} />
            {pick.by && <span>{pick.by}</span>}
          </div>
          <div className="ml-attribution">
            {personal ? <span>Your score</span> : (
              <button onClick={() => visit(person)} aria-label={`View ${person.name}’s list`}>
                <Avatar p={person} size={30} /><span>{person.name}</span>
              </button>
            )}
            <strong><Star size={15} fill="currentColor" /> {scoreLabel(rating.score)}</strong>
            {!personal && own && <span>You {scoreLabel(own.score)}</span>}
          </div>
          {rating.review && <p className="ml-quote">“{rating.review}”</p>}
        </div>
        <button className="ml-feature-art" data-media={pick.kind} onClick={() => open(pick)}
          aria-label={"See ratings for " + pick.title} key={"cover-" + pick.id}>
          <Cover m={pick} styleName="ml-jacket" />
        </button>
      </div>
      <div className="ml-stage-actions">
        {personal ? (
          <button className="primary" onClick={viewList}>View my list <ArrowRight size={18} /></button>
        ) : (
          <button className="primary" onClick={() => rank(pick)}>
            {own ? <PenLine size={17} /> : <Plus size={18} />}
            {own ? "Edit my score" : "Rate it too"}
          </button>
        )}
        <button className="ml-detail" onClick={() => open(pick)}>Details</button>
      </div>
      {rows.length > 1 && (
        <div className="ml-deck">
          <button aria-label="Previous spotlight" onClick={() => next(-1)}><ChevronLeft size={19} /></button>
          <span>{index + 1} / {rows.length}</span>
          <button aria-label="Next spotlight" onClick={() => next(1)}><ChevronRight size={19} /></button>
        </div>
      )}
    </section>
  );
}

type StartProps = Omit<SpotlightProps, "personal"> & {
  viewer: string;
  kind: Filter;
  select: (value: Filter) => void;
};

export function DiscoverStart(props: StartProps) {
  const { viewer, mine, media, rows, kind, select, add } = props;
  const picks = spotlightPicks(rows, viewer);
  const first = !mine.size;
  const personal = !picks.length;
  const emptyCategory = kind !== "all" && !rows.length;
  return (
    <>
      {first && <Welcome add={add} about={props.about} kind={kind} />}
      {!first && rows.length > 0 && (
        <Spotlight {...props} key={kind}
          rows={personal ? ranked(rows, media).slice(0, 1) : picks} personal={personal} />
      )}
      {(!personal || kind !== "all") && <Filters value={kind} onPick={select} />}
      {emptyCategory && (
        <section className="shelf video-intro">
          <span className="link-badge">{kind === "video" ? <Link2 aria-hidden /> : <Icon kind={kind} size={26} />}</span>
          <div>
            <h2>{kind === "video" ? "Rank a video" : "Be the first to rate " + labels[kind].toLowerCase()}</h2>
            {kind === "video" && <p>Paste a public YouTube or Vimeo link. We’ll find the title and thumbnail.</p>}
          </div>
          <button className="primary" onClick={() => add(kind)}>
            <Plus size={18} /> Add {kind === "game" ? "game" : singular[kind].toLowerCase()}
          </button>
        </section>
      )}
      {personal && kind === "all" && <Categories add={add} started={!first} />}
    </>
  );
}
