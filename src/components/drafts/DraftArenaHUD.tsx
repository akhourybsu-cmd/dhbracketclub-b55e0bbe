import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChartNoAxesColumnIncreasing, LogOut, Trophy } from 'lucide-react';
import draftEmblem from '@/assets/draft-emblem.webp';
import { getArenaFormat, isArenaSection } from '@/lib/draft/arenaFormat';
import { DraftArenaExitDialog } from './DraftArenaExitDialog';
import { DraftArenaMenu } from './DraftArenaMenu';
import { DraftFormatSelector } from './DraftFormatSelector';

export function DraftArenaHUD() {
  const location = useLocation();
  const navigate = useNavigate();
  const { draftId } = useParams();
  const [exitOpen, setExitOpen] = useState(false);
  useEffect(() => setExitOpen(false), [location.key]);

  const path = location.pathname.replace(/\/$/, '');
  const format = getArenaFormat(path, location.search);
  const lobby = format === 'classic' ? '/drafts' : '/drafts/' + format;
  const isRoot = path === '/drafts';
  const tab = new URLSearchParams(location.search).get('tab');
  const canExit = isRoot && !isArenaSection(path, location.search);
  const magazine = !!draftId && path.endsWith('/magazine');
  const isArchiveDetail = path.startsWith('/drafts/seasons/');
  const backTo = magazine ? (format === 'live' ? '/drafts/live/' : '/drafts/') + encodeURIComponent(draftId)
    : isArchiveDetail ? '/drafts/seasons' : path === lobby ? '/drafts' : lobby;
  const backLabel = canExit ? 'Exit Draft Arena'
    : isRoot ? 'Back to draft rooms'
    : magazine ? (format === 'live' ? 'Back to live room' : 'Back to draft room')
    : isArchiveDetail ? 'Back to season archives'
    : backTo === '/drafts/live' ? 'Back to LIVE arena'
    : backTo === '/drafts/lineup' ? 'Back to Lineup Drafts' : 'Back to Draft Arena';
  const BackIcon = canExit ? LogOut : ArrowLeft;

  return <>
    <aside className="da-arena-console" aria-label="Draft Arena controls">
      <Link className="da-console-brand" to={lobby}
        aria-label={format === 'lineup' ? 'Lineup Drafts lobby' : format === 'live' ? 'Draft Arena LIVE lobby' : 'Draft Arena lobby'}>
        <img src={draftEmblem} alt="" width="48" height="48" draggable={false} />
        <span>Draft<b>Arena</b></span>
      </Link>
      <DraftFormatSelector />
      <nav className="da-console-records" aria-label="Season and career">
        <Link to="/drafts?tab=season" aria-current={isRoot && tab === 'season' ? 'page' : undefined}><Trophy aria-hidden="true" />Season</Link>
        <Link to="/drafts?tab=stats" aria-current={isRoot && tab === 'stats' ? 'page' : undefined}><ChartNoAxesColumnIncreasing aria-hidden="true" />Career stats</Link>
      </nav>
      <button type="button" className="da-console-back" aria-label={backLabel} title={backLabel}
        onClick={() => canExit ? setExitOpen(true) : navigate(backTo)}>
        <BackIcon aria-hidden="true" /><span>{canExit ? 'Exit' : 'Back'}</span>
      </button>
      <DraftArenaMenu />
      <div className="da-console-signal" aria-hidden="true" />
    </aside>
    <DraftArenaExitDialog open={exitOpen} onOpenChange={setExitOpen}
      onConfirm={() => { setExitOpen(false); navigate('/compete', { replace: true }); }} />
  </>;
}
