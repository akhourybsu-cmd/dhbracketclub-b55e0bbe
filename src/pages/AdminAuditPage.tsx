import { useState } from 'react';
import { Activity, ShieldCheck } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminMessage, AdminRefresh, AdminSearch } from '@/components/admin/AdminPrimitives';
import { useClub } from '@/contexts/ClubContext';
import { useAdminQuery } from '@/components/admin/useAdminQuery';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { cn } from '@/lib/utils';

async function readLog(admin: boolean) {
  if (admin) {
    const { data, error } = await withTimeout(
      supabase.from('admin_audit_log').select('id, action, created_at, actor_id, target_type, target_id')
        .order('created_at', { ascending: false }).limit(100),
      QUERY_TIMEOUT_MS, 'admin actions',
    );
    if (error) throw error;
    return data.map(row => ({
      id: row.id, time: row.created_at, name: row.action,
      actor: row.actor_id || 'Unknown', detail: [row.target_type, row.target_id].filter(Boolean).join(' · '),
    }));
  }
  const { data, error } = await withTimeout(
    supabase.from('activity_feed').select('id, event_type, created_at, metadata, profiles:actor_user_id(display_name)')
      .order('created_at', { ascending: false }).limit(100),
    QUERY_TIMEOUT_MS, 'recent activity',
  );
  if (error) throw error;
  return data.map(row => {
    const meta = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? row.metadata : {};
    const title = meta.title || meta.topic || meta.question;
    return {
      id: row.id, time: row.created_at, name: row.event_type,
      actor: row.profiles?.display_name || 'Unknown', detail: typeof title === 'string' ? title : '',
    };
  });
}

export default function AdminAuditPage() {
  const { isAppAdmin } = useClub();
  const [showActions, setShowActions] = useState(false);
  const admin = isAppAdmin && showActions;
  const [query, setQuery] = useState('');
  const { data, isFetching, isError, refetch } = useAdminQuery(admin ? 'actions' : 'activity', () => readLog(admin));
  const Icon = admin ? ShieldCheck : Activity;
  const filtered = data?.filter(row =>
    [row.name, row.name.replace(/_/g, ' '), row.actor, row.detail].join(' ').toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <AdminLayout title="Audit Log" subtitle={isAppAdmin ? "Search the latest 100 entries in each log." : "Search the latest 100 activity entries."}>
      {isAppAdmin && <div role="group" aria-label="Log type" className="mb-3 flex gap-1 rounded-2xl bg-muted/75 p-1">
        {['Activity', 'Admin actions'].map((label, i) => (
          <button key={label} aria-pressed={admin === !!i} onClick={() => { setShowActions(!!i); setQuery(''); }}
            className={cn('min-h-11 flex-1 rounded-xl text-sm font-bold', admin === !!i && 'bg-card text-primary shadow-sm')}>
            {label}
          </button>
        ))}
      </div>}
      <div className="mb-4 flex items-center gap-2">
        <AdminSearch label="Search log" value={query} onChange={setQuery} />
        <AdminRefresh onClick={() => void refetch()} loading={isFetching} />
      </div>
      {isError ? <AdminMessage retry={() => void refetch()}>Couldn’t load this log.</AdminMessage>
        : !filtered ? <AdminMessage loading>Loading entries…</AdminMessage>
        : !filtered.length ? (
          <AdminMessage icon={Icon}>
            {query ? 'No matching entries.' : 'No entries recorded yet.'}
            {query && <Button variant="outline" className="page-action" onClick={() => setQuery('')}>Clear search</Button>}
          </AdminMessage>
        ) : (
          <ol className="admin-panel divide-y">
            {filtered.map(row => (
              <li key={row.id} className="flex items-start gap-3 p-4">
                <span className="admin-icon"><Icon size={18} aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <p className="text-sm font-bold first-letter:uppercase">{row.name.replace(/_/g, ' ')}</p>
                    <time dateTime={row.time} className="text-xs text-muted-foreground">
                      {new Date(row.time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                    </time>
                  </div>
                  <p className="mt-1 text-[13px] text-muted-foreground">{row.actor}{row.detail && ` · ${row.detail}`}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
    </AdminLayout>
  );
}
