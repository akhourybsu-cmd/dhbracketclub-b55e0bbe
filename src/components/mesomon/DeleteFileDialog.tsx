import { useLayoutEffect, useState, useRef } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { BookOpen, Trash2 } from "lucide-react";
import "./deleteFileDialog.css";

interface Props {
  slot: number;
  location: string;
  minutes: number;
  cloud: boolean;
  onDelete: () => Promise<void>;
  onDeleted: () => void;
  restoreFocus: () => void;
}

export function DeleteFileDialog({ slot, location, minutes, cloud, onDelete, onDeleted, restoreFocus }: Props) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const keep = useRef<HTMLButtonElement>(null);

  // A fast second open can receive Escape before Radix has registered its
  // dismissable layer. Handle Back before paint and never forward it to
  // the cartridge shelf or dismiss a deletion that's already in flight.
  useLayoutEffect(() => {
    function back(event: KeyboardEvent) {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (!["escape", "b", "x"].includes(event.key.toLowerCase())) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && !submitting.current) keep.current?.click();
    }
    window.addEventListener("keydown", back, true);
    return () => window.removeEventListener("keydown", back, true);
  }, []);

  async function confirm() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await onDelete();
      onDeleted();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The file could not be deleted. Try again.");
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <AlertDialog.Overlay className="mm-file-shade" />
      <AlertDialog.Content
        className="mm-file-dialog"
        onEscapeKeyDown={event => { if (submitting.current) event.preventDefault(); }}
        onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}
        aria-busy={busy}
      >
        <span className="mm-file-book" aria-hidden="true"><BookOpen size={24} /></span>
        <AlertDialog.Title>Delete File {slot}?</AlertDialog.Title>
        <p className="mm-file-place">{location} · {minutes} min</p>
        <AlertDialog.Description>
          {cloud
            ? "This permanently removes this journey from your device and your cloud saves."
            : "This permanently removes this journey from this device."}
        </AlertDialog.Description>
        {error && <p role="alert" className="mm-file-error">{error}</p>}
        <div className="mm-file-choices">
          <AlertDialog.Cancel asChild><button ref={keep} type="button" disabled={busy}>Keep file</button></AlertDialog.Cancel>
          <button type="button" disabled={busy} onClick={() => void confirm()}>
            <Trash2 size={15} aria-hidden="true" /> {busy ? "Deleting…" : "Delete file"}
          </button>
        </div>
      </AlertDialog.Content>
    </>
  );
}
