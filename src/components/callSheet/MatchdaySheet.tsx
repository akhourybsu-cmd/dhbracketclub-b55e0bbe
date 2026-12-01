import { useRef, useState } from "react";
import { Check, Clapperboard, ClipboardList, LockKeyhole, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Fixture } from "@/lib/callSheet/api";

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
  const title = !fixture
    ? "Bye week"
    : fixture.status === "final"
      ? "Game complete"
      : locked
        ? fixture.status === "queued"
          ? "Kickoff queued"
          : "Sheet locked"
        : "Matchday sheet";
  const detail = !fixture
    ? "Roster and playbook stay open."
    : fixture.status === "final"
      ? "Final result recorded."
      : locked
        ? "Your roster and calls are on file."
        : dirty
          ? "Save your changes before locking."
          : issue || matchup || "Ready to lock for kickoff.";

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
        className="csf-lock-strip"
        ref={strip}
        data-locked={locked}
        aria-label="Matchday sheet"
        tabIndex={-1}
      >
        <span className="csf-sheet-seal" aria-hidden="true">
          <ClipboardList size={23} className="csf-seal-draft" />
          <ShieldCheck size={23} className="csf-seal-filed" />
        </span>
        <div className="csf-lock-copy">
          <b>{title}</b>
          <small role="status">{detail}</small>
        </div>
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
              Reopen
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
          className="csf-lock-review"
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
