import { Suspense, useEffect, useState } from "react";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, Link, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ClubProvider } from "@/contexts/ClubContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ClubGate } from "@/components/ClubGate";
import { AppLayout } from "@/components/AppLayout";
import { PageTransition } from "@/components/PageTransition";
import { AnimatePresence } from "framer-motion";
import { ThemeProvider } from "next-themes";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { useOfflineIndicator } from "@/hooks/useOfflineIndicator";
import { useRoutePrefetch } from "@/hooks/useRoutePrefetch";
import { useNavVisit } from "@/hooks/useMostUsedTabs";
import { isDHGamesRoute, isHandheldRoute, isMesomonConsole } from "@/lib/appNavigation";
import { useThemeChrome } from "@/hooks/useThemeChrome";
import { CallSheetEntry } from "@/components/callSheet/CallSheetEntry";
import { MemberRouteErrorBoundary } from "@/components/member/MemberRouteErrorBoundary";

// Lazy-loaded pages for code splitting
const LandingPage = lazyWithRetry(() => import("./pages/LandingPage"));
const AuthPage = lazyWithRetry(() => import("./pages/AuthPage"));
const AppRequestsPage = lazyWithRetry(() => import("./pages/AppRequestsPage"));
const DashboardPage = lazyWithRetry(() => import("./pages/DashboardPage"));
const ClubPage = lazyWithRetry(() => import("./pages/ClubPage"));
const CreatePoolPage = lazyWithRetry(() => import("./pages/CreatePoolPage"));
const JoinPoolPage = lazyWithRetry(() => import("./pages/JoinPoolPage"));
const PoolDetailPage = lazyWithRetry(() => import("./pages/PoolDetailPage"));
const PoolsListPage = lazyWithRetry(() => import("./pages/PoolsListPage"));
const PoolSettingsPage = lazyWithRetry(() => import("./pages/PoolSettingsPage"));
const BracketEntryPage = lazyWithRetry(() => import("./pages/BracketEntryPage"));
const BracketDetailPage = lazyWithRetry(() => import("./pages/BracketDetailPage"));
const BracketComparePage = lazyWithRetry(() => import("./pages/BracketComparePage"));
const LeaderboardPage = lazyWithRetry(() => import("./pages/LeaderboardPage"));
const AdminToolsPage = lazyWithRetry(() => import("./pages/AdminToolsPage"));
const RuneDelveAnalyticsPage = lazyWithRetry(() => import("./pages/RuneDelveAnalyticsPage"));
const RuneDelveSimulatorPage = lazyWithRetry(() => import("./pages/RuneDelveSimulatorPage"));
const RuneDelveBalanceReportPage = lazyWithRetry(() => import("./pages/RuneDelveBalanceReportPage"));
const GameCenterPage = lazyWithRetry(() => import("./pages/GameCenterPage"));
const ProfilePage = lazyWithRetry(() => import("./pages/ProfilePage"));
const DHFeatsPage = lazyWithRetry(() => import("./pages/DHFeatsPage"));
const NotificationsPage = lazyWithRetry(() => import("./pages/NotificationsPage"));
const ResetPasswordPage = lazyWithRetry(() => import("./pages/ResetPasswordPage"));
const MediaListsPage = lazyWithRetry(() => import("./pages/MediaListsPage"));
const RankingsListPage = lazyWithRetry(() => import("./pages/RankingsListPage"));
const CreateRankingPage = lazyWithRetry(() => import("./pages/CreateRankingPage"));
const RankingDetailPage = lazyWithRetry(() => import("./pages/RankingDetailPage"));
const PollsListPage = lazyWithRetry(() => import("./pages/PollsListPage"));
const CreatePollPage = lazyWithRetry(() => import("./pages/CreatePollPage"));
const PollDetailPage = lazyWithRetry(() => import("./pages/PollDetailPage"));
const DraftsListPage = lazyWithRetry(() => import("./pages/DraftsListPage"));
const LiveDraftsPage = lazyWithRetry(() => import("./pages/LiveDraftsPage"));
const DraftKioskPage = lazyWithRetry(() => import("./pages/DraftKioskPage"));
const CreateDraftPage = lazyWithRetry(() => import("./pages/CreateDraftPage"));
const DraftDetailPage = lazyWithRetry(() => import("./pages/DraftDetailPage"));
const DraftMagazinePage = lazyWithRetry(() => import("./pages/DraftMagazinePage"));
const ReadshiftListPage = lazyWithRetry(() => import("./pages/ReadshiftListPage"));
const CreateReadshiftPage = lazyWithRetry(() => import("./pages/CreateReadshiftPage"));
const ReadshiftGamePage = lazyWithRetry(() => import("./pages/ReadshiftGamePage"));
const SeasonsArchivePage = lazyWithRetry(() => import("./pages/SeasonsArchivePage"));
const SeasonArchiveDetailPage = lazyWithRetry(() => import("./pages/SeasonArchiveDetailPage"));
const ChatPage = lazyWithRetry(() => import("./pages/ChatPage"));
const EventsPage = lazyWithRetry(() => import("./pages/EventsPage"));
const EventDetailPage = lazyWithRetry(() => import("./pages/EventDetailPage"));
const DHGamesPage = lazyWithRetry(() => import("./pages/DHGamesPage"));
const TiltworksPage = lazyWithRetry(() => import("./pages/TiltworksPage"));
const CompetePage = lazyWithRetry(() => import("./pages/CompetePage"));
const CallSheetPage = lazyWithRetry(() => import("./pages/CallSheetPage"));
const DeepClaimPage = lazyWithRetry(() => import("./pages/DeepClaimPage"));
const LandfallPage = lazyWithRetry(() => import("./pages/LandfallPage"));
const VacancyPage = lazyWithRetry(() => import("./pages/VacancyPage"));
const RiftwatchPracticePage = lazyWithRetry(() => import("./pages/RiftwatchPracticePage"));
const DHPocketPage = lazyWithRetry(() => import("./pages/DHPocketPage"));
const MesomonPage = lazyWithRetry(() => import("./pages/MesomonPage"));
const ShowdownPage = lazyWithRetry(() => import("./pages/ShowdownPage"));
const ShowdownMatchPage = lazyWithRetry(() => import("./pages/ShowdownMatchPage"));
const CipherCreatePage = lazyWithRetry(() => import("./pages/CipherCreatePage"));
const LockboxPage = lazyWithRetry(() => import("./pages/LockboxPage"));
const LockboxCrackPage = lazyWithRetry(() => import("./pages/LockboxCrackPage"));
const FeedPage = lazyWithRetry(() => import("./pages/FeedPage"));
const LorePage = lazyWithRetry(() => import("./pages/LorePage"));
const LoreDetailPage = lazyWithRetry(() => import("./pages/LoreDetailPage"));
const DailyFindPage = lazyWithRetry(() => import("./pages/DailyFindPage"));
const DailyFindDetailPage = lazyWithRetry(() => import("./pages/DailyFindDetailPage"));
const PostsPage = lazyWithRetry(() => import("./pages/PostsPage"));
const PostDetailPage = lazyWithRetry(() => import("./pages/PostDetailPage"));
const SharedMediaPage = lazyWithRetry(() => import("./pages/SharedMediaPage"));
const PickemHomePage = lazyWithRetry(() => import("./pages/PickemHomePage"));
const PickemWeekPage = lazyWithRetry(() => import("./pages/PickemWeekPage"));
const PickemWeekResultsPage = lazyWithRetry(() => import("./pages/PickemWeekResultsPage"));
const PickemStandingsPage = lazyWithRetry(() => import("./pages/PickemStandingsPage"));
const PickemHistoryPage = lazyWithRetry(() => import("./pages/PickemHistoryPage"));
const PickemRulesPage = lazyWithRetry(() => import("./pages/PickemRulesPage"));
const PickemAdminPage = lazyWithRetry(() => import("./pages/PickemAdminPage"));
const NFLGameCenterPage = lazyWithRetry(() => import("./pages/NFLGameCenterPage"));
const CrazyChainPage = lazyWithRetry(() => import("./pages/CrazyChainPage"));
const CrazyChainLeaderboardPage = lazyWithRetry(() => import("./pages/CrazyChainLeaderboardPage"));
const CrazyChainHistoryPage = lazyWithRetry(() => import("./pages/CrazyChainHistoryPage"));
const CrazyChainAdminPage = lazyWithRetry(() => import("./pages/CrazyChainAdminPage"));
const RuneDelveHomePage = lazyWithRetry(() => import("./pages/RuneDelveHomePage"));
const RunePuzzleHomePage = lazyWithRetry(() => import("./pages/RunePuzzleHomePage"));
const RunePuzzleJourneyPage = lazyWithRetry(() => import("./pages/RunePuzzleJourneyPage"));
const RunePuzzlePlayPage = lazyWithRetry(() => import("./pages/RunePuzzlePlayPage"));
const RunePuzzleGuidePage = lazyWithRetry(() => import("./pages/RunePuzzleGuidePage"));
const RuneDelveLevelMapPage = lazyWithRetry(() => import("./pages/RuneDelveLevelMapPage"));
const RuneDelvePlayPage = lazyWithRetry(() => import("./pages/RuneDelvePlayPage"));
const RuneDelveResultsPage = lazyWithRetry(() => import("./pages/RuneDelveResultsPage"));
const RuneDelveLeaderboardPage = lazyWithRetry(() => import("./pages/RuneDelveLeaderboardPage"));
const RuneDelveHeroPage = lazyWithRetry(() => import("./pages/RuneDelveHeroPage"));
const RuneDelveHistoryPage = lazyWithRetry(() => import("./pages/RuneDelveHistoryPage"));
const RuneDelveShopPage = lazyWithRetry(() => import("./pages/RuneDelveShopPage"));
const RuneDelveArmoryPage = lazyWithRetry(() => import("./pages/RuneDelveArmoryPage"));
const RuneDelveBestiaryPage = lazyWithRetry(() => import("./pages/RuneDelveBestiaryPage"));
const RuneDelveDailyPage = lazyWithRetry(() => import("./pages/RuneDelveDailyPage"));
const RuneDelveEndlessPage = lazyWithRetry(() => import("./pages/RuneDelveEndlessPage"));
const RuneDelveExpeditionPage = lazyWithRetry(() => import("./pages/RuneDelveExpeditionPage"));
const RuneDelveQuestsPage = lazyWithRetry(() => import("./pages/RuneDelveQuestsPage"));
const CelebrationsPage = lazyWithRetry(() => import("./pages/CelebrationsPage"));
const WorkoutPage = lazyWithRetry(() => import("./pages/WorkoutPage"));
const WorkoutAdminPage = lazyWithRetry(() => import("./pages/WorkoutAdminPage"));
const WorkoutRecapPage = lazyWithRetry(() => import("./pages/WorkoutRecapPage"));
const WorkoutLogPage = lazyWithRetry(() => import("./pages/WorkoutLogPage"));
const JourneyHomePage = lazyWithRetry(() => import("./pages/journey/JourneyHomePage"));
const JourneyPlayPage = lazyWithRetry(() => import("./pages/journey/JourneyPlayPage"));
const JourneyCharacterPage = lazyWithRetry(() => import("./pages/journey/JourneyCharacterPage"));
const JourneyJournalPage = lazyWithRetry(() => import("./pages/journey/JourneyJournalPage"));
const JourneyWorldPage = lazyWithRetry(() => import("./pages/journey/JourneyWorldPage"));
const JourneyStudioPage = lazyWithRetry(() => import("./pages/journey/JourneyStudioPage"));
const NarrativeCampaignsPage = lazyWithRetry(() => import("./pages/NarrativeCampaignsPage"));
const NarrativeCampaignCreatePage = lazyWithRetry(() => import("./pages/NarrativeCampaignCreatePage"));
const NarrativeCampaignDetailPage = lazyWithRetry(() => import("./pages/NarrativeCampaignDetailPage"));
const RequestClubPage = lazyWithRetry(() => import("./pages/RequestClubPage"));
const AdminClubsPage = lazyWithRetry(() => import("./pages/AdminClubsPage"));
const ClubSettingsPage = lazyWithRetry(() => import("./pages/ClubSettingsPage"));
const AiUsageReportPage = lazyWithRetry(() => import("./pages/AiUsageReportPage"));
const AdminDashboardPage = lazyWithRetry(() => import("./pages/AdminDashboardPage"));
const AdminUsersPage = lazyWithRetry(() => import("./pages/AdminUsersPage"));
const AdminCompetitionsPage = lazyWithRetry(() => import("./pages/AdminCompetitionsPage"));
const AdminAuditPage = lazyWithRetry(() => import("./pages/AdminAuditPage"));
const AdminDiagnosticsPage = lazyWithRetry(() => import("./pages/AdminDiagnosticsPage"));
const AdminAnnouncementsPage = lazyWithRetry(() => import("./pages/AdminAnnouncementsPage"));
const AdminFeatureFlagsPage = lazyWithRetry(() => import("./pages/AdminFeatureFlagsPage"));
const AdminNotesPage = lazyWithRetry(() => import("./pages/AdminNotesPage"));
const AdminAssetCatalogPage = lazyWithRetry(() => import("./pages/AdminAssetCatalogPage"));
const ClubAssetsPage = lazyWithRetry(() => import("./pages/ClubAssetsPage"));
import { AdminRoute } from "./components/auth/AdminRoute";
import { ClubAdminRoute } from "./components/auth/ClubAdminRoute";
import { AssetGuard } from "./components/auth/AssetGuard";
const NexusHomePage = lazyWithRetry(() => import("./pages/NexusHomePage"));
const NexusLoadoutPage = lazyWithRetry(() => import("./pages/NexusLoadoutPage"));
const NexusBattlePage = lazyWithRetry(() => import("./pages/NexusBattlePage"));
const NexusResultsPage = lazyWithRetry(() => import("./pages/NexusResultsPage"));
const NexusLeaderboardPage = lazyWithRetry(() => import("./pages/NexusLeaderboardPage"));
const NexusCodexPage = lazyWithRetry(() => import("./pages/NexusCodexPage"));
const NexusResearchPage = lazyWithRetry(() => import("./pages/NexusResearchPage"));
const NexusSigilVaultPage = lazyWithRetry(() => import("./pages/NexusSigilVaultPage"));
const PortfolioWarsPage = lazyWithRetry(() => import("./pages/PortfolioWarsPage"));
const PwTradePage = lazyWithRetry(() => import("./pages/PwTradePage"));
const PwLeaderboardPage = lazyWithRetry(() => import("./pages/PwLeaderboardPage"));
const PwActivityPage = lazyWithRetry(() => import("./pages/PwActivityPage"));
const PwHistoryPage = lazyWithRetry(() => import("./pages/PwHistoryPage"));
const PwWatchlistsPage = lazyWithRetry(() => import("./pages/PwWatchlistsPage"));
const PwOrdersPage = lazyWithRetry(() => import("./pages/PwOrdersPage"));
const PwStockPage = lazyWithRetry(() => import("./pages/PwStockPage"));
const PwLayout = lazyWithRetry(() => import("./components/portfolioWars/PwLayout").then(m => ({ default: m.PwLayout })));
const RuneDelveLayout = lazyWithRetry(() => import("./components/runedelve/RuneDelveLayout").then(m => ({ default: m.RuneDelveLayout })));
const NexusLayout = lazyWithRetry(() => import("./components/nexus/NexusLayout").then(m => ({ default: m.NexusLayout })));
const PickemLayout = lazyWithRetry(() => import("./components/pickem/PickemLayout").then(m => ({ default: m.PickemLayout })));
const DraftArenaLayout = lazyWithRetry(() => import("./components/drafts/DraftArenaLayout").then(m => ({ default: m.DraftArenaLayout })));
const LineupDraftsPage = lazyWithRetry(() => import("./pages/LineupDraftsPage"));
const CreateLineupDraftPage = lazyWithRetry(() => import("./pages/CreateLineupDraftPage"));
const LineupDraftDetailPage = lazyWithRetry(() => import("./pages/LineupDraftDetailPage"));
const ForgeLayout = lazyWithRetry(() => import("./components/workout/ForgeLayout").then(m => ({ default: m.ForgeLayout })));
const ReadshiftLayout = lazyWithRetry(() => import("./components/readshift/ReadshiftLayout").then(m => ({ default: m.ReadshiftLayout })));
const NotFound = lazyWithRetry(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // 2 minutes — prevents redundant refetches
      gcTime: 1000 * 60 * 5,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// Minimal loading fallback that matches the app's visual language
function PageFallback() {
  return (
    <div className="flex items-center justify-center py-24">
      <div className="loading-spinner-ring" />
    </div>
  );
}

function MesomonEntry({ failed = false }: { failed?: boolean }) {
  return (
    <main className="fixed inset-0 grid place-content-center gap-4 bg-[#102224] p-6 text-center text-[#eee2c5]">
      <h1 className="text-xl font-bold tracking-[0.2em]">MESOMON</h1>
      {failed ? (
        <div role="alert" className="grid gap-3">
          <p>Port Marche couldn’t open.</p>
          <button className="min-h-11 border border-current" onClick={() => window.location.reload()}>Retry</button>
          <a className="grid min-h-11 place-items-center" href="/compete">Exit game</a>
        </div>
      ) : <p role="status">Opening Port Marche…</p>}
    </main>
  );
}

function PocketEntry({ failed = false }: { failed?: boolean }) {
  return (
    <main className="fixed inset-0 grid place-content-center gap-3 bg-[#102224] p-6 text-center text-[#eee2c5]">
      {failed ? (
        <div role="alert" className="grid gap-3">
          <h1>DH Pocket couldn’t open.</h1>
          <button className="min-h-11 border border-current" onClick={() => window.location.reload()}>Retry</button>
          <a className="grid min-h-11 place-items-center" href="/dashboard">Return to DH Club</a>
        </div>
      ) : (
        <div role="status" className="text-xs tracking-wide text-[#d6d9bd]">
          <span aria-hidden="true" className="mx-auto mb-3 block h-1.5 w-6 rounded-sm bg-[#afc896] motion-safe:animate-pulse" />
          Opening DH Pocket…
        </div>
      )}
    </main>
  );
}

function RiftwatchEntry() {
  const { loading, user } = useAuth();
  if (loading) return <PocketEntry />;
  return <Navigate to={user ? '/dh-pocket?game=riftwatch' : '/riftwatch/practice'} replace />;
}

function DiscEntry({ failed = false, shelf = false, boot = true }: { failed?: boolean; shelf?: boolean; boot?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (failed) return;
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, [failed]);
  if (failed) return <main className="grid h-[100dvh] place-content-center gap-3 bg-[#090e15] p-5 text-center text-white">
    <p role="alert">{shelf ? 'The game library couldn’t open.' : 'This game couldn’t open.'}</p>
    <button className="min-h-11 rounded-lg bg-white/10 font-bold" onClick={() => window.location.reload()}>Try again</button>
    <Link className="grid min-h-11 place-items-center" to={shelf ? '/compete' : '/dh-games'} replace>
      {shelf ? 'Back to Compete' : 'Back to DH Games'}
    </Link>
  </main>;
  return <div className="fixed inset-0 grid h-[100dvh] place-content-center gap-4 bg-[#080b10] text-center text-[#fffaf2]" role="status">
    {boot && <span className="text-4xl italic tracking-tighter font-extrabold">DH<span className="text-[#ff8551]">1</span></span>}
    <span className="h-0.5 w-24 bg-[#ff8551] motion-safe:animate-pulse" />
    <span className="sr-only">Loading game…</span>
    {slow && <Link className="grid min-h-11 place-items-center text-sm underline" to={shelf ? '/compete' : '/dh-games'} replace>
      {shelf ? 'Back to Compete' : 'Back to DH Games'}
    </Link>}
  </div>;
}

const ProtectedPage = ({
  children,
  assetSlug,
}: {
  children: React.ReactNode;
  /** When set, also requires the named asset to be installed for the active club. App admins bypass. */
  assetSlug?: string;
}) => {
  const location = useLocation();
  // Keep the drive lit through both the route split and club installation lookup.
  const drive = assetSlug && isDHGamesRoute(location.pathname)
    ? <DiscEntry boot={location.state?.dh1 === assetSlug} /> : undefined;
  return <PageTransition>
    <Suspense fallback={drive ?? <PageFallback />}>
      {assetSlug ? <AssetGuard slug={assetSlug} fallback={drive}>{children}</AssetGuard> : children}
    </Suspense>
  </PageTransition>;
};

function AnimatedRoutes() {
  const location = useLocation();

  const routes = (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<Suspense fallback={<PageFallback />}><LandingPage /></Suspense>} />
        <Route path="/auth" element={<Suspense fallback={<PageFallback />}><AuthPage /></Suspense>} />
        <Route path="/reset-password" element={<Suspense fallback={<PageFallback />}><ResetPasswordPage /></Suspense>} />

        {/* Dashboard / Home */}
        <Route path="/app-requests" element={<ProtectedPage><AppRequestsPage /></ProtectedPage>} />
        <Route path="/dashboard" element={<ProtectedPage><DashboardPage /></ProtectedPage>} />
        <Route path="/club" element={<ProtectedPage><ClubPage /></ProtectedPage>} />

        {/* Chat */}
        <Route path="/chat" element={<ProtectedPage assetSlug="chat"><ChatPage /></ProtectedPage>} />
        <Route path="/shared" element={<ProtectedPage assetSlug="shared-media"><SharedMediaPage /></ProtectedPage>} />

        {/* Events */}
        <Route path="/events" element={<ProtectedPage assetSlug="events"><EventsPage /></ProtectedPage>} />
        <Route path="/events/:eventId" element={<ProtectedPage assetSlug="events"><EventDetailPage /></ProtectedPage>} />

        {/* Compete hub */}
        <Route path="/dh-games" element={<Suspense fallback={<DiscEntry shelf />}><DHGamesPage /></Suspense>} />
        <Route path="/compete" element={<ProtectedPage><CompetePage /></ProtectedPage>} />
        <Route path="/call-sheet" element={
          <AssetGuard slug="call-sheet-football" fallback={<CallSheetEntry />}>
            <Suspense fallback={<CallSheetEntry />}><CallSheetPage /></Suspense>
          </AssetGuard>
        } />
        <Route path="/pinball" element={<ProtectedPage assetSlug="dh-pinball"><TiltworksPage /></ProtectedPage>} />
        <Route path="/pinball/:cabinetId" element={<ProtectedPage assetSlug="dh-pinball"><TiltworksPage /></ProtectedPage>} />
        <Route path="/deep-claim" element={<ProtectedPage assetSlug="deep-claim"><DeepClaimPage /></ProtectedPage>} />
        <Route path="/landfall" element={<ProtectedPage assetSlug="landfall"><LandfallPage /></ProtectedPage>} />
        <Route path="/vacancy-colony" element={<ProtectedPage assetSlug="vacancy"><VacancyPage /></ProtectedPage>} />
        <Route path="/riftwatch" element={<RiftwatchEntry />} />
        <Route path="/riftwatch/practice" element={
          <Suspense fallback={<PocketEntry />}><RiftwatchPracticePage /></Suspense>
        } />
        <Route path="/dh-pocket" element={
          <Suspense fallback={<PocketEntry />}><DHPocketPage /></Suspense>
        } />
        <Route path="/mesomon" element={
          <Suspense fallback={<MesomonEntry />}>
            <AssetGuard slug="mesomon" fallback={<MesomonEntry />}><MesomonPage /></AssetGuard>
          </Suspense>
        } />

        {/* Portfolio Wars — live trading league */}
        <Route path="/portfolio-wars" element={<ProtectedPage assetSlug="portfolio-wars"><PwLayout><PortfolioWarsPage /></PwLayout></ProtectedPage>} />
        <Route path="/portfolio-wars/trade" element={<ProtectedPage assetSlug="portfolio-wars"><PwLayout><PwTradePage /></PwLayout></ProtectedPage>} />
        <Route path="/portfolio-wars/leaderboard" element={<ProtectedPage assetSlug="portfolio-wars"><PwLayout><PwLeaderboardPage /></PwLayout></ProtectedPage>} />
        <Route path="/portfolio-wars/activity" element={<ProtectedPage assetSlug="portfolio-wars"><PwLayout><PwActivityPage /></PwLayout></ProtectedPage>} />
        <Route path="/portfolio-wars/history" element={<ProtectedPage assetSlug="portfolio-wars"><PwLayout><PwHistoryPage /></PwLayout></ProtectedPage>} />
        <Route path="/portfolio-wars/watchlists" element={<ProtectedPage assetSlug="portfolio-wars"><PwLayout><PwWatchlistsPage /></PwLayout></ProtectedPage>} />
        <Route path="/portfolio-wars/orders" element={<ProtectedPage assetSlug="portfolio-wars"><PwLayout><PwOrdersPage /></PwLayout></ProtectedPage>} />
        <Route path="/portfolio-wars/stock/:symbol" element={<ProtectedPage assetSlug="portfolio-wars"><PwLayout><PwStockPage /></PwLayout></ProtectedPage>} />

        {/* Keep the lock ID, tab and level in old links and notification URLs. */}
        <Route path="/lockbox/*" element={<Navigate replace state={location.state} to={{
          pathname: location.pathname.replace(/^\/lockbox/i, '/vaultbound'),
          search: location.search,
          hash: location.hash,
        }} />} />
        <Route path="/vaultbound" element={<ProtectedPage assetSlug="lockbox"><LockboxPage /></ProtectedPage>} />
        <Route path="/vaultbound/:lockId" element={<ProtectedPage assetSlug="lockbox"><LockboxCrackPage /></ProtectedPage>} />

        {/* DH Lore */}
        <Route path="/lore" element={<ProtectedPage assetSlug="lore"><LorePage /></ProtectedPage>} />
        <Route path="/lore/:loreId" element={<ProtectedPage assetSlug="lore"><LoreDetailPage /></ProtectedPage>} />

        {/* The Drop */}
        <Route path="/finds" element={<ProtectedPage assetSlug="daily-find"><DailyFindPage /></ProtectedPage>} />
        <Route path="/finds/:findId" element={<ProtectedPage assetSlug="daily-find"><DailyFindDetailPage /></ProtectedPage>} />

        {/* Feed + Posts */}
        <Route path="/feed" element={<ProtectedPage assetSlug="feed"><FeedPage /></ProtectedPage>} />
        <Route path="/posts" element={<ProtectedPage assetSlug="posts"><PostsPage /></ProtectedPage>} />
        <Route path="/posts/create" element={<ProtectedPage assetSlug="posts"><PostsPage /></ProtectedPage>} />
        <Route path="/posts/:postId" element={<ProtectedPage assetSlug="posts"><PostDetailPage /></ProtectedPage>} />

        {/* Brackets module */}
        <Route path="/brackets" element={<ProtectedPage assetSlug="brackets"><PoolsListPage /></ProtectedPage>} />
        <Route path="/pools" element={<Navigate to="/brackets" replace />} />
        <Route path="/pools/create" element={<ProtectedPage assetSlug="brackets"><CreatePoolPage /></ProtectedPage>} />
        <Route path="/pools/join" element={<ProtectedPage assetSlug="brackets"><JoinPoolPage /></ProtectedPage>} />
        <Route path="/pools/:poolId" element={<ProtectedPage assetSlug="brackets"><PoolDetailPage /></ProtectedPage>} />
        <Route path="/pools/:poolId/settings" element={<ProtectedPage assetSlug="brackets"><PoolSettingsPage /></ProtectedPage>} />
        <Route path="/pools/:poolId/bracket/edit" element={<ProtectedPage assetSlug="brackets"><BracketEntryPage /></ProtectedPage>} />
        <Route path="/pools/:poolId/bracket/compare" element={<ProtectedPage assetSlug="brackets"><BracketComparePage /></ProtectedPage>} />
        <Route path="/pools/:poolId/bracket/:bracketId" element={<ProtectedPage assetSlug="brackets"><BracketDetailPage /></ProtectedPage>} />
        <Route path="/pools/:poolId/leaderboard" element={<ProtectedPage assetSlug="brackets"><LeaderboardPage /></ProtectedPage>} />
        <Route path="/pools/:poolId/admin" element={<ProtectedPage assetSlug="brackets"><AdminToolsPage /></ProtectedPage>} />
        <Route path="/pools/:poolId/games" element={<ProtectedPage assetSlug="brackets"><GameCenterPage /></ProtectedPage>} />

        <Route path="/media-lists" element={<ProtectedPage assetSlug="media-lists"><MediaListsPage /></ProtectedPage>} />

        {/* Rankings module */}
        <Route path="/rankings" element={<ProtectedPage assetSlug="rankings"><RankingsListPage /></ProtectedPage>} />
        <Route path="/rankings/create" element={<ProtectedPage assetSlug="rankings"><CreateRankingPage /></ProtectedPage>} />
        <Route path="/rankings/:rankingId" element={<ProtectedPage assetSlug="rankings"><RankingDetailPage /></ProtectedPage>} />

        {/* Polls module */}
        <Route path="/polls" element={<ProtectedPage assetSlug="polls"><PollsListPage /></ProtectedPage>} />
        <Route path="/polls/create" element={<ProtectedPage assetSlug="polls"><CreatePollPage /></ProtectedPage>} />
        <Route path="/polls/:pollId" element={<ProtectedPage assetSlug="polls"><PollDetailPage /></ProtectedPage>} />

        {/* Shared asynchronous head-to-head games — their own immersive shell. */}
        <Route path="/showdown" element={<ProtectedPage assetSlug="dh-showdown"><ShowdownPage /></ProtectedPage>} />
        <Route path="/showdown/cipher/new" element={<ProtectedPage assetSlug="dh-showdown"><CipherCreatePage /></ProtectedPage>} />
        <Route path="/showdown/:challengeId" element={<ProtectedPage assetSlug="dh-showdown"><ShowdownMatchPage /></ProtectedPage>} />

        {/* Drafts module — standalone Draft Arena shell (own boot, HUD, no DH chrome) */}
        <Route path="/drafts" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><DraftsListPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/lineup" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><LineupDraftsPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/lineup/create" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><CreateLineupDraftPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/lineup/:draftId" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><LineupDraftDetailPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/live" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><LiveDraftsPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/live/create" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><CreateDraftPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/live/:draftId" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><DraftDetailPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/seasons" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><SeasonsArchivePage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/seasons/:seasonId" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><SeasonArchiveDetailPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/create" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><CreateDraftPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/:draftId" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><DraftDetailPage /></DraftArenaLayout></ProtectedPage>} />
        <Route path="/drafts/:draftId/magazine" element={<ProtectedPage assetSlug="draft-arena"><DraftArenaLayout><DraftMagazinePage /></DraftArenaLayout></ProtectedPage>} />
        {/* Projector kiosk — full-bleed, outside the Draft Arena shell */}
        <Route path="/drafts/:draftId/kiosk" element={<ProtectedPage assetSlug="draft-arena"><DraftKioskPage /></ProtectedPage>} />
        <Route path="/readshift" element={<ProtectedPage assetSlug="readshift"><ReadshiftLayout><ReadshiftListPage /></ReadshiftLayout></ProtectedPage>} />
        <Route path="/readshift/create" element={<ProtectedPage assetSlug="readshift"><ReadshiftLayout><CreateReadshiftPage /></ReadshiftLayout></ProtectedPage>} />
        <Route path="/readshift/:gameId" element={<ProtectedPage assetSlug="readshift"><ReadshiftLayout><ReadshiftGamePage /></ReadshiftLayout></ProtectedPage>} />

        {/* NFL Game Center — Pick'em compatibility routes plus Crazy Chain */}
        <Route path="/nfl" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><NFLGameCenterPage /></PickemLayout></ProtectedPage>} />
        <Route path="/nfl/pickem" element={<Navigate to="/pickem" replace />} />
        <Route path="/nfl/crazy-chain" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><CrazyChainPage /></PickemLayout></ProtectedPage>} />
        <Route path="/nfl/crazy-chain/leaderboard" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><CrazyChainLeaderboardPage /></PickemLayout></ProtectedPage>} />
        <Route path="/nfl/crazy-chain/history" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><CrazyChainHistoryPage /></PickemLayout></ProtectedPage>} />
        <Route path="/nfl/admin/crazy-chain" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><CrazyChainAdminPage /></PickemLayout></ProtectedPage>} />
        <Route path="/pickem" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><PickemHomePage /></PickemLayout></ProtectedPage>} />
        <Route path="/pickem/week/:weekNumber" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><PickemWeekPage /></PickemLayout></ProtectedPage>} />
        <Route path="/pickem/week/:weekNumber/results" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><PickemWeekResultsPage /></PickemLayout></ProtectedPage>} />
        <Route path="/pickem/standings" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><PickemStandingsPage /></PickemLayout></ProtectedPage>} />
        <Route path="/pickem/history" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><PickemHistoryPage /></PickemLayout></ProtectedPage>} />
        <Route path="/pickem/rules" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><PickemRulesPage /></PickemLayout></ProtectedPage>} />
        <Route path="/pickem/admin" element={<ProtectedPage assetSlug="nfl-pickem"><PickemLayout><PickemAdminPage /></PickemLayout></ProtectedPage>} />

        {/* Rune Delve module — campaign */}
        <Route path="/rune-delve" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RunePuzzleHomePage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/journey" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RunePuzzleJourneyPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/chamber/:roomId" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RunePuzzlePlayPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/guide" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RunePuzzleGuidePage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/legacy" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveHomePage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/levels" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveLevelMapPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/play/:levelNumber" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelvePlayPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/results/:levelNumber" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveResultsPage /></RuneDelveLayout></ProtectedPage>} />
        {/* Back-compat redirects from old daily routes */}
        <Route path="/rune-delve/play" element={<Navigate to="/rune-delve/levels" replace />} />
        <Route path="/rune-delve/results" element={<Navigate to="/rune-delve/legacy" replace />} />
        <Route path="/rune-delve/leaderboard" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveLeaderboardPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/hero" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveHeroPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/history" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveHistoryPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/shop" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveShopPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/armory" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveArmoryPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/bestiary" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveBestiaryPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/daily" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveDailyPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/endless" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveEndlessPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/expedition" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveExpeditionPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/quests" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveLayout><RuneDelveQuestsPage /></RuneDelveLayout></ProtectedPage>} />
        <Route path="/rune-delve/analytics" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveAnalyticsPage /></ProtectedPage>} />
        <Route path="/rune-delve/simulator" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveSimulatorPage /></ProtectedPage>} />
        <Route path="/rune-delve/balance" element={<ProtectedPage assetSlug="rune-delve"><RuneDelveBalanceReportPage /></ProtectedPage>} />

        {/* Nexus Defense — central-core survival (full-screen game shell) */}
        <Route path="/nexus" element={<ProtectedPage assetSlug="nexus-defense"><NexusLayout><NexusHomePage /></NexusLayout></ProtectedPage>} />
        <Route path="/nexus/missions" element={<Navigate to="/nexus/loadout/endless" replace />} />
        <Route path="/nexus/challenges" element={<Navigate to="/nexus/loadout/endless" replace />} />
        <Route path="/nexus/research" element={<ProtectedPage assetSlug="nexus-defense"><NexusLayout><NexusResearchPage /></NexusLayout></ProtectedPage>} />
        <Route path="/nexus/loadout/:missionId" element={<ProtectedPage assetSlug="nexus-defense"><NexusLayout><NexusLoadoutPage /></NexusLayout></ProtectedPage>} />
        <Route path="/nexus/battle/:missionId" element={<ProtectedPage assetSlug="nexus-defense"><NexusLayout><NexusBattlePage /></NexusLayout></ProtectedPage>} />
        <Route path="/nexus/results/:missionId" element={<ProtectedPage assetSlug="nexus-defense"><NexusLayout><NexusResultsPage /></NexusLayout></ProtectedPage>} />
        <Route path="/nexus/leaderboard" element={<ProtectedPage assetSlug="nexus-defense"><NexusLayout><NexusLeaderboardPage /></NexusLayout></ProtectedPage>} />
        <Route path="/nexus/codex" element={<ProtectedPage assetSlug="nexus-defense"><NexusLayout><NexusCodexPage /></NexusLayout></ProtectedPage>} />
        <Route path="/nexus/operation" element={<Navigate to="/nexus/challenges" replace />} />
        <Route path="/nexus/sigils" element={<ProtectedPage assetSlug="nexus-defense"><NexusLayout><NexusSigilVaultPage /></NexusLayout></ProtectedPage>} />
        {/* Old path-game tuning URLs no longer control the v2 simulation. */}
        <Route path="/nexus/balance" element={<Navigate to="/nexus/leaderboard" replace />} />
        <Route path="/nexus/calibration" element={<Navigate to="/nexus/research" replace />} />
        <Route path="/nexus/simulator" element={<Navigate to="/nexus/codex" replace />} />
        <Route path="/nexus/mission-workshop" element={<Navigate to="/nexus/missions" replace />} />

        <Route path="/profile" element={<ProtectedPage><ProfilePage /></ProtectedPage>} />
        <Route path="/feats" element={<ProtectedPage><DHFeatsPage /></ProtectedPage>} />
        <Route path="/notifications" element={<ProtectedPage><NotificationsPage /></ProtectedPage>} />
        <Route path="/celebrations" element={<ProtectedPage assetSlug="birthdays-milestones"><CelebrationsPage /></ProtectedPage>} />
        <Route path="/workouts" element={<ProtectedPage assetSlug="workout-competition"><ForgeLayout><WorkoutPage /></ForgeLayout></ProtectedPage>} />
        <Route path="/workouts/log" element={<ProtectedPage assetSlug="workout-competition"><ForgeLayout><WorkoutLogPage /></ForgeLayout></ProtectedPage>} />
        <Route path="/workouts/admin" element={<ProtectedPage assetSlug="workout-competition"><ClubAdminRoute><ForgeLayout><WorkoutAdminPage /></ForgeLayout></ClubAdminRoute></ProtectedPage>} />
        <Route path="/workouts/recap/:weekId" element={<ProtectedPage assetSlug="workout-competition"><ForgeLayout><WorkoutRecapPage /></ForgeLayout></ProtectedPage>} />
        {/* The Splendid Journey — studio is admin-only, play surfaces are asset-gated. */}
        <Route path="/journey" element={<ProtectedPage assetSlug="splendid-journey"><JourneyHomePage /></ProtectedPage>} />
        <Route path="/journey/play/:runId" element={<ProtectedPage assetSlug="splendid-journey"><JourneyPlayPage /></ProtectedPage>} />
        <Route path="/journey/character" element={<ProtectedPage assetSlug="splendid-journey"><JourneyCharacterPage /></ProtectedPage>} />
        <Route path="/journey/journal" element={<ProtectedPage assetSlug="splendid-journey"><JourneyJournalPage /></ProtectedPage>} />
        <Route path="/journey/world" element={<ProtectedPage assetSlug="splendid-journey"><JourneyWorldPage /></ProtectedPage>} />
        <Route path="/journey/studio" element={<ProtectedPage><AdminRoute><JourneyStudioPage /></AdminRoute></ProtectedPage>} />
        <Route path="/narrative" element={<ProtectedPage assetSlug="narrative-rpg"><NarrativeCampaignsPage /></ProtectedPage>} />
        <Route path="/narrative/new" element={<ProtectedPage assetSlug="narrative-rpg"><NarrativeCampaignCreatePage /></ProtectedPage>} />
        <Route path="/narrative/:campaignId" element={<ProtectedPage assetSlug="narrative-rpg"><NarrativeCampaignDetailPage /></ProtectedPage>} />

        {/* Clubs (multi-tenant) */}
        <Route path="/club/request" element={<ProtectedRoute><Suspense fallback={<PageFallback />}><RequestClubPage /></Suspense></ProtectedRoute>} />
        <Route path="/club/settings" element={<ProtectedPage><ClubAdminRoute><ClubSettingsPage /></ClubAdminRoute></ProtectedPage>} />
        <Route path="/clubs/:clubId/settings" element={<ProtectedPage><ClubAdminRoute><ClubSettingsPage /></ClubAdminRoute></ProtectedPage>} />
        <Route path="/club/assets" element={<ProtectedPage><ClubAdminRoute><ClubAssetsPage /></ClubAdminRoute></ProtectedPage>} />
        <Route path="/club/ai-usage" element={<ProtectedPage><ClubAdminRoute><AiUsageReportPage /></ClubAdminRoute></ProtectedPage>} />

        {/* Admin Portal — global platform controls (gated to is_app_admin / platform owner) */}
        <Route path="/admin" element={<ProtectedPage><AdminRoute><AdminDashboardPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/clubs" element={<ProtectedPage><AdminRoute><AdminClubsPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/users" element={<ProtectedPage><AdminRoute><AdminUsersPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/competitions" element={<ProtectedPage><AdminRoute><AdminCompetitionsPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/announcements" element={<ProtectedPage><AdminRoute><AdminAnnouncementsPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/feature-flags" element={<ProtectedPage><AdminRoute><AdminFeatureFlagsPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/notes" element={<ProtectedPage><AdminRoute><AdminNotesPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/audit" element={<ProtectedPage><AdminRoute><AdminAuditPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/diagnostics" element={<ProtectedPage><AdminRoute><AdminDiagnosticsPage /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/requests" element={<ProtectedPage><AdminRoute><AppRequestsPage platform /></AdminRoute></ProtectedPage>} />
        <Route path="/admin/assets" element={<ProtectedPage><AdminRoute><AdminAssetCatalogPage /></AdminRoute></ProtectedPage>} />
        {/* Legacy alias */}
        <Route path="/club-settings" element={<Navigate to="/club/settings" replace />} />

        <Route path="*" element={<Suspense fallback={<PageFallback />}><NotFound /></Suspense>} />
      </Routes>
    </AnimatePresence>
  );

  // Keep the everyday app chrome mounted across route changes. Previously
  // every route created its own AppLayout, re-running unread queries and
  // rebuilding navigation on each tap. Public/auth and club-request routes
  // intentionally remain outside the club shell.
  const shellless = location.pathname === '/' ||
    location.pathname === '/auth' ||
    location.pathname === '/reset-password' ||
    location.pathname === '/club/request';

  // This public cartridge entry only offers local, unranked play.
  if (/^\/riftwatch(?:\/practice)?\/?$/i.test(location.pathname)) {
    return <MemberRouteErrorBoundary resetKey={location.pathname} fallback={<PocketEntry failed />}>{routes}</MemberRouteErrorBoundary>;
  }
  if (shellless) {
    return <MemberRouteErrorBoundary resetKey={location.pathname}>{routes}</MemberRouteErrorBoundary>;
  }

  const consoleRoute = isHandheldRoute(location.pathname);
  const ConsoleEntry = isMesomonConsole(location.pathname) ? MesomonEntry : PocketEntry;
  const footballRoute = /^\/call-sheet\/?$/i.test(location.pathname);
  const discRoute = isDHGamesRoute(location.pathname);
  const shelf = /^\/dh-games\/?$/i.test(location.pathname);
  const fallback = consoleRoute ? <ConsoleEntry /> : footballRoute ? <CallSheetEntry /> : discRoute ? <DiscEntry shelf={shelf} /> : undefined;
  const failed = consoleRoute ? <ConsoleEntry failed /> : footballRoute ? <CallSheetEntry failed />
    : discRoute ? <DiscEntry failed shelf={shelf} /> : undefined;
  return (
    <ProtectedRoute fallback={fallback}>
      <ClubGate fallback={fallback}>
        <MemberRouteErrorBoundary resetKey={location.pathname} fallback={failed}>
          {consoleRoute ? routes : <AppLayout>{routes}</AppLayout>}
        </MemberRouteErrorBoundary>
      </ClubGate>
    </ProtectedRoute>
  );
}

function AppWithUpdate() {
  useNavVisit();
  useAppUpdate();
  useOfflineIndicator();
  useRoutePrefetch();
  const { pathname, state, key } = useLocation();
  useThemeChrome(pathname);
  return <>
    <AnimatedRoutes />
    {typeof state?.dh1 === 'string' && <div key={key} aria-hidden="true" className="dh1-handoff" />}
  </>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <AuthProvider>
        <ClubProvider>
          <TooltipProvider>
            <Sonner />
            <BrowserRouter>
              <AppWithUpdate />
            </BrowserRouter>
          </TooltipProvider>
        </ClubProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
