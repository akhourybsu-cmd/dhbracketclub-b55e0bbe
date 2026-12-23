// The parent mounts this only for app admins with Chat enabled, keyed to the
// active account and club. Moderation permissions are enforced by Supabase.
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { memberData } from '@/lib/memberData';
import { Flag, Check, X, Loader2, MessageSquare } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { chatToast as toast } from '@/lib/chatToast';

async function loadReports(clubId: string) {
  // Reports link to auth.users, not public.profiles. Joining profiles on
  // reporter_id breaks the entire queue. Resolve names in one bounded batch.
  const rows = await memberData(supabase.from('message_reports')
    .select('id, message_id, reporter_id, reason, created_at, message:messages!inner(content, user_id, club_id)')
    .eq('message.club_id', clubId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(50), 'Load chat reports');
  if (!rows?.length) return [];
  const ids = [...new Set(rows.flatMap(r => [r.reporter_id, r.message.user_id]))];
  const profiles = await memberData(supabase.from('profiles').select('id, display_name')
    .in('id', ids), 'Load report names').catch(() => null);
  const names = new Map<string, string | null>();
  for (const profile of profiles ?? []) names.set(profile.id, profile.display_name);
  return rows.map(r => ({
    ...r, authorName: names.get(r.message.user_id) || 'A member',
    reporterName: names.get(r.reporter_id) || 'A member',
  }));
}

export function MessageReportsPanel({ clubId, reviewerId }: { clubId: string; reviewerId: string }) {
  const [reports, setReports] = useState<Awaited<ReturnType<typeof loadReports>>>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const latest = useRef<symbol>();
  const fetchReports = useCallback(async () => {
    const request = Symbol();
    latest.current = request;
    setLoading(true);
    try {
      const next = await loadReports(clubId);
      if (request === latest.current) {
        setReports(next);
        setFailed(false);
      }
    } catch {
      if (request === latest.current) setFailed(true);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [clubId]);

  useEffect(() => {
    void fetchReports();
    const channel = supabase.channel('message-reports-admin-' + clubId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reports' }, fetchReports)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'message_reports' }, fetchReports)
      .subscribe();
    return () => {
      latest.current = undefined;
      void supabase.removeChannel(channel);
    };
  }, [clubId, fetchReports]);

  const handleAction = async (id: string, status: 'reviewed' | 'dismissed') => {
    if (actingId) return;
    setActingId(id);
    try {
      // A competing review or a denied update can affect zero rows.
      await memberData(supabase.from('message_reports')
        .update({ status, reviewed_by: reviewerId, reviewed_at: new Date().toISOString() })
        .eq('id', id).eq('status', 'pending').select('id').single(), 'Review report');
      setReports(rows => rows.filter(row => row.id !== id));
      toast.success(status === 'reviewed' ? 'Marked as reviewed' : 'Dismissed');
      void fetchReports();
    } catch {
      toast.error('Couldn’t update this report. Refresh to check its status.');
    } finally {
      setActingId(null);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="glass-card p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground/80 flex items-center gap-1.5">
          <Flag className="w-3 h-3" /> Message Reports
          {reports.length > 0 && (
            <span className="ml-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-destructive/15 text-destructive">
              {reports.length}
            </span>
          )}
        </h2>
        <button
          onClick={fetchReports}
          disabled={loading}
          className="text-[10px] font-bold text-muted-foreground/60 hover:text-foreground/80 transition-colors"
          aria-label="Refresh"
        >
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {failed ? (
        <p role="alert">Couldn’t load reports. Use Refresh to try again.</p>
      ) : loading && reports.length === 0 ? (
        <div className="flex items-center gap-2 text-[12px] text-muted-foreground/70 py-3">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading reports…
        </div>
      ) : reports.length === 0 ? (
        <p className="text-[12px] text-muted-foreground/65 py-3">No pending reports. Everything's quiet.</p>
      ) : (
        <div className="space-y-2">
          {reports.map(r => {
            const snippet = (r.message?.content || '').slice(0, 160);
            const { authorName, reporterName } = r;
            const acting = actingId === r.id;
            return (
              <div
                key={r.id} aria-busy={acting}
                className="rounded-xl border border-border/20 bg-muted/15 p-3 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <MessageSquare className="w-3.5 h-3.5 mt-0.5 text-muted-foreground/60 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-muted-foreground/75">
                      <span className="font-bold text-foreground/85">{reporterName}</span> reported{' '}
                      <span className="font-bold text-foreground/85">{authorName}</span> ·{' '}
                      <span title={format(new Date(r.created_at), 'PPp')}>{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span>
                    </p>
                    <p className="mt-1 text-sm font-semibold break-words">{r.reason}</p>
                    {snippet && (
                      <p className="mt-1 text-[12px] text-foreground/85 leading-snug whitespace-pre-wrap break-words">
                        {snippet}{(r.message?.content?.length || 0) > 160 ? '…' : ''}
                      </p>
                    )}
                    {!r.message && (
                      <p className="mt-1 text-[11px] italic text-muted-foreground/55">Message no longer available.</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!!actingId}
                    onClick={() => handleAction(r.id, 'reviewed')}
                    className="flex-1 h-8 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 bg-primary/12 text-primary hover:bg-primary/18 transition-colors disabled:opacity-50"
                  >
                    <Check className="w-3 h-3" /> Reviewed
                  </button>
                  <button
                    type="button"
                    disabled={!!actingId}
                    onClick={() => handleAction(r.id, 'dismissed')}
                    className="flex-1 h-8 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 bg-muted/40 text-foreground/70 hover:bg-muted/55 transition-colors disabled:opacity-50"
                  >
                    <X className="w-3 h-3" /> Dismiss
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.section>
  );
}
