import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Shield, Swords, Trophy, History, BarChart3, Info } from 'lucide-react';
import {
  useCurrentDay,
  useMyLock,
  useDayLocks,
  useComputedLeaderboard,
  usePlayerStats,
} from '@/hooks/useLockbox';
import { useAuth } from '@/contexts/AuthContext';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LockCreator } from '@/components/lockbox/LockCreator';
import { CrackList } from '@/components/lockbox/CrackList';
import { LockboxLeaderboard } from '@/components/lockbox/LockboxLeaderboard';
import { LockboxStats } from '@/components/lockbox/LockboxStats';
import { LockboxHistory } from '@/components/lockbox/LockboxHistory';
import { LockboxScoringInfo } from '@/components/lockbox/LockboxScoringInfo';

import { formatLockDay } from '@/hooks/useLockbox';

export default function ClubVaultPage() {
  const { user } = useAuth();
  const client = useQueryClient();
  const { data: day, isLoading: dayLoading, error } = useCurrentDay();
  const { data: myLock, isLoading: lockLoading, error: ownError } = useMyLock(day?.id);
  const { data: locks, error: rivalError } = useDayLocks(day?.id);
  const computed = useComputedLeaderboard(day?.id);
  const playerStats = usePlayerStats(user?.id);
  const [params, setParams] = useSearchParams();
  const pick = params.get('tab') ?? '';
  const tab = ['crack', 'stats', 'board', 'history'].includes(pick)
    ? pick
    : pick === 'mylock' || !myLock
      ? 'mylock'
      : 'crack';
  const setTab = (tab: string) => setParams({ mode: 'club', tab }, { replace: true });
  const [showScoringInfo, setShowScoringInfo] = useState(false);
  if (dayLoading || lockLoading || computed.isLoading) {
    return (
      <div className="pb-6">
        <div className="page-header">
          <div className="page-header-icon">
            <Lock />
          </div>
          <div>
            <h1 className="page-header-title">Club locks</h1>
            <p className="page-header-subtitle">Loading today…</p>
          </div>
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card p-4 animate-pulse">
              <div className="h-12 bg-muted/30 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !day || ownError || rivalError || computed.error || (tab === 'stats' && playerStats.error))
    return (
      <div className="lb-notice" role="alert">
        <p>We couldn’t open the club round.</p>
        <button
          className="lb-primary"
          onClick={() => void client.invalidateQueries({ queryKey: ['lockbox'] })}
        >
          Try again
        </button>
      </div>
    );
  const dayLabel = formatLockDay(day);
  const crackedCount = (locks || []).filter((l) => l.myAttempt?.is_solved).length;
  const totalLocks = (locks || []).length;
  const inProgressCount = (locks || []).filter((l) => l.myAttempt && !l.myAttempt.is_solved).length;

  const myRank = computed.data?.findIndex((p) => p.userId === user?.id);
  const myPoints = computed.data?.find((p) => p.userId === user?.id)?.totalPts || 0;

  const getSubtitle = () => {
    if (!myLock) return 'New round at midnight Eastern';
    if (totalLocks === 0) return 'Waiting for other players';
    if (inProgressCount > 0) return `${inProgressCount} lock${inProgressCount > 1 ? 's' : ''} in progress`;
    return `${crackedCount}/${totalLocks} cracked`;
  };

  return (
    <div className="pb-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        {/* Header */}
        <div className="page-header">
          <div
            className="page-header-icon"
            style={{
              background:
                'linear-gradient(135deg, hsl(var(--destructive) / 0.2), hsl(var(--destructive) / 0.05))',
            }}
          >
            <Lock className="w-5 h-5" style={{ color: 'hsl(var(--destructive))' }} />
          </div>
          <div className="flex-1">
            <h1 className="page-header-title">Club locks</h1>
            <p className="page-header-subtitle">
              {dayLabel} • {getSubtitle()}
            </p>
          </div>
          <button
            onClick={() => setShowScoringInfo(!showScoringInfo)}
            className="p-2 rounded-lg hover:bg-muted/30 transition-colors"
            aria-label="How scoring works"
          >
            <Info className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {/* Scoring info panel */}
        <AnimatePresence>
          {showScoringInfo && <LockboxScoringInfo onClose={() => setShowScoringInfo(false)} />}
        </AnimatePresence>

        <div className="lb-club-strip">
          <span>
            <Shield size={15} />
            {!myLock ? 'No lock' : myLock.is_cracked ? 'Cracked' : 'Sealed'}
          </span>
          <span>
            <Swords size={15} />
            {crackedCount} / {totalLocks}
          </span>
          <span>
            <Trophy size={15} />
            {myPoints} pts
          </span>
          {myRank !== undefined && myRank >= 0 && <span>#{myRank + 1}</span>}
        </div>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full mb-4">
            <TabsTrigger value="mylock" className="flex-1 text-xs">
              <Shield className="w-3 h-3 mr-1" /> Lock
            </TabsTrigger>
            <TabsTrigger value="crack" className="flex-1 text-xs">
              <Swords className="w-3 h-3 mr-1" /> Crack
            </TabsTrigger>
            <TabsTrigger value="board" className="flex-1 text-xs">
              <Trophy className="w-3 h-3 mr-1" /> Board
            </TabsTrigger>
            <TabsTrigger value="stats" className="flex-1 text-xs">
              <BarChart3 className="w-3 h-3 mr-1" /> Stats
            </TabsTrigger>
            <TabsTrigger value="history" className="flex-1 text-xs">
              <History className="w-3 h-3 mr-1" /> Past
            </TabsTrigger>
          </TabsList>

          <TabsContent value="mylock">
            <p className="mb-3 text-center text-sm">
              {myLock
                ? 'Friends can try your lock until midnight Eastern.'
                : 'Pick three digits, three colors and a maze for friends to crack.'}
            </p>
            <LockCreator key={day.id} weekId={day?.id} myLock={myLock} />
          </TabsContent>

          <TabsContent value="crack">
            <CrackList locks={locks || []} weekId={day?.id} />
          </TabsContent>

          <TabsContent value="board">
            <LockboxLeaderboard
              computed={computed.data || []}
              formalScores={computed.formalScores || []}
              locks={computed.locks || []}
              attempts={computed.attempts || []}
              weekLabel={dayLabel}
              weekId={day?.id}
            />
          </TabsContent>

          <TabsContent value="stats">
            <LockboxStats stats={playerStats.data} isLoading={playerStats.isLoading} />
          </TabsContent>

          <TabsContent value="history">
            <LockboxHistory />
          </TabsContent>
        </Tabs>
      </motion.div>
    </div>
  );
}
