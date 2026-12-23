import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Building2, Check, MessageCircle, Users, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { useClub } from '@/contexts/ClubContext';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminConfirm, AdminMessage, AdminRefresh } from '@/components/admin/AdminPrimitives';
import { useAdminQuery } from '@/components/admin/useAdminQuery';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

async function readClubs() {
  const [requests, clubs] = await Promise.all([
    withTimeout(
      supabase.from('club_requests')
        .select('id, requested_by, proposed_name, reason, user_note, review_notes, status, created_at, profile:profiles!club_requests_requested_by_fkey(display_name)')
        .order('created_at', { ascending: false }),
      QUERY_TIMEOUT_MS, 'club requests',
    ),
    withTimeout(
      supabase.from('clubs').select('id, name, slug, accent_color, status, club_members(count)').order('created_at'),
      QUERY_TIMEOUT_MS, 'club directory',
    ),
  ]);
  if (requests.error) throw requests.error;
  if (clubs.error) throw clubs.error;
  return { requests: requests.data, clubs: clubs.data };
}

type Request = Awaited<ReturnType<typeof readClubs>>['requests'][number];

async function createClub(request: Request) {
  const name = request.proposed_name;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 48) || `club-${Date.now()}`;
  const { data, error } = await supabase.from('clubs').insert({
    name, slug, accent_color: '152 72% 46%', owner_admin_id: request.requested_by, status: 'active',
  }).select('id').single();
  if (error) throw error;
  const member = await supabase.from('club_members').insert({ club_id: data.id, user_id: request.requested_by, role: 'admin' });
  if (member.error) throw new Error('Club created, but the requester could not be added. Check their existing membership.');
  const base = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'CLUB';
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  const invite = await supabase.from('invite_codes').insert({ code: `${base}-${suffix}`, is_active: true, club_id: data.id });
  if (invite.error) toast.warning('Club created, but the invite code could not be generated.');
}

export default function AdminClubsPage() {
  const { isPlatformOwner, loading } = useClub();
  if (loading) return <AdminMessage loading>Checking access…</AdminMessage>;
  if (!isPlatformOwner) return <Navigate to="/dashboard" replace />;
  return <ClubDirectory />;
}

function ClubDirectory() {
  const { data, isFetching, isError, refetch } = useAdminQuery('clubs', readClubs);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);

  async function review(request: Request, status: 'approved' | 'rejected' | 'needs_info') {
    const note = notes[request.id]?.trim();
    if (status === 'needs_info' && !note) {
      toast.error('Add a note explaining what information you need.');
      return;
    }
    setActingId(request.id);
    try {
      if (status === 'needs_info') {
        const { error } = await supabase.rpc('admin_set_request_needs_info', { _request_id: request.id, _admin_note: note });
        if (error) throw error;
        toast.success('Information requested');
      } else {
        if (status === 'approved') await createClub(request);
        const { error } = await supabase.from('club_requests')
          .update({ status, reviewed_at: new Date().toISOString(), review_notes: note || null })
          .eq('id', request.id).select('id').single();
        if (error) throw error;
        toast.success(`${request.proposed_name} ${status}`);
      }
      setNotes(previous => ({ ...previous, [request.id]: '' }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not complete the review. Check the club and request status.');
    } finally {
      await refetch();
      setActingId(null);
    }
  }

  const { requests = [], clubs = [] } = data ?? {};
  const open = (request: Request) => ['pending', 'needs_info'].includes(request.status);
  const pending = requests.filter(open);
  const reviewed = requests.filter(request => !open(request)).slice(0, 10);
  const busy = !!actingId || isFetching;

  return (
    <AdminLayout title="Clubs" subtitle="Review applications and check club membership counts.">
      {isError ? <AdminMessage retry={() => void refetch()}>Couldn’t load clubs and requests.</AdminMessage>
        : !data ? <AdminMessage loading>Loading clubs and requests…</AdminMessage>
        : (
          <div className="space-y-6">
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold">Pending requests ({pending.length})</h2>
                <AdminRefresh onClick={() => void refetch()} loading={isFetching} disabled={!!actingId} />
              </div>
              {!pending.length ? <AdminMessage>No applications awaiting review.</AdminMessage> : (
                <div className="admin-grid items-start">
                  {pending.map(request => (
                    <article key={request.id} className="admin-panel space-y-3 p-4" aria-busy={actingId === request.id}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="font-extrabold">{request.proposed_name}</h3>
                          <p className="mt-1 text-[13px] text-muted-foreground">
                            {request.profile?.display_name || 'Unknown'} · {new Date(request.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span className="rounded-lg bg-gold/10 px-2 py-1 text-xs font-bold">
                          {request.status === 'needs_info' ? 'Awaiting reply' : 'Pending'}
                        </span>
                      </div>
                      {request.reason && <p className="rounded-xl bg-muted/50 p-3 text-sm">{request.reason}</p>}
                      {request.review_notes && <p className="text-sm"><strong>Previous note</strong> · {request.review_notes}</p>}
                      {request.user_note && <p className="rounded-xl bg-primary/10 p-3 text-sm"><strong>Reply</strong> · {request.user_note}</p>}
                      <label className="block text-sm font-semibold">
                        Note for {request.profile?.display_name || 'requester'}
                        <Textarea rows={2} className="mt-2 rounded-xl text-base font-normal" disabled={busy}
                          placeholder="Required to request more information"
                          value={notes[request.id] ?? ''}
                          onChange={event => {
                            const value = event.target.value;
                            setNotes(previous => ({ ...previous, [request.id]: value }));
                          }} />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" className="page-action col-span-2" disabled={busy}
                          onClick={() => void review(request, 'needs_info')}>
                          <MessageCircle aria-hidden />Request info
                        </Button>
                        <AdminConfirm title={`Reject ${request.proposed_name}?`} description="The requester can see this decision and your note."
                          action="Reject" onConfirm={() => void review(request, 'rejected')}>
                          <Button variant="outline" className="page-action" disabled={busy}><X aria-hidden />Reject</Button>
                        </AdminConfirm>
                        <AdminConfirm title={`Approve ${request.proposed_name}?`} description="This creates the club and makes the requester its admin."
                          action="Approve" onConfirm={() => void review(request, 'approved')}>
                          <Button className="page-action bg-primary/10 text-primary hover:bg-primary/20" disabled={busy}><Check aria-hidden />Approve</Button>
                        </AdminConfirm>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section>
              <h2 className="admin-heading">All clubs ({clubs.length})</h2>
              {!clubs.length ? <AdminMessage icon={Building2}>No clubs yet.</AdminMessage>
                : <ul className="admin-grid">
                  {clubs.map(club => {
                    const members = club.club_members?.[0]?.count;
                    return (
                      <li key={club.id} className="admin-panel flex items-center gap-3 p-4">
                        <span className="admin-icon" style={{ background: `hsl(${club.accent_color} / .12)` }}><Building2 aria-hidden size={20} /></span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-extrabold">{club.name}</h3>
                          <p className="mt-1 text-xs text-muted-foreground"><Users aria-hidden size={14} className="mr-1 inline" />
                            {members ?? '—'} {members === 1 ? 'member' : 'members'} · {club.slug}
                          </p>
                        </div>
                        <span className="rounded-lg bg-muted px-2 py-1 text-xs font-bold capitalize">{club.status}</span>
                      </li>
                    );
                  })}
                </ul>}
            </section>
            {reviewed.length > 0 && <section>
              <h2 className="admin-heading">Recent reviews</h2>
              <ul className="admin-panel divide-y">
                {reviewed.map(request => (
                  <li key={request.id} className="flex items-center justify-between gap-3 p-4">
                    <div>
                      <p className="text-sm font-bold">{request.proposed_name}</p>
                      <p className="text-xs text-muted-foreground">{request.profile?.display_name || 'Unknown'}</p>
                    </div>
                    <span className="rounded-lg bg-muted px-2 py-1 text-xs font-bold capitalize">{request.status}</span>
                  </li>
                ))}
              </ul>
            </section>}
          </div>
        )}
    </AdminLayout>
  );
}
