import { useRef, useState } from "react";
import { BookOpen, Check, Clapperboard, ClipboardList, FileCheck2, LockKeyhole, Radio, RotateCcw, ShieldCheck, Users } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Fixture } from "@/lib/callSheet/api";
import "./matchday.css";

interface MatchdaySheetProps {
  fixture?: Fixture;
  revision: string;
  locked: boolean;
  dirty: boolean;
  busy: boolean;
  issue?: string;
  matchup: string;
  onWatch: (id: string) => void;
  onLock: (id: string) => Promise<void>;
  onReopen: (id: string) => Promise<void>;
}

export function MatchdaySheet({
  fixture,
  revision,
  locked,
  dirty,
  busy,
  issue,
  matchup,
  onWatch,
  onLock,
  onReopen,
}: MatchdaySheetProps) {
  const [review, setReview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const strip = useRef<HTMLElement>(null);
  const ticket = fixture ? fixture.id + ":" + revision : null;
  const canLock = fixture?.status === "scheduled" && !locked && !dirty && !issue;
  const reviewing = review !== null && (sending || (review === ticket && canLock));
  const progress = fixture?.status === "queued" ? fixture.progress : null;
  const live = progress && progress.drives > 0;
  const filed = !!fixture && locked && (fixture.status === "scheduled" || fixture.status === "queued");
  const showReadiness = fixture?.status === "scheduled" || fixture?.status === "queued";
  const readyCount = Number(fixture?.homeReady === true) + Number(fixture?.awayReady === true);
  const state = !fixture ? "bye" : fixture.status === "scheduled" && filed ? "filed" : fixture.status;
  const [title, detail] = {
    bye: ["Bye week", "Roster and playbook stay open."],
    preview: ["Fixture preview", "Your sheet opens when the schedule is published."],
    scheduled: ["Matchday sheet", dirty ? "Save your changes before locking." : issue || "Ready for kickoff."],
    filed: ["Sheet locked", "Your roster and calls are on file."],
    queued: live
      ? ["On air", `${progress.quarter > 4 ? "OT" : `Q${progress.quarter}`} · ${progress.drives} ${progress.drives === 1 ? "drive" : "drives"} recorded`]
      : ["Kickoff queued", "Both game plans are in."],
    final: ["Game complete", fixture?.forfeit ? "Result recorded by the league." : "Final whistle."],
  }[state];

  async function confirm() {
    if (!fixture || !canLock || busy || sending || review !== ticket) return;
    setSending(true);
    try {
      await onLock(fixture.id);
    } catch {
      // The league action reports the error and refreshes the reviewed revisions.
    } finally {
      setSending(false);
      setReview(null);
    }
  }

  return (
    <>
      <section
        className="csf-lock-strip csf-match-sheet"
        ref={strip}
        data-locked={filed}
        data-stage={state}
        aria-label="Matchday sheet"
        tabIndex={-1}
      >
        <span className="csf-sheet-seal" aria-hidden="true">
          {fixture?.status === "final" ? <FileCheck2 size={23} className="csf-seal-draft" /> : <ClipboardList size={23} className="csf-seal-draft" />}
          {live ? <Radio size={23} className="csf-seal-filed" /> : <ShieldCheck size={23} className="csf-seal-filed" />}
        </span>
        <div className="csf-lock-copy">
          <b>{title}</b>
          <small role="status">{detail}</small>
        </div>
        {showReadiness && (
          <div className="csf-filed-meter" role="img" aria-label={`${readyCount} of 2 sheets filed`}>
            <span aria-hidden="true"><i data-filed={readyCount > 0} /><i data-filed={readyCount === 2} /></span>
            <small aria-hidden="true">{readyCount}/2 filed</small>
          </div>
        )}
        {fixture &&
          !fixture.forfeit &&
          (fixture.status === "final" || (fixture.progress?.drives ?? 0) > 0) && (
            <button onClick={() => onWatch(fixture.id)}>
              <Clapperboard size={15} /> Watch film
            </button>
          )}
        {fixture?.status === "scheduled" &&
          (locked ? (
            <button ref={trigger} disabled={busy} onClick={() => void onReopen(fixture.id).catch(() => {})}>
              <RotateCcw size={14} aria-hidden="true" /> Reopen
            </button>
          ) : (
            <button
              ref={trigger}
              disabled={busy || !canLock}
              aria-haspopup="dialog"
              onClick={() => setReview(ticket)}
            >
              <LockKeyhole size={15} /> Lock sheet
            </button>
          ))}
      </section>
      <Dialog
        open={reviewing}
        onOpenChange={(open) => {
          if (!open && !sending) setReview(null);
        }}
      >
        <DialogContent
          className="csf-lock-review csf-match-review"
          aria-busy={sending}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            keepEditing.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const target = trigger.current && !trigger.current.disabled ? trigger.current : strip.current;
            target?.focus({ preventScroll: true });
          }}
        >
          <div className="csf-lock-heading">
            <ShieldCheck size={30} aria-hidden="true" />
            <div>
              <DialogTitle>Send this sheet to kickoff?</DialogTitle>
              <DialogDescription>{matchup}</DialogDescription>
            </div>
          </div>
          <ul className="csf-lock-contents" aria-label="Included in this sheet">
            <li><Users size={16} aria-hidden="true" />Roster</li>
            <li><BookOpen size={16} aria-hidden="true" />Playbook</li>
            <li><ClipboardList size={16} aria-hidden="true" />Weekly plan</li>
          </ul>
          <p>You can reopen your sheet until kickoff.</p>
          <div className="csf-lock-actions">
            <button ref={keepEditing} disabled={sending} onClick={() => setReview(null)}>
              Keep editing
            </button>
            <button disabled={busy || sending || !canLock} onClick={() => void confirm()}>
              <Check size={16} aria-hidden="true" /> {sending ? "Locking…" : "Confirm lock"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
