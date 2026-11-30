import { useMemo, useRef, useState } from 'react';
import { Crown, Loader2, RotateCw, Search, UsersRound, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { UserAvatar } from './UserAvatar';
import type { MentionMember } from './MessageComposer';

interface ChatMembersPanelProps {
  members: MentionMember[];
  onlineUserIds: Set<string>;
  currentUserId?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onClose?: () => void;
}

function MemberRow({ member, online, current }: { member: MentionMember; online: boolean; current: boolean }) {
  return (
    <li className="flex min-h-12 items-center gap-2.5 px-2 py-1.5">
      <span aria-hidden="true"><UserAvatar userId={member.id} name={member.display_name} avatarUrl={member.avatar_url} size={34} isOnline={online} /></span>
      <span className="min-w-0 flex-1 truncate text-[13px] font-semibold" title={member.display_name}>{member.display_name}</span>
      {current && <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">You</span>}
      {member.role === 'admin' && <span className="shrink-0" title="Club admin"><Crown aria-hidden="true" size={13} className="text-muted-foreground" /><span className="sr-only">Club admin</span></span>}
    </li>
  );
}

export function ChatMembersPanel({ members, onlineUserIds, currentUserId, loading, error, onRetry, onClose }: ChatMembersPanelProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const normalized = query.trim().toLowerCase();
  // Sort the roster once. Presence changes and keystrokes only partition the ordered names.
  const orderedMembers = useMemo(() => [...members].sort((a, b) =>
    Number(b.role === 'admin') - Number(a.role === 'admin') || a.display_name.localeCompare(b.display_name)
  ), [members]);
  const online = orderedMembers.filter(member => onlineUserIds.has(member.id));
  const offline = orderedMembers.filter(member => !onlineUserIds.has(member.id));
  const groups = [
    { label: 'Online', list: online, online: true },
    { label: 'Offline', list: offline, online: false },
  ].map(group => ({ ...group, list: normalized ? group.list.filter(member => member.display_name.toLowerCase().includes(normalized)) : group.list }));

  return (
    <aside aria-label="Club members" className="flex h-full min-h-0 w-full flex-col bg-card/35">
      <div className="flex min-h-14 items-center gap-2.5 border-b border-border/50 px-3">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10"><UsersRound aria-hidden="true" className="h-4 w-4 text-primary" /></div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold tracking-tight">Members</h3>
          {(!loading && !error || members.length > 0) && <p className="text-xs text-muted-foreground">{online.length} online · {members.length} total</p>}
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close member list"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="p-3 pb-1">
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef} value={query} onChange={event => setQuery(event.target.value)}
            placeholder="Find a member" aria-label="Find a member"
            className="chat-mobile-input h-11 rounded-xl border-border/60 bg-background pl-9 pr-11 text-base sm:text-sm"
          />
          {query && (
            <button type="button" onClick={() => { setQuery(''); inputRef.current?.focus(); }} aria-label="Clear member search"
              className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3">
        {loading && members.length === 0 && (
          <p role="status" className="flex items-center justify-center gap-2 p-4 text-sm text-muted-foreground"><Loader2 size={15} className="motion-safe:animate-spin" /> Loading members…</p>
        )}
        {error && (
          <div role="alert" className="px-2 py-4 text-center text-sm text-muted-foreground">
            <p>{error}</p>
            {onRetry && <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold text-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"><RotateCw size={14} /> Retry</button>}
          </div>
        )}
        {groups.map(group => group.list.length > 0 && (
          <section key={group.label} className="mb-4" aria-label={group.label + ' members'}>
            <h4 className="mb-1 flex items-center gap-1.5 px-2 text-xs font-semibold text-muted-foreground">
              {group.label}<span className="rounded-md bg-muted px-1.5 text-[10px] tabular-nums">{group.list.length}</span>
            </h4>
            <ul>{group.list.map(member => <MemberRow key={member.id} member={member} online={group.online} current={member.id === currentUserId} />)}</ul>
          </section>
        ))}
        {!error && !loading && groups.every(group => !group.list.length) && (
          <p role="status" className="px-4 py-10 text-center text-sm text-muted-foreground">{normalized ? 'No matching members' : 'No members to show'}</p>
        )}
      </div>
    </aside>
  );
}
