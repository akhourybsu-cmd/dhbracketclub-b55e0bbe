import { useState } from "react";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { defaultPlan, type WeeklyPlan } from "../../../supabase/functions/_shared/call-sheet/book";
type Allocation = WeeklyPlan["practice"];
const groups = [
  ["offense", "O", "Offense"],
  ["defense", "D", "Defense"],
  ["special", "ST", "Special teams"],
  ["recovery", "R", "Recovery"],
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
  const source = selected && value[selected] > 0 ? selected : null;
  const total = groups.reduce((n, [g]) => n + value[g], 0);
  const invalid = total !== 6 || groups.some(([k]) => !Number.isInteger(value[k]) || value[k] < 0 || value[k] > 6);
  return (
    <div className="cs-period-planner">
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
          <div className="cs-period-track" aria-hidden="true">
            {groups.flatMap(([k, abbr]) =>
              Array.from({ length: value[k] }, (_, i) => (
                <span key={k + i} data-unit={k}>
                  {abbr}
                </span>
              )),
            )}
          </div>
          {!locked && (
            <p>
              {source
                ? "Give one " + groups.find(([k]) => k === source)![2].toLowerCase() + " period to…"
                : "Choose a unit to move one of its periods."}
            </p>
          )}
          <div role="group" aria-label="Allocate practice periods" className="cs-period-options">
            {groups.map(([k, , name]) => (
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
                onClick={() => {
                  if (!source) {
                    setSelected(k);
                    return;
                  }
                  if (source !== k) change({ ...value, [source]: value[source] - 1, [k]: value[k] + 1 });
                  setSelected(null);
                }}
              >
                <b>{name}</b>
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
