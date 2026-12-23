import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, Building2, Loader2, ShieldCheck, Trophy, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { useClub } from '@/contexts/ClubContext';
import { AdminSectionCard } from '@/components/admin/AdminPrimitives';
import { getAdminNavigation } from '@/components/admin/adminNavigation';
import { useAdminQuery } from '@/components/admin/useAdminQuery';
import '@/components/admin/adminPortal.css';

const metrics = [
  { label: 'Clubs', icon: Building2 },
  { label: 'Users', icon: Users },
  { label: 'Drafts', icon: Trophy },
  { label: 'Activity · 7d', icon: Activity },
];

async function fetchStats() {
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const queries = [
    supabase.from('clubs').select('id', { count: 'exact', head: true }),
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('drafts').select('id', { count: 'exact', head: true }),
    supabase.from('activity_feed').select('id', { count: 'exact', head: true }).gte('created_at', since),
  ];
  const results = await Promise.allSettled(queries.map((query, i) =>
    withTimeout(query, QUERY_TIMEOUT_MS, metrics[i].label)));
  return results.map(result => result.status === 'fulfilled' && !result.value.error ? result.value.count : null);
}

export default function AdminDashboardPage() {
  const context = useClub();
  const { groups, clubGroup } = getAdminNavigation(context);
  const { data, isFetching, isError, refetch } = useAdminQuery('overview', fetchStats);

  return (
    <div className="member-page admin-portal space-y-6">
      <header className="admin-hero">
        <div className="admin-kicker flex items-center gap-2">
          <ShieldCheck aria-hidden size={19} />{context.isPlatformOwner ? 'Platform owner' : 'App admin'}
        </div>
        <h1 className="mt-1 text-[1.75rem] font-extrabold tracking-[-0.04em] sm:text-4xl">Admin Portal</h1>
        <dl className="admin-stats" aria-label="Platform overview" aria-busy={isFetching}>
          {metrics.map(({ icon: Icon, label }, index) => (
            <div key={label}>
              <dt><Icon aria-hidden size={15} />{label}</dt>
              <dd>{isFetching && !data
                ? <Loader2 size={21} className="motion-safe:animate-spin" aria-label="Loading" />
                : data?.[index]?.toLocaleString() ?? '—'}</dd>
            </div>
          ))}
        </dl>
        {(isError || data?.includes(null)) && (
          <div role="alert" className="mt-2 flex flex-wrap items-center gap-x-4 text-sm">
            Some counts are unavailable.
            <button className="min-h-11 font-bold underline" disabled={isFetching} onClick={() => void refetch()}>Try again</button>
          </div>
        )}
      </header>

      <nav aria-label="Platform tools" className="admin-overview grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        {groups.map(({ label, tools }) => (
          <section key={label} className="min-w-0">
            <h2 className="admin-heading">{label}</h2>
            <div className="admin-panel">
              {tools.map(tool => <AdminSectionCard key={tool.to} {...tool} />)}
            </div>
          </section>
        ))}
      </nav>

      {clubGroup && (
        <section className="admin-panel flex flex-wrap items-center justify-between gap-2 p-4 lg:px-5">
          <div>
            <p className="admin-kicker">Your club</p>
            <h2 className="text-lg font-extrabold tracking-tight">{clubGroup.label}</h2>
          </div>
          <div className="flex w-full flex-col lg:w-auto lg:flex-row lg:flex-wrap lg:gap-x-4">
            {clubGroup.tools.map(({ to, icon: Icon, label }) => (
              <Link key={to} to={to} className="flex min-h-11 items-center gap-2 rounded-lg text-sm font-bold text-primary hover:underline">
                <Icon aria-hidden size={17} />{label}<ArrowUpRight size={16} className="ml-auto" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
