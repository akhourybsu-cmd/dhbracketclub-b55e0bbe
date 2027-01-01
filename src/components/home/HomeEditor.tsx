import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Clapperboard,
  Eye,
  EyeOff,
  Gamepad2,
  LayoutGrid,
  Loader2,
  Newspaper,
  PanelsTopLeft,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { MobileIconButton } from "@/components/mobile/MobileIconButton";
import { SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  activeFocus,
  defaultHomeLayout,
  shiftItem,
  visibleBlocks,
  type HomeBlock,
  type HomeLayout,
} from "@/lib/home/layout";
import { homeShortcut, type HomeSection } from "@/lib/home/mobileHome";
import { DisplayOptions, LayoutOptions } from "./HomeLayoutOptions";
import { keyFor, type UseQuickBarReturn } from "./useQuickBar";

export type EditorPage = "Layout" | "Display" | "Shortcuts" | "In focus";
const sections: Record<HomeBlock, [string, LucideIcon]> = {
  priority: ["For you", Sparkles],
  flamingo: ["The Flamingo Protocol", Clapperboard],
  apps: ["Your apps", LayoutGrid],
  score: ["DH Score", Shield],
  activity: ["Club activity", Newspaper],
  focus: ["In focus", PanelsTopLeft],
};

interface Props {
  initial: EditorPage;
  layout: HomeLayout;
  shortcuts: UseQuickBarReturn;
  eligible: HomeBlock[];
  hasPocket: boolean;
  focusOptions: string[];
  tabs: { key: HomeSection; label: string }[];
  preview: (draft: HomeLayout, rows: UseQuickBarReturn["pinned"]) => ReactNode;
  save: (layout: HomeLayout) => Promise<void>;
  close: () => void;
}

function Movers({
  label,
  index,
  count,
  move,
}: {
  label: string;
  index: number;
  count: number;
  move: (step: 1 | -1) => void;
}) {
  return (
    <>
      <MobileIconButton aria-label={`Move ${label} up`} disabled={!index} onClick={() => move(-1)}>
        <ArrowUp size={17} />
      </MobileIconButton>
      <MobileIconButton
        aria-label={`Move ${label} down`}
        disabled={index === count - 1}
        onClick={() => move(1)}
      >
        <ArrowDown size={17} />
      </MobileIconButton>
    </>
  );
}

export function HomeEditor({
  initial,
  layout,
  shortcuts,
  eligible,
  hasPocket,
  focusOptions,
  tabs,
  preview,
  save,
  close,
}: Props) {
  const [opening] = useState(layout);
  const [draft, setDraft] = useState(opening);
  const [current, selectPage] = useState(initial);
  const [previewing, setPreviewing] = useState(false);
  const previewButton = useRef<HTMLButtonElement>(null);
  const previewPane = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (previewing) previewPane.current?.focus({ preventScroll: true });
  }, [previewing]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [message, announce] = useState("");
  const patch = (fields: Partial<HomeLayout>) => setDraft((prev) => ({ ...prev, ...fields }));
  const pages: EditorPage[] = ["Layout", "Display"];
  if (eligible.includes("apps")) pages.push("Shortcuts");
  if (focusOptions.length) pages.push("In focus");
  const page = pages.includes(current) ? current : "Layout";
  const order = draft.order.filter((id) => eligible.includes(id));
  const shown = visibleBlocks(draft, eligible);
  const firstTab = tabs.find((tab) => tab.key === draft.activity) ?? tabs[0];
  const focus = activeFocus(draft, focusOptions);
  const catalog = [...shortcuts.pinned, ...shortcuts.available].sort(
    (a, b) => a.sort_order - b.sort_order,
  );
  const byKey = new Map(catalog.map((row) => [keyFor(row.asset.slug), row]));
  const options = [...byKey.keys()];
  const pins = draft.pins
    ? [...new Set(draft.pins.map(keyFor))].filter((slug) => options.includes(slug))
    : options.slice(0, 4);
  const editingBlock = page === "Shortcuts" ? "apps" : page === "In focus" ? "focus" : null;
  const currentTitle = previewing
    ? "Home preview"
    : page === "Shortcuts"
      ? "Your shortcuts"
      : "Customize home";

  function reset() {
    const defaults = defaultHomeLayout();
    if (page === "Layout") setDraft({ ...defaults, pins: draft.pins, focus: draft.focus });
    if (page === "Shortcuts") patch({ pins: null });
    if (page === "In focus") patch({ focus: null });
    if (page === "Display") {
      patch({
        columns: defaults.columns,
        shortcutStyle: defaults.shortcutStyle,
        activityLimit: defaults.activityLimit,
      });
    }
  }
  function backToEditor() {
    setPreviewing(false);
    previewButton.current?.focus();
  }

  function reorder(block: HomeBlock, step: 1 | -1) {
    const moved = shiftItem(order, block, step);
    // Keep the places of unavailable sections for when the club re-enables one.
    patch({ order: draft.order.map((id) => moved[order.indexOf(id)] ?? id) });
    announce(`${sections[block][0]} moved to position ${moved.indexOf(block) + 1}.`);
  }

  function toggle(block: HomeBlock) {
    const visible = shown.includes(block);
    const hidden = draft.hidden.filter((id) => !shown.includes(id) && id !== block);
    patch({ hidden: visible ? [...hidden, block] : hidden });
  }

  async function finish() {
    if (busy) return;
    if (JSON.stringify(opening) === JSON.stringify(draft)) return close();
    setBusy(true);
    setError(false);
    try {
      await save(draft);
      close();
    } catch {
      setBusy(false);
      setError(true);
    }
  }

  return (
    <SheetContent
      side="bottom"
      className="home-sheet home-editor"
      data-preview={previewing}
      onEscapeKeyDown={(e) => {
        if (busy || previewing) e.preventDefault();
        if (previewing && !busy) backToEditor();
      }}
      onInteractOutside={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <SheetHeader>
        <SheetTitle>{currentTitle}</SheetTitle>
        <SheetDescription>
          {previewing ? (
            <>
              Scroll to preview. Tap Done to save.
              <span className="sr-only">
                {" "}
                Sections in order: {shown.map((id) => sections[id][0]).join(", ")}.
              </span>
            </>
          ) : (
            "Only you see these changes in this club."
          )}
        </SheetDescription>
      </SheetHeader>
      <div
        className="home-editor-fields"
        hidden={previewing}
        ref={(el) => {
          if (el) el.inert = busy;
        }}
      >
        {pages.length > 1 && (
          <div className="home-segment home-editor-tabs" role="group" aria-label="Customize">
            {pages.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === page}
                onClick={() => {
                  selectPage(id);
                  announce("");
                }}
              >
                {id}
              </button>
            ))}
          </div>
        )}
        <div className="home-sheet-scroll" key={page}>
          {editingBlock && !shown.includes(editingBlock) && (
            <button className="home-pin-option" onClick={() => toggle(editingBlock)}>
              <Eye size={17} />
              <span>Show {sections[editingBlock][0]} on Home</span>
              <Plus size={17} />
            </button>
          )}
          {page === "Layout" && (
            <>
              <LayoutOptions
                draft={draft}
                patch={patch}
                eligible={eligible}
                label={(id) => sections[id][0]}
              />
              {hasPocket && (
                <button
                  className="home-pocket-option"
                  role="switch"
                  aria-checked={draft.pocket}
                  onClick={() => patch({ pocket: !draft.pocket })}
                >
                  <Gamepad2 size={18} /> DH Pocket launcher <span aria-hidden />
                </button>
              )}
              <h3>Home sections</h3>
              {order.map((id, index) => {
                const [label, Icon] = sections[id];
                const on = shown.includes(id);
                return (
                  <div className="home-pin-row" data-muted={!on} key={id}>
                    <span>
                      <Icon size={17} />
                      {label}
                    </span>
                    <Movers
                      label={label}
                      index={index}
                      count={order.length}
                      move={(step) => reorder(id, step)}
                    />
                    <MobileIconButton
                      disabled={on && shown.length === 1}
                      aria-label={`${on ? "Hide" : "Show"} ${label}`}
                      onClick={() => toggle(id)}
                    >
                      {on ? <Eye size={18} /> : <EyeOff size={18} />}
                    </MobileIconButton>
                  </div>
                );
              })}
              {tabs.length > 1 && shown.includes("activity") && (
                <>
                  <h3>Open club activity to</h3>
                  <div className="home-segment" role="group" aria-label="Default activity">
                    {tabs.map((tab) => (
                      <button
                        key={tab.key}
                        aria-pressed={firstTab?.key === tab.key}
                        onClick={() => patch({ activity: tab.key })}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {page === "Display" && <DisplayOptions draft={draft} patch={patch} eligible={eligible} />}
          {page === "Shortcuts" && (
            <>
              <h3>
                Pinned apps{" "}
                <span>
                  {pins.length} / {shortcuts.max}
                </span>
              </h3>
              {pins.map((key, index) => {
                const meta = homeShortcut(key);
                if (!meta) return null;
                return (
                  <div className="home-pin-row" key={key}>
                    <span>
                      <span className="home-shortcut-icon" data-slug={key}>
                        <meta.icon size={17} />
                      </span>
                      {meta.label}
                    </span>
                    <Movers
                      label={meta.label}
                      index={index}
                      count={pins.length}
                      move={(step) => {
                        patch({ pins: shiftItem(pins, key, step) });
                        announce(`${meta.label} moved to position ${index + step + 1}.`);
                      }}
                    />
                    <MobileIconButton
                      aria-label={`Unpin ${meta.label}`}
                      onClick={() => patch({ pins: pins.filter((k) => k !== key) })}
                    >
                      <X size={17} />
                    </MobileIconButton>
                  </div>
                );
              })}
              {options.length > pins.length && (
                <h3>
                  {pins.length >= shortcuts.max ? "Unpin an app to add another" : "More apps"}
                </h3>
              )}
              {options
                .filter((key) => !pins.includes(key))
                .map((key) => {
                  const meta = homeShortcut(key);
                  return (
                    meta && (
                      <button
                        key={key}
                        className="home-pin-option"
                        disabled={pins.length >= shortcuts.max}
                        onClick={() => patch({ pins: [...pins, key] })}
                      >
                        <span className="home-shortcut-icon" data-slug={key}>
                          <meta.icon size={17} />
                        </span>
                        <span>{meta.label}</span>
                        <Plus size={17} />
                      </button>
                    )
                  );
                })}
            </>
          )}
          {page === "In focus" && (
            <>
              <h3>
                Choose up to four cards <span>{focus.length} / 4</span>
              </h3>
              <p className="home-focus-hint">
                {focus.length === 4
                  ? "Remove a card to pick another."
                  : "Cards appear in the order you pick them."}
              </p>
              {focusOptions.map((key) => {
                const meta = homeShortcut(key);
                const selected = focus.includes(key);
                const label = key === "nexus-defense" ? "Resume Nexus Defense" : meta?.label;
                return (
                  meta && (
                    <button
                      key={key}
                      className="home-pin-option"
                      aria-pressed={selected}
                      disabled={selected ? focus.length === 1 : focus.length === 4}
                      onClick={() => {
                        const next = selected ? focus.filter((k) => k !== key) : [...focus, key];
                        patch({ focus: next.length ? next : null });
                      }}
                    >
                      <span className="home-shortcut-icon" data-slug={key}>
                        <meta.icon size={17} />
                      </span>
                      <span>{label}</span>
                      {selected ? <b aria-hidden>{focus.indexOf(key) + 1}</b> : <Plus size={17} />}
                    </button>
                  )
                );
              })}
              <p className="home-focus-hint">
                {draft.focus ? "Your picks" : "Automatic"}
                {shown.includes("focus") ? " · Hide this section in Layout." : ""}
              </p>
            </>
          )}
        </div>
      </div>
      {previewing && (
        <div
          className="home-layout-preview"
          role="region"
          aria-label="Preview your Home"
          tabIndex={0}
          ref={previewPane}
        >
          <div
            aria-hidden
            ref={(el) => {
              if (el) el.inert = true;
            }}
          >
            {preview(
              draft,
              pins.flatMap((key) => byKey.get(key) ?? []),
            )}
          </div>
        </div>
      )}
      {error && (
        <div role="alert" className="home-save-error">
          Couldn’t save. Check your connection and press Done to retry.
        </div>
      )}
      <div className="home-sheet-actions">
        {!previewing && (
          <button
            className="home-reset"
            disabled={busy}
            onClick={reset}
            aria-label={page === "In focus" ? "Automatic" : "Reset " + page.toLowerCase()}
          >
            <RotateCcw size={15} /> {page === "In focus" ? "Automatic" : "Reset"}
          </button>
        )}
        <button
          ref={previewButton}
          className="home-preview-button"
          disabled={busy}
          onClick={() => (previewing ? backToEditor() : setPreviewing(true))}
        >
          {previewing ? (
            <>
              <ArrowLeft size={16} />
              Back to editing
            </>
          ) : (
            <>
              <Eye size={17} />
              Preview
            </>
          )}
        </button>
        <button className="home-done-button" onClick={finish} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}{" "}
          {busy ? "Saving" : "Done"}
        </button>
      </div>
      <div className="sr-only" role="status">
        {message}
      </div>
    </SheetContent>
  );
}
