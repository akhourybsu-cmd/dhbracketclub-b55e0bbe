import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight, Check, ChevronRight, Crown, Dumbbell, Inbox, KeyRound, LayoutGrid, LibraryBig, Package,
  Palette, Settings2, UserRound, Users, type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import clubhouse from '@/assets/home-clubhouse.webp';
import { useAuth } from '@/contexts/AuthContext';
import { useClub, type Club } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import { supabase } from '@/integrations/supabase/client';
import { memberData } from '@/lib/memberData';
import { AppSurface } from '@/components/mobile/AppSurface';
import { MemberLoadError } from '@/components/member/MemberLoadError';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ClubAccess } from '@/components/clubSettings/ClubAccess';
import { ClubMembers } from '@/components/clubSettings/ClubMembers';
import { CelebrationSettingsPanel } from '@/components/celebrations/CelebrationSettingsPanel';
import { MessageReportsPanel } from '@/components/chat/MessageReportsPanel';
import { NarrativeApprovalsPanel } from '@/components/narrative/NarrativeApprovalsPanel';
import { ClubAISettingsPanel } from '@/components/clubAI/ClubAISettingsPanel';
import '@/components/clubSettings/clubSettings.css';

const TABS = [
  { value: 'general', label: 'General', icon: Settings2 },
  { value: 'access', label: 'Access', icon: KeyRound },
  { value: 'members', label: 'Members', icon: Users },
  { value: 'apps', label: 'Apps', icon: LayoutGrid },
];

const ACCENTS = [
  { label: 'Emerald', color: '152 72% 46%' },
  { label: 'Amber', color: '38 92% 50%' },
  { label: 'Sky', color: '199 89% 48%' },
  { label: 'Rose', color: '350 84% 60%' },
  { label: 'Violet', color: '262 83% 58%' },
  { label: 'Coral', color: '14 90% 60%' },
];

export default function ClubSettingsPage() {
  const { user } = useAuth();
  const { club, isClubAdmin, loading } = useClub();
  if (loading) return <p className="member-page" role="status">Loading club settings…</p>;
  if (!club || !isClubAdmin || !user) return <Navigate to="/profile" replace />;

  // Reset all drafts and private reads before rendering a different account or club.
  return <Settings key={user.id + ':' + club.id} club={club} userId={user.id} />;
}

function Settings({ club, userId }: { club: Club; userId: string }) {
  const { refresh, isClubAdmin, isAppAdmin } = useClub();
  const { installedAssets, isInstalled, loading, installedAssetsFailed, refresh: retryApps } = useClubAssets();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find(item => item.value === params.get('tab'))?.value ?? 'general';
  const list = useRef<HTMLDivElement>(null);
  const previousTab = useRef(tab);
  const tool = params.get('tool');
  const target = useRef<HTMLElement>(null);
  const [name, setName] = useState(club.name);
  const [accent, setAccent] = useState(club.accent_color);
  const [saving, setSaving] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState<string | null>(null);
  const changed = name.trim() !== club.name || accent !== club.accent_color;
  const preview = tab === 'general' && changed;
  const title = (preview && name.trim()) || club.name;
  const enabledCount = installedAssets.filter(asset => asset.enabled).length;
  const appCount = loading ? 'Checking apps…' : installedAssetsFailed ? 'Check app availability'
    : installedAssets.length ? `${enabledCount} enabled · ${installedAssets.length} installed` : 'Find apps for your club';

  // A shortcut low on the page can replace itself with a shorter tab.
  // Keep the selected tab in view and restore keyboard focus when that link disappears.
  useEffect(() => {
    if (previousTab.current === tab) return;
    previousTab.current = tab;
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    list.current?.scrollIntoView?.({ block: 'nearest' });
  }, [tab]);

  // A setup shortcut can point to a panel far below the fold on a phone.
  // Only an enabled, mounted tool can receive focus.
  useEffect(() => {
    if (tab !== 'apps' || loading || installedAssetsFailed || !tool) return;
    target.current?.focus({ preventScroll: true });
    target.current?.scrollIntoView?.({ block: 'start' });
  }, [tool, tab, loading, installedAssetsFailed]);

  function chooseTab(next: string) {
    const search = new URLSearchParams(params);
    search.set('tab', next);
    search.delete('tool');
    setParams(search, { preventScrollReset: true });
  }

  async function saveIdentity(event: FormEvent) {
    event.preventDefault();
    if (!changed || !name.trim() || saving) return;
    setSaving(true);
    try {
      await memberData(supabase.from('clubs').update({ name: name.trim(), accent_color: accent })
        .eq('id', club.id).select('id').single(), 'Save club identity');
      toast.success('Club updated');
      await refresh();
    } catch {
      toast.error('Couldn’t save your club settings. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="member-page club-settings mx-auto max-w-[1100px]">
      <header className="settings-hero relative isolate mb-4 overflow-hidden rounded-3xl p-4 sm:p-6 lg:p-8">
        <img src={clubhouse} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-[70%_55%]" />
        <div className="page-header">
          <Avatar className="size-12 rounded-2xl border-2 sm:size-16" style={{ borderColor: `hsl(${preview ? accent : club.accent_color})` }}>
            {club.logo_url && <AvatarImage src={club.logo_url} alt="" className="object-cover" />}
            <AvatarFallback aria-hidden className="rounded-none text-lg font-black tracking-tight sm:text-2xl"
              style={{ backgroundColor: `hsl(${preview ? accent : club.accent_color} / 0.24)` }}>
              {title.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div>
            <h1 className="settings-eyebrow flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em]">
              <Crown size={15} aria-hidden /> Club settings
            </h1>
            <p className="mt-1 text-2xl font-bold [font-family:var(--font-display)] leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-3xl lg:text-4xl">
              {title}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/club/assets" aria-label="Browse Asset Library" className="page-action settings-library inline-flex items-center gap-2 text-sm">
            <LibraryBig size={17} aria-hidden /> Asset Library
          </Link>
          <Link to="/club" className="page-action inline-flex items-center gap-1 border border-current/30 bg-black/20 text-sm hover:bg-black/40">
            View club <ArrowUpRight size={16} aria-hidden />
          </Link>
        </div>
      </header>

      <Tabs value={tab} onValueChange={chooseTab}>
        <TabsList ref={list} aria-label="Club settings" className="grid scroll-mt-16 lg:scroll-mt-4 h-auto w-full grid-cols-4 gap-1 rounded-2xl border border-border/50 bg-card p-1">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value}
              className="min-h-11 flex-col gap-1 rounded-xl px-0 py-2 text-xs font-bold hover:text-foreground data-[state=active]:bg-primary/15 data-[state=active]:text-primary data-[state=active]:shadow-none sm:flex-row sm:gap-2 sm:text-sm">
              <Icon size={17} aria-hidden />{label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="general">
          <div className="grid items-start gap-4 lg:grid-cols-[1.25fr_1fr] lg:gap-6">
            <AppSurface className="p-4 sm:p-6">
              <form onSubmit={saveIdentity} className="space-y-5">
                <h2><Palette aria-hidden /> Club identity</h2>
                <div>
                  <label htmlFor="club-name" className="mb-2 block text-sm font-semibold">Club name</label>
                  <Input id="club-name" required value={name} onChange={event => setName(event.target.value)}
                    maxLength={48} disabled={saving} className="h-12 rounded-xl border-border" />
                </div>
                <fieldset disabled={saving}>
                  <legend className="mb-2 text-sm font-semibold">Accent color</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {ACCENTS.map(({ label, color }) => (
                      <label key={color} className="relative cursor-pointer">
                        <input type="radio" className="peer sr-only" name="club-accent" value={color}
                          checked={color === accent} onChange={() => setAccent(color)} />
                        <span className="flex flex-col items-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-colors hover:bg-muted/40 peer-focus-visible:ring-2 peer-focus-visible:ring-ring sm:flex-row sm:justify-center"
                          style={color === accent ? { background: `hsl(${color} / 0.11)`, borderColor: `hsl(${color})` } : undefined}>
                          <span className="grid size-6 place-items-center rounded-full" style={{ backgroundColor: `hsl(${color})` }}>
                            {color === accent && <Check size={15} strokeWidth={3} aria-hidden className="text-black" />}
                          </span>
                          {label}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {changed && <Button variant="ghost" type="button" className="page-action" disabled={saving}
                    onClick={() => { setName(club.name); setAccent(club.accent_color); }}>Reset</Button>}
                  <Button type="submit" disabled={saving || !name.trim() || !changed} className="page-action flex-1 dark:text-background sm:flex-none">
                    {saving ? 'Saving…' : 'Save settings'}
                  </Button>
                </div>
              </form>
            </AppSurface>
            <AppSurface className="divide-y divide-border/50 px-4 sm:px-6">
              <Shortcut to="?tab=access" icon={KeyRound} title="Invite members" hint="Club password and invite codes" />
              <Shortcut to={installedAssets.length ? '/club/assets?view=installed' : '/club/assets'} icon={Package}
                title={installedAssets.length ? 'Manage installed apps' : 'Add apps and games'} hint={appCount} />
              <Shortcut to="/app-requests" icon={Inbox} title="App requests" hint="Submit requests and check the club inbox" />
              <Shortcut to="/profile" icon={UserRound} title="My profile" hint="Personal settings and preferences" />
            </AppSurface>
          </div>
        </TabsContent>

        <TabsContent value="access">
          <ClubAccess club={club} draft={passwordDraft} onDraftChange={setPasswordDraft} />
        </TabsContent>

        <TabsContent value="members">
          <ClubMembers clubId={club.id} />
        </TabsContent>

        <TabsContent value="apps">
          <div className="settings-apps grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
            <div className="grid min-w-0 gap-4">
              <AppSurface className="divide-y divide-border/50 px-4 sm:px-6">
                <Shortcut to="/club/assets?view=installed" icon={Package} title="Manage installed apps" hint={appCount} />
                {!loading && !installedAssetsFailed && isInstalled('workout-competition') && (
                  <Shortcut to="/workouts/admin" icon={Dumbbell} title="FORGE" hint="Manage exercises and weekly competitions" />
                )}
              </AppSurface>
              {installedAssetsFailed ? (
                <MemberLoadError compact message="We couldn’t check which apps are enabled." onRetry={retryApps} />
              ) : !loading && (
                <>
                  {isInstalled('narrative-rpg') && (
                    <section ref={tool === 'narrative-rpg' ? target : undefined} tabIndex={-1} aria-label="Campaign approvals" className="scroll-mt-20 rounded-2xl focus-visible:ring-2 focus-visible:ring-primary">
                      <NarrativeApprovalsPanel installed isAdmin={isClubAdmin} />
                    </section>
                  )}
                  {isAppAdmin && isInstalled('chat') && (
                    <section ref={tool === 'chat' ? target : undefined} tabIndex={-1} aria-label="Message reports" className="scroll-mt-20 rounded-2xl focus-visible:ring-2 focus-visible:ring-primary">
                      <MessageReportsPanel clubId={club.id} reviewerId={userId} />
                    </section>
                  )}
                </>
              )}
            </div>
            <div className="grid min-w-0 gap-4">
              <ClubAISettingsPanel isAdmin={isClubAdmin} />
              {!loading && !installedAssetsFailed && isInstalled('birthdays-milestones') && (
                <section ref={tool === 'birthdays-milestones' ? target : undefined} tabIndex={-1} aria-label="Celebration settings" className="scroll-mt-20 rounded-2xl focus-visible:ring-2 focus-visible:ring-primary">
                  <CelebrationSettingsPanel installed isAdmin={isClubAdmin} />
                </section>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Shortcut({ to, icon: Icon, title, hint }: { to: string; icon: LucideIcon; title: string; hint: string }) {
  return (
    <Link to={to} className="group flex items-center gap-3 py-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary group-hover:bg-primary/20">
        <Icon size={19} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{hint}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}
