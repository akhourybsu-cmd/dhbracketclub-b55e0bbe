import { Check, ClipboardList, Film, Shield } from "lucide-react";

const stops = [
  {
    label: "Your team",
    icon: Shield,
    instruction: "Give your franchise a name and colors. A full roster and playbook come with it.",
  },
  {
    label: "Call sheet",
    icon: ClipboardList,
    instruction: "Keep the starter calls or draw your own. Lock your sheet for the matchup.",
  },
  {
    label: "Game film",
    icon: Film,
    instruction:
      "Once both sheets are locked, the game runs even while you’re away. Watch the film to plan for next week.",
  },
];

export function FirstSeasonRoute({ step, expanded = false }: { step?: number; expanded?: boolean }) {
  return (
    <ol
      className={expanded ? "csf-coach-guide" : "csf-coach-route"}
      aria-label={expanded ? "How a season works" : "Season setup progress"}
    >
      {stops.map(({ label, icon: Icon, instruction }, index) => {
        const done = step !== undefined && index < step;
        const current = index === step;
        return (
          <li key={label} data-done={done || undefined} aria-current={current ? "step" : undefined}>
            <span className="csf-route-icon" aria-hidden="true">
              {done ? <Check size={15} /> : <Icon size={16} />}
            </span>
            <div>
              <strong>{label}</strong>
              {done && <span className="sr-only">, complete</span>}
              {expanded && <p>{instruction}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
