import { ReactNode, useEffect, useRef, useState } from 'react';
import { MotionConfig, useReducedMotion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { RoomShortcutProvider } from './RoomShortcuts';
import { DraftBadgeSheet } from './DraftBadge';
import { DraftArenaHUD } from './DraftArenaHUD';
import { useDraftArenaOpening } from './useDraftArenaOpening';
import { DraftSeasonWelcomeController } from './DraftSeasonWelcomeController';
import { useDraftArenaPalette } from '@/hooks/useDraftArenaPalette';
import { bindDraftViewport } from '@/lib/draft/viewport';
import { getArenaFormat } from '@/lib/draft/arenaFormat';
import './draftArena.css';
import './draftArenaMobile.css';
import './draftArenaForms.css';
import './draftArenaKeyboard.css';
import './draftArenaFormats.css';
import './draftArenaGame.css';
import './arenaMenus.css';

export function DraftArenaLayout({ children }: { children: ReactNode }) {
  const { palette } = useDraftArenaPalette();
  const location = useLocation();
  const format = getArenaFormat(location.pathname, location.search);
  const formatHub = ['/drafts', '/drafts/live', '/drafts/lineup'].includes(location.pathname.replace(/\/$/, ''));
  const opening = useDraftArenaOpening(location.key, formatHub && !location.search);
  const isLive = format === 'live';
  const isLineup = format === 'lineup';
  const reducedMotion = useReducedMotion();
  const shell = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(() => document.hidden);

  useEffect(() => {
    const main = shell.current?.querySelector<HTMLElement>('.da-arena-main');
    if (main) main.scrollTop = 0;
  }, [location.pathname, location.search]);

  useEffect(() => {
    const releaseViewport = bindDraftViewport();
    const visibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      releaseViewport();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
    <RoomShortcutProvider>
    <div ref={shell} className={`da-mode da-lounge da-shell da-arena-shell${isLive ? ' da-live-arena' : ''}${isLineup ? ' da-lineup-arena' : ''}`} data-da-palette={palette} data-da-live={isLive || undefined}
      data-da-motion={reducedMotion ? 'reduced' : 'full'} data-da-hidden={hidden} data-da-opening={opening || undefined}>
      <DraftBadgeSheet />
      <div className="da-arena-architecture" aria-hidden="true"><i /><i /><i /></div>
      <a className="da-skip-console" href="#draft-arena-main">Skip to draft</a>
      <DraftArenaHUD />

      {/* Mobile scrolls the complete page; desktop workspaces retain their panes. */}
      <main className="da-arena-main" id="draft-arena-main" tabIndex={-1}>
        {children}
      </main>

      {!isLive && !isLineup && <DraftSeasonWelcomeController />}
    </div>
    </RoomShortcutProvider>
    </MotionConfig>
  );
}

