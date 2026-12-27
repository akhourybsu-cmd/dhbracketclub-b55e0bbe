import { useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import { HYDRATE_TIMEOUT_MS } from '@/lib/asyncGuards';
import { attachVacancyBridge } from '@/lib/vacancyBridge';

function GameFrame({ clubId, memberId }: { clubId: string; memberId: string }) {
  const navigate = useNavigate();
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
    }, () => navigate('/dh-games', { replace: true }));
    return () => {
      window.clearTimeout(timer);
      detach();
    };
  }, [clubId, memberId, attempt, navigate]);

  return (
    // Only the host viewport reliably exposes mobile cutouts to embedded games.
    <section aria-label="Vacancy" className="flex h-[100dvh] w-full flex-col bg-[#101e1c] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
      {slow && (
        <div role="status" className="flex flex-wrap items-center justify-center gap-x-4 bg-[#22372e] px-3 text-sm text-[#ffe6b8]">
          Still opening the motel…
          <button type="button" className="min-h-11 shrink-0 font-semibold underline" onClick={() => {
            setSlow(false);
            setAttempt(n => n + 1);
          }}>Reload game</button>
          <Link className="inline-flex min-h-11 items-center underline" to="/dh-games" replace>Exit to DH Games</Link>
        </div>
      )}
      <iframe
        key={attempt}
        ref={frame}
        className="block min-h-0 w-full flex-1 border-0"
        title="Vacancy club colony"
        src={`/vacancy/index.html?mode=club#room=${clubId}.${memberId}`}
      />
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
    <div className="flex h-[100dvh] flex-col items-center justify-center bg-[#101e1c] p-4 text-[#ffe6b8]">
      <p role="status">Couldn’t load the club’s games.</p>
      <button type="button" onClick={refresh} className="min-h-11 underline">Try again</button>
      <Link to="/dh-games" replace className="inline-flex min-h-11 items-center underline">Exit to DH Games</Link>
    </div>
  );
  if (!user || !club || !isVisible('vacancy')) return <Navigate to="/dh-games" replace />;
  return <GameFrame memberId={user.id} key={`${user.id}:${club.id}`} clubId={club.id} />;
}
