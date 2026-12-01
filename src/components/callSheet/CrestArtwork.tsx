import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { withTimeout } from "@/lib/asyncGuards";

export function CrestUpload({
  seasonId,
  teamId,
  onRefresh,
}: {
  seasonId: string;
  teamId: string;
  onRefresh?: () => void;
}) {
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  async function upload(file: File) {
    if (file.type !== "image/png" || file.size > 512 * 1024) {
      setStatus("Choose a PNG up to 512 KB.");
      return;
    }
    setPending(true);
    setStatus("Saving crest…");
    try {
      const { error, data } = await withTimeout(
        supabase.functions.invoke("csf-crest", {
          body: file,
          headers: { "Content-Type": "image/png", "x-csf-season": seasonId, "x-csf-team": teamId },
        }),
        20000,
        "Crest upload",
      );
      if (error) {
        const body = error.context instanceof Response ? await error.context.json().catch(() => null) : null;
        throw new Error(body?.message || "Crest upload failed. Choose the file to retry.");
      }
      setStatus(data?.message || "Crest saved.");
      onRefresh?.();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Crest upload failed.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="csf-upload">
      <label>
        Upload team artwork
        <input
          type="file"
          accept="image/png"
          disabled={pending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      <small>PNG · 32–512 px per side · up to 512 KB</small>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
