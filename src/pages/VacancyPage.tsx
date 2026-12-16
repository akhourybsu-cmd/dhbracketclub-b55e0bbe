import { useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import { HYDRATE_TIMEOUT_MS } from '@/lib/asyncGuards';
import { attachVacancyBridge } from '@/lib/vacancyBridge';

function GameFrame({ clubId, memberId }: { clubId: string; memberId: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useLayoutEffect(() => {
    if (!frame.current) return;
    // The frame handles its own network failures once the scripts start.
    // Leave a way back if a failed asset load prevented even that first request.
    const timer = window.setTimeout(() => setSlow(true), HYDRATE_TIMEOUT_MS);
    const detach = attachVacancyBridge(frame.current, clubId, memberId, () => {
      window.clearTimeout(timer);
      setSlow(false);
    });
    return () => {
      window.clearTimeout(timer);
      detach();
    };
  }, [clubId, memberId, attempt]);

  return (
    <>
      {slow && (
        <div role="status" className="flex items-center justify-between gap-3 bg-[#22372e] px-3 text-sm text-[#ffe6b8]">
          Still opening the motel…
          <button type="button" className="min-h-11 shrink-0 font-semibold underline" onClick={() => {
            setSlow(false);
            setAttempt(n => n + 1);
          }}>Reload game</button>
        </div>
      )}
      <iframe
        key={attempt}
        ref={frame}
        className="block min-h-0 w-full flex-1 border-0"
        title="Vacancy club colony"
        src={`/vacancy/index.html?mode=club#room=${clubId}.${memberId}`}
      />
    </>
  );
}

function ColonyShell({ clubId, memberId, clubName }: {
  memberId: string;
  clubId: string;
  clubName: string;
}) {
  return (
    <section aria-label="Vacancy" className="flex h-[100dvh] w-full flex-col bg-[#101e1c] text-[#f5edda]">
      <nav aria-label="Vacancy navigation" className="flex shrink-0 items-center justify-between gap-2 border-b border-[#d1b777]/25 pl-[max(.75rem,env(safe-area-inset-left))] pr-[max(.75rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] text-xs sm:text-sm">
        <Link to="/dh-games" className="flex min-h-11 shrink-0 items-center gap-1.5 font-semibold transition-colors hover:text-[#ffd599]">
          <ArrowLeft aria-hidden="true" size={16} /> DH Games
        </Link>
        <span className="min-w-0 truncate text-[#b1c8bc]">{clubName}</span>
      </nav>
      <GameFrame memberId={memberId} clubId={clubId} />
    </section>
  );
}

export default function VacancyPage() {
  const { user, loading: authLoading } = useAuth();
  const { club, loading: clubLoading } = useClub();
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
  if (!user || !club || !isVisible('vacancy')) return <Navigate to="/dh-games" replace />;
  return <ColonyShell memberId={user.id} key={`${user.id}:${club.id}`} clubId={club.id} clubName={club.name} />;
}
