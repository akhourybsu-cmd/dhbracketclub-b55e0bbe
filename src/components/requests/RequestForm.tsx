import { useRef, useState, type FormEvent } from "react";
import { Bug, Check, ChevronDown, Lightbulb, Loader2, PanelsTopLeft, Send, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useClubAssets } from "@/hooks/useClubAssets";
import { canDiscoverAsset, type PlatformAsset } from "@/types/assets";
import { homeShortcut } from "@/lib/home/mobileHome";
import { categories, detailsLimit, errorCode, submitRequest, type RequestCategory, type RequestDraft } from "@/lib/appRequests";
import { DictationButton } from "./DictationButton";

const icons = { feature: Lightbulb, improvement: SlidersHorizontal, bug: Bug };
const hints = {
  feature: "What would you like to add? How would you use it?",
  improvement: "What would make this app easier or more fun to use?",
  bug: "What did you try? What happened instead?",
};

function AppIcon({ slug }: { slug: string }) {
  const Icon = homeShortcut(slug)?.icon ?? PanelsTopLeft;
  return <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />;
}

function AppPicker({ apps, selected, choose, disabled }: {
  apps: PlatformAsset[]; selected?: PlatformAsset; choose: (slug: string) => void; disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="request-picker" disabled={disabled} aria-label={selected ? "Change app, " + selected.name : "Choose an app"}>
          <AppIcon slug={selected?.slug ?? ""} />
          <span className="flex-1 text-left">{selected?.name ?? "Choose an app"}</span>
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      </DialogTrigger>
      <DialogContent className="gap-2 overflow-hidden rounded-2xl p-3 sm:rounded-2xl" aria-describedby={undefined}>
        <DialogTitle className="px-2 py-1.5">Choose an app</DialogTitle>
        <Command label="Enabled apps" className="h-auto bg-transparent">
          <CommandInput placeholder="Search apps" className="h-12 text-base" />
          <CommandList className="max-h-[min(52dvh,24rem)] overscroll-contain">
            <CommandEmpty>No matching apps</CommandEmpty>
            {apps.map(app => (
              <CommandItem key={app.slug} value={app.name + " " + app.slug}
                className="min-h-12 cursor-pointer gap-3 rounded-xl px-3 data-[selected='true']:bg-primary/10 data-[selected=true]:text-foreground"
                onSelect={() => { choose(app.slug); setOpen(false); }}>
                <AppIcon slug={app.slug} />
                {app.name}
                {app.slug === selected?.slug && <Check size={17} className="ml-auto" aria-hidden />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

type Props = {
  clubId: string;
  isAdmin: boolean;
  active: boolean;
  onSent: () => void;
  sending: boolean;
  setSending: (pending: boolean) => void;
};

const empty: RequestDraft = { app: "", category: "improvement", details: "" };

export function RequestForm({ clubId, isAdmin, active, onSent, sending, setSending }: Props) {
  const { installedAssets, installedAssetsFailed, loading, refresh } = useClubAssets();
  const [draft, setDraft] = useState(empty);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const apps = installedAssets
    .filter(row => row.club_id === clubId && row.enabled && row.asset && row.asset.is_active !== false
      && canDiscoverAsset(row.asset.slug, row.visible_to_members, isAdmin))
    .map(row => row.asset).sort((a, b) => a.name.localeCompare(b.name));
  const selected = apps.find(app => app.slug === draft.app);
  const remaining = detailsLimit - draft.details.length;
  const ready = selected && !installedAssetsFailed && !loading && !sending && !listening && remaining >= 0 && draft.details.trim();
  // Preserve a submission ID across an ambiguous network failure. A changed
  // draft is a different intent and gets its own ID.
  const submission = useRef({ key: "", id: "", busy: false });

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const intent = submission.current;
    if (!ready || intent.busy) return;
    intent.busy = true;
    setSending(true);
    setError("");
    try {
      const key = JSON.stringify([draft.app, draft.category, draft.details.trim()]);
      if (intent.key !== key) {
        intent.id = crypto.randomUUID();
        intent.key = key;
      }
      await submitRequest(clubId, intent.id, draft);
      intent.key = "";
      setDraft(empty);
      onSent();
    } catch (cause) {
      const code = errorCode(cause);
      if (code === "42501") {
        setError("This app is no longer available to you. Check your club or choose another app.");
        void refresh();
      } else if (code === "P0001") {
        setError("Please wait a minute before sending another request.");
      } else {
        setError("We couldn’t confirm delivery. Try sending again or check My requests.");
      }
    } finally {
      setSending(false);
      intent.busy = false;
    }
  }

  if (!active) return null;
  return (
    <form className="request-composer" onSubmit={send}>
      <div className="grid gap-2">
        <span className="request-label">App</span>
        {loading ? <p role="status">Loading apps…</p>
          : installedAssetsFailed || !apps.length ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm" role="status">
              {installedAssetsFailed ? "Your apps couldn’t load." : "Your club has no enabled apps yet."}
              <Button type="button" variant="outline" onClick={() => void refresh()}>Retry</Button>
            </div>
          ) : <AppPicker apps={apps} selected={selected} disabled={sending}
            choose={app => { setDraft(d => ({ ...d, app })); setError(""); }} />}
      </div>
      <fieldset className="min-w-0" disabled={sending}>
        <legend className="request-label mb-2">Request type</legend>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(categories) as RequestCategory[]).map(key => {
            const Icon = icons[key];
            return (
              <button key={key} type="button" aria-pressed={draft.category === key}
                className="request-type" onClick={() => setDraft(d => ({ ...d, category: key }))}>
                <Icon size={20} aria-hidden />{categories[key]}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid min-w-0 gap-2">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <label className="request-label shrink-0" htmlFor="request-details">Your request</label>
          <DictationButton disabled={sending} onListeningChange={setListening}
            onTranscript={phrase => setDraft(d => ({ ...d, details: d.details + (/\S$/.test(d.details) ? " " : "") + phrase }))} />
        </div>
        <textarea className="request-text" id="request-details" value={draft.details} disabled={sending}
          placeholder={hints[draft.category]} rows={5} aria-describedby="request-length" aria-invalid={remaining < 0}
          onChange={event => { const details = event.target.value; setDraft(d => ({ ...d, details })); setError(""); }} />
        <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs text-muted-foreground">
          <span>Visible to you and admins</span>
          <span id="request-length" className="tabular-nums">{remaining < 0
            ? <strong className="text-destructive" role="alert">Remove {-remaining} characters</strong>
            : draft.details.length + " / " + detailsLimit}</span>
        </div>
      </div>
      {error && <p className="text-sm font-medium text-destructive" role="alert">{error}</p>}
      <Button type="submit" disabled={!ready} className="min-h-12 w-full rounded-xl text-base">
        {sending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
        {sending ? "Sending…" : listening ? "Stop dictation to send" : "Send request"}
      </Button>
    </form>
  );
}
