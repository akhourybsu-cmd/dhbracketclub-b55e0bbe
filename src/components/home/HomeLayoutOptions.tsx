import { useId } from "react";
import {
  Check,
  Clapperboard,
  Columns2,
  LayoutPanelLeft,
  PanelsTopLeft,
  Rows3,
  Shield,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import clubhouse from "@/assets/home-clubhouse.webp";
import {
  applyHomePreset,
  HOME_PRESETS,
  matchingHomePreset,
  visibleBlocks,
  type HomeBlock,
  type HomeLayout,
} from "@/lib/home/layout";

interface Options {
  draft: HomeLayout;
  patch: (fields: Partial<HomeLayout>) => void;
}

// The miniatures reflect the actual first visible section, even if the member
// has hidden a preset's usual lead section or their club doesn't offer it.
function LayoutSample({ layout, lead }: { layout: HomeLayout; lead: HomeBlock }) {
  const Icon = lead === "score" ? Shield : lead === "focus" ? PanelsTopLeft : lead === "flamingo" ? Clapperboard : Sparkles;
  return (
    <span className="home-sample" data-lead={lead} data-columns={layout.columns} aria-hidden>
      <span
        className="home-sample-cover"
        data-size={layout.minimal ? "none" : layout.compact ? "small" : "full"}
      >
        {!layout.minimal && <img src={clubhouse} alt="" />}
        <i />
        <i />
        <i />
      </span>
      <span className="home-sample-body">
        {lead === "apps" || lead === "activity" ? (
          <span className="home-sample-items">
            <i />
            <i />
            <i />
            <i />
          </span>
        ) : (
          <span className="home-sample-feature">
            <Icon size={16} />
            <i />
            <i />
          </span>
        )}
        {layout.columns !== "single" && (
          <span className="home-sample-side">
            <i />
            <i />
            <i />
          </span>
        )}
      </span>
    </span>
  );
}

export function LayoutOptions({
  draft,
  patch,
  eligible,
  label,
}: Options & {
  eligible: HomeBlock[];
  label: (id: HomeBlock) => string;
}) {
  const preset = matchingHomePreset(draft);
  const groupId = useId();
  return (
    <>
      <h3>
        Starting layouts <span>{preset ?? "Custom"}</span>
      </h3>
      <div className="home-presets" role="group" aria-label="Starting layouts">
        {HOME_PRESETS.map((name) => {
          const next = applyHomePreset(draft, name);
          const first = visibleBlocks(next, eligible)[0];
          return (
            <button
              key={name}
              aria-label={name}
              aria-describedby={groupId + name}
              aria-pressed={name === preset}
              onClick={() => patch(next)}
            >
              <LayoutSample layout={next} lead={first} />
              <span className="home-preset-title">
                {name}
                {name === preset && <Check size={15} strokeWidth={3} />}
              </span>
              <small id={groupId + name}>{label(first)} first</small>
            </button>
          );
        })}
      </div>
      <h3>Header</h3>
      <div className="home-segment" role="group" aria-label="Header style">
        {(["Clubhouse", "Compact", "Minimal"] as const).map((style) => (
          <button
            key={style}
            aria-pressed={
              style === (draft.minimal ? "Minimal" : draft.compact ? "Compact" : "Clubhouse")
            }
            onClick={() => patch({ compact: style === "Compact", minimal: style === "Minimal" })}
          >
            {style}
          </button>
        ))}
      </div>
    </>
  );
}

const columns: [HomeLayout["columns"], string, LucideIcon][] = [
  ["auto", "Auto", LayoutPanelLeft],
  ["single", "Single", Rows3],
  ["split", "Split", Columns2],
];
const descriptions = {
  auto: "Groups related sections when space allows.",
  single: "One centered column on every screen.",
  split: "Two equal columns. Stacks on small screens.",
};

export function DisplayOptions({ draft, patch, eligible }: Options & { eligible: HomeBlock[] }) {
  return (
    <>
      {eligible.includes("apps") && (
        <>
          <h3>App shortcuts</h3>
          <div
            role="group"
            aria-label="Shortcut style"
            className="home-segment home-display-options"
          >
            {(["tiles", "rows", "list"] as const).map((style) => (
              <button
                key={style}
                aria-pressed={draft.shortcutStyle === style}
                onClick={() => patch({ shortcutStyle: style })}
              >
                <span className="home-shortcut-sample" data-style={style} aria-hidden>
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                {style[0].toUpperCase() + style.slice(1)}
              </button>
            ))}
          </div>
        </>
      )}
      {eligible.includes("activity") && (
        <>
          <h3>Updates before “Show all”</h3>
          <div role="group" aria-label="Club activity length" className="home-segment">
            {([3, 5, 8] as const).map((limit) => (
              <button
                key={limit}
                aria-label={limit + " updates"}
                aria-pressed={draft.activityLimit === limit}
                onClick={() => patch({ activityLimit: limit })}
              >
                {limit}
              </button>
            ))}
          </div>
        </>
      )}
      <h3>Wide screens</h3>
      <div role="group" aria-label="Wide screens" className="home-segment home-display-options">
        {columns.map(([key, name, Icon]) => (
          <button
            key={key}
            aria-pressed={draft.columns === key}
            onClick={() => patch({ columns: key })}
          >
            <Icon size={23} strokeWidth={1.65} aria-hidden />
            {name}
          </button>
        ))}
      </div>
      <p className="home-columns-hint" aria-live="polite">
        {descriptions[draft.columns]}
      </p>
    </>
  );
}
