import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Archive, ArrowUpRight, Info, BarChart3, BookOpen, Home,
  Menu, MonitorPlay, Palette, Plus, ShieldCheck, Swords, Trophy,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import draftEmblem from '@/assets/draft-emblem.webp';
import { openSeasonWelcome } from './seasonWelcomeBus';
import { useCurrentSeason, useIsCommissioner, formatSeasonChip } from '@/hooks/useDraftSeasons';
import { useClub } from '@/contexts/ClubContext';
import { getArenaFormat } from '@/lib/draft/arenaFormat';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { DraftArenaPaletteList } from './DraftArenaAppearance';

import { DraftFormatSelector } from './DraftFormatSelector';
import { RoomJumpMenu } from './RoomShortcuts';

const recordLinks = [
  { to: '/drafts?tab=season&view=standings', label: 'Season standings', icon: Trophy, tab: 'season' },
  { to: '/drafts?tab=stats', label: 'Career stats', icon: BarChart3, tab: 'stats' },
  { to: '/drafts/seasons', label: 'Season archives', icon: Archive, tab: 'archive' },
] as const;

/** One-handed navigation; display choices are a separate, bounded drawer view. */
export function DraftArenaMenu() {
  const [open, setOpen] = useState(false);
  const jumpTarget = useRef<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ draftId?: string; seasonId?: string }>();
  const search = new URLSearchParams(location.search);
  const requestedTab = search.get('tab') ?? 'drafts';
  const activeTab = ['drafts', 'season', 'stats', 'commissioner'].includes(requestedTab) ? requestedTab : 'drafts';
  const magazine = location.pathname.endsWith('/magazine');
  const format = getArenaFormat(location.pathname, location.search);
  const isLive = format === 'live';
  const isLineup = format === 'lineup';
  const inDraftRoom = Boolean(params.draftId) && !location.pathname.startsWith('/drafts/seasons');
  useEffect(() => setOpen(false), [location.key]);

  const selectedSeason = params.seasonId ?? (location.pathname === '/drafts' ? search.get('season') || undefined : undefined);
  const selectedRecord = location.pathname.startsWith('/drafts/seasons') ? 'archive'
    : location.pathname === '/drafts' ? activeTab : null;

  function focusRoomTab(event: Event) {
    const id = jumpTarget.current;
    jumpTarget.current = null;
    const target = id && document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" size="icon"
          className="da-console-more" aria-label="Draft Arena menu" title="Draft Arena menu">
          <Menu size={19} aria-hidden="true" /><span>More</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="right" onCloseAutoFocus={focusRoomTab} className="da-mode da-lounge da-appearance-panel da-arena-drawer">
        <SheetHeader className="da-arena-drawer-header">
          <span className="da-arena-drawer-mark" aria-hidden="true"><img src={draftEmblem} width={44} height={44} alt="" /></span>
          <div>
            <span aria-hidden="true" className="da-menu-kicker">Draft Arena</span>
            <SheetTitle aria-label="Draft Arena menu">Game menu</SheetTitle>
            <SheetDescription className="sr-only">Draft rooms, season records and display settings.</SheetDescription>
          </div>
        </SheetHeader>
        <Tabs defaultValue="arena" className="da-arena-drawer-tabs">
          <TabsList className="da-arena-drawer-switch" aria-label="Arena menu views">
            <TabsTrigger value="arena"><Swords size={15} />Arena</TabsTrigger>
            <TabsTrigger value="display"><Palette size={15} />Display</TabsTrigger>
          </TabsList>
          <TabsContent value="arena" className="da-arena-drawer-body" tabIndex={0}>
            <DraftFormatSelector menu onNavigate={() => setOpen(false)} />
            {inDraftRoom && params.draftId && <>
              <RoomJumpMenu onJump={(id) => { jumpTarget.current = id; setOpen(false); }} />
              {!isLineup && <nav className="da-room-media" aria-label="Draft extras">
                {(isLive || magazine) && <Link to={`/drafts/${isLive ? 'live/' : ''}${encodeURIComponent(params.draftId)}`} onClick={() => setOpen(false)}>
                  <Swords aria-hidden="true" />{isLive ? 'Player room' : 'Draft room'}
                </Link>}
                {!magazine && <Link to={`/drafts/${encodeURIComponent(params.draftId)}/magazine${isLive ? '?live=1' : ''}`} onClick={() => setOpen(false)}>
                  <BookOpen aria-hidden="true" />Magazine
                </Link>}
                <Link to={`/drafts/${encodeURIComponent(params.draftId)}/kiosk`} target={isLive ? '_blank' : undefined} rel={isLive ? 'noreferrer' : undefined} onClick={() => setOpen(false)}>
                  <MonitorPlay aria-hidden="true" />Projector{isLive && <ArrowUpRight size={12} aria-hidden="true" />}
                </Link>
              </nav>}
            </>}
            {!location.pathname.endsWith('/create') && (isLive ? <LiveHostShortcut onNavigate={() => setOpen(false)} /> : <Link to={isLineup ? '/drafts/lineup/create' : '/drafts/create'} onClick={() => setOpen(false)} className="da-arena-drawer-create da-cta">
              <Plus size={18} aria-hidden="true" />{isLineup ? 'Create lineup' : 'Create draft'}<ArrowUpRight size={17} aria-hidden="true" />
            </Link>)}
            <nav className="da-arena-drawer-links" aria-label="Draft Arena navigation">
              {recordLinks.map(item => {
                const Icon = item.icon;
                const active = selectedRecord === item.tab;
                const to = item.tab === 'season' && selectedSeason ? item.to + '&season=' + encodeURIComponent(selectedSeason) : item.to;
                return <Link key={item.to} to={to} onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined} className={cn('da-arena-drawer-link', active && 'is-active')}>
                  <Icon aria-hidden="true" />
                  <span><b>{item.label}</b></span>
                  <ArrowUpRight className="da-arena-link-arrow" aria-hidden="true" />
                </Link>;
              })}
            </nav>
            <SeasonShortcuts showGuide={format === 'classic'} onOpen={() => setOpen(false)}
              selectedSeason={selectedSeason} inOffice={selectedRecord === 'commissioner'} />
          </TabsContent>
          <TabsContent value="display" className="da-arena-drawer-body" tabIndex={0}>
            <div className="da-arena-display-mode">
              <b>Light &amp; dark</b>
              <ThemeToggle className="da-hud-action" />
            </div>
            <div className="da-arena-display-palettes">
              <p className="da-arena-eyebrow">Palette</p>
              <DraftArenaPaletteList />
            </div>
          </TabsContent>
        </Tabs>
        <div className="da-arena-drawer-footer">
          <Button type="button" variant="ghost" onClick={() => { setOpen(false); navigate('/compete'); }}>
            <Home size={17} aria-hidden="true" />Back to Compete
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function SeasonShortcuts({ showGuide, selectedSeason, inOffice, onOpen }: {
  showGuide: boolean; selectedSeason?: string; inOffice: boolean; onOpen: () => void;
}) {
  const { season, loading, error } = useCurrentSeason(selectedSeason);
  const { club, isAppAdmin, isClubAdmin } = useClub();
  const assigned = useIsCommissioner(season);
  const canOpen = club && !loading && (season ? assigned || isAppAdmin : !error && !selectedSeason && isClubAdmin);
  const chip = formatSeasonChip(season);
  const office = selectedSeason ? '/drafts?tab=commissioner&season=' + encodeURIComponent(selectedSeason) : '/drafts?tab=commissioner';
  return <>
    {canOpen && <Link to={office} onClick={onOpen} aria-current={inOffice ? 'page' : undefined}
      className={cn('da-arena-drawer-link da-office-shortcut', inOffice && 'is-active')}>
      <ShieldCheck aria-hidden="true" /><span><b>Commissioner office</b></span><ArrowUpRight className="da-arena-link-arrow" aria-hidden="true" />
    </Link>}
    {showGuide && season && !selectedSeason && <button type="button" className="da-console-guide" onClick={() => { onOpen(); openSeasonWelcome(); }}>
    <Info size={16} aria-hidden="true" />Season info{chip && <b>{chip}</b>}
    </button>}
  </>;
}

function LiveHostShortcut({ onNavigate }: { onNavigate: () => void }) {
  const { enabled } = useFeatureFlag('live-draft');
  if (!enabled) return null;
  return <Link to="/drafts/live/create" onClick={onNavigate} className="da-arena-drawer-create da-cta"><Plus size={18} aria-hidden="true" />Host live event<ArrowUpRight size={17} aria-hidden="true" /></Link>;
}
