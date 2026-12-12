import { useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Radio, NotebookPen } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import { attachVacancyBridge } from '@/lib/vacancyBridge';

type Mode = 'club' | 'local';

function GameFrame({ clubId, memberId, mode }: { clubId: string; memberId: string; mode: Mode }) {
  const frame = useRef<HTMLIFrameElement>(null);

  useLayoutEffect(() => {
    if (mode === 'club' && frame.current) {
      return attachVacancyBridge(frame.current, clubId, memberId);
    }
  }, [clubId, memberId, mode]);

  return (
    <iframe
      ref={frame}
      className="block min-h-0 w-full flex-1 border-0"
      title={mode === 'club' ? 'Vacancy club colony' : 'Vacancy practice colony'}
      src={`/vacancy/index.html?mode=${mode}#room=${clubId}.${memberId}`}
    />
  );
}

function ColonyShell({ clubId, memberId, clubName, available }: {
  memberId: string;
  clubId: string;
  clubName: string;
  available: boolean;
}) {
  const [mode, setMode] = useState<Mode>('club');
  return (
    <section aria-label="Vacancy" className="flex h-[100dvh] w-full flex-col bg-[#101e1c] text-[#f5edda]">
      <nav aria-label="Vacancy navigation" className="flex shrink-0 items-center justify-between gap-2 border-b border-[#d1b777]/25 pl-[max(.75rem,env(safe-area-inset-left))] pr-[max(.75rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] text-xs sm:text-sm">
        <Link to="/dh-games" className="flex min-h-11 shrink-0 items-center gap-1.5 font-semibold transition-colors hover:text-[#ffd599]">
          <ArrowLeft aria-hidden="true" size={16} /> DH Games
        </Link>
        <span className="min-w-0 truncate text-[#b1c8bc]">{mode === 'club' ? clubName : 'Private practice'}</span>
        <button
          type="button"
          className="group flex min-h-11 shrink-0 items-center"
          onClick={() => setMode(mode === 'club' ? 'local' : 'club')}
        >
          <span className="flex items-center gap-1.5 rounded border border-[#ac9669]/50 bg-[#26342b] px-2.5 py-1.5 font-semibold text-[#f3cf93] transition-colors group-hover:bg-[#3b4936] group-active:bg-[#485744]">
            {mode === 'club' ? <NotebookPen size={14} aria-hidden /> : <Radio size={14} aria-hidden />}
            {mode === 'club' ? 'Practice offline' : 'Return to club'}
          </span>
        </button>
      </nav>
      {mode === 'local' || available ? (
        <GameFrame memberId={memberId} key={mode} clubId={clubId} mode={mode} />
      ) : (
        <p className="m-auto max-w-md p-6 text-center">
          To open the shared colony, install Vacancy in this club’s Asset Library and enable member visibility.
          Choose Practice offline to try the game on this device.
        </p>
      )}
    </section>
  );
}

export default function VacancyPage() {
  const { user, loading: authLoading } = useAuth();
  const { club, loading: clubLoading, isClubAdmin, isAppAdmin } = useClub();
  const { isVisible, loading, installedAssetsFailed, refresh } = useClubAssets();
  if (authLoading || clubLoading || loading) return (
    <div role="status" className="relative grid h-[100dvh] place-items-center bg-[#101e1c] text-[#ffe6b8]">
      <img src="/vacancy/assets/arrival.webp" alt="" className="absolute inset-0 size-full object-cover object-[75%_25%] opacity-50" />
      <p className="relative flex items-center gap-2 font-serif text-xl"><img src="/vacancy/assets/motel-key.svg" alt="" className="size-9 motion-safe:animate-pulse" />Opening the motel…</p>
    </div>
  );
  if (installedAssetsFailed) return (
    <div className="p-4">
      <p role="status">Couldn’t load the club’s games.</p>
      <button type="button" onClick={refresh} className="min-h-11 underline">Try again</button>
    </div>
  );
  if (!user || !club) return <Navigate to="/dh-games" replace />;
  const available = isVisible('vacancy');
  if (!available && !isClubAdmin && !isAppAdmin) return <Navigate to="/dh-games" replace />;
  return <ColonyShell memberId={user.id} key={`${user.id}:${club.id}`} clubId={club.id} clubName={club.name} available={available} />;
}
