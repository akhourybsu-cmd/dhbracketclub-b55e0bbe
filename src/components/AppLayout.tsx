/* eslint-disable @typescript-eslint/no-explicit-any, no-empty */
import { ReactNode, useEffect, useState, useCallback, useRef } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Settings, Shield } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ThemeToggle';
import { NotificationBell } from '@/components/NotificationBell';
import { BottomTabBar } from '@/components/BottomTabBar';
import dhMonogram from '@/assets/dh-monogram.png';
import { useSoundEffect } from '@/hooks/useSoundEffect';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { AppDrawer } from '@/components/AppDrawer';
import { NavDrawerProvider, useNavDrawer } from '@/contexts/NavDrawerContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import { APP_NAV_SECTIONS, getRouteTitle, isGameShellRoute, isRouteActive, type AppNavItem, type AppNavSection } from '@/lib/appNavigation';
import { useMostUsedTabs } from '@/hooks/useMostUsedTabs';
import { MobileAppHeader } from '@/components/mobile/MobileAppHeader';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { countUnreadChatChannels } from '@/lib/chatExperience';
import { DHScoreSync } from '@/components/feats/DHScoreCard';
import { KrisBirthdayGate } from '@/components/celebrations/KrisBirthdayGate';

export function AppLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { filterNavPaths } = useClubAssets();
  const isNavAvailable = useCallback((path: string) => filterNavPaths([path]).length > 0, [filterNavPaths]);
  const mobileNavItems = useMostUsedTabs(isNavAvailable);

  // These game shells own their viewport and navigation. Keep DH Score sync mounted.
  const standalone = ['/drafts', '/nfl', '/pickem'].some(path => isRouteActive(pathname.toLowerCase(), path));
  return (
    <>
      <DHScoreSync />
      {standalone ? children : (
        <NavDrawerProvider>
          <AppLayoutInner filterNavPaths={filterNavPaths} mobileNavItems={mobileNavItems}>
            {children}
          </AppLayoutInner>
        </NavDrawerProvider>
      )}
    </>
  );
}

function AppLayoutInner({ children, filterNavPaths, mobileNavItems }: {
  children: ReactNode;
  filterNavPaths: (paths: string[]) => string[];
  mobileNavItems: AppNavItem[];
}) {
  const location = useLocation();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const { play } = useSoundEffect();
  const { user } = useAuth();
  const { club, membership, loading: clubLoading, isClubAdmin, isPlatformOwner, isAppAdmin } = useClub();
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const { open: drawerOpen, setOpen: setDrawerOpen } = useNavDrawer();
  const lastFetchAtRef = useRef<number>(0);

  // Fetch unread chat count (throttled)
  const fetchUnreadCount = useCallback(async (force = false) => {
    if (!user) return;
    const now = Date.now();
    if (!force && now - lastFetchAtRef.current < 10_000) return;
    lastFetchAtRef.current = now;
    try {
      const [{ data: channels }, { data: readStates }] = await Promise.all([
        withTimeout(supabase.from('channels').select('id'), QUERY_TIMEOUT_MS, 'shell channels'),
        withTimeout((supabase as any).from('channel_read_states').select('channel_id, last_read_at').eq('user_id', user.id), QUERY_TIMEOUT_MS, 'shell chat read states'),
      ]);
      if (!channels) return;
      const readMap = new Map<string, string>();
      if (readStates) (readStates as any[]).forEach((rs: any) => readMap.set(rs.channel_id, rs.last_read_at));

      const chIds = channels.map((c: any) => c.id);
      if (chIds.length === 0) {
        setUnreadChatCount(0);
        return;
      }
      const { data: lastMsgs } = await withTimeout(
        supabase
          .from('messages')
          .select('channel_id, user_id, created_at')
          .is('parent_message_id', null)
          .in('channel_id', chIds)
          .order('created_at', { ascending: false })
          .limit(200),
        QUERY_TIMEOUT_MS,
        'shell latest chat messages',
      );

      if (!lastMsgs) return;
      setUnreadChatCount(countUnreadChatChannels(lastMsgs as Array<{
        channel_id: string;
        user_id: string;
        created_at: string;
      }>, readMap, user.id));
    } catch {}
  }, [user]);

  useEffect(() => { fetchUnreadCount(true); }, [fetchUnreadCount]);
  useEffect(() => {
    const interval = setInterval(() => fetchUnreadCount(true), 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);
  useEffect(() => { fetchUnreadCount(); }, [location.pathname, fetchUnreadCount]);

  const isChatRoute = location.pathname.startsWith('/chat');
  const isForge = location.pathname.startsWith('/workouts');
  const isGameShell = isGameShellRoute(location.pathname);
  const isImmersiveShell = isGameShell && !isForge;

  // Mobile header is hidden inside game shells (they own the viewport) and in chat
  // (chat owns its own compact header, including a hamburger button).
  const showMobileHeader = !isGameShell && !isChatRoute;
  const showMobileBottomNav = !isGameShell;
  const isDashboard = location.pathname === '/dashboard';
  const mobileTitle = getRouteTitle(location.pathname);

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col">
      {!isGameShell && !clubLoading && user && club && membership?.club_id === club.id && (
        <KrisBirthdayGate key={user.id} clubId={club.id} userId={user.id} />
      )}
      {showMobileHeader && !desktop && <MobileAppHeader title={isDashboard ? club?.name || 'Home' : mobileTitle}
        onOpenMenu={(opener) => { play('tap'); setDrawerOpen(true, opener); }} />}

      {/* Drawer */}
      <AppDrawer open={drawerOpen} onOpenChange={setDrawerOpen} unreadChatCount={unreadChatCount} />

      {/* Chat keeps its compact header and the shared bottom destinations.
          Full-screen game shells retain their own navigation. */}
      {showMobileBottomNav && <BottomTabBar unreadChatCount={unreadChatCount} items={mobileNavItems}
        onOpenMore={(opener) => setDrawerOpen(true, opener)} />}

      {/* Main Content */}
      <main className={cn(
        "app-main-content flex-1 min-h-0 overflow-x-hidden min-w-0",
        isGameShell ? "pb-0" : "",
        !isImmersiveShell && "lg:pl-64",
        isChatRoute && "overflow-hidden"
      )}>

        {location.pathname === '/chat' || isGameShell ? (
          children
        ) : (
          // Content area sizing:
          //   • Mobile / tablet (<lg): keep the 640px phone-column cap.
          //     Everything below the lg breakpoint stays byte-identical
          //     to the prior mobile-first design.
          //   • Desktop (lg+): widen to 1280px. This single change is
          //     the foundation of the desktop overhaul — most non-game
          //     pages were getting capped at 640px on a 1920px display,
          //     which is what makes the app feel like an emulated phone.
          //
          // Long-form reading pages (Lore article detail, etc.) re-apply
          // a narrower cap at the page root via `lg:max-w-[760px]
          // lg:mx-auto` so prose stays readable.
          <div className="max-w-[640px] lg:max-w-[1280px] mx-auto px-4 sm:px-5 pt-4 sm:pt-5 lg:pt-6 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:pb-6 min-w-0">
            {children}
          </div>
        )}
      </main>

      {/* Desktop Sidebar — hidden inside game shells (Rune Delve, Nexus, etc.) */}
      {!isImmersiveShell && desktop && (() => {
        // Build sections including conditional admin section, filtered by installed assets
        const sections: AppNavSection[] = APP_NAV_SECTIONS.map(sec => ({
          ...sec,
          items: sec.items.filter(item => filterNavPaths([item.path]).length > 0),
        })).filter(sec => sec.items.length > 0);
        if (isClubAdmin || isPlatformOwner || isAppAdmin) {
          const adminItems = [
            ...(isClubAdmin ? [{ path: '/club/settings', label: 'Club Settings', icon: Settings }] : []),
            ...((isAppAdmin || isPlatformOwner) ? [{ path: '/admin', label: 'Admin Portal', icon: Shield }] : []),
          ];
          sections.push({ label: 'Admin', items: adminItems });
        }

        return (
          <aside className="app-desktop-sidebar hidden lg:flex fixed left-0 top-0 bottom-0 w-64 flex-col z-40 bg-sidebar-background border-r border-border/50" style={{
            backdropFilter: 'blur(24px) saturate(180%)',
            boxShadow: 'inset -1px 0 0 hsl(var(--foreground) / 0.02)',
          }}>
            {/* Identity header — fixed, never scrolls */}
            <div className="flex-shrink-0 px-6 pt-6 pb-5 border-b border-border/30">
              <div className="flex items-center gap-3">
                {club?.logo_url ? (
                  <img src={club.logo_url} alt={club.name} className="w-10 h-10 object-cover rounded-xl drop-shadow-lg flex-shrink-0" style={{ filter: 'drop-shadow(0 0 10px hsl(var(--club-accent) / 0.3))' }} />
                ) : (
                  <img src={dhMonogram} alt="DH" className="w-10 h-10 object-contain drop-shadow-lg flex-shrink-0" style={{ filter: 'drop-shadow(0 0 10px hsl(var(--club-accent) / 0.25))' }} />
                )}
                <div className="min-w-0 flex-1">
                  <h1 className="text-[15px] font-extrabold tracking-tight leading-none truncate">
                    <span className="gradient-text">{club?.name ?? 'DH'}</span>
                  </h1>
                  <p className="text-[8px] text-muted-foreground/70 font-bold uppercase tracking-[0.2em] mt-0.5">Compete With Your Crew</p>
                </div>
                <NotificationBell />
              </div>
            </div>

            {/* Scrollable nav — fills remaining height */}
            <nav className="flex-1 overflow-y-auto px-3 py-3 min-h-0">
              {sections.map((sec) => (
                <div key={sec.label} className="mb-4">
                  <p className="px-3 mb-1.5 text-[8px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60">
                    {sec.label}
                  </p>
                  <div className="flex flex-col gap-0.5">
                    {sec.items.map((item) => {
                      const Icon = item.icon;
                      const active = isRouteActive(location.pathname, item.path);
                      const showBadge = item.path === '/chat' && unreadChatCount > 0;
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => play('tap')}
                          className={cn('nav-item relative', active ? 'nav-item-active' : 'nav-item-inactive')}
                        >
                          <div className="relative flex-shrink-0">
                            <Icon className="w-[18px] h-[18px]" />
                            {showBadge && (
                              <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] rounded-full bg-primary text-[8px] font-bold text-primary-foreground flex items-center justify-center px-0.5">
                                {unreadChatCount > 9 ? '9+' : unreadChatCount}
                              </span>
                            )}
                          </div>
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            {/* Footer — fixed, never scrolls */}
            <div className="flex-shrink-0 border-t border-border/30">
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/60">Theme</span>
                <ThemeToggle />
              </div>
              <div className="px-6 pb-4">
                <p className="text-[9px] text-muted-foreground/50 font-semibold tracking-wide">DH — For fun, not funds.</p>
              </div>
            </div>
          </aside>
        );
      })()}
    </div>
  );
}
