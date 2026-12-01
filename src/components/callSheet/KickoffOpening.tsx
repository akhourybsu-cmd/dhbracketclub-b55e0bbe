import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import { FootballMark } from "./Sideline";
import "./kickoff-opening.css";

export function KickoffOpening({ clubName, onFinish }: { clubName: string; onFinish: () => void }) {
  const opening = useRef<HTMLElement>(null);
  const finished = useRef(false);
  const latestFinish = useRef(onFinish);

  useLayoutEffect(() => {
    latestFinish.current = onFinish;
  }, [onFinish]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    latestFinish.current();
  }, []);

  useEffect(() => {
    const section = opening.current;
    const previous = document.activeElement;
    section?.focus({ preventScroll: true });
    // The office uses this photograph as a CSS background on the next screen.
    const clubhouse = new Image();
    clubhouse.fetchPriority = "low";
    clubhouse.src = "/games/call-sheet/clubhouse.webp";
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const timer = window.setTimeout(finish, motion?.matches ? 350 : 2050);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) finish();
    };
    motion?.addEventListener?.("change", onChange);
    return () => {
      window.clearTimeout(timer);
      motion?.removeEventListener?.("change", onChange);
      if (
        previous instanceof HTMLElement &&
        previous.isConnected &&
        section?.contains(document.activeElement)
      ) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [finish]);

  return (
    <section
      ref={opening}
      className="cs-kickoff"
      aria-label="Call Sheet Football opening"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          finish();
        }
      }}
    >
      <img className="cs-kickoff-photo" src="/games/call-sheet/sideline.webp" alt="" loading="eager" />
      <div className="cs-kickoff-shade" aria-hidden="true" />
      <div className="cs-kickoff-hashes" aria-hidden="true" />
      <div className="cs-kickoff-lockup">
        <div className="cs-kickoff-club">
          <FootballMark />
          <span>{clubName}</span>
        </div>
        <h1 aria-label="Call Sheet Football">
          <span>Call Sheet</span>
          <span>Football</span>
        </h1>
        <svg className="cs-kickoff-play" viewBox="0 0 240 56" fill="none" aria-hidden="true">
          <g stroke="currentColor" strokeWidth="1.5">
            <path opacity=".25" strokeDasharray="2 5" d="M0 45h240" />
            <circle cx="7" cy="45" r="4" />
            <circle cx="48" cy="45" r="4" />
            <circle cx="62" cy="45" r="4" />
            <circle cx="76" cy="45" r="4" />
            <circle cx="90" cy="45" r="4" />
            <circle cx="104" cy="45" r="4" />
            <circle cx="145" cy="45" r="4" />
            <g className="cs-kickoff-routes" strokeLinecap="round" strokeLinejoin="round">
              <path pathLength="1" d="M7 40V11l20 12m-7 1 7-1-2-7" />
              <path pathLength="1" d="M145 40V29l23-20h53m-6-5 6 5-6 5" />
              <path pathLength="1" d="M76 40V27l9-9m-6 1 6-1-1 6" />
            </g>
            <circle className="cs-kickoff-runner" cx="145" cy="40" r="3.5" fill="currentColor" stroke="#14251b" />
          </g>
        </svg>
      </div>
      <button type="button" className="cs-kickoff-skip" onClick={finish}>
        Skip intro <ArrowRight size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
