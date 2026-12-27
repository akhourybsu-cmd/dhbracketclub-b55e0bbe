import type { Tables } from '@/integrations/supabase/types';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { History, ChevronRight, Calendar, Shield, Swords } from 'lucide-react';
import { usePastDays, useDayScores, useAllDayLocks, formatLockDay } from '@/hooks/useLockbox';

function DayDetail({ day }: { day: Tables<'lockbox_weeks'> }) {
  const stats = useDayScores(day.id);
  const vaults = useAllDayLocks(day.id);
  const scores = stats.data;
  const locks = vaults.data;
  if (stats.isLoading || vaults.isLoading) return <p role="status">Reading results…</p>;
  if (stats.error || vaults.error) return <button type="button" className="py-3" onClick={()=>{
    void stats.refetch();
    void vaults.refetch();
  }}>Results unavailable. Retry</button>;
  const medals = ['🥇', '🥈', '🥉'];

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-2 space-y-2">
      {scores && scores.length > 0 && (
        <div className="glass-card p-3.5">
          <div className="text-[10px] font-bold text-muted-foreground/60 mb-2 tracking-wider">FINAL STANDINGS</div>
          {scores.slice(0, 5).map((s, i) => (
            <div key={s.id} className={`flex items-center gap-2.5 py-1.5 ${i < Math.min(scores.length, 5) - 1 ? 'border-b border-border/5' : ''}`}>
              <span className="w-6 text-center text-sm">{i < 3 ? medals[i] : `#${i + 1}`}</span>
              <span className="text-[12px] font-bold flex-1 truncate">{s.profiles?.display_name || 'Player'}</span>
              <div className="flex gap-2 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-0.5"><Swords className="w-3 h-3" />{s.crack_points}</span>
                <span className="flex items-center gap-0.5"><Shield className="w-3 h-3" />{s.defense_points}</span>
              </div>
              <span className="font-bold text-sm">{s.total_points}</span>
            </div>
          ))}
        </div>
      )}

      {locks && locks.length > 0 && (
        <div className="glass-card p-3.5">
          <div className="text-[10px] font-bold text-muted-foreground/60 mb-2 tracking-wider">LOCKS</div>
          <div className="flex gap-3 text-[11px]">
            <span className="text-muted-foreground">{locks.length} total</span>
            <span className="text-destructive">{locks.filter(l => l.is_cracked).length} cracked</span>
            <span className="text-primary">{locks.filter(l => !l.is_cracked).length} defended</span>
          </div>
        </div>
      )}

      {(!scores || scores.length === 0) && (
        <div className="text-[11px] text-muted-foreground text-center py-3">No scores recorded for this day</div>
      )}
    </motion.div>
  );
}

export function LockboxHistory() {
  const { data: days, isLoading, error, refetch } = usePastDays();
  const [expandedDay, setExpandedDay] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map(i => (
          <div key={i} className="glass-card p-4 animate-pulse"><div className="h-8 bg-muted/20 rounded-lg" /></div>
        ))}
      </div>
    );
  }

  if (error) return <button type="button" className="py-3" onClick={()=>void refetch()}>History unavailable. Retry</button>;

  if (!days || days.length === 0) {
    return (
      <div className="glass-card p-8 text-center">
        <History className="w-8 h-8 mx-auto mb-3 text-muted-foreground/30" />
        <h3 className="font-bold text-sm mb-1">No History Yet</h3>
        <p className="text-[11px] text-muted-foreground">Past daily results will appear here</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="text-[10px] font-bold text-muted-foreground/60 tracking-wider mb-2">DAILY ARCHIVE</div>
      {days.map((day: Tables<'lockbox_weeks'>) => {
        const isExpanded = expandedDay === day.id;
        const dateStr = formatLockDay(day);

        return (
          <div key={day.id}>
            <button
              onClick={() => setExpandedDay(isExpanded ? null : day.id)}
              className="w-full glass-card p-3.5 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
            >
              <div className="w-9 h-9 rounded-xl bg-muted/20 flex items-center justify-center">
                <Calendar className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-[13px]">{dateStr}</div>
                <div className="text-[10px] text-muted-foreground">{day.year}</div>
              </div>
              <div className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                day.status === 'active' ? 'bg-primary/15 text-primary' : 'bg-muted/30 text-muted-foreground'
              }`}>
                {day.status === 'active' ? 'TODAY' : 'COMPLETE'}
              </div>
              <ChevronRight className={`w-4 h-4 text-muted-foreground/30 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
            </button>
            {isExpanded && <DayDetail day={day} />}
          </div>
        );
      })}
    </div>
  );
}
