import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Search, UserPlus, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { memberData } from '@/lib/memberData';
import { MemberLoadError } from '@/components/member/MemberLoadError';
import { AppSurface } from '@/components/mobile/AppSurface';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { useClubSection } from './useClubSection';

async function readRoster(clubId: string) {
  const members = await memberData(supabase.from('club_members')
    .select('id, user_id, role, joined_at').eq('club_id', clubId).order('joined_at'), 'Load club members');
  const profiles = members.length ? await memberData(supabase.from('profiles')
    .select('id, display_name, avatar_url').in('id', members.map(member => member.user_id)), 'Load member names') : [];
  const byId = new Map(profiles.map(profile => [profile.id, profile] as const));
  return members.map(member => {
    const profile = byId.get(member.user_id);
    return { ...member, name: profile?.display_name || 'Unknown member', avatar: profile?.avatar_url };
  });
}

const joinedDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function ClubMembers({ clubId }: { clubId: string }) {
  const { data: members, error, retry } = useClubSection(clubId, readRoster);
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const results = members?.filter(member => member.name.toLocaleLowerCase().includes(query));

  return (
    <AppSurface className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2><Users aria-hidden /> Members {members && <span className="text-muted-foreground">({members.length})</span>}</h2>
        <Link to="?tab=access" className="page-action inline-flex items-center gap-1.5 bg-primary/10 text-sm text-primary hover:bg-primary/20">
          <UserPlus size={17} aria-hidden /> Invite
        </Link>
      </div>
      {error ? <MemberLoadError compact message={error} onRetry={retry} />
        : !members ? <p role="status">Loading members…</p>
        : members.length === 0 ? <p className="text-sm text-muted-foreground">No members yet.</p>
        : (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-muted-foreground" aria-hidden />
              <Input type="search" aria-label="Search members" placeholder="Search members" value={search}
                onChange={event => setSearch(event.target.value)} className="h-11 rounded-xl border-border pl-10" />
            </div>
            <ul className="grid gap-x-8 lg:grid-cols-2">
              {results.map(member => (
                <li key={member.id} className="flex min-w-0 items-center gap-3 border-t border-border/50 py-3">
                  <Avatar aria-hidden>
                    {member.avatar && <AvatarImage src={member.avatar} alt="" className="object-cover" />}
                    <AvatarFallback className="bg-primary/10 text-sm font-bold text-primary">{member.name[0]?.toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold [overflow-wrap:anywhere]">{member.name}</p>
                    {Number.isFinite(Date.parse(member.joined_at)) && (
                      <p className="mt-0.5 text-xs text-muted-foreground">Joined {joinedDate.format(new Date(member.joined_at))}</p>
                    )}
                  </div>
                  {member.role === 'admin' && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold"><Crown size={15} className="text-gold" aria-hidden /> Admin</span>
                  )}
                </li>
              ))}
            </ul>
            {!results.length && <p role="status" className="text-sm text-muted-foreground">No members match your search.</p>}
          </>
        )}
    </AppSurface>
  );
}
