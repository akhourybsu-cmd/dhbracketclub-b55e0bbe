import { useState } from "react";
import { ArrowRight, Check, HeartPulse, Goal, Route, RotateCcw, Shield } from "lucide-react";
import { defaultPlan, type WeeklyPlan } from "../../../supabase/functions/_shared/call-sheet/book";
import "./practice.css";

type Allocation = WeeklyPlan["practice"];
const groups = [
  ["offense", "O", "Offense", "Execution", Route],
  ["defense", "D", "Defense", "Containment", Shield],
  ["special", "ST", "Special teams", "Kicking", Goal],
  ["recovery", "R", "Recovery", "Less fatigue", HeartPulse],
] as const;
type Group = (typeof groups)[number][0];

export function PracticePeriods({
  value,
  change,
  locked,
}: {
  value: Allocation;
  change: (v: Allocation) => void;
  locked: boolean;
}) {
  const [selected, setSelected] = useState<Group | null>(null);
  const source = !locked && selected && value[selected] > 0 ? selected : null;
  const total = groups.reduce((n, [g]) => n + value[g], 0);
  const invalid = total !== 6 || groups.some(([k]) => !Number.isInteger(value[k]) || value[k] < 0 || value[k] > 6);

  function move(unit: Group) {
    if (locked) return;
    if (!source) {
      setSelected(unit);
      return;
    }
    if (source !== unit) change({ ...value, [source]: value[source] - 1, [unit]: value[unit] + 1 });
    setSelected(null);
  }
  return (
    <div className="cs-period-planner" onKeyDown={(e) => {
      if (e.key === "Escape") setSelected(null);
    }}>
      <div className="cs-unit-head">
        <h3>Weekly practice</h3>
        <span>{total}/6 periods</span>
      </div>
      {invalid ? (
        <button
          type="button"
          disabled={locked}
          onClick={() => {
            change(defaultPlan().practice);
            setSelected(null);
          }}
        >
          <RotateCcw size={15} />
          Restore six periods
        </button>
      ) : (
        <>
          <div className="cs-period-track" role="group" aria-label="Practice periods">
            {groups.flatMap(([k, abbr, name, , Icon]) =>
              Array.from({ length: value[k] }, (_, i) => (
                <button
                  type="button"
                  key={k + i}
                  disabled={locked}
                  data-unit={k}
                  aria-label={source && source !== k
                    ? "Transfer to " + name
                    : `${name} period ${i + 1} of ${value[k]}`}
                  aria-pressed={source === k}
                  onClick={() => move(k)}
                >
                  <Icon size={16} aria-hidden />
                  {abbr}
                </button>
              )),
            )}
          </div>
          {!locked && (
            <p aria-live="polite">
              {source
                ? "Give one " + groups.find(([k]) => k === source)![2].toLowerCase() + " period to…"
                : "Tap a period, then the unit you want to train."}
            </p>
          )}
          <div role="group" aria-label="Allocate practice periods" className="cs-period-options">
            {groups.map(([k, , name, skill]) => (
              <button
                type="button"
                key={k}
                disabled={locked || (!source && value[k] === 0)}
                aria-pressed={source === k}
                aria-label={
                  source && source !== k
                    ? "Move one " + source + " period to " + name
                    : name + " · " + value[k] + " periods"
                }
                aria-description={skill}
                onClick={() => move(k)}
              >
                <b>{name}<small>{skill}</small></b>
                <span>
                  {source === k ? <Check size={14} /> : source ? <ArrowRight size={14} /> : null}
                  {value[k]}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
