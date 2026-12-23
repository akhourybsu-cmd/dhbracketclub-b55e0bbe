import { useState } from 'react';
import { Loader2, Users } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminMessage, AdminSearch } from '@/components/admin/AdminPrimitives';
import { useAdminQuery } from '@/components/admin/useAdminQuery';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';

async function searchUsers(term: string) {
  let query = supabase.from('profiles').select('id, display_name, avatar_url').limit(50).order('display_name');
  if (term) query = query.ilike('display_name', `%${term}%`);
  const { data, error } = await withTimeout(query, QUERY_TIMEOUT_MS, 'user search');
  if (error) throw error;
  return data;
}

export default function AdminUsersPage() {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState<string | null>(null);
  const { data, isError, isFetching, refetch } = useAdminQuery(`users:${term}`, () => searchUsers(term ?? ''), term !== null);

  return (
    <AdminLayout title="Users" subtitle="Find a profile by display name or leave the field empty to browse the first 50 profiles.">
      <form role="search" className="mb-4 flex items-center gap-2" onSubmit={event => {
        event.preventDefault();
        if (query.trim() === term) void refetch();
        else setTerm(query.trim());
      }}>
        <AdminSearch label="Display name" value={query} onChange={setQuery} />
        <Button type="submit" disabled={isFetching} className="page-action bg-primary/10 text-primary hover:bg-primary/20">
          {isFetching && <Loader2 className="motion-safe:animate-spin" aria-hidden />}Search
        </Button>
      </form>
      {isError ? <AdminMessage retry={() => void refetch()}>Couldn’t load profiles.</AdminMessage>
        : isFetching ? <AdminMessage loading>Searching profiles…</AdminMessage>
        : term !== null && !data?.length ? <AdminMessage icon={Users}>No profiles found{term && ` for “${term}”`}.</AdminMessage>
        : data && <>
          <p className="mb-3 text-sm text-muted-foreground" role="status">
            {data.length === 50 ? 'First 50 profiles' : `${data.length} ${data.length === 1 ? 'profile' : 'profiles'}`}{term && ` matching “${term}”`}
          </p>
          <ul className="admin-grid">
            {data.map(row => (
              <li key={row.id} className="admin-panel flex items-center gap-3 p-4">
                {row.avatar_url ? (
                  <img src={row.avatar_url} alt="" loading="lazy" className="size-11 shrink-0 rounded-full object-cover" />
                ) : (
                  <span aria-hidden className="admin-icon font-bold">{row.display_name?.[0]?.toUpperCase() || '?'}</span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold">{row.display_name || 'Unnamed'}</p>
                  <p className="mt-1 select-all font-mono text-xs text-muted-foreground">{row.id}</p>
                </div>
              </li>
            ))}
          </ul>
        </>}
    </AdminLayout>
  );
}
