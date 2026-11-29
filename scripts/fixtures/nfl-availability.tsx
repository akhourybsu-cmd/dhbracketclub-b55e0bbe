// The browser check intercepts authentication and PostgREST at the transport boundary.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { Toaster } from 'sonner';
import { PickemLayout } from '../../src/components/pickem/PickemLayout';
import NFLGameCenterPage from '../../src/pages/NFLGameCenterPage';
import PickemHomePage from '../../src/pages/PickemHomePage';
import PickemWeekPage from '../../src/pages/PickemWeekPage';
import PickemWeekResultsPage from '../../src/pages/PickemWeekResultsPage';
import PickemStandingsPage from '../../src/pages/PickemStandingsPage';
import PickemHistoryPage from '../../src/pages/PickemHistoryPage';
import PickemRulesPage from '../../src/pages/PickemRulesPage';
import CrazyChainPage from '../../src/pages/CrazyChainPage';
import CrazyChainLeaderboardPage from '../../src/pages/CrazyChainLeaderboardPage';
import CrazyChainHistoryPage from '../../src/pages/CrazyChainHistoryPage';
import '../../src/index.css';

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <ThemeProvider attribute="class" enableSystem={false} defaultTheme="dark">
      <BrowserRouter>
        <Routes>
          <Route element={<PickemLayout><Outlet /></PickemLayout>}>
            <Route path="/nfl" element={<NFLGameCenterPage />} />
            <Route path="/pickem" element={<PickemHomePage />} />
            <Route path="/pickem/week/:weekNumber" element={<PickemWeekPage />} />
            <Route path="/pickem/week/:weekNumber/results" element={<PickemWeekResultsPage />} />
            <Route path="/pickem/standings" element={<PickemStandingsPage />} />
            <Route path="/pickem/history" element={<PickemHistoryPage />} />
            <Route path="/pickem/rules" element={<PickemRulesPage />} />
            <Route path="/nfl/crazy-chain" element={<CrazyChainPage />} />
            <Route path="/nfl/crazy-chain/leaderboard" element={<CrazyChainLeaderboardPage />} />
            <Route path="/nfl/crazy-chain/history" element={<CrazyChainHistoryPage />} />
          </Route>
          <Route path="/compete" element={<h1>Compete</h1>} />
        </Routes>
        <Toaster />
      </BrowserRouter>
    </ThemeProvider>
  </QueryClientProvider>,
);
