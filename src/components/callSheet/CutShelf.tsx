import { useState } from "react";
import { Bookmark, Share2 } from "lucide-react";
import { shareContent } from "@/lib/share";
import type { SavedClip } from "@/lib/callSheet/api";
export function CutShelf({
  clips,
  onOpen,
  onPublish,
  club,
  season,
  fixture,
}: {
  clips: SavedClip[];
  onOpen: (id: string, seq: number) => void;
  onPublish?: (seq: number, caption: string) => Promise<void>;
  club?: string;
  season?: string;
  fixture?: string;
}) {
  const [target, setTarget] = useState(0),
    [caption, setCaption] = useState(""),
    [busy, setBusy] = useState(false);
  if (!clips.length) return null;
  async function publish() {
    if (!onPublish || busy || !caption.trim()) return;
    setBusy(true);
    try {
      await onPublish(target, caption.trim());
      setTarget(0);
      setCaption("");
    } catch {
      /* The session displays the server error. */
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="csf-archive-panel">
      <summary>
        <span>Saved & shared cuts · {clips.length}</span>
        <Bookmark size={16} />
      </summary>
      <ul>
        {clips.map((c, i) => (
          <li key={c.fixtureId + ":" + c.sequence + ":" + i} className="csf-cut">
            <button onClick={() => onOpen(c.fixtureId, c.sequence)}>
              Snap {c.sequence} · {c.caption || "Private cut"}
            </button>
            {onPublish && c.own && (
              <button
                onClick={() => {
                  setTarget(c.sequence);
                  setCaption(c.caption ?? "");
                }}
              >
                Club caption
              </button>
            )}
            {c.caption && fixture && (
              <button
                aria-label={"Share snap " + c.sequence}
                onClick={() => {
                  const url = new URL("/call-sheet", location.origin);
                  url.search = new URLSearchParams({
                    club,
                    season,
                    fixture,
                    view: "film",
                    snap: String(c.sequence),
                  }).toString();
                  void shareContent({ title: "Call Sheet Football", text: c.caption, url: url.href });
                }}
              >
                <Share2 size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {target > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void publish();
          }}
        >
          <label>
            Club caption for snap {target}
            <input value={caption} maxLength={160} onChange={(e) => setCaption(e.target.value)} />
          </label>
          <button disabled={!caption.trim() || busy}>Publish to club</button>
          <button type="button" onClick={() => setTarget(0)}>
            Cancel
          </button>
        </form>
      )}
    </details>
  );
}
