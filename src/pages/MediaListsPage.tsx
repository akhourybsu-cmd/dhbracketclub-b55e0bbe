import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Library, MessagesSquare, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { getEntries } from '@/features/mediaLists/api';
import { MEDIA_LIST_NAME } from '@/features/mediaLists/brand';
import { Categories, Cover, ListedPick, Person } from '@/features/mediaLists/Collection';
import { PickDialog, type Panel } from '@/features/mediaLists/PickDialog';
import { categories, keyOf, ranked, sampler, starters, type Entry, type Filter } from '@/features/mediaLists/model';
import { MemberDataError, memberErrorMessage } from '@/lib/memberData';
import { MemberLoadError } from '@/components/member/MemberLoadError';
import '@/features/mediaLists/everlist.css';

const views = { 'My list': Library, People: Users, Club: MessagesSquare };
type Tab = keyof typeof views;

export default function MediaListsPage() {
  const { user } = useAuth();
  const { club } = useClub();
  if (!user || !club) return null;
  return <Everlist key={club.id + user.id} userId={user.id} clubId={club.id} clubName={club.name} />;
}

function Everlist({ userId, clubId, clubName }: { userId: string; clubId: string; clubName: string }) {
  const [view, setView] = useState<Tab>('My list');
  const [filter, setFilter] = useState<Filter>('all');
  const [personId, setPersonId] = useState('');
  const [comparison, setComparison] = useState<'all' | 'shared' | 'new'>('all');
  const [limit, setLimit] = useState(30);
  const [panel, setPanel] = useState<Panel>(null);
  const query = useQuery({
    queryKey: ['media-lists', clubId, userId],
    queryFn: () => getEntries(clubId),
    gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: true, networkMode: 'always',
  });
  // Keep an unsaved review mounted if a background refresh loses connectivity.
  const revoked = query.error instanceof MemberDataError && ['42501', 'PGRST301'].includes(query.error.code);
  if (query.isError && (revoked || !query.data)) return revoked
    ? <div role="alert" className="empty-state">Everlist isn’t available in this club.</div>
    : <MemberLoadError message={memberErrorMessage(query.error)} onRetry={() => query.refetch()} />;

  const entries = query.data ?? [];
  const mine = entries.filter(entry => entry.user_id === userId);
  const filtered = entries.filter(e => filter === 'all' || e.category === filter);
  const people = new Map<string, Entry[]>();
  for (const pick of filtered) {
    if (!people.has(pick.user_id)) people.set(pick.user_id, []);
    people.get(pick.user_id).push(pick);
  }
  const selected = view === 'People' && personId;
  const owner = selected || userId;
  const personal = ranked(people.get(owner) ?? []);
  const recent = view === 'Club' ? [...filtered].sort((a, b) => b.updated_at.localeCompare(a.updated_at)) : [];
  const comparing = selected && selected !== userId;
  const scores = new Map(mine.map(pick => [keyOf(pick), pick.score]));
  const shared = personal.filter(pick => scores.has(keyOf(pick))).length;
  // Filter after ranking so a title always keeps its position in the member’s list.
  const visible = comparing && comparison !== 'all'
    ? personal.filter(entry => scores.has(keyOf(entry)) === (comparison === 'shared')) : personal;
  const list = view === 'Club' ? recent : visible;
  const suggestions = starters.filter(item => filter === 'all' ? item.category === 'movies' : item.category === filter);
  const covers = [...new Map([...ranked(mine), ...suggestions].map(i => [keyOf(i), i])).values()].slice(0, 3);
  const chooseCategory = (key: Filter) => { setFilter(key); setComparison('all'); setLimit(30); };
  const switchView = (tab: Tab) => { setView(tab); setComparison('all'); setPersonId(''); setLimit(30); };
  function openMember(id: string) {
    setPanel(null);
    switchView(id === userId ? 'My list' : 'People');
    if (id !== userId) setPersonId(id);
  }
  const add = () => setPanel({ view: 'find', category: filter === 'all' ? 'movies' : filter });
  const categoryName = filter === 'all' ? 'All picks' : categories[filter][0];
  const person = entries.find(e => e.user_id === selected);
  const heading = view === 'Club' ? 'Latest ratings' : person ? person.display_name : view === 'People' ? 'Club members' : categoryName;
  const directory = view === 'People' && !selected;
  const count = directory ? people.size : list.length;
  return <div className="everlist el-page">
    <header className="el-hero">
      <div className="el-banner">
        <p><span className="el-mark" aria-hidden><i /><i /><i /></span>{clubName}</p>
        <h1>{MEDIA_LIST_NAME}</h1>
        <button className="el-action" disabled={query.isPending} onClick={add}><Plus size={18} />Add pick</button>
      </div>
      <div className="el-fan" aria-hidden>{covers.map(item => <Cover key={keyOf(item)} item={item} />)}</div>
    </header>
    <div className="el-tabs" role="group" aria-label="Everlist views">
      {(Object.keys(views) as Tab[]).map(tab => {
        const Icon = views[tab];
        return <button key={tab} aria-pressed={view === tab} onClick={() => switchView(tab)}><Icon aria-hidden size={17} />{tab}</button>;
      })}
    </div>
    {query.isError && <p className="el-retry" role="status">Couldn’t refresh these picks. <button onClick={() => query.refetch()}>Try again</button></p>}
    <Categories value={filter} onChange={chooseCategory} />
    {query.isPending ? <p role="status" className="el-empty">Loading picks…</p> :
      <section className="el-section" key={view + personId + filter}>
        {selected && <button className="el-back" onClick={() => switchView('People')}><ArrowLeft size={16} />People</button>}
        <div className="el-heading"><h2>{heading}</h2><span>{count}</span></div>
        {comparing && personal.length > 0 && <div className="el-compare" role="group" aria-label="Compare picks">
          {([['all', 'Full list', personal.length], ['shared', 'Both rated', shared], ['new', 'New to you', personal.length - shared]] as const)
            .map(([value, label, size]) => <button key={value} aria-pressed={comparison === value}
              onClick={() => { setComparison(value); setLimit(30); }}>{label} <b>{size}</b></button>)}
        </div>}
        {directory ? <div className="el-directory">
          {[...people.values()].sort(([a], [b]) => a.display_name.localeCompare(b.display_name)).map(group => {
            const profile = group[0];
            return <button key={profile.user_id} onClick={() => openMember(profile.user_id)}>
              <Person person={profile} /><small>{group.length} {group.length === 1 ? 'pick' : 'picks'}</small>
              <ChevronRight size={17} />
            </button>;
          })}
        </div> : <>
          <div className="el-list">
            {list.slice(0, limit).map((entry, index) => <ListedPick key={entry.entry_id}
              entry={entry} rank={view === 'Club' ? undefined : visible[index].rank}
              myScore={comparing ? scores.get(keyOf(entry)) : undefined}
              onOpen={() => setPanel({ view: 'read', item: entry })}
              onEdit={entry.user_id === userId && view !== 'Club' ? () => setPanel({ view: 'edit', item: entry }) : undefined} />)}
          </div>
          {count > limit && <button className="el-secondary w-full" onClick={() => setLimit(n => n + 30)}>Show more</button>}
        </>}
        {!count && (comparing && personal.length > 0 ? <div className="el-empty">
          <h3>{comparison === 'shared' ? 'No ratings in common yet' : 'You’ve rated all these picks'}</h3>
          <button className="el-secondary" onClick={() => setComparison('all')}>See full list</button>
        </div> : view === 'My list' ? <div className="el-empty">
          <h3>What would you put at #1?</h3>
          <p>Tap a cover or search for a title. Your scores set the order.</p>
          <div className="el-shelf">{(filter === 'all' ? sampler : suggestions.slice(0, 7)).map(item => <button key={keyOf(item)}
              onClick={() => setPanel({ view: 'edit', item })}>
              <Cover item={item} />{filter === 'all' && <small>{categories[item.category][0]}</small>}<span>{item.title}</span>
            </button>)}</div>
        </div> : <div className="el-empty">
          <h3>{selected ? 'No picks in this category' : 'No club ratings here yet'}</h3>
          <p>{filter !== 'all' ? 'Choose All to see other categories.' : 'Members appear here when they save their first pick.'}</p>
          <button className="el-secondary" onClick={filter === 'all' ? add : () => chooseCategory('all')}>
            {filter === 'all' ? 'Add a pick' : 'See all categories'}
          </button>
        </div>)}
      </section>}
    {panel && <PickDialog onPerson={openMember} panel={panel} entries={entries} userId={userId} clubId={clubId} onClose={() => setPanel(null)}
      onSaved={(item, removed) => {
        setPanel(null);
        if (!removed) {
          switchView('My list');
          if (filter !== 'all') chooseCategory(item.category);
        }
        toast.success(removed ? 'Pick removed' : 'Saved to your list');
        void query.refetch();
      }} />}
  </div>;
}
