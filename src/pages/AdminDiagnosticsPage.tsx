import { useEffect, useState } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useSoundEffect } from '@/hooks/useSoundEffect';
import { nukeAndReload, subscribeProbeState, fetchRemoteBuildId, type ProbeState } from '@/lib/forceUpdate';
import { toast } from 'sonner';
import { AdminConfirm, AdminMessage } from '@/components/admin/AdminPrimitives';
import { Button } from '@/components/ui/button';
import { useAdminQuery } from '@/components/admin/useAdminQuery';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { Bell, RefreshCw, Loader2 } from 'lucide-react';

function formatRelative(ts: number | null): string {
  if (!ts) return 'never';
  const diff = Date.now() - ts;
  if (diff < 1000) return 'just now';
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  return `${Math.floor(diff / 3_600_000)}h ago`;
}

async function readActivity() {
  const since = new Date(Date.now() - 86400_000).toISOString();
  const { data, error } = await withTimeout(
    supabase.from('notification_sent_log').select('type').gte('sent_at', since),
    QUERY_TIMEOUT_MS, 'notification activity',
  );
  if (error) throw error;
  const counts = new Map<string, number>();
  for (const row of data) counts.set(row.type, (counts.get(row.type) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

export default function AdminDiagnosticsPage() {
  const { user } = useAuth();
  const { isSubscribed, subscribe } = usePushNotifications();
  const { play } = useSoundEffect();
  const [refreshing, setRefreshing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [probe, setProbe] = useState<ProbeState | null>(null);
  const [checking, setChecking] = useState(false);
  const activity = useAdminQuery('notification activity', readActivity);
  const buildId = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev';

  useEffect(() => subscribeProbeState(setProbe), []);

  const handleForceRefresh = async () => {
    setRefreshing(true);
    play('tap');
    toast.loading('Clearing cache and reloading…');
    await nukeAndReload();
  };

  const handleTestPush = async () => {
    if (!user) return;
    setTesting(true);
    try {
      if (!isSubscribed) {
        const ok = await subscribe();
        if (!ok) {
          toast.error('Allow notification permissions first');
          setTesting(false);
          return;
        }
      }
      const { data, error } = await withTimeout(supabase.functions.invoke('send-push-notification', {
        body: { test: true, user_id: user.id },
      }), QUERY_TIMEOUT_MS, 'test push');
      if (error) throw error;
      if (data?.sent > 0) {
        toast.success('Test notification sent!');
        play('success');
      } else {
        toast.error(data?.error || 'No test notification was delivered.');
        play('error');
      }
    } catch (err) {
      console.error('Test push error:', err);
      toast.error('Failed to send test notification');
      play('error');
    }
    setTesting(false);
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      await withTimeout(fetchRemoteBuildId(), QUERY_TIMEOUT_MS, 'check build');
    } catch {
      toast.error('Could not check the latest build.');
    } finally {
      setChecking(false);
    }
  };

  const localShort = String(buildId).slice(0, 12);
  const remoteShort = probe?.lastRemoteBuildId ? String(probe.lastRemoteBuildId).slice(0, 12) : '—';
  const isStale = probe?.lastOutcome === 'mismatch';

  return (
    <AdminLayout title="Diagnostics" subtitle="Check this device’s app version and test push notifications.">
      <div className="admin-grid">
        <AdminConfirm title="Force refresh this device?" description="The app will clear its cache and reload the latest build. Unsaved changes may be lost."
          action="Force refresh" onConfirm={() => void handleForceRefresh()}>
          <button disabled={refreshing} className="admin-panel flex items-center gap-3 p-4 text-left hover:border-primary/50">
            <span className="admin-icon">{refreshing ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <RefreshCw size={19} aria-hidden />}</span>
            <span>
              <span className="block text-sm font-extrabold">Force refresh</span>
              <span className="mt-1 block text-[13px] text-muted-foreground">Clear the app cache and reload</span>
            </span>
          </button>
        </AdminConfirm>
        <button onClick={handleTestPush} disabled={testing || !user} className="admin-panel flex items-center gap-3 p-4 text-left hover:border-primary/50">
          <span className="admin-icon">{testing ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <Bell size={19} aria-hidden />}</span>
          <span>
            <span className="block text-sm font-extrabold">Send test notification</span>
            <span className="mt-1 block text-[13px] text-muted-foreground">Check delivery to your account</span>
          </span>
        </button>
        <section className="admin-panel p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold">App version</h2>
            <Button variant="outline" className="page-action" onClick={handleCheck} disabled={checking}>
              {checking ? 'Checking…' : 'Check now'}
            </Button>
          </div>
          {isStale && <p role="status" className="mb-3 rounded-xl bg-gold/10 p-3 text-sm">Builds differ. Force refresh to get the latest version.</p>}
          <dl className="divide-y text-[13px]">
            {[
              ['Local build', localShort],
              ['Remote build', remoteShort],
              ['Last check', probe?.lastAttemptAt ? `${probe.lastOutcome} · ${formatRelative(probe.lastAttemptAt)}` : 'never'],
              ['Last success', formatRelative(probe?.lastSuccessAt ?? null)],
              ['Passed / failed', `${probe?.successes ?? 0} / ${probe?.failures ?? 0}`],
              ['User ID', `${user?.id.slice(0, 8)}…`],
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="text-right font-mono">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="admin-panel p-4">
          <h2 className="mb-4 font-extrabold">Notifications · last 24 hours</h2>
          {activity.isError ? <AdminMessage retry={() => void activity.refetch()}>Couldn’t load notification activity.</AdminMessage>
            : !activity.data ? <p role="status" className="text-sm text-muted-foreground">Loading activity…</p>
            : !activity.data.length ? <p className="text-sm text-muted-foreground">No scheduled notifications sent.</p>
            : (
              <dl className="divide-y text-sm">
                {activity.data.map(([type, count]) => (
                  <div key={type} className="flex justify-between gap-3 py-2">
                    <dt className="text-muted-foreground first-letter:uppercase">{type.replace(/_/g, ' ')}</dt>
                    <dd className="font-bold tabular-nums">{count}</dd>
                  </div>
                ))}
              </dl>
            )}
        </section>
      </div>
    </AdminLayout>
  );
}
