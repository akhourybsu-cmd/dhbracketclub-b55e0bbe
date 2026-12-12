import { useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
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
    <section aria-label="Vacancy" className="flex h-[100dvh] w-full flex-col bg-[#283436] text-[#eae1cb]">
      <nav aria-label="Game navigation" className="flex shrink-0 items-center justify-between gap-2 border-b border-white/15 px-3 pt-[env(safe-area-inset-top)] text-sm">
        <Link to="/dh-games" className="flex min-h-11 shrink-0 items-center gap-1.5 font-semibold">
          <ArrowLeft aria-hidden="true" size={16} /> DH Games
        </Link>
        <span className="min-w-0 truncate">{mode === 'club' ? clubName : 'Private practice'}</span>
        <button
          type="button"
          className="min-h-11 shrink-0 underline underline-offset-4"
          onClick={() => setMode(mode === 'club' ? 'local' : 'club')}
        >
          {mode === 'club' ? 'Practice offline' : 'Return to club'}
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
  if (authLoading || clubLoading || loading) return <p role="status" className="p-4">Opening colony…</p>;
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
