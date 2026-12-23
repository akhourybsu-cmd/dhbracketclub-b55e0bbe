import { useState } from 'react';
import { toast } from 'sonner';
import { Flag, Globe2, UserCheck } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminConfirm, AdminMessage, AdminRefresh } from '@/components/admin/AdminPrimitives';
import { Button } from '@/components/ui/button';
import { useClub } from '@/contexts/ClubContext';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { cn } from '@/lib/utils';

export default function AdminFeatureFlagsPage() {
  // Owners can inspect the flags. The write policy requires the app admin role.
  const { isAppAdmin } = useClub();
  const { flags, loading, error, refresh, setEnabled, toggleMe, myFlags, userId } = useFeatureFlags();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const run = async (key: string, fn: () => Promise<void>, successMessage: string) => {
    setBusyKey(key);
    try {
      await fn();
      toast.success(successMessage);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update this flag');
    } finally {
      setBusyKey(null);
    }
  };

  const reload = async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };

  return (
    <AdminLayout title="Feature Flags" subtitle={isAppAdmin
      ? "Release a feature to everyone or try it first with your own account."
      : "You can view these flags. Only app admins can change them."}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {!loading && !error && `${flags.length} ${flags.length === 1 ? 'flag' : 'flags'}`}
        </p>
        <AdminRefresh onClick={() => void reload()} loading={loading || refreshing} disabled={!!busyKey} />
      </div>
      {error ? <AdminMessage>Couldn’t load feature flags. Refresh to try again.</AdminMessage>
        : loading ? <AdminMessage loading>Loading feature flags…</AdminMessage>
        : !flags.length ? <AdminMessage icon={Flag}>No feature flags yet.</AdminMessage>
        : (
          <div className="admin-grid">
            {flags.map(flag => {
              const inRollout = Boolean(userId && flag.rollout?.user_ids?.includes(userId));
              const rolloutCount = flag.rollout?.user_ids?.length ?? 0;
              const action = flag.enabled ? 'Turn off' : 'Turn on for everyone';
              const access = inRollout ? 'Remove my early access' : 'Give me early access';
              return (
                <article key={flag.key} className="admin-panel flex flex-col gap-3 p-4" aria-busy={busyKey === flag.key}>
                  <div className="flex-1">
                    <h2 className="font-mono text-sm font-bold">{flag.key}</h2>
                    {flag.description && <p className="mt-1.5 text-sm text-muted-foreground">{flag.description}</p>}
                  </div>
                  <p className="text-[13px] font-semibold">
                    {flag.enabled ? 'On for everyone' : rolloutCount > 0
                      ? `Early access for ${rolloutCount} ${rolloutCount === 1 ? 'person' : 'people'}` : 'Off'}
                    {!flag.enabled && myFlags.has(flag.key) && ' · You have access'}
                  </p>
                  {isAppAdmin && <>
                    <AdminConfirm title={flag.enabled ? `Limit access to ${flag.key}?` : `Release ${flag.key} to everyone?`}
                      action={action}
                      description={flag.enabled
                        ? rolloutCount > 0 ? 'Only accounts with early access will keep this feature.' : 'This turns the feature off for every account.'
                        : 'Every account will have access. Your early access list stays in place.'}
                      onConfirm={() => void run(flag.key, () => setEnabled(flag.key, !flag.enabled), `${flag.key} updated`)}>
                      <Button variant="outline" disabled={!!busyKey || refreshing} aria-label={`${action} · ${flag.key}`}
                        className={cn('page-action', flag.enabled && 'border-primary/30 bg-primary/10 text-primary')}>
                        <Globe2 aria-hidden />{action}
                      </Button>
                    </AdminConfirm>
                    <Button variant="outline" className="page-action" disabled={!!busyKey || !userId || refreshing}
                      aria-label={`${access} · ${flag.key}`}
                      onClick={() => void run(flag.key, () => toggleMe(flag.key),
                        inRollout ? 'Removed your early access' : 'Early access granted to you')}>
                      <UserCheck aria-hidden />{access}
                    </Button>
                  </>}
                </article>
              );
            })}
          </div>
        )}
    </AdminLayout>
  );
}
