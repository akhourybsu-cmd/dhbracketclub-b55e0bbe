import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useClubSection } from '@/components/clubSettings/useClubSection';
import { MemberLoadError } from '@/components/member/MemberLoadError';
import { memberData } from '@/lib/memberData';
import { supabase } from '@/integrations/supabase/client';
import { ArrowLeft, BarChart3, Zap, RefreshCw, Cpu } from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Types mirroring the ai_usage_summary() RPC payload ──
interface FunctionRow { function_name: string; calls: number; total_tokens: number; failures: number }
interface ModelRow { model: string; calls: number; total_tokens: number }
interface DailyRow { day: string; calls: number; total_tokens: number }
interface Summary {
  since: string;
  scope: 'global' | 'club';
  totals: { calls: number; total_tokens: number; prompt_tokens: number; completion_tokens: number; failures: number };
  by_function: FunctionRow[];
  by_model: ModelRow[];
  daily: DailyRow[];
  error?: string;
}

const RANGES = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
];

// Relative cost tier per model, so the report explains WHY tokens cost what
// they do (a "pro" call is ~20-30x the price of "flash-lite").
function modelTier(model: string): { label: string; cls: string } {
  if (model.includes('pro')) return { label: 'Premium', cls: 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/20' };
  if (model.includes('flash-lite')) return { label: 'Economy', cls: 'text-primary bg-emerald-500/10 border-emerald-500/20' };
  if (model.includes('flash')) return { label: 'Standard', cls: 'text-amber-800 dark:text-amber-400 bg-amber-500/10 border-amber-500/20' };
  return { label: 'Other', cls: 'text-muted-foreground bg-muted/40 border-border' };
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return `${n}`;
}

// The usage RPC is newer than the generated database types. It chooses
// global or club scope from the signed-in account on the server.
interface UsageClient {
  rpc(name: 'ai_usage_summary', args: { _days: number }): PromiseLike<{ data: Summary; error: { message: string } | null }>;
}

async function readSummary(days: number) {
  const client = supabase as unknown as UsageClient;
  const summary = await memberData(client.rpc('ai_usage_summary', { _days: days }), 'Load AI usage');
  if (!summary?.totals || summary.error) throw new Error(summary?.error || 'Missing usage data');
  return summary;
}

export default function AiUsageReportPage() {
  const { user } = useAuth();
  const { club, loading, isClubAdmin } = useClub();
  if (loading) return <p role="status">Loading AI usage…</p>;
  if (!club || !user || !isClubAdmin) return <Navigate to="/profile" replace />;
  return <UsageReport key={user.id + ':' + club.id} />;
}

function UsageReport() {
  const [days, setDays] = useState(30);
  const { data, error, retry } = useClubSection(days, readSummary);
  const loading = !data && !error;
  const totals = data?.totals;
  const maxDaily = Math.max(1, ...(data?.daily || []).map(d => d.total_tokens));
  const maxFn = Math.max(1, ...(data?.by_function || []).map(f => f.total_tokens));

  return (
    <div className="member-page mx-auto max-w-4xl">
      <Link to="/club/settings?tab=apps" className="back-link">
        <ArrowLeft aria-hidden /> Club Settings
      </Link>
      <div className="page-toolbar">
        <div className="page-header !mb-0">
          <div className="page-header-icon"><BarChart3 aria-hidden /></div>
          <div>
            <h1 className="page-header-title">AI usage</h1>
            <p className="page-header-subtitle">{data && (data.scope === 'global' ? 'All clubs · ' : 'Your club · ')}Last {days} days</p>
          </div>
        </div>
        <button onClick={retry} disabled={loading} className="page-action grid min-w-11 place-items-center hover:bg-muted/60" aria-label="Refresh">
          <RefreshCw className={cn('size-4', loading && 'motion-safe:animate-spin')} />
        </button>
      </div>
      <div role="group" aria-label="Report period" className="mb-4 grid grid-cols-3 gap-1 rounded-2xl border border-border/50 bg-card p-1">
        {RANGES.map(range => (
          <button key={range.days} aria-pressed={days === range.days} onClick={() => setDays(range.days)}
            className="min-h-11 rounded-xl text-sm font-bold text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-primary/15 aria-pressed:text-primary">
            {range.label}
          </button>
        ))}
      </div>

      {error && <MemberLoadError compact message={error} onRetry={retry} />}
      {loading && <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading AI usage…</p>}

      {data && !error && (
        <div className="space-y-4">
          {/* Totals */}
          <div className="grid grid-cols-3 gap-2">
            <div className="glass-card p-3 sm:p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Calls</p>
              <p className="text-xl font-black tabular-nums sm:text-2xl">{fmt(totals?.calls || 0)}</p>
            </div>
            <div className="glass-card p-3 sm:p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tokens</p>
              <p className="text-xl font-black tabular-nums sm:text-2xl">{fmt(totals?.total_tokens || 0)}</p>
            </div>
            <div className="glass-card p-3 sm:p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Failures</p>
              <p className={cn('text-xl font-black tabular-nums sm:text-2xl', (totals?.failures || 0) > 0 && 'text-rose-700 dark:text-rose-400')}>{fmt(totals?.failures || 0)}</p>
            </div>
          </div>

          {(totals?.calls || 0) === 0 && (
            <div className="glass-card p-6 text-center text-sm text-muted-foreground">
              No AI calls recorded in this window yet. New usage will appear here as it happens.
            </div>
          )}

          {/* By function */}
          {(data.by_function?.length || 0) > 0 && (
            <section className="glass-card p-5 space-y-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground flex items-center gap-1.5">
                <Zap className="w-3 h-3" /> By feature
              </h2>
              <div className="space-y-2.5">
                {data.by_function.map(f => (
                  <div key={f.function_name}>
                    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-1">
                      <span className="text-sm font-semibold truncate">{f.function_name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums flex-shrink-0">
                        {fmt(f.calls)} calls · {fmt(f.total_tokens)} tok
                        {f.failures > 0 && <span className="text-rose-700 dark:text-rose-400"> · {f.failures} failed</span>}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted/50 overflow-hidden">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(3, (f.total_tokens / maxFn) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* By model */}
          {(data.by_model?.length || 0) > 0 && (
            <section className="glass-card p-5 space-y-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground flex items-center gap-1.5">
                <Cpu className="w-3 h-3" /> By model
              </h2>
              <div className="space-y-2">
                {data.by_model.map(m => {
                  const tier = modelTier(m.model);
                  return (
                    <div key={m.model} className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={cn('text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border flex-shrink-0', tier.cls)}>{tier.label}</span>
                        <span className="text-sm font-medium truncate">{m.model.replace('google/', '')}</span>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums flex-shrink-0">
                        {fmt(m.calls)} calls · {fmt(m.total_tokens)} tok
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Daily trend */}
          {(data.daily?.length || 0) > 0 && (
            <section className="glass-card p-5 space-y-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Daily tokens</h2>
              <div className="flex h-28 items-end gap-px sm:gap-1">
                {data.daily.map(d => (
                  <div key={d.day} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${d.day}: ${d.total_tokens} tokens, ${d.calls} calls`}>
                    <div
                      className="w-full rounded-t bg-primary/70 group-hover:bg-primary transition-colors"
                      style={{ height: `${Math.max(2, (d.total_tokens / maxDaily) * 100)}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>{data.daily[0]?.day.slice(5)}</span>
                <span>{data.daily[data.daily.length - 1]?.day.slice(5)}</span>
              </div>
            </section>
          )}

          <p className="text-xs text-muted-foreground leading-relaxed px-1">
            This report counts calls to the Lovable AI gateway. Costs vary by model. Check the Lovable billing dashboard for your credit balance.
          </p>
        </div>
      )}
    </div>
  );
}
