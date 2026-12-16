import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import skyline from '../../public/landfall/cover.svg?raw';

type Identity = { club: string; member: string };
type Admission = 'loading' | 'allowed' | 'denied' | 'error';

// Load the shared map only after the same club check as
// the Edge Function. The frame never receives an auth token or chooses a club.
function LandfallFrame({
  club,
  member,
  source,
  economy,
  onRace,
  onDenied,
}: Identity & { source: string; economy: 1 | 2; onRace: (race: 1 | 2) => void; onDenied: () => void }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const badge = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let active = true,
      connected = false,
      healthy = false;
    const status = () => {
      if (!active || !badge.current) return;
      badge.current.textContent = !navigator.onLine
        ? 'Offline'
        : !healthy
          ? 'Connecting…'
          : connected
            ? 'Live'
            : 'Periodic sync';
      badge.current.style.color = connected && healthy && navigator.onLine ? '#85efc1' : '#ffda88';
    };
    const inform = (rev?: number) => {
      if (active)
        frame.contentWindow?.postMessage({ type: 'landfall-live', connected, rev }, location.origin);
    };
    const loaded = () => inform();
    frame.addEventListener('load', loaded);
    window.addEventListener('online', status);
    window.addEventListener('offline', status);
    const channel = supabase
      .channel('landfall-' + club + '-' + member)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'landfall_signals', filter: 'club_id=eq.' + club },
        (payload) => {
          const row = payload.new;
          if ('club_id' in row && row.club_id === club && Number.isSafeInteger(row.rev)) inform(row.rev);
        },
      )
      .subscribe((state) => {
        connected = state === 'SUBSCRIBED';
        status();
        inform();
      });
    async function receive(event: MessageEvent) {
      const target = frame?.contentWindow;
      if (
        !target ||
        event.origin !== location.origin ||
        event.source !== target
      )
        return;
      if (event.data?.type === 'landfall-switch' && [1, 2].includes(event.data.economy)) {
        onRace(event.data.economy);
        return;
      }
      if (event.data?.type !== 'landfall') return;
      const { order, rev, id, requestId } = event.data;
      if (!Number.isSafeInteger(id)) return;
      const send = (result: unknown) => {
        if (active && target === frame?.contentWindow)
          target.postMessage({ type: 'landfall-result', id, club, result }, location.origin);
      };
      try {
        const session = await withTimeout(supabase.auth.getSession(), 5000, 'Landfall session');
        if (!active) return;
        if (session.data.session?.user.id !== member) return onDenied();
        const { data, error } = await withTimeout(
          supabase.functions.invoke('landfall', {
            body: { club, member, order, rev, requestId, economy },
            timeout: 14000,
          }),
          15000,
          'Landfall order',
        );
        if (!active) return;
        if (error || !data || (!data.state && !data.error && !data.blocked)) throw new Error('Unavailable');
        if (data.blocked || (data.state && data.u !== member)) return onDenied();
        healthy = !data.unavailable && (!!data.state || healthy);
        status();
        send(data);
      } catch {
        healthy = false;
        status();
        send({ unavailable: true, error: 'Connection interrupted. Refresh to check your last order.' });
      }
    }
    window.addEventListener('message', receive);
    return () => {
      active = false;
      void supabase.removeChannel(channel);
      frame.removeEventListener('load', loaded);
      window.removeEventListener('online', status);
      window.removeEventListener('offline', status);
      window.removeEventListener('message', receive);
    };
  }, [club, member, economy, onRace, onDenied]);
  return (
    <>
      <small
        ref={badge}
        role="status"
        className="absolute right-[max(.75rem,env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+10px)] inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-xs font-semibold text-white before:h-1.5 before:w-1.5 before:rounded-full before:bg-current"
      >
        Connecting…
      </small>
      <iframe
        ref={ref}
        title="Landfall"
        className="block min-h-0 w-full flex-1 border-0 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
        srcDoc={source}
      />
    </>
  );
}

function LandfallSession({ club, member }: Identity) {
  const raceKey = 'landfall-race:' + club + ':' + member;
  const [economy, setEconomy] = useState<1 | 2>(() => {
    try {
      return localStorage.getItem(raceKey) === '1' ? 1 : 2;
    } catch {
      return 2;
    }
  });
  const onRace = useCallback((race: 1 | 2) => {
    setEconomy(race);
    try {
      localStorage.setItem(raceKey, String(race));
    } catch {
      // The preference is optional. Ownership lives in the club world.
    }
  }, [raceKey]);
  const [access, setAccess] = useState<Admission>('loading');
  const onDenied = useCallback(() => setAccess('denied'), []);
  const [source, setSource] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    async function open() {
      setAccess('loading');
      const gate = await withTimeout(
        supabase.rpc('landfall_access_v1', { p_club: club }),
        QUERY_TIMEOUT_MS,
        'Landfall access',
      );
      if (!active) return;
      if (gate.error) throw gate.error;
      if (gate.data !== true) return setAccess('denied');
      const game = await withTimeout(
        import('../games/landfall/index.html?raw'),
        QUERY_TIMEOUT_MS,
        'Landfall client',
      );
      if (active) {
        // Animate the same layered artwork displayed on the DH Games shelf.
        setSource(game.default.replace('<!--landfall-skyline-->', () => skyline));
        setAccess('allowed');
      }
    }
    void open().catch(() => {
      if (active) setAccess('error');
    });
    return () => {
      active = false;
    };
  }, [club, member, attempt]);
  return (
    <main className="relative flex h-[100dvh] flex-col bg-[#102e40] text-white">
      <header className="flex shrink-0 items-center bg-[#0a2332] pl-[max(.75rem,env(safe-area-inset-left))] pt-[env(safe-area-inset-top)] text-sm">
        <Link className="inline-flex min-h-11 items-center font-semibold text-[#fff1cc] hover:text-white" to="/dh-games">
          ← DH Games
        </Link>
      </header>
      {access === 'denied' ? (
        <Navigate to="/dh-games" replace />
      ) : access === 'loading' ? (
        <div className="m-auto grid justify-items-center gap-3" role="status">
          <img className="size-16 motion-safe:animate-pulse" src="/landfall/crest.svg" alt="" />
          Opening Landfall…
        </div>
      ) : access === 'error' ? (
        <div className="m-auto p-4 text-center" role="alert">
          Couldn’t open Landfall.
          <button className="block min-h-11 w-full underline" onClick={() => retry((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <LandfallFrame key={economy} economy={economy} onRace={onRace} club={club} member={member} source={source} onDenied={onDenied} />
      )}
    </main>
  );
}

export default function LandfallPage() {
  const { user, loading: authLoading } = useAuth();
  const { club, loading: clubLoading } = useClub();
  const { isInstalled, isVisible, loading, installedAssetsFailed, refresh } = useClubAssets();
  if (authLoading || clubLoading || loading)
    return (
      <main role="status" className="grid h-[100dvh] place-items-center bg-[#102e40] text-white">
        Opening Landfall…
      </main>
    );
  if (!club || !user) return <Navigate to="/dh-games" replace />;
  if (installedAssetsFailed)
    return (
      <main className="grid h-[100dvh] place-content-center gap-3 bg-[#102e40] text-center text-white">
        <button onClick={refresh}>Retry loading club games</button>
        <Link to="/dh-games">← DH Games</Link>
      </main>
    );
  if (!isInstalled('landfall') || !isVisible('landfall')) return <Navigate to="/dh-games" replace />;
  return <LandfallSession key={club.id + ':' + user.id} club={club.id} member={user.id} />;
}
