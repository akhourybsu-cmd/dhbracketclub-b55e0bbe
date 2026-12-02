import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { jerseyInk } from "@/lib/callSheet/crest";
import { ArrowRight, ArrowLeft, LoaderCircle, RotateCcw, Undo2, Shield, Shirt, MapPin } from "lucide-react";
import {
  FranchiseMark,
  FranchiseHelmet,
  UniformSample,
  type CrestFrame,
  type CrestPattern,
  type CrestSymbol,
  type HelmetStripe,
} from "./FranchiseMark";
import "./franchise-setup.css";

const initialDesign = {
  color: "#264753",
  awayColor: "#f3e8cc",
  crest: "wing" as CrestSymbol,
  crestFrame: "shield" as CrestFrame,
  crestPattern: "stripe" as CrestPattern,
  helmetStripe: "single" as HelmetStripe,
  numberStyle: "block",
  fieldMark: "initials",
};
type Design = typeof initialDesign;
const crests: CrestSymbol[] = ["wing", "bolt", "shield", "mountain", "anchor", "star"];
const frames: CrestFrame[] = ["shield", "round", "diamond"];
const patterns: CrestPattern[] = ["solid", "stripe", "chevron"];
const stripes: HelmetStripe[] = ["single", "double", "none"];

const sections = [
  { key: "identity", label: "Identity", title: "Name your team", Icon: MapPin },
  { key: "crest", label: "Crest", title: "Choose your crest", Icon: Shield },
  { key: "uniform", label: "Uniform", title: "Set your uniform", Icon: Shirt },
] as const;
type Panel = (typeof sections)[number]["key"];
const fields = [
  { key: "city", label: "City or locality", max: 32, placeholder: "Harbor Point" },
  { key: "name", label: "Team nickname", max: 32, placeholder: "Pilots" },
  { key: "abbr", label: "Scoreboard initials", max: 4, placeholder: "HBP" },
  { key: "stadium", label: "Home ground", max: 60, placeholder: "East Pier Field" },
] as const;

function suggestedInitials(city: string) {
  const words =
    city
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .match(/[A-Z0-9]+/g) ?? [];
  return words.length > 1
    ? words
        .map((word) => word[0])
        .join("")
        .slice(0, 4)
    : (words[0]?.slice(0, 3) ?? "");
}

function Options<T extends string>({
  label,
  choices,
  selected,
  choose,
  swatch,
}: {
  label: string;
  choices: T[];
  selected: T;
  choose: (value: T) => void;
  swatch?: (value: T) => ReactNode;
}) {
  return (
    <fieldset className={swatch ? "csf-choice-row csf-swatch-row" : "csf-choice-row"}>
      <legend>{label}</legend>
      <div>
        {choices.map((value) => (
          <button
            type="button"
            className="csf-chip"
            key={value}
            aria-pressed={value === selected}
            onClick={() => choose(value)}
          >
            {swatch && <span aria-hidden="true" className="csf-design-swatch">{swatch(value)}</span>}
            {value}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function FranchiseEditor({
  cpu,
  busy,
  onSave,
  opponents = [],
}: {
  opponents?: { abbr: string; color: string; awayColor: string }[];
  cpu: boolean;
  busy: boolean;
  onSave: (identity: Record<string, unknown>) => Promise<void>;
}) {
  const [entered, setEntered] = useState({
    city: "",
    name: "",
    abbr: null as string | null,
    stadium: null as string | null,
  });
  const details = {
    ...entered,
    abbr: entered.abbr ?? suggestedInitials(entered.city),
    stadium: entered.stadium ?? (entered.city.trim() ? entered.city.trim() + " Field" : ""),
  };
  const [panel, setPanel] = useState<Panel>("identity");
  const section = sections.find((s) => s.key === panel)!;
  const sectionId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const focusOnChange = useRef<"heading" | keyof typeof details | null>(null);
  const submitting = useRef(false);
  const [sendError, setSendError] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = busy || saving;
  const [versions, setVersions] = useState<Design[]>([initialDesign]);
  const [preview, setPreview] = useState<"home" | "away" | "broadcast" | "grayscale" | "field" | "matchup">(
    "home",
  );
  const design = versions[versions.length - 1];
  const team = { ...design, abbr: details.abbr || "FC" };
  function changeDesign(patch: Partial<Design>) {
    setVersions((old) => {
      const current = old[old.length - 1];
      if ((Object.keys(patch) as (keyof Design)[]).every((key) => current[key] === patch[key])) return old;
      return [...old.slice(-19), { ...current, ...patch }];
    });
  }
  function changeUniform(patch: Pick<Design, "helmetStripe"> | Pick<Design, "numberStyle">) {
    changeDesign(patch);
    if (preview === "field" || preview === "broadcast") setPreview("home");
  }
  const initialsValid = /^[A-Z0-9]{2,4}$/.test(details.abbr);
  const named = fields.every((f) => details[f.key].trim().length > 0) && initialsValid;
  const valid = named && design.color !== design.awayColor;

  function showPanel(next: Panel, focus: "heading" | "missing" = "heading") {
    if (next === panel) return;
    const missing =
      focus === "missing" &&
      fields.find((f) => !details[f.key].trim() || (f.key === "abbr" && !initialsValid));
    focusOnChange.current = missing ? missing.key : "heading";
    setPanel(next);
    setPreview(next === "crest" ? "broadcast" : "home");
  }

  useLayoutEffect(() => {
    if (!focusOnChange.current) return;
    const target =
      focusOnChange.current === "heading"
        ? heading.current
        : form.current?.querySelector<HTMLInputElement>(`input[name="${focusOnChange.current}"]`);
    target?.focus();
    focusOnChange.current = null;
  }, [panel]);
  const closest = opponents.reduce<{ abbr: string; color: string; awayColor: string } | null>(
    (best, other) => {
      const distance = (color: string) =>
        [1, 3, 5].reduce(
          (total, k) =>
            total + (parseInt(color.slice(k, k + 2), 16) - parseInt(team.color.slice(k, k + 2), 16)) ** 2,
          0,
        );
      return !best || distance(other.color) < distance(best.color) ? other : best;
    },
    null,
  );
  async function enterFranchise() {
    if (!valid || pending || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setSendError("");
    try {
      await onSave({ ...design, ...Object.fromEntries(fields.map((f) => [f.key, details[f.key].trim()])) });
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Your franchise couldn’t be entered. Try again.");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (cpu || panel === "uniform") void enterFranchise();
    else if (named) showPanel(panel === "identity" ? "crest" : "uniform");
  }
  return (
    <form className="csf-office-form csf-franchise-setup" onSubmit={submit} ref={form} aria-busy={pending}
      style={{
        "--csf-kit-color": design.color,
        "--csf-kit-away": design.awayColor,
        "--csf-swatch-color": preview === "away" ? design.awayColor : design.color,
        "--csf-swatch-ink": jerseyInk(preview === "away" ? design.awayColor : design.color),
      } as CSSProperties}
    >
      <fieldset disabled={pending} className="csf-setup-inputs" aria-label="Franchise setup">
        <div
          className={
            "csf-franchise-proof proof-" +
            preview +
            (preview === "field" ? " csf-field-" + team.fieldMark : "")
          }
        >
          <FranchiseMark
            key={[design.crest, design.crestFrame, design.crestPattern].join("-")}
            team={team}
            size={72}
          />
          <div>
            <small>{details.city || "Your city"}</small>
            <strong>{details.name || "Your franchise"}</strong>
            <span>{details.stadium || "Home ground"}</span>
          </div>
          {preview === "field" ? (
            <b className="csf-field-label">{team.abbr}</b>
          ) : preview === "matchup" ? (
            <div className="csf-matchup-kits">
              <span>
                {team.abbr}
                <UniformSample team={team} away />
              </span>
              <span>
                {closest?.abbr || "Home"}
                <UniformSample team={closest ?? team} />
              </span>
            </div>
          ) : preview === "broadcast" ? (
            <b className="csf-proof-bug">{team.abbr} · 0</b>
          ) : (
            <UniformSample
              key={[preview, design.helmetStripe, design.numberStyle].join("-")}
              team={team}
              away={preview === "away"}
            />
          )}
        </div>
        <div className="csf-studio-nav" role="group" aria-label="Franchise design sections">
          {sections.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={panel === key}
              aria-controls={sectionId}
              onClick={() => showPanel(key)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        <div id={sectionId} className="csf-setup-stage">
          <div className="csf-setup-title">
            <h3 tabIndex={-1} ref={heading}>
              {section.title}
            </h3>
            {!cpu && (
              <span aria-label={`Step ${sections.indexOf(section) + 1} of 3`}>
                {sections.indexOf(section) + 1} / 3
              </span>
            )}
          </div>
          {panel === "identity" && (
            <div className="csf-two-fields csf-studio-panel">
              {fields.map((f, index) => (
                <label key={f.key}>
                  {f.label}
                  <input
                    required
                    name={f.key}
                    aria-label={f.label}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" || e.nativeEvent.isComposing || !fields[index + 1]) return;
                      e.preventDefault();
                      form.current
                        ?.querySelector<HTMLInputElement>(`input[name="${fields[index + 1].key}"]`)
                        ?.focus();
                    }}
                    autoCapitalize={f.key === "abbr" ? "characters" : "words"}
                    enterKeyHint={f.key === "stadium" ? "done" : "next"}
                    aria-describedby={
                      f.key === "abbr" && entered.city.trim() && !initialsValid
                        ? sectionId + "-initials"
                        : undefined
                    }
                    maxLength={f.max}
                    minLength={f.key === "abbr" ? 2 : 1}
                    pattern={f.key === "abbr" ? "[A-Z0-9]{2,4}" : undefined}
                    placeholder={f.placeholder}
                    value={details[f.key]}
                    autoComplete="off"
                    onChange={(e) =>
                      setEntered({
                        ...entered,
                        [f.key]:
                          f.key === "abbr"
                            ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                            : e.target.value,
                      })
                    }
                  />
                  {f.key === "abbr" && entered.city.trim() && !initialsValid && (
                    <small id={sectionId + "-initials"}>Use 2–4 letters or numbers.</small>
                  )}
                </label>
              ))}
            </div>
          )}
          {panel === "crest" && (
            <div className="csf-studio-panel">
              <fieldset className="csf-choice-row">
                <legend>Crest</legend>
                <div className="csf-symbol-choices">
                  {crests.map((crest) => (
                    <button
                      type="button"
                      key={crest}
                      aria-label={crest + " crest"}
                      aria-pressed={design.crest === crest}
                      onClick={() => changeDesign({ crest })}
                    >
                      <FranchiseMark team={{ ...team, crest }} size={32} />
                    </button>
                  ))}
                </div>
              </fieldset>
              <Options
                label="Border"
                choices={frames}
                swatch={(crestFrame) => <FranchiseMark team={{ ...team, crestFrame }} size={28} />}
                selected={design.crestFrame}
                choose={(crestFrame) => changeDesign({ crestFrame })}
              />
              <Options
                label="Pattern"
                choices={patterns}
                swatch={(crestPattern) => <FranchiseMark team={{ ...team, crestPattern }} size={28} />}
                selected={design.crestPattern}
                choose={(crestPattern) => changeDesign({ crestPattern })}
              />
            </div>
          )}
          {panel === "uniform" && (
            <div className="csf-studio-panel">
              <Options
                label="Helmet stripe"
                choices={stripes}
                swatch={(helmetStripe) => <FranchiseHelmet team={{ ...team, helmetStripe }} away={preview === "away"} />}
                selected={design.helmetStripe}
                choose={(helmetStripe) => changeUniform({ helmetStripe })}
              />
              <Options
                label="Jersey numbers"
                choices={["block", "outline", "slab"]}
                swatch={(style) => <b className="csf-number-swatch" data-lettering={style}>12</b>}
                selected={design.numberStyle}
                choose={(numberStyle) => changeUniform({ numberStyle })}
              />
              <Options
                label="End zone"
                choices={["initials", "stripes", "chevrons"]}
                swatch={(mark) => <b className="csf-endzone-swatch" data-mark={mark}>{mark === "initials" ? team.abbr : null}</b>}
                selected={design.fieldMark}
                choose={(fieldMark) => {
                  changeDesign({ fieldMark });
                  setPreview("field");
                }}
              />
              <div className="csf-two-fields">
                {(["color", "awayColor"] as const).map((key, i) => (
                  <label key={key}>
                    {i ? "Away uniform" : "Home uniform"}
                    <input
                      type="color"
                      value={design[key]}
                      onChange={(e) => {
                        changeDesign({ [key]: e.target.value });
                        setPreview(i ? "away" : "home");
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
          {panel !== "identity" && (
            <details className="csf-setup-previews">
              <summary>Preview kit</summary>
              <Options<typeof preview>
                label="Preview"
                choices={["home", "away", "broadcast", "grayscale", "field", "matchup"]}
                selected={preview}
                choose={setPreview}
              />
            </details>
          )}
        </div>
        {design.color === design.awayColor && (
          <p role="status">Choose a different away color so the uniforms are distinguishable.</p>
        )}
        {panel !== "identity" && (
          <div className="csf-actions">
            <button
              type="button"
              className="csf-quiet"
              disabled={versions.length < 2}
              onClick={() => setVersions((old) => old.slice(0, -1))}
            >
              <Undo2 size={15} />
              Undo design
            </button>
            <button type="button" className="csf-quiet" onClick={() => changeDesign(initialDesign)}>
              <RotateCcw size={15} />
              Reset design
            </button>
          </div>
        )}
        {panel !== "identity" && !named && (
          <button type="button" className="csf-text-button" onClick={() => showPanel("identity", "missing")}>
            Complete team identity
            <ArrowRight size={14} />
          </button>
        )}
        {!cpu && panel === "identity" && (
          <p className="csf-setup-note">
            Your first job as coach is to build the roster and write the playbook.
          </p>
        )}
        {sendError && (
          <p role="alert" className="csf-form-error">
            {sendError}
          </p>
        )}
        <div className="csf-setup-footer">
          {!cpu && panel === "uniform" && (
            <button type="button" className="csf-quiet" onClick={() => showPanel("crest")}>
              <ArrowLeft size={15} /> Back to crest
            </button>
          )}
          {!cpu && panel !== "uniform" && (
            <button type="submit" className="csf-primary" disabled={!named || pending}>
              {panel === "identity" ? "Choose crest" : "Choose uniform"}
              <ArrowRight size={16} />
            </button>
          )}
          <button
            type={cpu || panel === "uniform" ? "submit" : "button"}
            className={cpu || panel === "uniform" ? "csf-primary" : "csf-quiet"}
            disabled={!valid || pending}
            onClick={cpu || panel === "uniform" ? undefined : () => void enterFranchise()}
          >
            {saving ? "Entering franchise…" : cpu ? "Add CPU franchise" : "Enter franchise"}
            {saving ? <LoaderCircle className="csf-entry-pending" size={16} /> : <ArrowRight size={16} />}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
