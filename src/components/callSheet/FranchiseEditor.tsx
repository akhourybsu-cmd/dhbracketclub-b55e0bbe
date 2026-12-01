import { useState, type FormEvent } from "react";
import { ArrowRight, RotateCcw, Undo2, Shield, Shirt, MapPin } from "lucide-react";
import {
  FranchiseMark,
  UniformSample,
  type CrestFrame,
  type CrestPattern,
  type CrestSymbol,
  type HelmetStripe,
} from "./FranchiseMark";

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

function Options<T extends string>({
  label,
  choices,
  selected,
  choose,
}: {
  label: string;
  choices: T[];
  selected: T;
  choose: (value: T) => void;
}) {
  return (
    <fieldset className="csf-choice-row">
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
  const [details, setDetails] = useState({ city: "", name: "", abbr: "", stadium: "" });
  const [panel, setPanel] = useState<"identity" | "crest" | "uniform">("identity");
  const [versions, setVersions] = useState<Design[]>([initialDesign]);
  const [preview, setPreview] = useState<"home" | "away" | "broadcast" | "grayscale" | "field" | "matchup">(
    "home",
  );
  const design = versions[versions.length - 1];
  const team = { ...design, abbr: details.abbr || "FC" };
  const changeDesign = (patch: Partial<Design>) =>
    setVersions((old) => [...old.slice(-19), { ...old[old.length - 1], ...patch }]);
  const fields = [
    { key: "city", label: "City or locality", max: 32, placeholder: "Harbor Point" },
    { key: "name", label: "Team nickname", max: 32, placeholder: "Pilots" },
    { key: "abbr", label: "Scoreboard initials", max: 4, placeholder: "HBP" },
    { key: "stadium", label: "Home ground", max: 60, placeholder: "East Pier Field" },
  ] as const;
  const named = fields.every((f) => details[f.key].trim().length > 0) && /^[A-Z0-9]{2,4}$/.test(details.abbr);
  const valid = named && design.color !== design.awayColor;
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
  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid && !busy)
      void onSave({ ...design, ...Object.fromEntries(fields.map((f) => [f.key, details[f.key].trim()])) });
  }
  return (
    <form className="csf-office-form" onSubmit={submit}>
      <div
        className={
          "csf-franchise-proof proof-" + preview + (preview === "field" ? " csf-field-" + team.fieldMark : "")
        }
      >
        <FranchiseMark team={team} size={72} />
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
          <UniformSample team={team} away={preview === "away"} />
        )}
      </div>
      <div className="csf-studio-nav" role="group" aria-label="Franchise design sections">
        {(
          [
            { key: "identity", label: "Identity", Icon: MapPin },
            { key: "crest", label: "Crest", Icon: Shield },
            { key: "uniform", label: "Uniform", Icon: Shirt },
          ] as const
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={panel === key}
            onClick={() => {
              setPanel(key);
              setPreview(key === "crest" ? "broadcast" : "home");
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {panel !== "identity" && (
        <Options<typeof preview>
          label="Preview"
          choices={["home", "away", "broadcast", "grayscale", "field", "matchup"]}
          selected={preview}
          choose={setPreview}
        />
      )}
      {panel === "identity" && (
        <div className="csf-two-fields csf-studio-panel">
          {fields.map((f) => (
            <label key={f.key}>
              {f.label}
              <input
                required
                maxLength={f.max}
                minLength={f.key === "abbr" ? 2 : 1}
                pattern={f.key === "abbr" ? "[A-Z0-9]{2,4}" : undefined}
                placeholder={f.placeholder}
                value={details[f.key]}
                autoComplete="off"
                onChange={(e) =>
                  setDetails({
                    ...details,
                    [f.key]:
                      f.key === "abbr"
                        ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                        : e.target.value,
                  })
                }
              />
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
            selected={design.crestFrame}
            choose={(crestFrame) => changeDesign({ crestFrame })}
          />
          <Options
            label="Pattern"
            choices={patterns}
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
            selected={design.helmetStripe}
            choose={(helmetStripe) => changeDesign({ helmetStripe })}
          />
          <Options
            label="Jersey numbers"
            choices={["block", "outline", "slab"]}
            selected={design.numberStyle}
            choose={(numberStyle) => changeDesign({ numberStyle })}
          />
          <Options
            label="End zone"
            choices={["initials", "stripes", "chevrons"]}
            selected={design.fieldMark}
            choose={(fieldMark) => changeDesign({ fieldMark })}
          />
          <div className="csf-two-fields">
            {(["color", "awayColor"] as const).map((key, i) => (
              <label key={key}>
                {i ? "Away uniform" : "Home uniform"}
                <input
                  type="color"
                  value={design[key]}
                  onChange={(e) => changeDesign({ [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </div>
      )}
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
        <button type="button" className="csf-text-button" onClick={() => setPanel("identity")}>
          Complete team identity
          <ArrowRight size={14} />
        </button>
      )}
      <button className="csf-primary" disabled={!valid || busy}>
        {cpu ? "Add CPU franchise" : "Enter franchise"}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}
