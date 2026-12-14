import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Hash, Loader2, Radio, RefreshCw, Swords, Ticket, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { useDraftListUpdates } from '@/hooks/useRealtimeSubscription';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  fetchLiveRooms, normalizeLiveCode, resolveLiveRoom, LIVE_ROOM_UNAVAILABLE_MESSAGE,
  type LiveRoomSummary,
} from '@/lib/draft/liveRooms';
import '@/components/drafts/draftVenue.css';

const FILTERS = [
  { id: 'all', label: 'All rooms' },
  { id: 'setup', label: 'Lobby' },
  { id: 'in_progress', label: 'Live now' },
  { id: 'complete', label: 'Finished' },
] as const;
type RoomFilter = (typeof FILTERS)[number]['id'];

/** A small, mirrored stage behind the host controls. No animation loop. */
function BroadcastStage() {
  const id = useId().replace(/:/g, '');
  return <svg className="da-broadcast-stage" viewBox="0 0 420 180" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id + 'beam'} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="#a4eeff" stopOpacity=".8" />
        <stop offset="1" stopColor="#49bcff" stopOpacity="0" />
      </linearGradient>
      <pattern id={id + 'crowd'} patternUnits="userSpaceOnUse" width="28" height="11">
        <path d="M2 2h4m9 0h6M7 8h6m10 0h4" stroke="#65abdc" strokeWidth="2" opacity=".5" />
        <path d="M9 2h2m5 6h2" stroke="#fff5c8" strokeWidth="2" />
      </pattern>
    </defs>
    {[false, true].map(mirror => <g key={String(mirror)} transform={mirror ? 'translate(420 0) scale(-1 1)' : undefined}>
      <path d="M0 51 171 97v50L0 170Z" fill={'url(#' + id + 'crowd)'} />
      <path d="M0 38 171 91M0 94l171 21" stroke="#8aeaff" strokeWidth="3" opacity=".75" />
      <path d="M0 0h210v16H0Z" fill="#0b142c" />
      <path d="M0 2h210M0 14h210M0 14 18 2l18 12L54 2l18 12L90 2l18 12 18-12 18 12 18-12 18 12 18-12 18 12" stroke="#90aec9" opacity=".45" fill="none" />
      <g className="da-stage-lights">
        <path d="M64 17h22l184 135H108Z" fill={'url(#' + id + 'beam)'} />
        <path d="M151 17h17l-18 135H64Z" fill={'url(#' + id + 'beam)'} opacity=".65" />
      </g>
      <path d="M62 17h26m60 0h22" stroke="#dffbff" strokeWidth="5" />
      <path d="M0 164 136 128h74v52H0Z" fill="#0f233c" />
      <path d="M0 166 137 132h73M0 178l145-41m-35 43 57-43m-99 25h142" stroke="#4fa2e4" fill="none" opacity=".57" />
      <path d="M105 151 162 134h48v35H105Z" fill="#0c172b" />
      <path d="M105 151h105m-105 6h105" stroke="#8df6ff" strokeWidth="2" />
    </g>)}
    <path d="M157 41h106l-7 63-46 31-46-31Z" fill="#0e243f" stroke="#94efff" strokeWidth="3" />
    <path d="M166 49h88l-5 50-39 26-39-26Z" fill="#19456c" stroke="#489fdd" />
    <g stroke="#e1faff" strokeWidth="5" fill="none" strokeLinecap="round">
      <path d="M193 62q-16 17 0 34m34-34q16 17 0 34m-28-27q-9 10 0 20m22-20q9 10 0 20" />
      <circle cx="210" cy="79" r="5" fill="#e1faff" />
      <path d="M210 86v20" />
    </g>
  </svg>;
}

export default function LiveDraftsPage() {
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { club, loading: clubLoading } = useClub();
  const { enabled: hostingEnabled } = useFeatureFlag('live-draft');
  if (authLoading || clubLoading) return <div className="da-live-hub da-live-hub-pending" role="status"><Loader2 className="animate-spin" aria-hidden="true" /><p>Opening LIVE…</p></div>;
  if (!user || !club) return <div className="da-live-hub da-live-hub-empty"><Radio aria-hidden="true" /><h1>Your club’s live arena</h1><p>Choose your club to find its live events.</p></div>;
  const queryCode = normalizeLiveCode(new URLSearchParams(location.search).get('code') ?? '');
  return <LiveHubSession key={`${user.id}:${club.id}`} userId={user.id} clubId={club.id} clubName={club.name} hostingEnabled={hostingEnabled} queryCode={queryCode} />;
}

function LiveHubSession({ userId, clubId, clubName, hostingEnabled, queryCode }: {
  userId: string; clubId: string; clubName: string; hostingEnabled: boolean; queryCode: string;
}) {
  const navigate = useNavigate();
  const formId = useId();
  const [rooms, setRooms] = useState<LiveRoomSummary[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<RoomFilter>('all');
  const [code, setCode] = useState(queryCode);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');
  const active = useRef(true);
  const requests = useRef({ fetch: 0, lookup: 0, lookupBusy: false }).current;
  const scroller = useRef<HTMLDivElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (!active.current) return;
    const request = ++requests.fetch;
    setLoading(true);
    setLoadError('');
    try {
      const rows = await fetchLiveRooms(clubId);
      if (active.current && request === requests.fetch) {
        setRooms(rows);
        setHasLoaded(true);
      }
    } catch {
      if (active.current && request === requests.fetch) setLoadError('Live rooms could not be loaded. Try again.');
    } finally {
      if (active.current && request === requests.fetch) setLoading(false);
    }
  }, [clubId, requests]);

  useLayoutEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
      requests.fetch++;
      requests.lookup++;
    };
  }, [load, requests]);

  useLayoutEffect(() => {
    requests.lookup++;
    requests.lookupBusy = false;
    setJoining(false);
    setJoinError('');
    setCode(queryCode);
  }, [queryCode, requests]);

  useDraftListUpdates(load, true);
  useEffect(() => {
    const refreshOnReturn = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => document.removeEventListener('visibilitychange', refreshOnReturn);
  }, [load]);

  const findRoom = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requests.lookupBusy) return;
    const normalized = normalizeLiveCode(code);
    if (normalized.length !== 5) {
      setJoinError('Enter the five-character code from your host.');
      codeInput.current?.focus();
      return;
    }
    requests.lookupBusy = true;
    const request = ++requests.lookup;
    setJoining(true);
    setJoinError('');
    setCode(normalized);
    try {
      const room = await resolveLiveRoom(normalized, clubId);
      if (active.current && request === requests.lookup) navigate(`/drafts/live/${encodeURIComponent(room.id)}`);
    } catch {
      if (active.current && request === requests.lookup) {
        setJoinError(LIVE_ROOM_UNAVAILABLE_MESSAGE);
        codeInput.current?.focus();
      }
    } finally {
      if (active.current && request === requests.lookup) {
        requests.lookupBusy = false;
        setJoining(false);
      }
    }
  };
  const visibleRooms = filter === 'all' ? rooms : rooms.filter((room) => room.status === filter);

  return (
    <section className="da-live-hub" aria-labelledby={`${formId}-title`}>
      <div className="da-live-hub-command">
        <header className="da-live-hub-hero">
          <BroadcastStage />
          <div className="da-live-hub-copy">
            <p className="da-arena-eyebrow"><span className="da-live-dot" aria-hidden="true" /><span className="da-live-club" title={clubName}>{clubName}</span></p>
            <h1 id={`${formId}-title`}>Live drafts</h1>
          </div>
          {hostingEnabled && <Link className="da-live-host-action da-cta" to="/drafts/live/create"><Swords aria-hidden="true" />Host live event<ArrowUpRight aria-hidden="true" /></Link>}
        </header>

        <form className="da-live-join" onSubmit={(event) => void findRoom(event)} aria-label="Find a live room" aria-busy={joining}>
          <div className="da-live-join-heading"><Ticket aria-hidden="true" /><label htmlFor={`${formId}-code`}>Room code</label>
            <span className="da-code-lamps" aria-hidden="true">
              {[0, 1, 2, 3, 4].map(i => <i key={i} data-lit={!joinError && i < code.trim().length} />)}
            </span>
          </div>
          <div className="da-live-join-fields">
            <span className="da-live-code-input"><Hash aria-hidden="true" /><Input ref={codeInput} id={`${formId}-code`} value={code} maxLength={16} onChange={(event) => { if (!requests.lookupBusy) { setCode(event.target.value.toUpperCase()); setJoinError(''); } }} readOnly={joining} placeholder="ABCDE" autoComplete="off" autoCapitalize="characters" enterKeyHint="go" spellCheck={false} aria-invalid={!!joinError} aria-describedby={`${formId}-code-help${joinError ? ` ${formId}-code-error` : ''}`} /></span>
            <Button type="submit" className="da-live-find-action da-cta" disabled={joining || !code.trim()}>{joining ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}<span>{joining ? 'Finding room…' : 'Find live room'}</span></Button>
          </div>
          <p id={`${formId}-code-help`} className="da-live-join-help">Five characters from your host.</p>
          {joinError && <p id={`${formId}-code-error`} className="da-live-join-error" role="alert">{joinError}</p>}
        </form>
      </div>

      <Tabs value={filter} onValueChange={(value) => { setFilter(value as RoomFilter); if (scroller.current) scroller.current.scrollTop = 0; }} className="da-live-hub-workspace">
        <div className="da-live-rooms-heading">
          <div className="da-live-rooms-title"><h2>Recent rooms <span>{rooms.length}</span></h2><p className="da-live-room-sync" role="status" data-sync-state={hasLoaded && loadError ? 'error' : loading ? 'loading' : 'ready'}>{hasLoaded && loading ? 'Updating rooms…' : hasLoaded && loadError ? 'Update paused · showing saved rooms' : ''}</p></div>
          <Button type="button" variant="ghost" className="da-live-refresh h-11 w-11 shrink-0 p-0" aria-label={hasLoaded && loadError ? 'Retry room update' : 'Refresh live rooms'} title={hasLoaded && loadError ? 'Retry room update' : 'Refresh live rooms'} disabled={loading} onClick={() => void load()}><RefreshCw className={loading ? 'animate-spin' : ''} aria-hidden="true" /></Button>
        </div>
        <TabsList className="da-live-status-tabs h-auto min-h-11 justify-start overflow-x-auto" aria-label="Live room status">
          {FILTERS.map((item) => <TabsTrigger value={item.id} className="min-h-11 shrink-0" key={item.id}>{item.label}<span>{item.id === 'all' ? rooms.length : rooms.filter((room) => room.status === item.id).length}</span></TabsTrigger>)}
        </TabsList>
        <div className="da-live-room-scroll" ref={scroller} aria-busy={loading && !hasLoaded}>
          <TabsContent value={filter} className="da-live-room-panel">
            {!hasLoaded && loadError ? <div className="da-live-room-state" role="alert"><Radio aria-hidden="true" /><h3>Connection interrupted</h3><p>{loadError}</p><Button type="button" className="min-h-11" onClick={() => void load()}>Retry live rooms</Button></div>
              : loading && !hasLoaded ? <div className="da-live-room-state" role="status"><Loader2 className="animate-spin" aria-hidden="true" /><p>Finding your club’s rooms…</p></div>
                : visibleRooms.length === 0 ? <div className="da-live-room-state"><Radio aria-hidden="true" /><h3>{rooms.length === 0 ? 'The stage is clear.' : 'No rooms in this view.'}</h3><p>{rooms.length === 0 ? hostingEnabled ? 'Host an event or use a code to find your room.' : 'Use a room code to enter your club’s event.' : 'Choose another status to find your event.'}</p></div>
                  : <div className="da-live-room-grid" key={filter}>{visibleRooms.map((room) => <LiveRoomCard key={room.id} room={room} hosting={room.created_by === userId} />)}</div>}
          </TabsContent>
        </div>
      </Tabs>
    </section>
  );
}

function LiveRoomCard({ room, hosting }: { room: LiveRoomSummary; hosting: boolean }) {
  const state = room.status === 'in_progress' ? 'Live now' : room.status === 'complete' ? 'Final' : room.status === 'setup' ? 'Lobby' : 'Room';
  const action = room.status === 'complete' ? 'View final' : room.status === 'setup' ? 'Enter lobby' : 'Open live room';
  const StatusIcon = room.status === 'complete' ? Trophy : room.status === 'setup' ? Ticket : Radio;
  return <Link to={`/drafts/live/${encodeURIComponent(room.id)}`} className="da-live-room-card" data-room-status={room.status} aria-label={`${action}: ${room.topic}`}>
    <StatusIcon className="da-room-watermark" aria-hidden="true" />
    <div className="da-live-room-card-heading"><span className="da-live-room-status"><StatusIcon aria-hidden="true" />{state}</span>{hosting && <span className="da-live-owned">Your event</span>}</div>
    <h3>{room.topic}</h3>
    <div className="da-live-room-meta"><span>{room.num_rounds} {room.num_rounds === 1 ? 'round' : 'rounds'}</span>{room.kiosk_code && <code aria-label={`Room code ${room.kiosk_code}`}>{room.kiosk_code}</code>}</div>
    <footer><span>{action}</span><ArrowUpRight aria-hidden="true" /></footer>
  </Link>;
}
