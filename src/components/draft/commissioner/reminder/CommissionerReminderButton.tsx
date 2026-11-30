import { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, LoaderCircle, RefreshCw, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useDraftArenaPalette } from '@/hooks/useDraftArenaPalette';
import { fetchDraftReminderSnapshot, type DraftReminderSnapshot } from '@/lib/draft/reminderSnapshot';
import { reminderRowText, reminderTimestamp, renderReminderPng } from './reminderGraphic';
import './reminderGraphic.css';

interface Props { clubId: string; seasonId: string; clubName: string }
type Preview = { state: 'loading' | 'empty' } | { state: 'error'; message: string } | {
  state: 'ready'; snapshot: DraftReminderSnapshot; url: string; filename: string; shareFile: File | null;
};

function shareableFile(blob: Blob, filename: string) {
  if (typeof File !== 'function' || !navigator.share || !navigator.canShare) return null;
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    return navigator.canShare({ files: [file] }) ? file : null;
  } catch { return null; }
}

function ReminderPreview({ clubId, seasonId, clubName, revision, refresh }: Props & { revision: number; refresh: () => void }) {
  const { palette } = useDraftArenaPalette();
  const [preview, setPreview] = useState<Preview>({ state: 'loading' });
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');
  const sharingRef = useRef(false);
  useEffect(() => {
    let current = true;
    let url: string | undefined;
    async function generate() {
      try {
        const snapshot = await fetchDraftReminderSnapshot(clubId, seasonId);
        if (!current) return;
        if (!snapshot.rows.length) { setPreview({ state: 'empty' }); return; }
        const png = await renderReminderPng(clubName, snapshot);
        if (!current) return;
        url = URL.createObjectURL(png);
        const stamp = new Date(snapshot.generatedAt).toISOString().slice(0, 19).replace(/:/g, '-');
        const filename = `draft-arena-pick-reminder-${stamp}Z.png`;
        setPreview({ state: 'ready', snapshot, url, filename, shareFile: shareableFile(png, filename) });
      } catch (failure) {
        if (current) setPreview({ state: 'error', message: failure instanceof Error ? failure.message : 'The open drafts could not be loaded. Try again.' });
      }
    }
    void generate();
    return () => { current = false; if (url) URL.revokeObjectURL(url); };
  }, [clubId, seasonId, clubName, revision]);
  async function share() {
    if (preview.state !== 'ready' || !preview.shareFile || sharingRef.current) return;
    sharingRef.current = true;
    setSharing(true); setShareError('');
    try {
      // Use the file prepared for this preview so Safari still has the tap's user activation.
      await navigator.share({ files: [preview.shareFile], title: 'Draft Arena pick reminder' });
    } catch (failure) {
      if ((failure as Error)?.name !== 'AbortError') setShareError('Sharing is unavailable. Save the PNG to share it from your device.');
    } finally { sharingRef.current = false; setSharing(false); }
  }
  return <DialogContent className="da-appearance-panel da-lounge da-arena-dialog da-reminder-dialog" data-da-palette={palette}>
    <DialogHeader>
      <DialogTitle>Pick reminder</DialogTitle>
      <DialogDescription>{preview.state === 'ready' ? `As of ${reminderTimestamp(preview.snapshot.generatedAt)}` : 'A single graphic for every open draft in your club.'}</DialogDescription>
    </DialogHeader>
    {preview.state === 'loading' && <div className="da-reminder-message" role="status"><LoaderCircle aria-hidden="true" className="da-reminder-spinner" />Generating graphic…</div>}
    {preview.state === 'error' && <div className="da-reminder-message" role="alert">{preview.message}</div>}
    {preview.state === 'empty' && <div className="da-reminder-message" role="status">No open drafts</div>}
    {preview.state === 'ready' && <div className="da-reminder-scroll" tabIndex={0} role="region" aria-label="Graphic preview">
      <img className="da-reminder-poster" src={preview.url} alt="Draft Arena pick reminder" />
      <ul className="sr-only" aria-label="Open drafts in this graphic">{preview.snapshot.rows.map(row => {
        const { context, picker, onClock } = reminderRowText(row);
        return <li key={row.draftId}>{row.topic}. {context}. {onClock ? `Up next: ${picker}` : picker}.</li>;
      })}</ul>
    </div>}
    {shareError && <p className="da-reminder-share-error" role="alert">{shareError}</p>}
    {preview.state !== 'loading' && <footer className="da-reminder-actions">
      <Button type="button" variant="outline" disabled={sharing} onClick={refresh} aria-label="Refresh snapshot" title="Refresh snapshot"><RefreshCw aria-hidden="true" size={17} />{preview.state !== 'ready' && 'Refresh snapshot'}</Button>
      {preview.state === 'ready' && <>
        <Button variant={preview.shareFile ? 'outline' : 'default'} asChild><a href={preview.url} download={preview.filename}><Download aria-hidden="true" size={17} />Save PNG</a></Button>
        {preview.shareFile && <Button type="button" disabled={sharing} onClick={() => void share()}><Share2 aria-hidden="true" size={17} />Share image</Button>}
      </>}
    </footer>}
  </DialogContent>;
}

export function CommissionerReminderButton(props: Props) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button type="button" className="da-reminder-generate"><ImagePlus size={18} aria-hidden="true" />Generate reminder graphic</Button></DialogTrigger>
    {open && <ReminderPreview key={`${props.clubId}:${props.seasonId}:${props.clubName}:${revision}`} {...props} revision={revision} refresh={() => setRevision(value => value + 1)} />}
  </Dialog>;
}
