import { useState, type FormEvent } from 'react';
import { Copy, Eye, EyeOff, KeyRound, Plus, RefreshCw, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import type { Club } from '@/contexts/ClubContext';
import { supabase } from '@/integrations/supabase/client';
import { memberData } from '@/lib/memberData';
import { MemberLoadError } from '@/components/member/MemberLoadError';
import { AppSurface } from '@/components/mobile/AppSurface';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useClubSection } from './useClubSection';

async function readPassword(clubId: string) {
  // Visibility can change without a full ClubProvider refresh. Read it with
  // the password to avoid displaying a stale switch when revisiting Access.
  const [password, club] = await Promise.all([
    memberData(supabase.rpc('get_club_password', { _club_id: clubId }), 'Load club password'),
    memberData(supabase.from('clubs').select('password_visible').eq('id', clubId).single(), 'Load password visibility'),
  ]);
  return { password: password ?? '', visible: club.password_visible };
}

function readCodes(clubId: string) {
  return memberData(supabase.from('invite_codes').select('id, code, is_active')
    .eq('club_id', clubId).order('created_at', { ascending: false }), 'Load invite codes');
}

async function copy(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied`);
  } catch {
    toast.error('Couldn’t copy to the clipboard. Try copying manually.');
  }
}

function randomGroup() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), value => alphabet[value % alphabet.length]).join('');
}

interface AccessProps {
  club: Club;
  draft: string | null;
  onDraftChange: (value: string | null) => void;
}

export function ClubAccess({ club, draft, onDraftChange }: AccessProps) {
  const { data, setData, error, retry } = useClubSection(club.id, readPassword);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const value = draft ?? data?.password ?? '';
  const changed = value.trim() !== data?.password;

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    if (!data || !changed || saving) return;
    const password = value.trim();
    if (password.length < 4) return toast.error('Password must be at least 4 characters');
    setSaving(true);
    try {
      await memberData(supabase.from('clubs').update({ join_password: password })
        .eq('id', club.id).select('id').single(), 'Save club password');
      setData({ ...data, password });
      onDraftChange(null);
      setRevealed(false);
      toast.success('Club password updated');
    } catch {
      toast.error('Couldn’t save the club password. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleVisibility(visible: boolean) {
    if (saving || !data) return;
    setSaving(true);
    setData({ ...data, visible });
    try {
      await memberData(supabase.from('clubs').update({ password_visible: visible })
        .eq('id', club.id).select('id').single(), 'Save password visibility');
    } catch {
      setData(data);
      toast.error('Couldn’t change password visibility. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.25fr_1fr] lg:gap-6">
      <AppSurface className="space-y-4 p-4 sm:p-6">
        <h2><KeyRound aria-hidden /> Club password</h2>
        {error ? <MemberLoadError compact message={error} onRetry={retry} />
          : !data ? <p role="status">Loading password settings…</p>
          : (
            <>
              <form onSubmit={savePassword} className="space-y-4">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {data.password ? 'Share this password with the people you want to join your club.'
                    : 'Set a password for new members to enter when they join your club.'}
                </p>
                <div>
                  <div className="relative">
                    <Input type={revealed ? 'text' : 'password'} value={value} onChange={event => onDraftChange(event.target.value === data.password ? null : event.target.value)}
                      aria-label="Club password" placeholder="At least 4 characters" autoComplete="off" autoCapitalize="off"
                      disabled={saving} minLength={4} required className="h-12 rounded-xl border-border pr-12" />
                    <Button type="button" variant="ghost" size="icon" aria-label={revealed ? 'Hide password' : 'Show password'}
                      className="absolute right-0.5 top-0.5 size-11" onClick={() => setRevealed(!revealed)}>
                      {revealed ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                  <div className="flex items-center justify-between">
                    <Button type="button" variant="ghost" disabled={saving} aria-label="Generate random password"
                      className="h-11 px-2 text-sm" onClick={() => {
                        onDraftChange([randomGroup(), randomGroup(), randomGroup()].join('-'));
                        setRevealed(true);
                      }}>
                      <RefreshCw /> Generate
                    </Button>
                    <Button type="button" variant="ghost" disabled={!data.password || changed} aria-label="Copy password"
                      className="h-11 px-2 text-sm" onClick={() => copy(data.password, 'Password')}>
                      <Copy /> Copy
                    </Button>
                  </div>
                </div>
                {changed && <p role="status" className="text-xs text-muted-foreground">
                  {value.trim().length < 4 ? 'Use at least 4 characters.' : 'Save the new password before sharing it.'}
                </p>}
                <div className="flex flex-wrap gap-2">
                  {changed && <Button type="button" variant="ghost" className="page-action" disabled={saving}
                    onClick={() => { setRevealed(false); onDraftChange(null); }}>Reset</Button>}
                  <Button type="submit" className="page-action flex-1 dark:text-background" disabled={saving || !changed || value.trim().length < 4}>
                    {data.password ? 'Update password' : 'Set password'}
                  </Button>
                </div>
              </form>
              <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-border/50 pt-4">
                <span>
                  <span className="block text-sm font-bold">Visible to members</span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Let members see the saved password in their own profile.</span>
                </span>
                <Switch checked={data.visible} onCheckedChange={toggleVisibility} disabled={saving} aria-label="Visible to members" />
              </label>
            </>
          )}
      </AppSurface>
      <InviteCodes club={club} />
    </div>
  );
}

function InviteCodes({ club }: { club: Club }) {
  const { data: codes, setData, error, retry } = useClubSection(club.id, readCodes);
  const [pending, setPending] = useState(false);

  async function createCode() {
    if (pending || !codes) return;
    const prefix = club.name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'CLUB';
    setPending(true);
    try {
      const row = await memberData(supabase.from('invite_codes')
        .insert({ club_id: club.id, code: `${prefix}-${randomGroup()}`, is_active: true })
        .select('id, code, is_active').single(), 'Create invite code');
      setData([row, ...codes]);
      toast.success('Invite code created');
    } catch {
      toast.error('Couldn’t create an invite code. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function toggleCode(id: string, active: boolean) {
    if (pending || !codes) return;
    setPending(true);
    setData(codes.map(code => code.id === id ? { ...code, is_active: active } : code));
    try {
      await memberData(supabase.from('invite_codes').update({ is_active: active })
        .eq('club_id', club.id).eq('id', id).select('id').single(), 'Update invite code');
    } catch {
      setData(codes);
      toast.error('Couldn’t change the invite code. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <AppSurface className="space-y-4 p-4 sm:p-6">
      <h2><Ticket aria-hidden /> Legacy invite codes</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">Most members join with the club password. You can still manage individual codes here.</p>
      {error ? <MemberLoadError compact message={error} onRetry={retry} />
        : !codes ? <p role="status">Loading invite codes…</p>
        : (
          <>
            <Button variant="outline" className="page-action w-full" onClick={createCode} disabled={pending}>
              <Plus /> New invite code
            </Button>
            {codes.length ? (
              <ul className="divide-y divide-border/50">
                {codes.map(code => (
                  <li key={code.id} className="flex items-center gap-1 py-1.5">
                    <code className="min-w-0 flex-1 break-all font-mono text-sm font-bold">{code.code}</code>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Copy code ${code.code}`}
                      className="size-11" onClick={() => copy(code.code, 'Invite code')}><Copy /></Button>
                    <Button type="button" variant="ghost" aria-pressed={code.is_active}
                      aria-label={`Active code ${code.code}`} disabled={pending}
                      className="h-11 min-w-16 px-2 text-xs aria-pressed:bg-primary/10 aria-pressed:text-primary"
                      onClick={() => toggleCode(code.id, !code.is_active)}>
                      {code.is_active ? 'Active' : 'Off'}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-center text-sm text-muted-foreground">No invite codes yet.</p>}
          </>
        )}
    </AppSurface>
  );
}
